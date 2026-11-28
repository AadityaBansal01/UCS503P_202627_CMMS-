const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
    createUser,
    getUsers,
    loginUser,
    getUserProfile
} = require("../controllers/userController");

const router = express.Router();

router.post("/", createUser);
router.post("/register", createUser);
router.post("/login", loginUser);
router.get("/profile", protect, getUserProfile);
router.get("/", getUsers);

module.exports = router;
