
const path = require("path");

require("dotenv").config({
  path: path.join(__dirname, "..", ".env"),
});

const mongoose = require("mongoose");
const User = require("../models/user");

const ADMIN_EMAIL = "lovishsharma870@gmail.com";

async function promoteAdmin() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is missing from backend/.env");
    }

    if (!User.schema.path("role")) {
      throw new Error(
        'The User model does not contain a "role" field. Update backend/models/user.js first.'
      );
    }

    await mongoose.connect(process.env.MONGODB_URI);

    const user = await User.findOneAndUpdate(
      { email: ADMIN_EMAIL },
      { $set: { role: "admin" } },
      {
        new : true,
        runValidators: true,
      }
    );

    if (!user) {
      throw new Error(
        `No existing account found for ${ADMIN_EMAIL}. No account was created.`
      );
    }

    console.log("--------------------------------");
    console.log("CURA ADMIN ACCOUNT CONFIGURED");
    console.log("--------------------------------");
    console.log(`Email: ${user.email}`);
    console.log(`Role: ${user.role}`);
    console.log("--------------------------------");
  } catch (error) {
    console.error("[CURA ADMIN ERROR]", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

promoteAdmin();
