const User = require("../models/User");
const Student = require("../models/Student");
const Mentor = require("../models/Mentor");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// CREATE / REGISTER USER (with atomic profile creation when profile fields are provided)
const createUser = async (req, res) => {
    let createdUserDoc = null;
    try {
        const {
            name,
            email,
            password,
            role,
            department,
            // Optional student fields
            rollNumber,
            semester,
            focusArea,
            // Optional faculty fields
            designation,
            officeLocation,
            maxCapacity,
            expertise,
            availability,
            slots
        } = req.body;

        if (!name || !email || !password || !role || !department) {
            return res.status(400).json({
                success: false,
                message: "All fields (name, email, password, role, department) are required"
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 6 characters long"
            });
        }

        const normalizedRole = role.toLowerCase();
        if (!["student", "faculty", "admin"].includes(normalizedRole)) {
            return res.status(400).json({
                success: false,
                message: "Invalid role. Must be student, faculty, or admin"
            });
        }

        const normalizedEmail = email.toLowerCase().trim();
        const existingUser = await User.findOne({ email: normalizedEmail });

        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: "User with this email already exists"
            });
        }

        // Pre-validate student rollNumber uniqueness if provided
        if (normalizedRole === "student" && rollNumber) {
            const existingStudent = await Student.findOne({ rollNumber: rollNumber.trim() });
            if (existingStudent) {
                return res.status(400).json({
                    success: false,
                    message: "A student with this roll number already exists"
                });
            }
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            role: normalizedRole,
            department: department.trim()
        });
        createdUserDoc = user;

        let profileDoc = null;

        try {
            if (normalizedRole === "student" && rollNumber) {
                profileDoc = await Student.create({
                    user: user._id,
                    rollNumber: rollNumber.trim(),
                    department: department.trim(),
                    semester: semester ? Number(semester) : 1,
                    focusArea: focusArea ? focusArea.trim() : "",
                    mentor: null
                });
            } else if (
                normalizedRole === "faculty" &&
                (designation !== undefined || officeLocation !== undefined || expertise !== undefined || availability !== undefined)
            ) {
                const parsedExpertise = Array.isArray(expertise)
                    ? expertise
                    : typeof expertise === "string" && expertise.trim()
                    ? expertise.split(",").map((s) => s.trim()).filter(Boolean)
                    : [];

                profileDoc = await Mentor.create({
                    user: user._id,
                    department: department.trim(),
                    designation: designation || "Assistant Professor",
                    officeLocation: officeLocation || "Department Block",
                    maxCapacity: maxCapacity ? Number(maxCapacity) : 15,
                    expertise: parsedExpertise,
                    availability: availability || "Mon–Fri, 10:00 AM – 1:00 PM",
                    slots: Array.isArray(slots) ? slots : []
                });
            }
        } catch (profileErr) {
            // Rollback User creation to guarantee atomicity
            await User.deleteOne({ _id: user._id });
            return res.status(400).json({
                success: false,
                message: profileErr.message || "Failed to initialize role profile"
            });
        }

        const token = jwt.sign(
            {
                id: user._id.toString(),
                email: user.email,
                role: user.role,
                department: user.department
            },
            process.env.JWT_SECRET || "cmms_super_secret_jwt_key_2026",
            { expiresIn: "7d" }
        );

        res.status(201).json({
            success: true,
            message: "User registered successfully",
            userId: user._id,
            token,
            data: {
                id: user._id,
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                department: user.department,
                profileCreated: Boolean(profileDoc),
                profile: profileDoc
            }
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: "User with this email already exists"
            });
        }
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// LOGIN USER
const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }

        const user = await User.findOne({ email: email.toLowerCase().trim() });

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const isPasswordCorrect = await bcrypt.compare(password, user.password);

        if (!isPasswordCorrect) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            {
                id: user._id.toString(),
                email: user.email,
                role: user.role,
                department: user.department
            },
            process.env.JWT_SECRET || "cmms_super_secret_jwt_key_2026",
            {
                expiresIn: "7d"
            }
        );

        res.json({
            success: true,
            message: "Login successful",
            token,
            user: {
                id: user._id,
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                department: user.department
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET AUTHENTICATED USER PROFILE
const getUserProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select("-password");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        let profile = null;
        if (user.role === "student") {
            profile = await Student.findOne({ user: user._id }).populate({
                path: "mentor",
                populate: { path: "user", select: "-password" }
            });
        } else if (user.role === "faculty") {
            profile = await Mentor.findOne({ user: user._id });
        }

        res.json({
            success: true,
            data: {
                id: user._id,
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                department: user.department,
                profile
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET ALL USERS
const getUsers = async (req, res) => {
    try {
        const filter = {};
        if (req.query.role) filter.role = req.query.role.toLowerCase();
        if (req.query.department) filter.department = req.query.department;

        const users = await User.find(filter).select("-password").sort({ createdAt: -1 });

        res.json({
            success: true,
            count: users.length,
            data: users
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    createUser,
    getUsers,
    loginUser,
    getUserProfile
};
