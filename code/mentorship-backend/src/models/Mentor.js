const mongoose = require("mongoose");

const slotSchema = new mongoose.Schema(
  {
    date: { type: String, trim: true },
    startTime: { type: String, trim: true },
    endTime: { type: String, trim: true },
    venue: { type: String, trim: true, default: "Faculty Cabin" },
    status: { type: String, enum: ["AVAILABLE", "BOOKED"], default: "AVAILABLE" }
  },
  { _id: true }
);

const mentorSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    department: { type: String, trim: true },
    designation: { type: String, trim: true, default: "Associate Professor" },
    officeLocation: { type: String, trim: true, default: "CSED Block" },
    maxCapacity: { type: Number, default: 15, min: 1 },
    currentMenteeCount: { type: Number, default: 0, min: 0 },
    expertise: [{ type: String, trim: true }],
    availability: { type: String, trim: true, default: "Mon–Fri, 10:00 AM – 4:00 PM" },
    slots: [slotSchema]
  },
  { timestamps: true }
);

module.exports = mongoose.model("Mentor", mentorSchema);
