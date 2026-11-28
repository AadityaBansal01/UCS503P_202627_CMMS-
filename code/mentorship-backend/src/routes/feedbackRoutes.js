const express = require("express");

const {
    createFeedback,
    getFeedback,
    getMentorFeedback
} = require("../controllers/feedbackController");

const router = express.Router();

router.post("/", createFeedback);
router.get("/", getFeedback);
router.get("/mentor/:id", getMentorFeedback);

module.exports = router;
