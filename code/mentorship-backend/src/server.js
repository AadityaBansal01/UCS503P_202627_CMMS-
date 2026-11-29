require("dotenv").config();

const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const errorHandler = require("./middleware/errorMiddleware");
const { seedInitialData } = require("./utils/seedData");
const { getDepartmentSummary } = require("./controllers/assignmentController");
const { protect, authorizeRoles } = require("./middleware/authMiddleware");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Initialize database and auto-seed if empty
let dbInitialized = false;
const ensureDB = async () => {
    if (!dbInitialized) {
        await connectDB();
        await seedInitialData(false);
        dbInitialized = true;
    }
};

app.use(async (req, res, next) => {
    try {
        if (!dbInitialized) {
            await ensureDB();
        }
        next();
    } catch (err) {
        next(err);
    }
});

// Health check
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "Mentorship Management Backend is running",
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        dbState: mongoose.connection.readyState === 1 ? "connected" : "in-memory-ready"
    });
});

// Demo seed / reset endpoint
app.post("/api/seed", async (req, res) => {
    try {
        const force = Boolean(req.body?.force);
        const result = await seedInitialData(force);
        res.json({
            success: true,
            ...result
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Routes
app.use("/api/users", require("./routes/userRoutes"));
app.use("/api/mentors", require("./routes/mentorRoutes"));
app.use("/api/students", require("./routes/studentRoutes"));
app.use("/api/meetings", require("./routes/meetingRoutes"));
app.use("/api/feedback", require("./routes/feedbackRoutes"));
app.use("/api/assignments", require("./routes/assignmentRoutes"));
app.use("/api/notes", require("./routes/noteRoutes"));

// Admin summary alias
app.get("/api/admin/department-summary", protect, authorizeRoles("admin"), getDepartmentSummary);

// Interactive 20-Test-Case Verification Runner (for live evaluator demonstration)
app.post("/api/test-runner", async (req, res) => {
    try {
        const { executeAll20TestCases } = require("./utils/testRunner");
        const report = await executeAll20TestCases(app, seedInitialData);
        res.json({
            success: true,
            message: `Executed ${report.total} formal test cases (${report.passed}/${report.total} Passed)`,
            data: report
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Serve built frontend static assets if available (unified production mode)
const frontendDist = path.join(__dirname, "../../mentorship-frontend/dist");
if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get(/^(?!\/api).*/, (req, res) => {
        res.sendFile(path.join(frontendDist, "index.html"));
    });
}

// 404 handler for API routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found"
    });
});

// Global error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5001;

if (require.main === module) {
    ensureDB().then(() => {
        app.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
        });
    });
}

module.exports = app;
