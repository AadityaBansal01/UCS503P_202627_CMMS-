const mongoose = require("mongoose");

const noteSchema = new mongoose.Schema(
    {
        meetingId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Meeting",
            required: true
        },
        mentorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        },
        content: {
            type: String,
            required: true,
            trim: true
        },
        actionItems: [{
            type: String,
            trim: true
        }],
        isImmutable: {
            type: Boolean,
            default: true,
            immutable: true
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Note", noteSchema);
