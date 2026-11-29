const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const Student = require("../models/Student");
const Mentor = require("../models/Mentor");
const Assignment = require("../models/Assignment");
const Meeting = require("../models/Meeting");
const Note = require("../models/Note");
const Feedback = require("../models/Feedback");

// Install Serverless In-Memory Persistence Adapter when MongoDB URI is unreachable (e.g., Vercel cloud without MONGO_URI)
let memoryStoreInstalled = false;

const clone = (val) => (val === undefined ? undefined : JSON.parse(JSON.stringify(val)));
const idStr = (val) => {
    if (!val) return "";
    if (typeof val === "string") return val;
    if (val._id) return String(val._id);
    if (val.id) return String(val.id);
    return String(val);
};

const matchFilter = (doc, filter = {}) => {
    if (!filter || Object.keys(filter).length === 0) return true;
    for (const [key, cond] of Object.entries(filter)) {
        if (key === "$or" && Array.isArray(cond)) {
            if (!cond.some((sub) => matchFilter(doc, sub))) return false;
            continue;
        }
        const val = doc[key];
        if (cond && typeof cond === "object" && !(cond instanceof Date) && !mongoose.Types.ObjectId.isValid(cond)) {
            if ("$ne" in cond) {
                if (idStr(val) === idStr(cond.$ne)) return false;
            }
            if ("$in" in cond && Array.isArray(cond.$in)) {
                const targetIds = cond.$in.map(idStr);
                if (!targetIds.includes(idStr(val))) return false;
            }
            if ("$exists" in cond) {
                const exists = val !== undefined;
                if (Boolean(cond.$exists) !== exists) return false;
            }
        } else if (cond instanceof Date || (val && key === "date")) {
            if (new Date(val).getTime() !== new Date(cond).getTime()) return false;
        } else if (cond === null) {
            if (val !== null && val !== undefined) return false;
        } else {
            if (idStr(val) !== idStr(cond)) return false;
        }
    }
    return true;
};

const installServerlessMemoryAdapter = () => {
    if (memoryStoreInstalled) return;
    memoryStoreInstalled = true;

    const collections = {
        User: [],
        Student: [],
        Mentor: [],
        Assignment: [],
        Meeting: [],
        Note: [],
        Feedback: []
    };

    const models = { User, Student, Mentor, Assignment, Meeting, Note, Feedback };

    const resolveRefModel = (modelName, path) => {
        if (path === "user" || path === "studentId" || path === "facultyId" || path === "mentorId") return "User";
        if (path === "mentor") return "Mentor";
        if (path === "student") return "Student";
        if (path === "meeting" || path === "meetingId") return "Meeting";
        return null;
    };

    const populateDoc = (modelName, rawDoc, popSpecs) => {
        if (!rawDoc) return null;
        const doc = clone(rawDoc);
        for (const spec of popSpecs) {
            const path = typeof spec === "string" ? spec : spec.path;
            const nested = typeof spec === "object" ? spec.populate : null;
            const refModel = resolveRefModel(modelName, path);
            if (refModel && doc[path]) {
                const targetId = idStr(doc[path]);
                const found = collections[refModel].find((item) => idStr(item._id) === targetId);
                if (found) {
                    const copy = clone(found);
                    delete copy.password;
                    doc[path] = nested ? populateDoc(refModel, copy, [nested]) : copy;
                }
            }
        }
        return wrapDoc(modelName, doc);
    };

    const wrapDoc = (modelName, obj) => {
        if (!obj) return null;
        if (!obj._id) obj._id = new mongoose.Types.ObjectId().toString();
        const pops = [];
        Object.defineProperty(obj, "save", {
            enumerable: false,
            writable: true,
            value: async function () {
                this.updatedAt = new Date().toISOString();
                const list = collections[modelName];
                const idx = list.findIndex((x) => idStr(x._id) === idStr(this._id));
                const plain = clone(this);
                // keep unpopulated foreign keys if object was populated
                for (const fk of ["user", "mentor", "student", "studentId", "facultyId", "meeting", "meetingId"]) {
                    if (plain[fk] && typeof plain[fk] === "object" && plain[fk]._id) {
                        plain[fk] = plain[fk]._id;
                    }
                }
                if (idx >= 0) list[idx] = plain;
                else list.push(plain);
                return this;
            }
        });
        Object.defineProperty(obj, "populate", {
            enumerable: false,
            writable: true,
            value: async function (path, select) {
                const populated = populateDoc(modelName, this, [{ path, select }]);
                Object.assign(this, populated);
                return this;
            }
        });
        return obj;
    };

    const makeQuery = (modelName, isSingle, filter) => {
        const popSpecs = [];
        let sortSpec = null;

        const exec = async () => {
            let list = collections[modelName].filter((d) => matchFilter(d, filter));
            if (sortSpec) {
                const [[field, dir]] = Object.entries(sortSpec);
                list = [...list].sort((a, b) => {
                    const av = a[field] ? new Date(a[field]).getTime() || a[field] : 0;
                    const bv = b[field] ? new Date(b[field]).getTime() || b[field] : 0;
                    return dir < 0 ? (bv > av ? 1 : -1) : (av > bv ? 1 : -1);
                });
            }
            if (isSingle) {
                const first = list[0] || null;
                return first ? populateDoc(modelName, first, popSpecs) : null;
            }
            return list.map((item) => populateDoc(modelName, item, popSpecs));
        };

        const queryObj = {
            populate(spec, select) {
                popSpecs.push(typeof spec === "string" ? { path: spec, select } : spec);
                return queryObj;
            },
            select() {
                return queryObj;
            },
            sort(s) {
                sortSpec = s;
                return queryObj;
            },
            then(resolve, reject) {
                return exec().then(resolve, reject);
            },
            catch(reject) {
                return exec().catch(reject);
            }
        };
        return queryObj;
    };

    for (const [name, Model] of Object.entries(models)) {
        Model.deleteMany = async () => {
            collections[name] = [];
            return { deletedCount: 0 };
        };
        Model.deleteOne = async (filter = {}) => {
            const before = collections[name].length;
            collections[name] = collections[name].filter((d) => !matchFilter(d, filter));
            return { deletedCount: before - collections[name].length };
        };
        Model.countDocuments = async (filter = {}) => {
            return collections[name].filter((d) => matchFilter(d, filter)).length;
        };
        Model.find = (filter = {}) => makeQuery(name, false, filter);
        Model.findOne = (filter = {}) => makeQuery(name, true, filter);
        Model.findById = (id) => makeQuery(name, true, { _id: idStr(id) });
        Model.create = async (data) => {
            const now = new Date().toISOString();
            const doc = {
                _id: new mongoose.Types.ObjectId().toString(),
                ...clone(data),
                createdAt: now,
                updatedAt: now
            };
            if (name === "Mentor" && Array.isArray(doc.slots)) {
                doc.slots = doc.slots.map((s) => ({
                    _id: s._id || new mongoose.Types.ObjectId().toString(),
                    status: "AVAILABLE",
                    ...s
                }));
            }
            collections[name].push(doc);
            return wrapDoc(name, clone(doc));
        };
        Model.findByIdAndUpdate = (id, update = {}) => {
            const list = collections[name];
            const idx = list.findIndex((d) => idStr(d._id) === idStr(id));
            if (idx >= 0) {
                const patch = update.$set || update;
                list[idx] = { ...list[idx], ...clone(patch), updatedAt: new Date().toISOString() };
            }
            return makeQuery(name, true, { _id: idStr(id) });
        };
        Model.findOneAndUpdate = async (filter, update = {}) => {
            const list = collections[name];
            if (name === "Mentor" && filter["slots._id"]) {
                const mentor = list.find((d) => idStr(d._id) === idStr(filter._id));
                if (!mentor || !Array.isArray(mentor.slots)) return null;
                const slot = mentor.slots.find(
                    (s) => idStr(s._id) === idStr(filter["slots._id"]) && s.status === filter["slots.status"]
                );
                if (!slot) return null;
                if (update.$set && update.$set["slots.$.status"]) {
                    slot.status = update.$set["slots.$.status"];
                }
                return wrapDoc(name, clone(mentor));
            }
            const doc = list.find((d) => matchFilter(d, filter));
            if (!doc) return null;
            Object.assign(doc, clone(update.$set || update));
            return wrapDoc(name, clone(doc));
        };
        Model.updateMany = async (filter, update = {}) => {
            const list = collections[name].filter((d) => matchFilter(d, filter));
            const patch = update.$set || update;
            for (const doc of list) {
                Object.assign(doc, clone(patch));
            }
            return { modifiedCount: list.length };
        };
    }
};

// Fixed IDs so every serverless instance / re-seed produces identical records.
// This keeps login tokens valid across instances and restarts.
const SEED_IDS = {
    admin: "650000000000000000000001",
    facultyUser: "650000000000000000000002",
    mentor: "650000000000000000000003",
    slot1: "650000000000000000000004",
    slot2: "650000000000000000000005",
    slot3: "650000000000000000000006",
    studentUsers: ["650000000000000000000011", "650000000000000000000012", "650000000000000000000013"],
    students: ["650000000000000000000021", "650000000000000000000022", "650000000000000000000023"],
    assignments: ["650000000000000000000031", "650000000000000000000032", "650000000000000000000033"],
    meetings: ["650000000000000000000041", "650000000000000000000042", "650000000000000000000043"],
    note: "650000000000000000000051",
    feedback: "650000000000000000000061"
};

const seedInitialData = async (force = false) => {
    try {
        if (mongoose.connection.readyState !== 1) {
            installServerlessMemoryAdapter();
        }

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

        // 1. Department Admin
        await User.create({
            _id: SEED_IDS.admin,
            name: "Department Admin",
            email: "admin@thapar.edu",
            password: hashedPassword,
            role: "admin",
            department: "Computer Science and Engineering"
        });

        // 2. Faculty Mentor: ONLY Jeelani Asif
        const facultyUser = await User.create({
            _id: SEED_IDS.facultyUser,
            name: "Jeelani Asif",
            email: "jasif@thapar.edu",
            password: hashedPassword,
            role: "faculty",
            department: "Computer Science and Engineering"
        });

        const mentorDoc = await Mentor.create({
            _id: SEED_IDS.mentor,
            user: facultyUser._id,
            department: "Computer Science and Engineering",
            designation: "Faculty Evaluator / Supervisor",
            officeLocation: "CSED Block",
            maxCapacity: 15,
            currentMenteeCount: 3,
            expertise: ["Software Engineering"],
            availability: "Mon–Fri · 10:00 AM – 1:00 PM",
            slots: [
                { _id: SEED_IDS.slot1, date: "2026-12-01", startTime: "10:00", endTime: "10:30", venue: "CSED Block", status: "AVAILABLE" },
                { _id: SEED_IDS.slot2, date: "2026-12-01", startTime: "11:00", endTime: "11:30", venue: "CSED Block", status: "AVAILABLE" },
                { _id: SEED_IDS.slot3, date: "2026-12-02", startTime: "14:00", endTime: "14:30", venue: "CSED Block", status: "AVAILABLE" }
            ]
        });

        // 3. Real Project Team Students ONLY (Aaditya Bansal, Jessica, Harshveer Singh)
        const studentConfigs = [
            {
                name: "Aaditya Bansal",
                email: "abansal_be24@thapar.edu",
                rollNumber: "1024030768",
                department: "Computer Science and Engineering",
                semester: 5,
                focusArea: "Backend & System Integration"
            },
            {
                name: "Jessica",
                email: "jessica_be24@thapar.edu",
                rollNumber: "1024030761",
                department: "Computer Science and Engineering",
                semester: 5,
                focusArea: "Frontend UI/UX"
            },
            {
                name: "Harshveer Singh",
                email: "hsingh_be24@thapar.edu",
                rollNumber: "1024030776",
                department: "Computer Science and Engineering",
                semester: 5,
                focusArea: "Database & Conflict Logic"
            }
        ];

        const createdStudents = [];
        for (const [i, sc] of studentConfigs.entries()) {
            const sUser = await User.create({
                _id: SEED_IDS.studentUsers[i],
                name: sc.name,
                email: sc.email,
                password: hashedPassword,
                role: "student",
                department: sc.department
            });

            const sDoc = await Student.create({
                _id: SEED_IDS.students[i],
                user: sUser._id,
                rollNumber: sc.rollNumber,
                department: sc.department,
                semester: sc.semester,
                focusArea: sc.focusArea,
                mentor: mentorDoc._id
            });

            await Assignment.create({
                _id: SEED_IDS.assignments[i],
                studentId: sUser._id,
                facultyId: facultyUser._id,
                department: sc.department,
                status: "active",
                reassignedFlag: false
            });

            createdStudents.push({ user: sUser, student: sDoc });
        }

        mentorDoc.currentMenteeCount = createdStudents.length;
        await mentorDoc.save();

        // 4. Sample Meetings for the team with Jeelani Asif
        const completedMeeting = await Meeting.create({
            _id: SEED_IDS.meetings[0],
            mentor: mentorDoc._id,
            student: createdStudents[0].student._id,
            date: new Date("2026-11-20T10:00:00.000Z"),
            durationMinutes: 30,
            mode: "IN_PERSON",
            venue: "CSED Block",
            agenda: "UCS503P Capstone Architecture & Progress Review",
            status: "completed",
            notes: "Reviewed MERN stack architecture, DFD diagrams, and concurrency lock implementation.",
            actionItems: [
                "Complete verification test cases",
                "Finalize deployment"
            ]
        });

        await Note.create({
            _id: SEED_IDS.note,
            meetingId: completedMeeting._id,
            mentorId: facultyUser._id,
            content: "Reviewed MERN stack architecture, DFD diagrams, and concurrency lock implementation.",
            actionItems: [
                "Complete verification test cases",
                "Finalize deployment"
            ],
            isImmutable: true
        });

        await Feedback.create({
            _id: SEED_IDS.feedback,
            meeting: completedMeeting._id,
            student: createdStudents[0].student._id,
            rating: 5,
            comment: "Clear guidance on project milestones."
        });

        await Meeting.create({
            _id: SEED_IDS.meetings[1],
            mentor: mentorDoc._id,
            student: createdStudents[1].student._id,
            date: new Date("2026-12-02T11:00:00.000Z"),
            durationMinutes: 30,
            mode: "IN_PERSON",
            venue: "CSED Block",
            agenda: "Frontend Dashboard Review",
            status: "scheduled",
            notes: ""
        });

        await Meeting.create({
            _id: SEED_IDS.meetings[2],
            mentor: mentorDoc._id,
            student: createdStudents[2].student._id,
            date: new Date("2026-12-03T15:00:00.000Z"),
            durationMinutes: 30,
            mode: "IN_PERSON",
            venue: "CSED Block",
            agenda: "Database Schema & Conflict Logic Review",
            status: "scheduled",
            notes: ""
        });

        return {
            seeded: true,
            message: "Database seeded with Jeelani Asif as mentor and team members (Aaditya, Jessica, Harshveer)",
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
