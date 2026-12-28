
const mongoose = require("mongoose");

/* =========================================================
   API KEY PERMISSIONS
========================================================= */

const API_KEY_SCOPES = [
  "device:connect",
  "read:readings",
  "control:devices",
];

/* =========================================================
   API KEY SCHEMA
========================================================= */

const apiKeySchema = new mongoose.Schema(
  {
    // Account that owns this API key.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Device name / API key label.
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },

    // Device associated with this API key.
    // New device keys must be bound to a device.
    // Optional here for backward compatibility
    // with previously generated API keys.
    deviceId: {
      type: String,
      trim: true,
      maxlength: 64,
      match: /^[a-zA-Z0-9_-]+$/,
      default: null,
    },

    // Public identifier used to locate the key.
    keyId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    // SHA-256 hash of the complete API key.
    // Never store the original secret.
    keyHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },

    // Safe, partially masked identifier.
    keyPrefix: {
      type: String,
      required: true,
    },

    // Permissions granted to this API key.
    scopes: {
      type: [
        {
          type: String,
          enum: API_KEY_SCOPES,
        },
      ],
      default: ["read:readings"],
    },

    // Last successful API key usage.
    lastUsedAt: {
      type: Date,
      default: null,
    },

    // Optional expiration date.
    expiresAt: {
      type: Date,
      default: null,
    },

    // Key revocation timestamp.
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

/* =========================================================
   DATABASE INDEXES
========================================================= */

// Efficient owner-specific API key lookup.
apiKeySchema.index({
  owner: 1,
  createdAt: -1,
});

// Find credentials associated with a device.
apiKeySchema.index({
  deviceId: 1,
  revokedAt: 1,
});

// Available API key permissions.
apiKeySchema.statics.AVAILABLE_SCOPES =
  API_KEY_SCOPES;

/* =========================================================
   MODEL EXPORT
========================================================= */

module.exports =
  mongoose.models.ApiKey ||
  mongoose.model("ApiKey", apiKeySchema);
