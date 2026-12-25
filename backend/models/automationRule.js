const mongoose = require("mongoose");

const automationRuleSchema = new mongoose.Schema(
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
      maxlength: 80,
    },

    deviceId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },

    metricKey: {
      type: String,
      required: true,
      enum: [
        "temperature_c",
        "humidity_percent",
        "pressure_hpa",
        "voltage_v",
        "air_quality_ppm",
        "light_lux",
        "soil_moisture_percent",
        "health_score",
        "battery_percent",
        "signal_strength_dbm",
      ],
    },

    // "above": turn ON at/above triggerValue.
    // "below": turn ON at/below triggerValue.
    mode: {
      type: String,
      required: true,
      enum: ["above", "below"],
    },

    triggerValue: {
      type: Number,
      required: true,
    },

    // Recovery threshold. This creates hysteresis.
    resetValue: {
      type: Number,
      required: true,
    },

    outputId: {
      type: String,
      required: true,
      default: "relay_1",
      enum: ["relay_1"],
    },

    enabled: {
      type: Boolean,
      default: true,
      index: true,
    },

    lastState: {
      type: String,
      enum: ["on", "off"],
      default: "off",
    },

    lastTriggeredAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

automationRuleSchema.index({
  deviceId: 1,
  enabled: 1,
});

automationRuleSchema.index({
  owner: 1,
  updatedAt: -1,
});

module.exports =
  mongoose.models.AutomationRule ||
  mongoose.model("AutomationRule", automationRuleSchema);