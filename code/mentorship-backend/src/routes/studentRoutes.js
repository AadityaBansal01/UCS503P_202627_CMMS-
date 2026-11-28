const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
    createStudent,
    getMyStudentProfile,
    getStudents,
    getStudentById,
    updateStudentFocus,
    getAssignedMentor,
    getMyMentor,
    getStudentMeetings
} = require("../controllers/studentController");

const router = express.Router();

router.post("/", createStudent);
router.get("/", getStudents);
router.get("/me", protect, getMyStudentProfile);
router.get("/my-mentor", protect, getMyMentor);
router.get("/:id", getStudentById);
router.put("/:id/focus", updateStudentFocus);
router.get("/:id/meetings", getStudentMeetings);
router.get("/:id/mentor", getAssignedMentor);

module.exports = router;
