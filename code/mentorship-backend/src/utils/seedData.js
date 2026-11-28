const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Student = require("../models/Student");
const Mentor = require("../models/Mentor");
const Assignment = require("../models/Assignment");
const Meeting = require("../models/Meeting");
const Note = require("../models/Note");
const Feedback = require("../models/Feedback");

const seedInitialData = async (force = false) => {
    try {
        if (!force) {
            const existingCount = await User.countDocuments();
            if (existingCount > 0) {
                return { seeded: false, message: "Database already contains records" };
            }
        } else {
            await Promise.all([
                User.deleteMany({}),
                Student.deleteMany({}),
                Mentor.deleteMany({}),
                Assignment.deleteMany({}),
                Meeting.deleteMany({}),
                Note.deleteMany({}),
                Feedback.deleteMany({})
            ]);
        }

        const hashedPassword = await bcrypt.hash("password123", 10);

        // 1. Create Department Admin
        const adminUser = await User.create({
            name: "Dr. Rajesh Kumar (HOD CSE)",
            email: "admin@thapar.edu",
            password: hashedPassword,
            role: "admin",
            department: "Computer Science and Engineering"
        });

        // 2. Create 4 Faculty Mentors
        const facultyConfigs = [
            {
                name: "Prof. Jeelani Asif",
                email: "jasif@thapar.edu",
                department: "Computer Science and Engineering",
                designation: "Associate Professor",
                officeLocation: "CSED Block, Cabin C-304",
                maxCapacity: 10,
                expertise: ["Software Engineering", "Distributed Systems", "Cloud Architecture"],
                availability: "Mon, Wed, Fri · 10:00 AM – 1:00 PM (Cabin C-304)",
                slots: [
                    { date: "2026-12-01", startTime: "10:00", endTime: "10:30", venue: "Cabin C-304", status: "AVAILABLE" },
                    { date: "2026-12-01", startTime: "11:00", endTime: "11:30", venue: "Cabin C-304", status: "AVAILABLE" },
                    { date: "2026-12-02", startTime: "14:00", endTime: "14:30", venue: "Cabin C-304", status: "AVAILABLE" }
                ]
            },
            {
                name: "Dr. Ananya Sharma",
                email: "asharma@thapar.edu",
                department: "Computer Science and Engineering",
                designation: "Assistant Professor",
                officeLocation: "CSED Block, Cabin C-210",
                maxCapacity: 10,
                expertise: ["Artificial Intelligence", "Machine Learning", "Computer Vision"],
                availability: "Tue, Thu · 2:00 PM – 5:00 PM (Cabin C-210)",
                slots: [
                    { date: "2026-12-01", startTime: "14:00", endTime: "14:30", venue: "Cabin C-210", status: "AVAILABLE" },
                    { date: "2026-12-03", startTime: "15:00", endTime: "15:30", venue: "Cabin C-210", status: "AVAILABLE" }
                ]
            },
            {
                name: "Dr. Vikramaditya Singh",
                email: "vsingh@thapar.edu",
                department: "Computer Science and Engineering",
                designation: "Professor",
                officeLocation: "CSED Block, Cabin C-402",
                maxCapacity: 10,
                expertise: ["Cybersecurity", "Network Protocols", "Cryptography"],
                availability: "Mon, Thu · 11:00 AM – 2:00 PM (Cabin C-402)",
                slots: [
                    { date: "2026-12-02", startTime: "11:00", endTime: "11:30", venue: "Cabin C-402", status: "AVAILABLE" }
                ]
            },
            {
                name: "Dr. Meera Krishnan",
                email: "mkrishnan@thapar.edu",
                department: "Electronics and Communication Engineering",
                designation: "Associate Professor",
                officeLocation: "ECED Block, Cabin E-108",
                maxCapacity: 8,
                expertise: ["VLSI Design", "Embedded Systems", "IoT"],
                availability: "Wed, Fri · 9:30 AM – 12:30 PM (Cabin E-108)",
                slots: [
                    { date: "2026-12-04", startTime: "10:00", endTime: "10:30", venue: "Cabin E-108", status: "AVAILABLE" }
                ]
            }
        ];

        const createdMentors = [];
        for (const fc of facultyConfigs) {
            const fUser = await User.create({
                name: fc.name,
                email: fc.email,
                password: hashedPassword,
                role: "faculty",
                department: fc.department
            });
            const mDoc = await Mentor.create({
                user: fUser._id,
                department: fc.department,
                designation: fc.designation,
                officeLocation: fc.officeLocation,
                maxCapacity: fc.maxCapacity,
                expertise: fc.expertise,
                availability: fc.availability,
                slots: fc.slots
            });
            createdMentors.push({ user: fUser, mentor: mDoc });
        }

        // 3. Create 6 Students (including team members Aaditya, Jessica, Harshveer)
        const studentConfigs = [
            {
                name: "Aaditya Bansal",
                email: "abansal_be24@thapar.edu",
                rollNumber: "1024030768",
                department: "Computer Science and Engineering",
                semester: 5,
                focusArea: "Software Engineering & Cloud Architecture",
                mentorIndex: 0
            },
            {
                name: "Jessica",
                email: "jessica_be24@thapar.edu",
                rollNumber: "1024030761",
                department: "Computer Science and Engineering",
                semester: 5,
                focusArea: "Frontend Engineering & UI/UX Systems",
                mentorIndex: 0
            },
            {
                name: "Harshveer Singh",
                email: "hsingh_be24@thapar.edu",
                rollNumber: "1024030776",
                department: "Computer Science and Engineering",
                semester: 5,
                focusArea: "Database Systems & Concurrency Control",
                mentorIndex: 1
            },
            {
                name: "Rohan Verma",
                email: "rverma_be24@thapar.edu",
                rollNumber: "1024030782",
                department: "Computer Science and Engineering",
                semester: 5,
                focusArea: "Machine Learning & Computer Vision",
                mentorIndex: 1
            },
            {
                name: "Simran Kaur",
                email: "skaur_be24@thapar.edu",
                rollNumber: "1024030790",
                department: "Computer Science and Engineering",
                semester: 3,
                focusArea: "Cybersecurity & Cryptography",
                mentorIndex: null // Unassigned initially (has a pending request)
            },
            {
                name: "Arjun Mehta",
                email: "amehta_be24@thapar.edu",
                rollNumber: "1024040112",
                department: "Electronics and Communication Engineering",
                semester: 5,
                focusArea: "Embedded Systems & IoT",
                mentorIndex: 3
            }
        ];

        const createdStudents = [];
        for (const sc of studentConfigs) {
            const sUser = await User.create({
                name: sc.name,
                email: sc.email,
                password: hashedPassword,
                role: "student",
                department: sc.department
            });

            const assignedMentorObj = sc.mentorIndex !== null ? createdMentors[sc.mentorIndex] : null;

            const sDoc = await Student.create({
                user: sUser._id,
                rollNumber: sc.rollNumber,
                department: sc.department,
                semester: sc.semester,
                focusArea: sc.focusArea,
                mentor: assignedMentorObj ? assignedMentorObj.mentor._id : null
            });

            if (assignedMentorObj) {
                await Assignment.create({
                    studentId: sUser._id,
                    facultyId: assignedMentorObj.user._id,
                    department: sc.department,
                    status: "active",
                    reassignedFlag: false
                });
            } else {
                // Create a pending request for Simran Kaur
                await Assignment.create({
                    studentId: sUser._id,
                    facultyId: createdMentors[2].user._id,
                    department: sc.department,
                    status: "pending",
                    reassignedFlag: false
                });
            }

            createdStudents.push({ user: sUser, student: sDoc });
        }

        // Sync mentor counts
        for (const cm of createdMentors) {
            const count = await Student.countDocuments({ mentor: cm.mentor._id });
            cm.mentor.currentMenteeCount = count;
            await cm.mentor.save();
        }

        // 4. Create sample meetings, immutable notes, and feedback
        const completedMeeting = await Meeting.create({
            mentor: createdMentors[0].mentor._id,
            student: createdStudents[0].student._id,
            date: new Date("2026-11-20T10:00:00.000Z"),
            durationMinutes: 30,
            mode: "IN_PERSON",
            venue: "CSED Block, Cabin C-304",
            agenda: "Review UCS503P Capstone Software Architecture & Concurrency Locking Design",
            status: "completed",
            notes: "Reviewed decoupled 3-tier MERN architecture, DFD Level 2 diagrams, and atomic slot reservation logic. Approved for production deployment.",
            actionItems: [
                "Complete 20 formal verification test cases",
                "Run 50-thread concurrency stress test on slot booking",
                "Finalize production deployment"
            ]
        });

        await Note.create({
            meetingId: completedMeeting._id,
            mentorId: createdMentors[0].user._id,
            content: "Reviewed decoupled 3-tier MERN architecture, DFD Level 2 diagrams, and atomic slot reservation logic. Approved for production deployment.",
            actionItems: [
                "Complete 20 formal verification test cases",
                "Run 50-thread concurrency stress test on slot booking",
                "Finalize production deployment"
            ],
            isImmutable: true
        });

        await Feedback.create({
            meeting: completedMeeting._id,
            student: createdStudents[0].student._id,
            rating: 5,
            comment: "Extremely constructive mentorship session. Clear architectural guidance on atomic concurrency control."
        });

        await Meeting.create({
            mentor: createdMentors[0].mentor._id,
            student: createdStudents[1].student._id,
            date: new Date("2026-12-02T11:00:00.000Z"),
            durationMinutes: 30,
            mode: "IN_PERSON",
            venue: "CSED Block, Cabin C-304",
            agenda: "Frontend Accessibility (WCAG 2.1 AA) & Dashboard Telemetry Review",
            status: "scheduled",
            notes: ""
        });

        await Meeting.create({
            mentor: createdMentors[1].mentor._id,
            student: createdStudents[2].student._id,
            date: new Date("2026-12-03T15:00:00.000Z"),
            durationMinutes: 30,
            mode: "IN_PERSON",
            venue: "CSED Block, Cabin C-210",
            agenda: "Database Indexing Strategy & Semester 6 Elective Selection",
            status: "scheduled",
            notes: ""
        });

        console.log("Database seeded with initial TIET CMMS dataset");
        return {
            seeded: true,
            message: "Database seeded successfully with TIET CMMS demo accounts",
            accounts: {
                admin: { email: "admin@thapar.edu", password: "password123" },
                faculty: { email: "jasif@thapar.edu", password: "password123" },
                student: { email: "abansal_be24@thapar.edu", password: "password123" }
            }
        };
    } catch (error) {
        console.error("Seed error:", error.message);
        throw error;
    }
};

module.exports = { seedInitialData };
