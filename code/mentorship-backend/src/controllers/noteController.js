const Note = require("../models/Note");
const Meeting = require("../models/Meeting");

// CREATE NOTE (Immutable post-meeting audit trail)
const createNote = async (req, res) => {
    try {
        const meetingId = req.body.meetingId || req.params.id;
        const content = req.body.content || req.body.summary || req.body.notes;
        const { actionItems, markCompleted } = req.body;

        if (!meetingId || !content) {
            return res.status(400).json({
                success: false,
                message: "meetingId and note content are required"
            });
        }

        const meeting = await Meeting.findById(meetingId);

        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: "Meeting not found"
            });
        }

        const parsedActionItems = Array.isArray(actionItems)
            ? actionItems
            : typeof actionItems === "string" && actionItems.trim()
            ? actionItems.split("\n").map((s) => s.trim()).filter(Boolean)
            : [];

        const note = await Note.create({
            meetingId,
            mentorId: req.user?.id,
            content: content.trim(),
            actionItems: parsedActionItems,
            isImmutable: true
        });

        // Also update the summary notes on the meeting document and optionally mark completed
        meeting.notes = content.trim();
        if (parsedActionItems.length > 0) {
            meeting.actionItems = parsedActionItems;
        }
        if (markCompleted !== false && meeting.status === "scheduled") {
            meeting.status = "completed";
        }
        await meeting.save();

        res.status(201).json({
            success: true,
            message: "Note created successfully",
            data: note
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET ALL NOTES
const getNotes = async (req, res) => {
    try {
        const notes = await Note.find()
            .populate("meetingId")
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: notes.length,
            data: notes
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET NOTES FOR A SPECIFIC MEETING
const getMeetingNotes = async (req, res) => {
    try {
        const { meetingId } = req.params;

        const meeting = await Meeting.findById(meetingId);

        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: "Meeting not found"
            });
        }

        const notes = await Note.find({ meetingId })
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: notes.length,
            data: notes
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    createNote,
    getNotes,
    getMeetingNotes
};
