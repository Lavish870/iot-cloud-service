
const mongoose = require("mongoose");

const firmwareReleaseSchema = new mongoose.Schema(
  {
    // Admin who uploaded this firmware release.
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },

    version: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },

    // Supported hardware platform.
    deviceFamily: {
      type: String,
      required: true,
      enum: ["esp8266-micropython"],
      default: "esp8266-micropython",
    },

    // First OTA implementation supports application updates.
    updateType: {
      type: String,
      required: true,
      enum: ["application"],
      default: "application",
      immutable: true,
    },

    artifactName: {
      type: String,
      required: true,
      enum: ["main.py"],
      default: "main.py",
    },

    // MongoDB GridFS file reference.
    storageId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      unique: true,
    },

    artifactSize: {
      type: Number,
      required: true,
      min: 1,
      max: 128 * 1024,
    },

    // SHA-256 integrity verification.
    sha256: {
      type: String,
      required: true,
      lowercase: true,
      match: /^[a-f0-9]{64}$/,
    },

    releaseNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },

    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft",
      index: true,
    },

    publishedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate firmware versions for a hardware family.
firmwareReleaseSchema.index(
  {
    deviceFamily: 1,
    version: 1,
  },
  {
    unique: true,
  }
);

module.exports =
  mongoose.models.FirmwareRelease ||
  mongoose.model("FirmwareRelease", firmwareReleaseSchema);
