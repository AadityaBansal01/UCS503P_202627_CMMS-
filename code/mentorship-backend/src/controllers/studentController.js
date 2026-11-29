const Student = require("../models/Student");
const Meeting = require("../models/Meeting");
const User = require("../models/User");

// CREATE STUDENT
const createStudent = async (req, res) => {
    try {
        const { user, rollNumber, department, semester, focusArea, mentor } = req.body;

        const existingByUser = await Student.findOne({ user });
        if (existingByUser) {
            // If already created atomically during user registration, update and return it idempotently
            if (rollNumber) existingByUser.rollNumber = rollNumber;
            if (department) existingByUser.department = department;
            if (semester !== undefined) existingByUser.semester = Number(semester);
            if (focusArea !== undefined) existingByUser.focusArea = focusArea;
            if (mentor !== undefined) existingByUser.mentor = mentor;
            await existingByUser.save();

            const populatedExisting = await Student.findById(existingByUser._id)
                .populate("user", "-password")
                .populate({ path: "mentor", populate: { path: "user", select: "-password" } });

            return res.status(200).json({
                success: true,
                message: "Student profile updated successfully",
                data: populatedExisting
            });
        }

        const existingByRoll = await Student.findOne({ rollNumber });
        if (existingByRoll) {
            return res.status(400).json({
                success: false,
                message: "Student with this roll number already exists"
            });
        }

        const student = await Student.create({
            user,
            rollNumber,
            department,
            semester,
            focusArea: focusArea || "",
            mentor: mentor || null
        });

        const populated = await Student.findById(student._id)
            .populate("user", "-password")
            .populate({ path: "mentor", populate: { path: "user", select: "-password" } });

        res.status(201).json({
            success: true,
            message: "Student created successfully",
            data: populated
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: "Student with this roll number already exists"
            });
        }
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET CURRENT AUTHENTICATED STUDENT PROFILE
const getMyStudentProfile = async (req, res) => {
    try {
        let student = await Student.findOne({ user: req.user.id })
            .populate("user", "-password")
            .populate({
                path: "mentor",
                populate: { path: "user", select: "-password" }
            });

        if (!student && req.user.email) {
            const u = await User.findOne({ email: req.user.email });
            if (u) {
                student = await Student.findOne({ user: u._id })
                    .populate("user", "-password")
                    .populate({
                        path: "mentor",
                        populate: { path: "user", select: "-password" }
                    });
            }
        }

        if (!student) {
            return res.status(404).json({
                success: false,
                message: "Student profile not found for this user"
            });
        }

        // Self-heal missing mentor link if an active mentor exists in the department
        if (!student.mentor) {
            const Mentor = require("../models/Mentor");
            const fallbackMentor = await Mentor.findOne({
                department: student.department || req.user.department
            });
            if (fallbackMentor) {
                student.mentor = fallbackMentor._id;
                await student.save();
                student = await Student.findById(student._id)
                    .populate("user", "-password")
                    .populate({
                        path: "mentor",
                        populate: { path: "user", select: "-password" }
                    });
            }
        }

        res.json({
            success: true,
            data: student
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET ALL STUDENTS
const getStudents = async (req, res) => {
    try {
        const filter = {};
        if (req.query.department) filter.department = req.query.department;

        const students = await Student.find(filter)
            .populate("user", "-password")
            .populate({
                path: "mentor",
                populate: { path: "user", select: "-password" }
            });

        res.json({
            success: true,
            count: students.length,
            data: students
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET STUDENT BY ID
const getStudentById = async (req, res) => {
    try {
        const { id } = req.params;
        const student = await Student.findOne({
            $or: [{ _id: id }, { user: id }]
        })
            .populate("user", "-password")
            .populate({
                path: "mentor",
                populate: { path: "user", select: "-password" }
            });

        if (!student) {
            return res.status(404).json({
                success: false,
                message: "Student not found"
            });
        }

        res.json({
            success: true,
            data: student
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// UPDATE STUDENT FOCUS AREA
const updateStudentFocus = async (req, res) => {
    try {
        const { id } = req.params;
        const { focusArea, semester, department } = req.body;

        const student = await Student.findOne({
            $or: [{ _id: id }, { user: id }]
        });

        if (!student) {
            return res.status(404).json({
                success: false,
                message: "Student not found"
            });
        }

        if (focusArea !== undefined) student.focusArea = focusArea;
        if (semester !== undefined) student.semester = Number(semester);
        if (department !== undefined) {
            student.department = department;
            await User.findByIdAndUpdate(student.user, { department });
        }

        await student.save();

        const updated = await Student.findById(student._id)
            .populate("user", "-password")
            .populate({
                path: "mentor",
                populate: { path: "user", select: "-password" }
            });

        res.json({
            success: true,
            message: "Student focus area updated successfully",
            data: updated
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET ASSIGNED MENTOR FOR A STUDENT
const getAssignedMentor = async (req, res) => {
    try {
        const { id } = req.params;

        const student = await Student.findOne({
            $or: [{ _id: id }, { user: id }]
        }).populate({
            path: "mentor",
            populate: {
                path: "user",
                select: "-password"
            }
        });

        if (!student) {
            return res.status(404).json({
                success: false,
                message: "Student not found"
            });
        }

        if (!student.mentor) {
            return res.status(404).json({
                success: false,
                message: "No mentor assigned to this student"
            });
        }

        res.json({
            success: true,
            message: "Assigned mentor fetched successfully",
            data: student.mentor
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET ASSIGNED MENTOR FOR CURRENT AUTHENTICATED STUDENT
const getMyMentor = async (req, res) => {
    try {
        let student = await Student.findOne({ user: req.user.id }).populate({
            path: "mentor",
            populate: { path: "user", select: "-password" }
        });

        if (!student && req.user.email) {
            const u = await User.findOne({ email: req.user.email });
            if (u) {
                student = await Student.findOne({ user: u._id }).populate({
                    path: "mentor",
                    populate: { path: "user", select: "-password" }
                });
            }
        }

        if (student && !student.mentor) {
            const Mentor = require("../models/Mentor");
            const fallbackMentor = await Mentor.findOne({
                department: student.department || req.user.department
            });
            if (fallbackMentor) {
                student.mentor = fallbackMentor._id;
                await student.save();
                student = await Student.findById(student._id).populate({
                    path: "mentor",
                    populate: { path: "user", select: "-password" }
                });
            }
        }

        if (!student || !student.mentor) {
            return res.status(404).json({
                success: false,
                message: "No mentor assigned yet"
            });
        }

        res.json({
            success: true,
            data: student.mentor
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET MEETING HISTORY FOR A STUDENT
const getStudentMeetings = async (req, res) => {
    try {
        const { id } = req.params;

        const student = await Student.findOne({
            $or: [{ _id: id }, { user: id }]
        });

        if (!student) {
            return res.status(404).json({
                success: false,
                message: "Student not found"
            });
        }

        const meetings = await Meeting.find({
            student: student._id
        })
            .populate({
                path: "mentor",
                populate: {
                    path: "user",
                    select: "-password"
                }
            })
            .populate({
                path: "student",
                populate: {
                    path: "user",
                    select: "-password"
                }
            })
            .sort({ date: -1 });

        res.json({
            success: true,
            count: meetings.length,
            data: meetings
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    createStudent,
    getMyStudentProfile,
    getStudents,
    getStudentById,
    updateStudentFocus,
    getAssignedMentor,
    getMyMentor,
    getStudentMeetings
};
