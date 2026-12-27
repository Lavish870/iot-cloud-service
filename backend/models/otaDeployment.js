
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

    // Current deployment lifecycle status.
    status: {
      type: String,
      enum: OTA_STATUSES,
      default: "queued",
      index: true,
    },

    // Download/install progress.
    progress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    // ------------------------------------------------
    // PERSISTENT OTA TRANSFER INFORMATION
    // ------------------------------------------------

    // Firmware chunk size in bytes.
    chunkSize: {
      type: Number,
      min: 1,
      max: 4096,
      default: 384,
    },

    // Total number of firmware chunks.
    chunkCount: {
      type: Number,
      min: 0,
      default: 0,
    },

    // Next chunk index to send.
    //
    // This is persisted after each accepted chunk ACK.
    // Following a backend restart, the service can
    // reload the firmware and resume from this index.
    nextChunk: {
      type: Number,
      min: 0,
      default: 0,
    },

    // Time when transfer progress was last saved.
    transferUpdatedAt: {
      type: Date,
      default: null,
    },

    // ------------------------------------------------
    // ERROR INFORMATION
    // ------------------------------------------------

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

    // Number of deployment attempts.
    attempts: {
      type: Number,
      min: 0,
      default: 0,
    },

    // ------------------------------------------------
    // DEPLOYMENT TIMESTAMPS
    // ------------------------------------------------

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


// =====================================================
// DATABASE INDEXES
// =====================================================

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

// Active deployment lookup.
otaDeploymentSchema.index({
  device: 1,
  status: 1,
});

module.exports =
  mongoose.models.OtaDeployment ||
  mongoose.model("OtaDeployment", otaDeploymentSchema);
