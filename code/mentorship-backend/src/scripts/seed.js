const { seedInitialData } = require("../utils/seedData");
const connectDB = require("../config/db");
const mongoose = require("mongoose");

require("dotenv").config();

connectDB().then(async () => {
    const result = await seedInitialData(true);
    console.log(result.message);
    console.log("Demo Credentials:", JSON.stringify(result.accounts, null, 2));
    await mongoose.disconnect();
    process.exit(0);
}).catch((err) => {
    console.error("Failed to seed database:", err);
    process.exit(1);
});
