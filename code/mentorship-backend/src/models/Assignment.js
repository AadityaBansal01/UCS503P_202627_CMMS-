const mongoose = require("mongoose");

const assignmentSchema = new mongoose.Schema(
    {
        studentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        facultyId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: false
        },
        department: {
            type: String,
            trim: true
        },
        status: {
            type: String,
            enum: ["pending", "active", "reassigned", "completed", "inactive"],
            default: "active"
        },
        dateAssigned: {
            type: Date,
            default: Date.now
        },
        reassignedFlag: {
            type: Boolean,
            default: false
        },
        reassignReason: {
            type: String,
            trim: true,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Assignment", assignmentSchema);
