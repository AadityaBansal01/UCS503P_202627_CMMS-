const mongoose = require("mongoose");

let memoryServer = null;

const connectDB = async () => {
  try {
    const uri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/cmms";
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log(`MongoDB connected successfully (${mongoose.connection.host})`);
  } catch (error) {
    console.warn("Primary MongoDB connection failed:", error.message);
    try {
      const { MongoMemoryServer } = require("mongodb-memory-server");
      memoryServer = await MongoMemoryServer.create();
      const memUri = memoryServer.getUri();
      await mongoose.connect(memUri);
      console.log("Connected to fallback in-memory MongoDB server");
    } catch (fallbackErr) {
      console.error("MongoDB connection failed completely:", fallbackErr.message);
      if (process.env.NODE_ENV !== "serverless") {
        process.exit(1);
      }
    }
  }
};

module.exports = connectDB;
