
const mongoose = require("mongoose");

async function connectDatabase(uri) {
  if (!uri) {
    throw new Error("MONGODB_URI is missing.");
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  console.log(
    "[DATABASE] MongoDB connected successfully."
  );

  mongoose.connection.on("error", (error) => {
    console.error(
      "[DATABASE] MongoDB error:",
      error.message
    );
  });

  return mongoose;
}

module.exports = {
  mongoose,
  connectDatabase,
};
