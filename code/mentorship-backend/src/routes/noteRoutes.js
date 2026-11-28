const express = require("express");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");
const {
    createNote,
    getNotes,
    getMeetingNotes
} = require("../controllers/noteController");

const router = express.Router();

// Create a note
router.post("/", createNote);

// Get all notes
router.get("/", getNotes);

// Get notes for a specific meeting
router.get("/meeting/:meetingId", getMeetingNotes);

// Immutable guard: notes cannot be modified once created
router.put("/:id", protect, authorizeRoles("faculty", "admin"), (req, res) => {
    res.status(403).json({
        success: false,
        message: "Meeting notes are immutable once submitted and cannot be altered"
    });
});

module.exports = router;
