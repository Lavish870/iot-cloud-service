
const mongoose = require("mongoose");

const deviceSchema = new mongoose.Schema(
  {
    // Consumer account that owns this physical device.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Unique physical device identifier.
    deviceId: {
      type: String,
      required: true,
      trim: true,
      unique: true,
      maxlength: 64,
      match: /^[a-zA-Z0-9_-]+$/,
    },

    // User-friendly device name.
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },

    // Hardware platform.
    deviceFamily: {
      type: String,
      required: true,
      enum: ["esp8266-micropython"],
      default: "esp8266-micropython",
    },

    // Physical board revision.
    hardwareRevision: {
      type: String,
      trim: true,
      maxlength: 40,
      default: "unknown",
    },

    // Installed CURA application version.
    applicationVersion: {
      type: String,
      trim: true,
      maxlength: 32,
      default: "unknown",
    },

    // Installed MicroPython runtime version.
    runtimeVersion: {
      type: String,
      trim: true,
      maxlength: 40,
      default: "unknown",
    },

    // OTA capabilities reported and verified for this device.
    otaCapabilities: {
      type: [
        {
          type: String,
          enum: ["application"],
        },
      ],
      default: [],
    },

    // Device registration lifecycle.
    status: {
      type: String,
      enum: ["pending", "active", "disabled"],
      default: "pending",
      index: true,
    },

    // Updated when trusted device telemetry arrives.
    lastSeenAt: {
      type: Date,
      default: null,
    },

    // Whether the device has completed initial provisioning.
    provisionedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Efficient consumer-owned device lookup.
deviceSchema.index({
  owner: 1,
  createdAt: -1,
});

module.exports =
  mongoose.models.Device ||
  mongoose.model("Device", deviceSchema);
