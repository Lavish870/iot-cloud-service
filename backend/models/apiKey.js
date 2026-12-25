
const mongoose = require("mongoose");

const API_KEY_SCOPES = [
  "read:readings",
  "control:devices",
];

const apiKeySchema = new mongoose.Schema(
  {
    owner: {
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
      maxlength: 60,
    },

    // Public identifier used to locate a key.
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

    // Safe, partially masked identifier for the UI.
    keyPrefix: {
      type: String,
      required: true,
    },

    scopes: {
      type: [
        {
          type: String,
          enum: API_KEY_SCOPES,
        },
      ],
      default: ["read:readings"],
    },

    lastUsedAt: {
      type: Date,
      default: null,
    },

    expiresAt: {
      type: Date,
      default: null,
    },

    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Efficient owner-specific API key listing.
apiKeySchema.index({
  owner: 1,
  createdAt: -1,
});

// Available scopes for validation elsewhere.
apiKeySchema.statics.AVAILABLE_SCOPES = API_KEY_SCOPES;

module.exports =
  mongoose.models.ApiKey ||
  mongoose.model("ApiKey", apiKeySchema);
