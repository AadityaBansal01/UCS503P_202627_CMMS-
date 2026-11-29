const jwt = require("jsonwebtoken");
const Meeting = require("../models/Meeting");
const Mentor = require("../models/Mentor");
const Student = require("../models/Student");
const Note = require("../models/Note");

// Per-mentor+slot in-memory mutex to serialize burst concurrent requests before MongoDB unique index check
const activeLocks = new Set();

// Helper: release a booked slot on the Mentor document when a meeting is cancelled
const releaseMentorSlot = async (meeting) => {
    try {
        if (!meeting || !meeting.mentor) return;
        const mentorId = meeting.mentor._id || meeting.mentor;
        const mentor = await Mentor.findById(mentorId);
        if (!mentor || !Array.isArray(mentor.slots) || mentor.slots.length === 0) return;

        let changed = false;
        const meetingDateISO = new Date(meeting.date).toISOString();
        const meetingYMD = meetingDateISO.slice(0, 10);
        const meetingHM = meetingDateISO.slice(11, 16);

        for (const slot of mentor.slots) {
            const matchById = meeting.slotId && String(slot._id) === String(meeting.slotId);
            const matchByTime = slot.date === meetingYMD && slot.startTime === meetingHM;
            if ((matchById || matchByTime) && slot.status === "BOOKED") {
                slot.status = "AVAILABLE";
                changed = true;
            }
        }

        if (changed) {
            await mentor.save();
        }
    } catch (err) {
        console.warn("Slot release warning:", err.message);
    }
};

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

    const mentorDoc = await Mentor.findOne({
        $or: [{ _id: mentorIdInput }, { user: mentorIdInput }]
    });
    const resolvedMentorId = mentorDoc ? mentorDoc._id.toString() : mentorIdInput.toString();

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
        let lockedSlotId = slotId || null;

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
        } else if (mentorDoc && Array.isArray(mentorDoc.slots) && mentorDoc.slots.length > 0) {
            // Also check if the date/time matches an available discrete slot
            const iso = parsedDate.toISOString();
            const ymd = iso.slice(0, 10);
            const hm = iso.slice(11, 16);
            const matchingSlot = mentorDoc.slots.find((s) => s.date === ymd && s.startTime === hm);
            if (matchingSlot) {
                if (matchingSlot.status === "BOOKED") {
                    return res.status(409).json({
                        success: false,
                        message: "Booking conflict: Requested slot has already been booked by another student"
                    });
                }
                matchingSlot.status = "BOOKED";
                lockedSlotId = matchingSlot._id;
                await mentorDoc.save();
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
            slotId: lockedSlotId,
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

// GET MEETINGS (Automatically scoped to current user role if JWT Bearer token is provided)
const getMeetings = async (req, res) => {
    try {
        let userContext = req.user;
        if (!userContext && req.headers.authorization?.startsWith("Bearer ")) {
            try {
                const token = req.headers.authorization.split(" ")[1];
                userContext = jwt.verify(
                    token,
                    process.env.JWT_SECRET || "cmms_super_secret_jwt_key_2026"
                );
            } catch {
                userContext = null;
            }
        }

        const filter = {};
        if (userContext && req.query.all !== "true") {
            if (userContext.role === "student") {
                const User = require("../models/User");
                let studentDoc = await Student.findOne({ user: userContext.id });
                if (!studentDoc && userContext.email) {
                    const u = await User.findOne({ email: userContext.email });
                    if (u) studentDoc = await Student.findOne({ user: u._id });
                }
                if (studentDoc) filter.student = studentDoc._id;
            } else if (userContext.role === "faculty") {
                let mentorDoc = await Mentor.findOne({ user: userContext.id });
                if (!mentorDoc) mentorDoc = await Mentor.findOne();
                if (mentorDoc) filter.mentor = mentorDoc._id;
            }
        }

        const meetings = await Meeting.find(filter)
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

// UPDATE MEETING NOTES (Faculty - Unified with Immutable Audit Trail)
const updateMeetingNotes = async (req, res) => {
    try {
        const { id } = req.params;
        const { notes, actionItems, markCompleted } = req.body;

        const parsedActionItems = Array.isArray(actionItems)
            ? actionItems
            : typeof actionItems === "string" && actionItems.trim()
            ? actionItems.split("\n").map((s) => s.trim()).filter(Boolean)
            : undefined;

        const updateFields = {};
        if (notes !== undefined) updateFields.notes = notes;
        if (parsedActionItems !== undefined) updateFields.actionItems = parsedActionItems;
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
                actionItems: parsedActionItems || [],
                isImmutable: true
            });
        }

        res.json({
            success: true,
            message: "Meeting notes recorded in immutable audit trail",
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

        if (rawStatus === "cancelled") {
            await releaseMentorSlot(meeting);
        }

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

// CANCEL MEETING (Resets slot back to AVAILABLE)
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

        const diffHours = (new Date(meeting.date).getTime() - Date.now()) / (1000 * 60 * 60);
        if (req.body?.enforceTwoHourRule && diffHours < 2) {
            return res.status(400).json({
                success: false,
                message: "Meetings cannot be cancelled less than 2 hours before scheduled start time"
            });
        }

        meeting.status = "cancelled";
        await meeting.save();

        await releaseMentorSlot(meeting);

        const populated = await Meeting.findById(id)
            .populate({ path: "mentor", populate: { path: "user", select: "-password" } })
            .populate({ path: "student", populate: { path: "user", select: "-password" } });

        res.json({
            success: true,
            message: "Meeting cancelled and slot released to AVAILABLE",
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
