const mongoose = require("mongoose");

/* =========================================================
   ANOMALY EVENT SCHEMA
========================================================= */

const anomalyEventSchema = new mongoose.Schema(
  {
    // Account that owns the physical device.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Device information.
    deviceId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },

    deviceName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "IoT Device",
    },

    // Sensor information.
    sensorId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },

    sensorName: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "Sensor",
    },

    // Metric that triggered the anomaly.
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

    metricLabel: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "",
    },

    unit: {
      type: String,
      trim: true,
      maxlength: 20,
      default: "",
    },

    // Current anomaly lifecycle.
    status: {
      type: String,
      enum: ["active", "resolved"],
      default: "active",
      required: true,
    },

    // Severity is based on the anomaly score.
    severity: {
      type: String,
      enum: ["warning", "high", "critical"],
      default: "warning",
    },

    // Whether the observed value is unusually high or low.
    direction: {
      type: String,
      enum: ["high", "low"],
      required: true,
    },

    // Latest detected measurement.
    observedValue: {
      type: Number,
      required: true,
    },

    // Historical baseline at detection time.
    baselineMedian: {
      type: Number,
      required: true,
    },

    baselineMad: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Signed and absolute modified Z-scores.
    modifiedZScore: {
      type: Number,
      required: true,
    },

    anomalyScore: {
      type: Number,
      required: true,
      min: 0,
    },

    // Detection threshold used by the algorithm.
    threshold: {
      type: Number,
      default: 3.5,
      min: 0,
    },

    // Number of historical samples used for detection.
    sampleCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Repeated detections during one active incident.
    occurrences: {
      type: Number,
      default: 1,
      min: 1,
    },

    // Incident lifecycle timestamps.
    firstDetectedAt: {
      type: Date,
      required: true,
    },

    lastDetectedAt: {
      type: Date,
      required: true,
    },

    resolvedAt: {
      type: Date,
      default: null,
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

// Quickly retrieve active and resolved anomalies by owner.
anomalyEventSchema.index({
  owner: 1,
  status: 1,
  lastDetectedAt: -1,
});

// Retrieve anomalies for a particular device.
anomalyEventSchema.index({
  owner: 1,
  deviceId: 1,
  status: 1,
  lastDetectedAt: -1,
});

// Only one active incident per device/sensor/metric.
// Resolved incidents remain in the database as history.
anomalyEventSchema.index(
  {
    owner: 1,
    deviceId: 1,
    sensorId: 1,
    metricKey: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      status: "active",
    },
    name: "unique_active_sensor_anomaly",
  }
);

/* =========================================================
   MODEL EXPORT
========================================================= */

module.exports =
  mongoose.models.AnomalyEvent ||
  mongoose.model("AnomalyEvent", anomalyEventSchema);