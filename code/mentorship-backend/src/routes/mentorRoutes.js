const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
    createMentor,
    getMyMentorProfile,
    getMentors,
    getMentorById,
    getMentees,
    getMyMentees,
    updateAvailability,
    getMentorAvailability
} = require("../controllers/mentorController");

const router = express.Router();

router.post("/", createMentor);
router.get("/", getMentors);
router.get("/me", protect, getMyMentorProfile);
router.get("/my-mentees", protect, getMyMentees);
router.get("/:id", getMentorById);
router.get("/:id/mentees", getMentees);
router.get("/:id/availability", getMentorAvailability);
router.put("/:id/availability", updateAvailability);

module.exports = router;
