const mongoose = require("mongoose");

const dashboardSchema = new mongoose.Schema(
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

    // Complete widget configuration and display order.
    widgets: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Dashboard names must be unique per user.
dashboardSchema.index(
  { owner: 1, name: 1 },
  { unique: true }
);

dashboardSchema.index({
  owner: 1,
  updatedAt: -1,
});

module.exports =
  mongoose.models.Dashboard ||
  mongoose.model("Dashboard", dashboardSchema);