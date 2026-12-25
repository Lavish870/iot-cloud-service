
const mongoose = require("mongoose");

const OTA_STATUSES = [
  "queued",
  "notified",
  "downloading",
  "verifying",
  "installing",
  "rebooting",
  "succeeded",
  "failed",
  "cancelled",
];

const otaDeploymentSchema = new mongoose.Schema(
  {
    // Consumer account that owns the target device.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Device receiving this update.
    device: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Device",
      required: true,
      index: true,
    },

    // Firmware release being installed.
    release: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FirmwareRelease",
      required: true,
      index: true,
    },

    // User who initiated the deployment.
    initiatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Installed version before the update.
    previousVersion: {
      type: String,
      trim: true,
      maxlength: 32,
      default: "unknown",
    },

    // Version being installed.
    targetVersion: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },

    status: {
      type: String,
      enum: OTA_STATUSES,
      default: "queued",
      index: true,
    },

    // Download/install progress reported by the device.
    progress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    errorCode: {
      type: String,
      trim: true,
      maxlength: 60,
      default: null,
    },

    errorMessage: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },

    attempts: {
      type: Number,
      min: 0,
      default: 0,
    },

    notifiedAt: {
      type: Date,
      default: null,
    },

    startedAt: {
      type: Date,
      default: null,
    },

    completedAt: {
      type: Date,
      default: null,
    },

    lastReportedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Device-specific deployment history.
otaDeploymentSchema.index({
  device: 1,
  createdAt: -1,
});

// Owner-specific deployment history.
otaDeploymentSchema.index({
  owner: 1,
  createdAt: -1,
});

module.exports =
  mongoose.models.OtaDeployment ||
  mongoose.model("OtaDeployment", otaDeploymentSchema);
