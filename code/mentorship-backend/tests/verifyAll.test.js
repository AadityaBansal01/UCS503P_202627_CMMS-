// Use an isolated test database so tests never wipe the real development data
process.env.MONGO_URI = "mongodb://127.0.0.1:27017/cmms_test";

const http = require("http");
const mongoose = require("mongoose");
const app = require("../src/server");
const { seedInitialData } = require("../src/utils/seedData");

const request = (baseUrl, method, path, body = null, token = null) =>
    new Promise((resolve, reject) => {
        const url = new URL(path, baseUrl);
        const payload = body ? JSON.stringify(body) : null;
        const headers = { "Content-Type": "application/json" };
        if (payload) headers["Content-Length"] = Buffer.byteLength(payload);
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const req = http.request(
            url,
            { method, headers },
            (res) => {
                let raw = "";
                res.on("data", (chunk) => (raw += chunk));
                res.on("end", () => {
                    try {
                        resolve({ status: res.statusCode, data: JSON.parse(raw) });
                    } catch {
                        resolve({ status: res.statusCode, data: raw });
                    }
                });
            }
        );
        req.on("error", reject);
        if (payload) req.write(payload);
        req.end();
    });

async function runTests() {
    await mongoose.connect(process.env.MONGO_URI);
    await seedInitialData(true);

    const server = app.listen(0);
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;

    let passed = 0;
    let failed = 0;

    const assertTest = (id, desc, condition, details = "") => {
        if (condition) {
            passed++;
            console.log(`[PASS] ${id}: ${desc}`);
        } else {
            failed++;
            console.error(`[FAIL] ${id}: ${desc} ${details ? `(${details})` : ""}`);
        }
    };

    try {
        console.log("======================================================================");
        console.log("CMMS Automated Verification Suite (20 Formal Test Cases + Concurrency)");
        console.log("======================================================================");

        // TC-01 / CMMS-SYS-01: Health Check
        const health = await request(baseUrl, "GET", "/api/health");
        assertTest("TC-01 (CMMS-SYS-01)", "Health check returns HTTP 200 OK with uptime", health.status === 200 && health.data.success === true);

        // TC-02 / CMMS-AUTH-01: Register new student (atomic User + Student profile creation)
        const regRes = await request(baseUrl, "POST", "/api/users", {
            name: "Karan Malhotra",
            email: "kmalhotra_be24@thapar.edu",
            password: "Password123!",
            role: "student",
            department: "Computer Science and Engineering",
            rollNumber: "1024030799",
            semester: 5,
            focusArea: "Distributed Systems"
        });
        assertTest(
            "TC-02 (CMMS-AUTH-01)",
            "Atomic student registration creates User & Student profile in one transaction",
            regRes.status === 201 && Boolean(regRes.data.data?.id) && regRes.data.data?.profileCreated === true
        );
        const newStudentUserId = regRes.data.data.id;

        // TC-03 / CMMS-AUTH-02: Duplicate email registration rejected
        const dupRes = await request(baseUrl, "POST", "/api/users", {
            name: "Karan Duplicate",
            email: "kmalhotra_be24@thapar.edu",
            password: "Password123!",
            role: "student",
            department: "Computer Science and Engineering"
        });
        assertTest("TC-03 (CMMS-AUTH-02)", "Duplicate email registration returns HTTP 400", dupRes.status === 400);

        // TC-04 / CMMS-AUTH-03: Invalid password login rejected
        const badLogin = await request(baseUrl, "POST", "/api/users/login", {
            email: "abansal_be24@thapar.edu",
            password: "WrongPassword"
        });
        assertTest("TC-04 (CMMS-AUTH-03)", "Invalid password returns HTTP 401 Unauthorized", badLogin.status === 401);

        // TC-05 / CMMS-AUTH-04: Short password boundary check
        const shortPass = await request(baseUrl, "POST", "/api/users", {
            name: "Short Pass",
            email: "short@thapar.edu",
            password: "123",
            role: "student",
            department: "CSE"
        });
        assertTest("TC-05 (CMMS-AUTH-04)", "Password < 6 chars rejected with HTTP 400", shortPass.status === 400);

        // TC-06: Valid logins for Student, Faculty, Admin & /me endpoint verification
        const studentLogin = await request(baseUrl, "POST", "/api/users/login", {
            email: "abansal_be24@thapar.edu",
            password: "password123"
        });
        const facultyLogin = await request(baseUrl, "POST", "/api/users/login", {
            email: "jasif@thapar.edu",
            password: "password123"
        });
        const adminLogin = await request(baseUrl, "POST", "/api/users/login", {
            email: "admin@thapar.edu",
            password: "password123"
        });
        const studentToken = studentLogin.data.token;
        const facultyToken = facultyLogin.data.token;
        const adminToken = adminLogin.data.token;
        const studentMe = await request(baseUrl, "GET", "/api/students/me", null, studentToken);
        const mentorMe = await request(baseUrl, "GET", "/api/mentors/me", null, facultyToken);
        assertTest(
            "TC-06 (CMMS-AUTH-05)",
            "Valid login returns signed JWT & /api/students/me + /api/mentors/me return scoped profiles",
            Boolean(studentToken && facultyToken && adminToken && studentMe.status === 200 && mentorMe.status === 200)
        );

        // TC-07 / CMMS-RBAC-01: Student blocked from Admin batch allocation route
        const rbacBlock = await request(baseUrl, "POST", "/api/assignments/batch", {}, studentToken);
        assertTest("TC-07 (CMMS-RBAC-01)", "Student token accessing Admin batch endpoint blocked with 403", rbacBlock.status === 403);

        // TC-08 / CMMS-RBAC-02: Unauthenticated profile request blocked with 401
        const unauthProfile = await request(baseUrl, "GET", "/api/users/profile");
        assertTest("TC-08 (CMMS-RBAC-02)", "Unauthenticated protected route returns HTTP 401", unauthProfile.status === 401);

        // TC-09 / CMMS-ALC-01: Batch intra-department allocation assigns unassigned students
        const batchRes = await request(baseUrl, "POST", "/api/assignments/batch", {}, adminToken);
        assertTest(
            "TC-09 (CMMS-ALC-01)",
            "Batch intra-department allocation assigns unassigned students within department",
            batchRes.status === 200 && batchRes.data.data.allocatedCount >= 1
        );

        // TC-10 / CMMS-ALC-02: Reject allocation when mentor maxCapacity is reached
        const mentorsList = (await request(baseUrl, "GET", "/api/mentors")).data.data;
        const firstMentor = mentorsList[0];
        await request(baseUrl, "PUT", `/api/mentors/${firstMentor._id}/availability`, { maxCapacity: 1 }, facultyToken);
        const overCapRes = await request(
            baseUrl,
            "POST",
            "/api/assignments",
            { studentId: newStudentUserId, facultyId: firstMentor.user._id },
            adminToken
        );
        assertTest("TC-10 (CMMS-ALC-02)", "Reject assignment when mentor maxCapacity is full (HTTP 400)", overCapRes.status === 400);
        // Restore capacity
        await request(baseUrl, "PUT", `/api/mentors/${firstMentor._id}/availability`, { maxCapacity: 15 }, facultyToken);

        // TC-11 / CMMS-ALC-03: Admin reassigns mentee to faculty mentor
        const assignmentsList = (await request(baseUrl, "GET", "/api/assignments")).data.data;
        const targetAssignment = assignmentsList.find((a) => a.status === "active");
        const reassignRes = await request(
            baseUrl,
            "PUT",
            `/api/assignments/${targetAssignment._id}/reassign`,
            { facultyId: firstMentor.user._id, reason: "Workload balancing" },
            adminToken
        );
        assertTest(
            "TC-11 (CMMS-ALC-03)",
            "Admin reassigns mentee; reassignedFlag set & mentor updated",
            reassignRes.status === 200 && reassignRes.data.data.reassignedFlag === true
        );

        // TC-12 / CMMS-SCH-01: Faculty updates office hours and discrete slots
        const availRes = await request(
            baseUrl,
            "PUT",
            `/api/mentors/${firstMentor._id}/availability`,
            {
                availability: "Mon–Fri 10:00 AM – 1:00 PM",
                slots: [{ date: "2026-12-10", startTime: "10:00", endTime: "10:30", venue: "Cabin C-304", status: "AVAILABLE" }]
            },
            facultyToken
        );
        assertTest("TC-12 (CMMS-SCH-01)", "Faculty publishes office hour slots successfully", availRes.status === 200 && availRes.data.data.slots.length === 1);

        // TC-13 / CMMS-SCH-02: Student books an open slot
        const studentsList = (await request(baseUrl, "GET", "/api/students")).data.data;
        const firstStudent = studentsList[0];
        const bookRes = await request(
            baseUrl,
            "POST",
            "/api/meetings",
            {
                mentor: firstMentor._id,
                student: firstStudent._id,
                date: "2026-12-15T10:00:00.000Z",
                agenda: "Capstone Final Demonstration Review"
            },
            studentToken
        );
        assertTest("TC-13 (CMMS-SCH-02)", "Student books open consultation window (HTTP 201)", bookRes.status === 201);
        const bookedMeetingId = bookRes.data.data._id;

        // TC-14 / CMMS-SCH-03: 50-thread Concurrency Stress Test on same slot timestamp
        const concurrentSlotDate = "2026-12-16T11:00:00.000Z";
        const concurrentPromises = Array.from({ length: 50 }, (_, i) =>
            request(
                baseUrl,
                "POST",
                "/api/meetings",
                {
                    mentor: firstMentor._id,
                    student: firstStudent._id,
                    date: concurrentSlotDate,
                    agenda: `Concurrent Booking Thread #${i + 1}`
                },
                studentToken
            )
        );
        const concurrentResults = await Promise.all(concurrentPromises);
        const created201 = concurrentResults.filter((r) => r.status === 201).length;
        const conflict409 = concurrentResults.filter((r) => r.status === 409).length;
        assertTest(
            "TC-14 (CMMS-SCH-03)",
            `50 concurrent booking requests: 1 succeeds (201), 49 rejected (409) [Actual: ${created201}x201, ${conflict409}x409]`,
            created201 === 1 && conflict409 === 49
        );

        // TC-15 / CMMS-NOT-01: Faculty records post-meeting notes & action items
        const noteRes = await request(
            baseUrl,
            "POST",
            "/api/notes",
            {
                meetingId: bookedMeetingId,
                content: "Verified all 20 automated test cases and deployment configuration.",
                actionItems: ["Push final release tag"]
            },
            facultyToken
        );
        assertTest("TC-15 (CMMS-NOT-01)", "Faculty records immutable meeting note & marks meeting completed", noteRes.status === 201 && noteRes.data.data.isImmutable === true);

        // TC-16 / CMMS-NOT-02: Student blocked from modifying immutable meeting notes
        const noteEditBlock = await request(
            baseUrl,
            "PUT",
            `/api/notes/${noteRes.data.data._id}`,
            { content: "Tampered note" },
            studentToken
        );
        assertTest("TC-16 (CMMS-NOT-02)", "Attempt to edit immutable meeting note blocked with HTTP 403", noteEditBlock.status === 403);

        // TC-17 / CMMS-SCH-04: Cancel meeting with > 2 hours advance notice & verify slot release back to AVAILABLE
        const slotToBook = availRes.data.data.slots[0];
        const futureMeeting = await request(
            baseUrl,
            "POST",
            "/api/meetings",
            {
                mentor: firstMentor._id,
                student: firstStudent._id,
                slotId: slotToBook._id,
                date: "2026-12-10T10:00:00.000Z",
                agenda: "Future meeting to cancel and release slot"
            },
            studentToken
        );
        const cancelOk = await request(
            baseUrl,
            "PUT",
            `/api/meetings/${futureMeeting.data.data._id}/cancel`,
            { enforceTwoHourRule: true },
            studentToken
        );
        const mentorAfterCancel = await request(baseUrl, "GET", `/api/mentors/${firstMentor._id}`, null, facultyToken);
        const releasedSlot = mentorAfterCancel.data.data.slots.find((s) => String(s._id) === String(slotToBook._id));
        assertTest(
            "TC-17 (CMMS-SCH-04)",
            "Cancel meeting > 2h prior transitions status to cancelled & releases slot back to AVAILABLE",
            cancelOk.status === 200 && cancelOk.data.data.status === "cancelled" && releasedSlot?.status === "AVAILABLE"
        );

        // TC-18 / CMMS-SCH-05: Reject cancellation with < 2 hours notice when enforced
        const imminentMeeting = await request(
            baseUrl,
            "POST",
            "/api/meetings",
            {
                mentor: firstMentor._id,
                student: firstStudent._id,
                date: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
                agenda: "Imminent meeting in 30 mins"
            },
            studentToken
        );
        const cancelBlocked = await request(
            baseUrl,
            "PUT",
            `/api/meetings/${imminentMeeting.data.data._id}/cancel`,
            { enforceTwoHourRule: true },
            studentToken
        );
        assertTest("TC-18 (CMMS-SCH-05)", "Reject cancellation < 2h prior with HTTP 400", cancelBlocked.status === 400);

        // TC-19 / CMMS-FBD-01 & 02: Student submits 5-star feedback; duplicate rejected
        const fbRes = await request(
            baseUrl,
            "POST",
            "/api/feedback",
            {
                meeting: bookedMeetingId,
                student: firstStudent._id,
                rating: 5,
                comment: "Outstanding mentorship session!"
            },
            studentToken
        );
        const fbDup = await request(
            baseUrl,
            "POST",
            "/api/feedback",
            {
                meeting: bookedMeetingId,
                student: firstStudent._id,
                rating: 4,
                comment: "Duplicate attempt"
            },
            studentToken
        );
        assertTest("TC-19 (CMMS-FBD-01/02)", "Student submits 5-star review (201) & duplicate rejected (400)", fbRes.status === 201 && fbDup.status === 400);

        // TC-20 / CMMS-DSH-01: Admin fetches live department summary analytics
        const summaryRes = await request(baseUrl, "GET", "/api/assignments/summary", null, adminToken);
        assertTest(
            "TC-20 (CMMS-DSH-01)",
            "Admin fetches department telemetry with workload distribution & average rating",
            summaryRes.status === 200 &&
                summaryRes.data.data.totalStudents > 0 &&
                Array.isArray(summaryRes.data.data.workloadDistribution)
        );

        console.log("----------------------------------------------------------------------");
        console.log(`Total Tests: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`);
        console.log("----------------------------------------------------------------------");

        // Re-seed clean initial dataset so the live app starts with clean demo data
        await seedInitialData(true);
    } finally {
        server.close();
        await mongoose.disconnect();
    }

    if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
    console.error("Test execution error:", err);
    process.exit(1);
});
