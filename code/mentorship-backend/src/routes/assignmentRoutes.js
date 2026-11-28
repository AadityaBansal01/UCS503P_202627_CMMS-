const express = require("express");

const {
    protect,
    authorizeRoles
} = require("../middleware/authMiddleware");

const {
    createAssignment,
    batchAllocate,
    getAssignments,
    reassignStudent,
    getDepartmentSummary,
    requestMentorAllocation,
    getPendingRequests,
    approveMentorRequest
} = require("../controllers/assignmentController");

const router = express.Router();

router.post("/", createAssignment);
router.post("/allocate", protect, authorizeRoles("admin"), createAssignment);
router.post("/batch", protect, authorizeRoles("admin"), batchAllocate);
router.get("/", getAssignments);
router.get("/summary", getDepartmentSummary);

router.post(
    "/request",
    protect,
    authorizeRoles("student"),
    requestMentorAllocation
);

// FACULTY & ADMIN MENTOR REQUEST WORKFLOW
router.get(
    "/pending",
    protect,
    authorizeRoles("faculty", "admin"),
    getPendingRequests
);

router.put(
    "/:id/approve",
    protect,
    authorizeRoles("faculty", "admin"),
    approveMentorRequest
);

// ADMIN REASSIGNMENT
router.put(
    "/:id/reassign",
    protect,
    authorizeRoles("admin"),
    reassignStudent
);

module.exports = router;
