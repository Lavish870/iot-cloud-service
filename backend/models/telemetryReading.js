const mongoose = require("mongoose");

/* =========================================================
   TELEMETRY READING SCHEMA
========================================================= */

const telemetryReadingSchema = new mongoose.Schema(
  {
    // Consumer account that owns the registered device.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Registered physical device identifier.
    deviceId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
      match: /^[a-zA-Z0-9_-]+$/,
    },

    // Friendly device name.
    deviceName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "IoT Device",
    },

    // Individual sensor identifier.
    sensorId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },

    // Friendly sensor name.
    sensorName: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "Sensor",
    },

    // Normalized numeric measurements.
    // Supports temperature, humidity, pressure, voltage, etc.
    metrics: {
      type: Map,
      of: Number,
      default: () => ({}),
    },

    // Digital output states.
    // Example: { relay_1: true }
    outputs: {
      type: Map,
      of: Boolean,
      default: () => ({}),
    },

    // PWM output levels.
    // Example: { pwm_1: 75 }
    pwmOutputs: {
      type: Map,
      of: Number,
      default: () => ({}),
    },

    // Device telemetry configuration.
    samplingIntervalSeconds: {
      type: Number,
      default: null,
      min: 0,
    },

    autoOffSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Server-side time when MQTT telemetry was received.
    receivedAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

/* =========================================================
   DATABASE INDEXES
========================================================= */

// Retrieve device history in chronological order.
telemetryReadingSchema.index({
  owner: 1,
  deviceId: 1,
  receivedAt: -1,
});

// Retrieve history for an individual sensor.
telemetryReadingSchema.index({
  owner: 1,
  deviceId: 1,
  sensorId: 1,
  receivedAt: -1,
});

// Admin device-history queries.
telemetryReadingSchema.index({
  deviceId: 1,
  receivedAt: -1,
});

/* =========================================================
   MODEL EXPORT
========================================================= */

module.exports =
  mongoose.models.TelemetryReading ||
  mongoose.model(
    "TelemetryReading",
    telemetryReadingSchema
  );