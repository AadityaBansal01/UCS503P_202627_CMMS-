const Assignment = require("../models/Assignment");
const User = require("../models/User");
const Student = require("../models/Student");
const Mentor = require("../models/Mentor");
const Meeting = require("../models/Meeting");
const Feedback = require("../models/Feedback");

// Helper: synchronize mentor's currentMenteeCount
const syncMentorCounts = async () => {
    const mentors = await Mentor.find();
    for (const m of mentors) {
        const count = await Student.countDocuments({ mentor: m._id });
        if (m.currentMenteeCount !== count) {
            m.currentMenteeCount = count;
            await m.save();
        }
    }
};

// CREATE MANUAL ASSIGNMENT (Admin or System)
const createAssignment = async (req, res) => {
    try {
        const { studentId, facultyId, status, dateAssigned, reassignedFlag } = req.body;

        // Resolve student user & student doc
        const studentDoc = await Student.findOne({
            $or: [{ _id: studentId }, { user: studentId }]
        }).populate("user", "-password");

        const studentUserId = studentDoc ? studentDoc.user._id : studentId;
        const studentUser = await User.findById(studentUserId);

        if (!studentUser || studentUser.role !== "student") {
            return res.status(404).json({
                success: false,
                message: "Student not found"
            });
        }

        let mentorDoc = null;
        let facultyUserId = facultyId;

        if (facultyId) {
            mentorDoc = await Mentor.findOne({
                $or: [{ _id: facultyId }, { user: facultyId }]
            });

            if (mentorDoc) {
                facultyUserId = mentorDoc.user;
            }

            const facultyUser = await User.findById(facultyUserId);
            if (!facultyUser || facultyUser.role !== "faculty") {
                return res.status(404).json({
                    success: false,
                    message: "Faculty mentor not found"
                });
            }

            if (mentorDoc) {
                const activeCount = await Student.countDocuments({ mentor: mentorDoc._id });
                if (activeCount >= (mentorDoc.maxCapacity || 15)) {
                    return res.status(400).json({
                        success: false,
                        message: `Mentor has reached maximum capacity (${mentorDoc.maxCapacity || 15})`
                    });
                }
            }
        }

        // Deactivate any previous active assignment for this student
        await Assignment.updateMany(
            { studentId: studentUserId, status: "active" },
            { $set: { status: "inactive" } }
        );

        const assignment = await Assignment.create({
            studentId: studentUserId,
            facultyId: facultyUserId,
            department: studentUser.department,
            status: status || "active",
            dateAssigned: dateAssigned || Date.now(),
            reassignedFlag: Boolean(reassignedFlag)
        });

        if (studentDoc && mentorDoc && (status || "active") === "active") {
            studentDoc.mentor = mentorDoc._id;
            await studentDoc.save();
            await syncMentorCounts();
        }

        const populated = await Assignment.findById(assignment._id)
            .populate("studentId", "-password")
            .populate("facultyId", "-password");

        res.status(201).json({
            success: true,
            message: "Assignment created successfully",
            data: populated
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// BATCH INTRA-DEPARTMENT ALLOCATION ENGINE (Admin)
const batchAllocate = async (req, res) => {
    try {
        await syncMentorCounts();

        const students = await Student.find({
            $or: [{ mentor: null }, { mentor: { $exists: false } }]
        }).populate("user", "-password");

        const allMentors = await Mentor.find().populate("user", "-password");

        const allocated = [];
        const unallocated = [];

        for (const student of students) {
            if (!student.user) continue;
            const dept = (student.department || student.user.department || "").trim();

            // Filter eligible mentors in the same department with available capacity
            const eligibleMentors = allMentors.filter((m) => {
                const mDept = (m.department || m.user?.department || "").trim();
                const sameDept = mDept.toLowerCase() === dept.toLowerCase();
                const hasCapacity = (m.currentMenteeCount || 0) < (m.maxCapacity || 15);
                return sameDept && hasCapacity;
            });

            if (eligibleMentors.length === 0) {
                unallocated.push({
                    studentId: student.user._id,
                    name: student.user.name,
                    department: dept,
                    reason: "No mentor with available capacity in department"
                });
                continue;
            }

            // Sort by focus area affinity first, then minimum currentMenteeCount (greedy balancing)
            const focus = (student.focusArea || "").toLowerCase();
            eligibleMentors.sort((a, b) => {
                const aMatch = focus && (a.expertise || []).some((e) => e.toLowerCase().includes(focus) || focus.includes(e.toLowerCase())) ? 1 : 0;
                const bMatch = focus && (b.expertise || []).some((e) => e.toLowerCase().includes(focus) || focus.includes(e.toLowerCase())) ? 1 : 0;
                if (aMatch !== bMatch) return bMatch - aMatch;
                return (a.currentMenteeCount || 0) - (b.currentMenteeCount || 0);
            });

            const chosenMentor = eligibleMentors[0];

            // Link student to chosen mentor
            student.mentor = chosenMentor._id;
            await student.save();

            chosenMentor.currentMenteeCount = (chosenMentor.currentMenteeCount || 0) + 1;
            await chosenMentor.save();

            // Update or create Assignment record
            await Assignment.updateMany(
                { studentId: student.user._id, status: { $in: ["pending", "active"] } },
                { $set: { status: "inactive" } }
            );

            const assignment = await Assignment.create({
                studentId: student.user._id,
                facultyId: chosenMentor.user._id,
                department: dept,
                status: "active",
                reassignedFlag: false
            });

            allocated.push(assignment);
        }

        res.json({
            success: true,
            message: `Batch allocation complete: ${allocated.length} allocated, ${unallocated.length} unallocated`,
            data: {
                allocatedCount: allocated.length,
                unallocatedCount: unallocated.length,
                allocated,
                unallocated
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET ALL ASSIGNMENTS
const getAssignments = async (req, res) => {
    try {
        const assignments = await Assignment.find()
            .populate("studentId", "-password")
            .populate("facultyId", "-password")
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: assignments.length,
            data: assignments
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// REASSIGN STUDENT TO ANOTHER FACULTY
const reassignStudent = async (req, res) => {
    try {
        const { id } = req.params;
        const { facultyId, reason } = req.body;

        // Resolve faculty user and mentor profile
        let faculty = await User.findById(facultyId);
        let mentor = null;

        if (!faculty) {
            mentor = await Mentor.findById(facultyId);
            if (mentor) {
                faculty = await User.findById(mentor.user);
            }
        } else {
            mentor = await Mentor.findOne({ user: faculty._id });
        }

        if (!faculty) {
            return res.status(404).json({
                success: false,
                message: "Faculty not found"
            });
        }

        if (faculty.role !== "faculty") {
            return res.status(400).json({
                success: false,
                message: "Selected user is not a faculty member"
            });
        }

        const assignment = await Assignment.findById(id);

        if (!assignment) {
            return res.status(404).json({
                success: false,
                message: "Assignment not found"
            });
        }

        if (mentor) {
            const activeCount = await Student.countDocuments({
                mentor: mentor._id,
                user: { $ne: assignment.studentId }
            });
            if (activeCount >= (mentor.maxCapacity || 15)) {
                return res.status(400).json({
                    success: false,
                    message: `Target mentor has reached maximum capacity (${mentor.maxCapacity || 15})`
                });
            }
        }

        assignment.facultyId = faculty._id;
        assignment.status = "active";
        assignment.reassignedFlag = true;
        assignment.dateAssigned = new Date();
        if (reason) assignment.reassignReason = reason;

        await assignment.save();

        const student = await Student.findOne({
            user: assignment.studentId
        });

        if (student && mentor) {
            student.mentor = mentor._id;
            await student.save();
            await syncMentorCounts();
        }

        const updatedAssignment = await Assignment.findById(id)
            .populate("studentId", "-password")
            .populate("facultyId", "-password");

        res.json({
            success: true,
            message: "Student reassigned successfully",
            data: updatedAssignment
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET DEPARTMENT SUMMARY
const getDepartmentSummary = async (req, res) => {
    try {
        await syncMentorCounts();

        const totalStudents = await User.countDocuments({ role: "student" });
        const totalFaculty = await User.countDocuments({ role: "faculty" });
        const totalAssignments = await Assignment.countDocuments();
        const activeAssignments = await Assignment.countDocuments({ status: "active" });
        const pendingAssignments = await Assignment.countDocuments({ status: "pending" });
        const reassignedStudents = await Assignment.countDocuments({ reassignedFlag: true });
        const totalMeetings = await Meeting.countDocuments();
        const scheduledMeetings = await Meeting.countDocuments({ status: "scheduled" });
        const completedMeetings = await Meeting.countDocuments({ status: "completed" });
        const cancelledMeetings = await Meeting.countDocuments({ status: "cancelled" });

        const feedbacks = await Feedback.find();
        const averageRating = feedbacks.length > 0
            ? Number((feedbacks.reduce((acc, f) => acc + f.rating, 0) / feedbacks.length).toFixed(2))
            : 0;

        const mentors = await Mentor.find().populate("user", "name email department");
        const workloadDistribution = mentors.map((m) => ({
            mentorId: m._id,
            name: m.user?.name || "Faculty",
            department: m.department || m.user?.department || "CSE",
            currentMenteeCount: m.currentMenteeCount || 0,
            maxCapacity: m.maxCapacity || 15
        }));

        res.json({
            success: true,
            message: "Department summary fetched successfully",
            data: {
                totalStudents,
                totalFaculty,
                totalAssignments,
                activeAssignments,
                pendingAssignments,
                reassignedStudents,
                totalMeetings,
                scheduledMeetings,
                completedMeetings,
                cancelledMeetings,
                totalFeedbacks: feedbacks.length,
                averageRating,
                workloadDistribution
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// REQUEST MENTOR ALLOCATION (Student)
const requestMentorAllocation = async (req, res) => {
    try {
        const studentId = req.body.studentId || req.user?.id;
        const { facultyId } = req.body;

        const student = await User.findById(studentId);

        if (!student || student.role !== "student") {
            return res.status(404).json({
                success: false,
                message: "Student not found"
            });
        }

        let resolvedFacultyUserId = undefined;
        if (facultyId) {
            const mentorOrUser = await Mentor.findById(facultyId);
            resolvedFacultyUserId = mentorOrUser ? mentorOrUser.user : facultyId;
            const faculty = await User.findById(resolvedFacultyUserId);

            if (!faculty || faculty.role !== "faculty") {
                return res.status(404).json({
                    success: false,
                    message: "Faculty not found"
                });
            }
        }

        const existingRequest = await Assignment.findOne({
            studentId,
            status: "pending"
        });

        if (existingRequest) {
            return res.status(409).json({
                success: false,
                message: "Student already has a pending mentor allocation request"
            });
        }

        const assignment = await Assignment.create({
            studentId,
            facultyId: resolvedFacultyUserId,
            department: student.department,
            status: "pending",
            reassignedFlag: false
        });

        const populated = await Assignment.findById(assignment._id)
            .populate("studentId", "-password")
            .populate("facultyId", "-password");

        res.status(201).json({
            success: true,
            message: "Mentor allocation request submitted successfully",
            data: populated
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET PENDING MENTOR REQUESTS FOR FACULTY / ADMIN
const getPendingRequests = async (req, res) => {
    try {
        const requests = await Assignment.find({
            status: "pending"
        })
            .populate("studentId", "-password")
            .populate("facultyId", "-password")
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: requests.length,
            data: requests
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// APPROVE MENTOR REQUEST (Faculty or Admin)
const approveMentorRequest = async (req, res) => {
    try {
        const { id } = req.params;
        const targetFacultyId = req.body.facultyId || req.user.id;

        const faculty = await User.findById(targetFacultyId);

        if (!faculty || faculty.role !== "faculty") {
            return res.status(403).json({
                success: false,
                message: "A valid faculty member must be specified to approve mentor requests"
            });
        }

        const mentor = await Mentor.findOne({
            user: targetFacultyId
        });

        if (!mentor) {
            return res.status(404).json({
                success: false,
                message: "Mentor profile not found for this faculty"
            });
        }

        const activeCount = await Student.countDocuments({ mentor: mentor._id });
        if (activeCount >= (mentor.maxCapacity || 15)) {
            return res.status(400).json({
                success: false,
                message: `Mentor has reached maximum capacity (${mentor.maxCapacity || 15})`
            });
        }

        const assignment = await Assignment.findById(id);

        if (!assignment) {
            return res.status(404).json({
                success: false,
                message: "Mentor request not found"
            });
        }

        if (assignment.status !== "pending") {
            return res.status(400).json({
                success: false,
                message: "This mentor request is no longer pending"
            });
        }

        // Deactivate any older active assignment for this student
        await Assignment.updateMany(
            { studentId: assignment.studentId, status: "active", _id: { $ne: assignment._id } },
            { $set: { status: "inactive" } }
        );

        assignment.facultyId = targetFacultyId;
        assignment.status = "active";
        assignment.dateAssigned = new Date();
        assignment.reassignedFlag = false;

        await assignment.save();

        const student = await Student.findOne({
            user: assignment.studentId
        });

        if (student) {
            student.mentor = mentor._id;
            await student.save();
            await syncMentorCounts();
        }

        const updatedAssignment = await Assignment.findById(id)
            .populate("studentId", "-password")
            .populate("facultyId", "-password");

        res.json({
            success: true,
            message: "Mentor request approved successfully",
            data: updatedAssignment
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    createAssignment,
    batchAllocate,
    getAssignments,
    reassignStudent,
    getDepartmentSummary,
    requestMentorAllocation,
    getPendingRequests,
    approveMentorRequest
};
