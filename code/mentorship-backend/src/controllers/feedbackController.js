const Feedback = require("../models/Feedback");
const Meeting = require("../models/Meeting");
const Student = require("../models/Student");

// CREATE FEEDBACK (1 per meeting)
const createFeedback = async (req, res) => {
    try {
        const meetingId = req.body.meeting || req.body.meetingId || req.params.id;
        let studentId = req.body.student || req.body.studentId;
        const rating = Number(req.body.rating);
        const comment = req.body.comment ?? req.body.comments ?? "";

        if (!meetingId || !rating || rating < 1 || rating > 5) {
            return res.status(400).json({
                success: false,
                message: "A valid meeting and rating (1-5) are required"
            });
        }

        const meeting = await Meeting.findById(meetingId);
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: "Meeting not found"
            });
        }

        // Resolve student ID from meeting or authenticated user
        if (!studentId) {
            if (req.user?.id) {
                const sDoc = await Student.findOne({ user: req.user.id });
                studentId = sDoc ? sDoc._id : meeting.student;
            } else {
                studentId = meeting.student;
            }
        } else {
            const sDoc = await Student.findOne({ $or: [{ _id: studentId }, { user: studentId }] });
            if (sDoc) studentId = sDoc._id;
        }

        const existing = await Feedback.findOne({ meeting: meetingId });
        if (existing) {
            return res.status(400).json({
                success: false,
                message: "Feedback has already been submitted for this meeting"
            });
        }

        const feedback = await Feedback.create({
            meeting: meetingId,
            student: studentId,
            rating,
            comment
        });

        const populated = await Feedback.findById(feedback._id)
            .populate("meeting")
            .populate({ path: "student", populate: { path: "user", select: "-password" } });

        res.status(201).json({
            success: true,
            message: "Feedback submitted successfully",
            data: populated
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: "Feedback has already been submitted for this meeting"
            });
        }
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET ALL FEEDBACK
const getFeedback = async (req, res) => {
    try {
        const feedback = await Feedback.find()
            .populate({
                path: "meeting",
                populate: { path: "mentor", populate: { path: "user", select: "-password" } }
            })
            .populate({
                path: "student",
                populate: { path: "user", select: "-password" }
            })
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: feedback.length,
            data: feedback
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET FEEDBACK FOR A MENTOR
const getMentorFeedback = async (req, res) => {
    try {
        const { id } = req.params;
        const meetings = await Meeting.find({ mentor: id }).select("_id");
        const meetingIds = meetings.map((m) => m._id);

        const feedbacks = await Feedback.find({ meeting: { $in: meetingIds } })
            .populate("meeting")
            .populate({ path: "student", populate: { path: "user", select: "-password" } })
            .sort({ createdAt: -1 });

        const averageRating = feedbacks.length > 0
            ? Number((feedbacks.reduce((sum, f) => sum + f.rating, 0) / feedbacks.length).toFixed(2))
            : 0;

        res.json({
            success: true,
            count: feedbacks.length,
            averageRating,
            data: feedbacks
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    createFeedback,
    getFeedback,
    getMentorFeedback
};
