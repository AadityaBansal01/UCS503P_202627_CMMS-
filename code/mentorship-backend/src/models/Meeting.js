const mongoose = require("mongoose");

const meetingSchema = new mongoose.Schema(
  {
    mentor: { type: mongoose.Schema.Types.ObjectId, ref: "Mentor", required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    slotId: { type: mongoose.Schema.Types.ObjectId, default: null },
    date: { type: Date, required: true },
    durationMinutes: { type: Number, default: 30 },
    mode: { type: String, enum: ["IN_PERSON", "ONLINE"], default: "IN_PERSON" },
    venue: { type: String, trim: true, default: "Faculty Cabin" },
    agenda: { type: String, trim: true },
    status: {
      type: String,
      enum: ["scheduled", "completed", "cancelled"],
      default: "scheduled"
    },
    notes: { type: String, trim: true, default: "" },
    actionItems: [{ type: String, trim: true }]
  },
  { timestamps: true }
);

// Prevent double-booking of the exact same mentor and timestamp for active meetings
meetingSchema.index(
  { mentor: 1, date: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ["scheduled", "completed"] } }
  }
);

module.exports = mongoose.model("Meeting", meetingSchema);
