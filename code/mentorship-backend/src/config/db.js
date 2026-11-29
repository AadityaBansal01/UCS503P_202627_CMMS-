const mongoose = require("mongoose");

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return true;

  // On Vercel without a configured MONGO_URI there is no local MongoDB to reach;
  // skip the doomed connection attempt and let the in-memory adapter take over.
  if (process.env.VERCEL && !process.env.MONGO_URI) {
    console.warn("MONGO_URI not configured on Vercel; using in-memory data store");
    return false;
  }

  try {
    const uri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/cmms";
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log(`MongoDB connected successfully (${mongoose.connection.host})`);
    return true;
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    return false;
  }
};

module.exports = connectDB;
