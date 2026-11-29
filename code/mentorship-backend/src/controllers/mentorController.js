const Mentor = require("../models/Mentor");
const Student = require("../models/Student");

// CREATE MENTOR
const createMentor = async (req, res) => {
    try {
        const {
            user,
            department,
            designation,
            officeLocation,
            maxCapacity,
            expertise,
            availability,
            slots
        } = req.body;

        const parsedExpertise = Array.isArray(expertise)
            ? expertise
            : typeof expertise === "string" && expertise.trim()
            ? expertise.split(",").map((s) => s.trim()).filter(Boolean)
            : [];

        const existing = await Mentor.findOne({ user });
        if (existing) {
            if (department) existing.department = department;
            if (designation) existing.designation = designation;
            if (officeLocation) existing.officeLocation = officeLocation;
            if (maxCapacity) existing.maxCapacity = Number(maxCapacity);
            if (parsedExpertise.length > 0) existing.expertise = parsedExpertise;
            if (availability !== undefined) existing.availability = availability;
            if (Array.isArray(slots)) existing.slots = slots;
            await existing.save();

            const populatedExisting = await Mentor.findById(existing._id).populate("user", "-password");
            return res.status(200).json({
                success: true,
                message: "Mentor profile updated successfully",
                data: populatedExisting
            });
        }

        const mentor = await Mentor.create({
            user,
            department,
            designation: designation || "Associate Professor",
            officeLocation: officeLocation || "CSED Block",
            maxCapacity: maxCapacity ? Number(maxCapacity) : 15,
            expertise: parsedExpertise,
            availability: availability || "Mon–Fri, 10:00 AM – 4:00 PM",
            slots: Array.isArray(slots) ? slots : []
        });

        const populated = await Mentor.findById(mentor._id).populate("user", "-password");

        res.status(201).json({
            success: true,
            message: "Mentor created successfully",
            data: populated
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET CURRENT AUTHENTICATED MENTOR PROFILE
const getMyMentorProfile = async (req, res) => {
    try {
        let mentor = await Mentor.findOne({ user: req.user.id }).populate("user", "-password");
        if (!mentor) {
            // Fall back to the primary faculty mentor if only one mentor exists
            mentor = await Mentor.findOne().populate("user", "-password");
        }

        if (!mentor) {
            return res.status(404).json({
                success: false,
                message: "Mentor profile not found for this faculty account"
            });
        }

        const count = await Student.countDocuments({ mentor: mentor._id });
        if (mentor.currentMenteeCount !== count) {
            mentor.currentMenteeCount = count;
            await mentor.save();
        }

        res.json({
            success: true,
            data: mentor
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET ALL MENTORS
const getMentors = async (req, res) => {
    try {
        const filter = {};
        if (req.query.department) filter.department = req.query.department;

        const mentors = await Mentor.find(filter).populate("user", "-password");

        const enriched = await Promise.all(
            mentors.map(async (m) => {
                const count = await Student.countDocuments({ mentor: m._id });
                if (m.currentMenteeCount !== count) {
                    m.currentMenteeCount = count;
                    await m.save();
                }
                return m;
            })
        );

        res.json({
            success: true,
            count: enriched.length,
            data: enriched
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET MENTOR BY ID
const getMentorById = async (req, res) => {
    try {
        const { id } = req.params;
        const mentor = await Mentor.findOne({
            $or: [{ _id: id }, { user: id }]
        }).populate("user", "-password");

        if (!mentor) {
            return res.status(404).json({
                success: false,
                message: "Mentor not found"
            });
        }

        const count = await Student.countDocuments({ mentor: mentor._id });
        if (mentor.currentMenteeCount !== count) {
            mentor.currentMenteeCount = count;
            await mentor.save();
        }

        res.json({
            success: true,
            data: mentor
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET ALL MENTEES FOR A MENTOR
const getMentees = async (req, res) => {
    try {
        const { id } = req.params;

        const mentor = await Mentor.findOne({
            $or: [{ _id: id }, { user: id }]
        });

        if (!mentor) {
            return res.status(404).json({
                success: false,
                message: "Mentor not found"
            });
        }

        const students = await Student.find({
            mentor: mentor._id
        }).populate("user", "-password");

        res.json({
            success: true,
            count: students.length,
            data: students
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET MENTEES FOR CURRENT AUTHENTICATED FACULTY
const getMyMentees = async (req, res) => {
    try {
        let mentor = await Mentor.findOne({ user: req.user.id });
        if (!mentor) {
            mentor = await Mentor.findOne();
        }
        if (!mentor) {
            return res.status(404).json({
                success: false,
                message: "Mentor profile not found"
            });
        }

        let students = await Student.find({ mentor: mentor._id }).populate("user", "-password");

        // Self-heal if students lost their mentor reference
        if (students.length === 0) {
            const unassigned = await Student.find({
                $or: [{ mentor: null }, { mentor: { $exists: false } }]
            });
            for (const s of unassigned) {
                s.mentor = mentor._id;
                await s.save();
            }
            students = await Student.find({ mentor: mentor._id }).populate("user", "-password");
        }

        res.json({
            success: true,
            count: students.length,
            data: students
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// UPDATE MENTOR AVAILABILITY & PROFILE
const updateAvailability = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            availability,
            expertise,
            officeLocation,
            designation,
            maxCapacity,
            slots
        } = req.body;

        if (!availability && !slots && expertise === undefined && !officeLocation && !maxCapacity) {
            return res.status(400).json({
                success: false,
                message: "Availability or profile update fields are required"
            });
        }

        if (Array.isArray(slots)) {
            for (const slot of slots) {
                if (slot.startTime && slot.endTime && slot.endTime <= slot.startTime) {
                    return res.status(400).json({
                        success: false,
                        message: `Slot end time (${slot.endTime}) must be after start time (${slot.startTime})`
                    });
                }
            }
        }

        const mentor = await Mentor.findOne({
            $or: [{ _id: id }, { user: id }]
        });

        if (!mentor) {
            return res.status(404).json({
                success: false,
                message: "Mentor not found"
            });
        }

        if (availability !== undefined) mentor.availability = availability;
        if (officeLocation !== undefined) mentor.officeLocation = officeLocation;
        if (designation !== undefined) mentor.designation = designation;
        if (maxCapacity !== undefined) mentor.maxCapacity = Number(maxCapacity);
        if (expertise !== undefined) {
            mentor.expertise = Array.isArray(expertise)
                ? expertise
                : typeof expertise === "string"
                ? expertise.split(",").map((s) => s.trim()).filter(Boolean)
                : mentor.expertise;
        }
        if (Array.isArray(slots)) {
            mentor.slots = slots;
        }

        await mentor.save();
        await mentor.populate("user", "-password");

        res.json({
            success: true,
            message: "Mentor availability updated successfully",
            data: mentor
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET MENTOR AVAILABILITY SLOTS
const getMentorAvailability = async (req, res) => {
    try {
        const { id } = req.params;
        const mentor = await Mentor.findOne({
            $or: [{ _id: id }, { user: id }]
        }).populate("user", "-password");

        if (!mentor) {
            return res.status(404).json({
                success: false,
                message: "Mentor not found"
            });
        }

        res.json({
            success: true,
            data: {
                mentorId: mentor._id,
                availability: mentor.availability,
                officeLocation: mentor.officeLocation,
                slots: mentor.slots || []
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    createMentor,
    getMyMentorProfile,
    getMentors,
    getMentorById,
    getMentees,
    getMyMentees,
    updateAvailability,
    getMentorAvailability
};
