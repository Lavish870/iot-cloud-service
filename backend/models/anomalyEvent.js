const mongoose = require("mongoose");

/* =========================================================
   AI REPORT SUB-SCHEMAS
========================================================= */

const possibleCauseSchema = new mongoose.Schema(
  {
    cause: {
      type: String,
      trim: true,
      maxlength: 300,
    },

    likelihood: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "low",
    },

    reasoning: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
  },
  {
    _id: false,
  }
);

/* =========================================================
   AI ANALYSIS SNAPSHOT

   Preserves the readings Gemini originally analyzed,
   even when subsequent readings update the event.
========================================================= */

const aiAnalysisSnapshotSchema = new mongoose.Schema(
  {
    observedValue: Number,

    baselineMedian: Number,

    anomalyScore: Number,

    modifiedZScore: Number,

    direction: {
      type: String,
      enum: ["high", "low"],
    },

    sampleCount: Number,

    detectedAt: Date,
  },
  {
    _id: false,
  }
);

/* =========================================================
   AI REPORT SCHEMA
========================================================= */

const aiReportSchema = new mongoose.Schema(
  {
    // Report generation lifecycle.
    status: {
      type: String,

      enum: [
        "not_generated",
        "pending",
        "generating",
        "generated",
        "failed",
      ],

      default: "not_generated",
    },

    // Original anomaly information used by Gemini.
    analysisSnapshot: {
      type: aiAnalysisSnapshotSchema,
      default: null,
    },

    // Gemini-generated report.
    title: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "",
    },

    summary: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },

    possibleCauses: {
      type: [possibleCauseSchema],
      default: [],
    },

    recommendedActions: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 500,
        },
      ],
      default: [],
    },

    impact: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: "",
    },

    confidence: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "low",
    },

    // Gemini's severity assessment.
    severityAssessment: {
      type: String,

      enum: [
        "warning",
        "high",
        "critical",
      ],

      default: "warning",
    },

    limitations: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    // Gemini model information.
    model: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },

    // Report generation timestamps.
    attemptedAt: {
      type: Date,
      default: null,
    },

    generatedAt: {
      type: Date,
      default: null,
    },

    // Sanitized error information, if generation fails.
    errorMessage: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
  },
  {
    _id: false,
  }
);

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

    // Statistical detection severity.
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

    // Gemini AI report.
    aiReport: {
      type: aiReportSchema,

      default: () => ({
        status: "not_generated",
      }),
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