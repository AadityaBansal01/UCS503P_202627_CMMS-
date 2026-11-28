const express = require("express");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");
const {
    createMeeting,
    getMeetings,
    getMeetingById,
    updateMeetingNotes,
    updateMeetingStatus,
    cancelMeeting
} = require("../controllers/meetingController");
const { createNote } = require("../controllers/noteController");
const { createFeedback } = require("../controllers/feedbackController");

const router = express.Router();

router.post("/", createMeeting);
router.post("/book", createMeeting);
router.get("/", getMeetings);
router.get("/history", protect, getMeetings);
router.get("/:id", getMeetingById);
router.put("/:id/notes", updateMeetingNotes);
router.post("/:id/notes", protect, authorizeRoles("faculty", "admin"), createNote);
router.post("/:id/feedback", createFeedback);
router.put("/:id/status", updateMeetingStatus);
router.put("/:id/cancel", cancelMeeting);

module.exports = router;
