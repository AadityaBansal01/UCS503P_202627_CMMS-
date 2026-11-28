const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const uri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/cmms";
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 2500 });
    console.log(`MongoDB connected successfully (${mongoose.connection.host})`);
    return true;
  } catch (error) {
    console.warn("Primary MongoDB connection failed:", error.message);
    if (!process.env.VERCEL) {
      try {
        const { MongoMemoryServer } = require("mongodb-memory-server");
        const memoryServer = await MongoMemoryServer.create();
        await mongoose.connect(memoryServer.getUri());
        console.log("Connected to fallback in-memory MongoDB server");
        return true;
      } catch (fallbackErr) {
        console.error("Fallback DB failed:", fallbackErr.message);
      }
    }
    return false;
  }
};

module.exports = connectDB;
