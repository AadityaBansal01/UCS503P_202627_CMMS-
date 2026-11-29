// Use an isolated test database so tests never wipe the real development data
process.env.MONGO_URI = "mongodb://127.0.0.1:27017/cmms_test";

const mongoose = require("mongoose");
const app = require("../src/server");
const { seedInitialData } = require("../src/utils/seedData");
const { executeAll20TestCases } = require("../src/utils/testRunner");

async function runTests() {
    await mongoose.connect(process.env.MONGO_URI);
    try {
        console.log("======================================================================");
        console.log("CMMS Automated Verification Suite (20 Formal Test Cases + Concurrency)");
        console.log("======================================================================");
        const summary = await executeAll20TestCases(app, seedInitialData);
        for (const r of summary.results) {
            console.log(`[${r.status.toUpperCase()}] ${r.id} (${r.module}): ${r.scenario}`);
            console.log(`       Where Tested: ${r.whereTested} | Actual: ${r.actual}`);
        }
        console.log("----------------------------------------------------------------------");
        console.log(
            `Total Tests: ${summary.total} | Passed: ${summary.passed} | Failed: ${summary.failed} | Time: ${summary.executionTimeMs} ms`
        );
        console.log("----------------------------------------------------------------------");
        if (summary.failed > 0) process.exit(1);
    } finally {
        await mongoose.disconnect();
    }
}

runTests().catch((err) => {
    console.error("Test execution error:", err);
    process.exit(1);
});
