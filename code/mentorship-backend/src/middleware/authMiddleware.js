const jwt = require("jsonwebtoken");
const User = require("../models/User");

const protect = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Not authorized, token missing"
            });
        }

        const token = authHeader.split(" ")[1];

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET || "cmms_super_secret_jwt_key_2026"
        );

        // Look up user by ID first, then fall back to email so tokens issued before a DB re-seed remain 100% valid
        let dbUser = await User.findById(decoded.id);
        if (!dbUser && decoded.email) {
            dbUser = await User.findOne({ email: decoded.email.toLowerCase().trim() });
        }

        if (!dbUser) {
            return res.status(401).json({
                success: false,
                message: "Session expired. Please login again."
            });
        }

        req.user = {
            id: dbUser._id.toString(),
            _id: dbUser._id.toString(),
            email: dbUser.email,
            name: dbUser.name,
            role: dbUser.role,
            department: dbUser.department
        };
        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Not authorized, invalid token"
        });
    }
};

const authorizeRoles = (...roles) => {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "Access denied: insufficient permissions"
            });
        }

        next();
    };
};

module.exports = {
    protect,
    authorizeRoles
};
