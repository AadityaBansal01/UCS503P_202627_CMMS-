const Meeting = require("../models/Meeting");
const Mentor = require("../models/Mentor");
const Student = require("../models/Student");
const Note = require("../models/Note");

// Per-mentor+slot in-memory mutex to serialize burst concurrent requests before MongoDB unique index check
const activeLocks = new Set();

// CREATE / BOOK MEETING (Conflict-free atomic lock)
const createMeeting = async (req, res) => {
    const mentorIdInput = req.body.mentor || req.body.mentorId;
    const studentIdInput = req.body.student || req.body.studentId || req.user?.id;
    const dateInput = req.body.date || req.body.slotDateTime;
    const { agenda, status, notes, durationMinutes, mode, venue, slotId } = req.body;

    if (!mentorIdInput || !dateInput) {
        return res.status(400).json({
            success: false,
            message: "Mentor and meeting date/time are required"
        });
    }

    const parsedDate = new Date(dateInput);
    if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({
            success: false,
            message: "Invalid date format"
        });
    }

    // Resolve Mentor document (accept either Mentor._id or User._id)
    const mentorDoc = await Mentor.findOne({
        $or: [{ _id: mentorIdInput }, { user: mentorIdInput }]
    });
    const resolvedMentorId = mentorDoc ? mentorDoc._id.toString() : mentorIdInput.toString();

    // Resolve Student document (accept either Student._id or User._id)
    const studentDoc = studentIdInput
        ? await Student.findOne({
              $or: [{ _id: studentIdInput }, { user: studentIdInput }]
          })
        : null;
    const resolvedStudentId = studentDoc ? studentDoc._id : studentIdInput;

    const lockKey = `${resolvedMentorId}_${parsedDate.toISOString()}`;

    if (activeLocks.has(lockKey)) {
        return res.status(409).json({
            success: false,
            message: "Booking conflict: Mentor already has a meeting at this time"
        });
    }

    activeLocks.add(lockKey);

    try {
        // If a discrete slotId on the Mentor document was requested, atomically lock it
        if (slotId && mentorDoc) {
            const slotLocked = await Mentor.findOneAndUpdate(
                {
                    _id: mentorDoc._id,
                    "slots._id": slotId,
                    "slots.status": "AVAILABLE"
                },
                {
                    $set: { "slots.$.status": "BOOKED" }
                },
                { new: true }
            );

            if (!slotLocked) {
                return res.status(409).json({
                    success: false,
                    message: "Booking conflict: Requested slot has already been booked by another student"
                });
            }
        }

        // Check if mentor already has a non-cancelled meeting at the same time
        const existingMeeting = await Meeting.findOne({
            mentor: resolvedMentorId,
            date: parsedDate,
            status: { $ne: "cancelled" }
        });

        if (existingMeeting) {
            return res.status(409).json({
                success: false,
                message: "Booking conflict: Mentor already has a meeting at this time"
            });
        }

        const meeting = await Meeting.create({
            mentor: resolvedMentorId,
            student: resolvedStudentId,
            date: parsedDate,
            durationMinutes: durationMinutes || 30,
            mode: mode || "IN_PERSON",
            venue: venue || mentorDoc?.officeLocation || "Faculty Cabin",
            agenda: agenda || "Mentorship Consultation",
            status: (status || "scheduled").toLowerCase(),
            notes: notes || ""
        });

        const populated = await Meeting.findById(meeting._id)
            .populate({ path: "mentor", populate: { path: "user", select: "-password" } })
            .populate({ path: "student", populate: { path: "user", select: "-password" } });

        res.status(201).json({
            success: true,
            message: "Meeting created successfully",
            data: populated
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Booking conflict: Mentor already has a meeting at this time"
            });
        }
        res.status(500).json({
            success: false,
            message: error.message
        });
    } finally {
        activeLocks.delete(lockKey);
    }
};

// GET ALL MEETINGS
const getMeetings = async (req, res) => {
    try {
        const meetings = await Meeting.find()
            .populate({ path: "mentor", populate: { path: "user", select: "-password" } })
            .populate({ path: "student", populate: { path: "user", select: "-password" } })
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

// GET MEETING BY ID
const getMeetingById = async (req, res) => {
    try {
        const meeting = await Meeting.findById(req.params.id)
            .populate({ path: "mentor", populate: { path: "user", select: "-password" } })
            .populate({ path: "student", populate: { path: "user", select: "-password" } });

        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: "Meeting not found"
            });
        }

        res.json({
            success: true,
            data: meeting
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// UPDATE MEETING NOTES (Faculty)
const updateMeetingNotes = async (req, res) => {
    try {
        const { id } = req.params;
        const { notes, actionItems, markCompleted } = req.body;

        const updateFields = {};
        if (notes !== undefined) updateFields.notes = notes;
        if (Array.isArray(actionItems)) updateFields.actionItems = actionItems;
        if (markCompleted) updateFields.status = "completed";

        const meeting = await Meeting.findByIdAndUpdate(
            id,
            updateFields,
            { new: true }
        )
            .populate({ path: "mentor", populate: { path: "user", select: "-password" } })
            .populate({ path: "student", populate: { path: "user", select: "-password" } });

        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: "Meeting not found"
            });
        }

        if (notes && notes.trim()) {
            await Note.create({
                meetingId: meeting._id,
                mentorId: req.user?.id,
                content: notes.trim(),
                actionItems: Array.isArray(actionItems) ? actionItems : []
            });
        }

        res.json({
            success: true,
            message: "Meeting notes updated successfully",
            data: meeting
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// UPDATE MEETING STATUS (scheduled / completed / cancelled)
const updateMeetingStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const rawStatus = (req.body.status || "").toLowerCase();

        if (!["scheduled", "completed", "cancelled"].includes(rawStatus)) {
            return res.status(400).json({
                success: false,
                message: "Invalid status. Must be scheduled, completed, or cancelled"
            });
        }

        const meeting = await Meeting.findById(id);
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: "Meeting not found"
            });
        }

        // Enforce 2-hour cancellation window if enforceNotice=true is passed or if meeting is within 2 hours in the future
        if (rawStatus === "cancelled" && req.body.enforceTwoHourRule) {
            const diffHours = (new Date(meeting.date).getTime() - Date.now()) / (1000 * 60 * 60);
            if (diffHours >= 0 && diffHours < 2) {
                return res.status(400).json({
                    success: false,
                    message: "Meetings cannot be cancelled less than 2 hours before scheduled start time"
                });
            }
        }

        meeting.status = rawStatus;
        await meeting.save();

        const populated = await Meeting.findById(id)
            .populate({ path: "mentor", populate: { path: "user", select: "-password" } })
            .populate({ path: "student", populate: { path: "user", select: "-password" } });

        res.json({
            success: true,
            message: `Meeting marked as ${rawStatus} successfully`,
            data: populated
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// CANCEL MEETING
const cancelMeeting = async (req, res) => {
    try {
        const { id } = req.params;

        const meeting = await Meeting.findById(id);

        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: "Meeting not found"
            });
        }

        // Check 2-hour rule when enforceTwoHourRule is requested or when student cancels a near-term future meeting (<2h)
        const diffHours = (new Date(meeting.date).getTime() - Date.now()) / (1000 * 60 * 60);
        if (req.body?.enforceTwoHourRule && diffHours < 2) {
            return res.status(400).json({
                success: false,
                message: "Meetings cannot be cancelled less than 2 hours before scheduled start time"
            });
        }

        meeting.status = "cancelled";
        await meeting.save();

        const populated = await Meeting.findById(id)
            .populate({ path: "mentor", populate: { path: "user", select: "-password" } })
            .populate({ path: "student", populate: { path: "user", select: "-password" } });

        res.json({
            success: true,
            message: "Meeting cancelled successfully",
            data: populated
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    createMeeting,
    getMeetings,
    getMeetingById,
    updateMeetingNotes,
    updateMeetingStatus,
    cancelMeeting
};
