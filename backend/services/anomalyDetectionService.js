const Device = require("../models/device");
const TelemetryReading = require("../models/telemetryReading");
const AnomalyEvent = require("../models/anomalyEvent");

/* =========================================================
   DETECTION CONFIGURATION
========================================================= */

const MIN_BASELINE_SAMPLES = 20;
const MAX_BASELINE_SAMPLES = 100;
const MAX_BASELINE_DOCUMENTS = 500;

const ANOMALY_THRESHOLD = 3.5;
const RECOVERY_THRESHOLD = 2.5;

const METRIC_CONFIG = {
  temperature_c: {
    label: "Temperature",
    unit: "°C",
    noiseFloor: 0.3,
  },

  humidity_percent: {
    label: "Humidity",
    unit: "%",
    noiseFloor: 1,
  },

  pressure_hpa: {
    label: "Pressure",
    unit: "hPa",
    noiseFloor: 0.5,
  },

  voltage_v: {
    label: "Voltage",
    unit: "V",
    noiseFloor: 0.05,
  },

  air_quality_ppm: {
    label: "Air Quality",
    unit: "ppm",
    noiseFloor: 5,
  },

  light_lux: {
    label: "Light Intensity",
    unit: "lux",
    noiseFloor: 2,
  },

  soil_moisture_percent: {
    label: "Soil Moisture",
    unit: "%",
    noiseFloor: 1,
  },

  health_score: {
    label: "Health Score",
    unit: "/100",
    noiseFloor: 1,
  },

  battery_percent: {
    label: "Battery",
    unit: "%",
    noiseFloor: 1,
  },

  signal_strength_dbm: {
    label: "Signal Strength",
    unit: "dBm",
    noiseFloor: 2,
  },
};

/* =========================================================
   STATISTICAL HELPERS
========================================================= */

// Calculate median of numeric values.
function calculateMedian(values) {
  if (!values.length) return null;

  const sorted = [...values].sort((a, b) => a - b);

  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 0) {
    return (
      sorted[middle - 1] +
      sorted[middle]
    ) / 2;
  }

  return sorted[middle];
}

// Calculate Median Absolute Deviation.
function calculateMAD(values, median) {
  const deviations = values.map((value) =>
    Math.abs(value - median)
  );

  return calculateMedian(deviations);
}

// Modified Z-Score calculation.
// A floor prevents a zero MAD from causing infinite scores.
function calculateModifiedZScore(
  value,
  median,
  mad,
  noiseFloor
) {
  const robustScale = Math.max(
    1.4826 * mad,
    noiseFloor
  );

  return (value - median) / robustScale;
}

/* =========================================================
   HISTORICAL METRIC EXTRACTION
========================================================= */

function getHistoricalMetric(document, metricKey) {
  const metrics = document.metrics;

  let value;

  if (metrics instanceof Map) {
    value = metrics.get(metricKey);
  } else {
    value = metrics?.[metricKey];
  }

  return (
    typeof value === "number" &&
    Number.isFinite(value)
  )
    ? value
    : null;
}

/* =========================================================
   SEVERITY CLASSIFICATION
========================================================= */

function getSeverity(score) {
  if (score >= 8.5) {
    return "critical";
  }

  if (score >= 5.5) {
    return "high";
  }

  return "warning";
}

/* =========================================================
   ANOMALY EVENT MANAGEMENT
========================================================= */

async function recordAnomaly({
  owner,
  device,
  sensorId,
  sensorName,
  metricKey,
  metricConfig,
  observedValue,
  median,
  mad,
  score,
  sampleCount,
  detectedAt,
}) {
  const direction = score >= 0
    ? "high"
    : "low";

  const anomalyScore = Math.abs(score);

  const eventData = {
    deviceName: device.name || "IoT Device",

    sensorName,

    metricLabel: metricConfig.label,

    unit: metricConfig.unit,

    direction,

    observedValue,

    baselineMedian: median,

    baselineMad: mad,

    modifiedZScore: score,

    anomalyScore,

    threshold: ANOMALY_THRESHOLD,

    sampleCount,

    severity: getSeverity(anomalyScore),

    lastDetectedAt: detectedAt,

    resolvedAt: null,
  };

  const activeFilter = {
    owner,
    deviceId: device.deviceId,
    sensorId,
    metricKey,
    status: "active",
  };

  // Look for an existing active incident.
  const existing = await AnomalyEvent.findOne(activeFilter)
    .select("_id")
    .lean();

  if (existing) {
    await AnomalyEvent.updateOne(
      {
        _id: existing._id,
        status: "active",
      },
      {
        $set: eventData,
        $inc: {
          occurrences: 1,
        },
      }
    );

    return {
      created: false,
      updated: true,
      severity: eventData.severity,
      score: anomalyScore,
    };
  }

  // Create a new incident.
  try {
    await AnomalyEvent.create({
      ...activeFilter,

      ...eventData,

      firstDetectedAt: detectedAt,

      occurrences: 1,
    });

    return {
      created: true,
      updated: false,
      severity: eventData.severity,
      score: anomalyScore,
    };
  } catch (error) {
    // Another concurrent telemetry event may have created
    // the same active incident. Update that incident instead.
    if (error.code !== 11000) {
      throw error;
    }

    await AnomalyEvent.updateOne(
      activeFilter,
      {
        $set: eventData,
        $inc: {
          occurrences: 1,
        },
      }
    );

    return {
      created: false,
      updated: true,
      severity: eventData.severity,
      score: anomalyScore,
    };
  }
}

/* =========================================================
   RESOLVE ANOMALY
========================================================= */

async function resolveAnomaly({
  owner,
  deviceId,
  sensorId,
  metricKey,
  resolvedAt,
}) {
  const result = await AnomalyEvent.updateOne(
    {
      owner,
      deviceId,
      sensorId,
      metricKey,
      status: "active",
    },
    {
      $set: {
        status: "resolved",
        resolvedAt,
      },
    }
  );

  return result.modifiedCount > 0;
}

/* =========================================================
   ANOMALY DETECTION SERVICE
========================================================= */

function createAnomalyDetectionService() {

  async function analyzeReading(reading) {
    if (
      !reading ||
      typeof reading !== "object" ||
      Array.isArray(reading)
    ) {
      return {
        analyzed: false,
        reason: "INVALID_READING",
      };
    }

    const deviceId = reading.device_id;

    const sensorId =
      reading.sensor_id || "default";

    const sensorName =
      reading.sensor || "Sensor";

    const receivedAt = reading.received_at
      ? new Date(reading.received_at)
      : new Date();

    if (
      typeof deviceId !== "string" ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(deviceId)
    ) {
      return {
        analyzed: false,
        reason: "INVALID_DEVICE_ID",
      };
    }

    if (
      typeof sensorId !== "string" ||
      !sensorId.trim() ||
      sensorId.length > 80
    ) {
      return {
        analyzed: false,
        reason: "INVALID_SENSOR_ID",
      };
    }

    if (Number.isNaN(receivedAt.getTime())) {
      return {
        analyzed: false,
        reason: "INVALID_TIMESTAMP",
      };
    }

    /* -----------------------------------------------
       VERIFY REGISTERED DEVICE
    ----------------------------------------------- */

    const device = await Device.findOne({
      deviceId,
      status: "active",
    })
      .select("owner deviceId name")
      .lean();

    if (!device?.owner) {
      return {
        analyzed: false,
        reason: "DEVICE_NOT_REGISTERED",
      };
    }

    /* -----------------------------------------------
       FETCH PREVIOUS SENSOR READINGS

       Exclude the incoming reading itself.
       This ensures the baseline only uses past data.
    ----------------------------------------------- */

    const historicalDocuments =
      await TelemetryReading.find({
        owner: device.owner,
        deviceId,
        sensorId,
        receivedAt: {
          $lt: receivedAt,
        },
      })
        .select("metrics receivedAt")
        .sort({
          receivedAt: -1,
        })
        .limit(MAX_BASELINE_DOCUMENTS)
        .lean();

    const detectedAnomalies = [];
    const resolvedAnomalies = [];

    let analyzedMetrics = 0;

    /* -----------------------------------------------
       ANALYZE EACH SUPPORTED METRIC
    ----------------------------------------------- */

    for (const [metricKey, metricConfig] of Object.entries(
      METRIC_CONFIG
    )) {
      const observedValue = reading[metricKey];

      if (
        typeof observedValue !== "number" ||
        !Number.isFinite(observedValue)
      ) {
        continue;
      }

      // Extract recent historical values.
      const baselineValues = historicalDocuments
        .map((document) =>
          getHistoricalMetric(document, metricKey)
        )
        .filter((value) => value !== null)
        .slice(0, MAX_BASELINE_SAMPLES);

      // Wait until enough historical samples exist.
      if (
        baselineValues.length < MIN_BASELINE_SAMPLES
      ) {
        continue;
      }

      analyzedMetrics += 1;

      /* ---------------------------------------------
         CALCULATE BASELINE
      --------------------------------------------- */

      const median = calculateMedian(baselineValues);

      const mad = calculateMAD(
        baselineValues,
        median
      );

      /* ---------------------------------------------
         CALCULATE ANOMALY SCORE
      --------------------------------------------- */

      const score = calculateModifiedZScore(
        observedValue,
        median,
        mad,
        metricConfig.noiseFloor
      );

      const absoluteScore = Math.abs(score);

      /* ---------------------------------------------
         DETERMINE ANOMALY
      --------------------------------------------- */

      if (absoluteScore >= ANOMALY_THRESHOLD) {
        const result = await recordAnomaly({
          owner: device.owner,
          device,
          sensorId,
          sensorName,
          metricKey,
          metricConfig,
          observedValue,
          median,
          mad,
          score,
          sampleCount: baselineValues.length,
          detectedAt: receivedAt,
        });

        const anomaly = {
          metric: metricKey,
          value: observedValue,
          baseline: median,
          score: absoluteScore,
          severity: result.severity,
          direction: score >= 0 ? "high" : "low",
          ...result,
        };

        detectedAnomalies.push(anomaly);

        console.warn("[AI ANOMALY] Detected", {
          device: deviceId,
          sensor: sensorName,
          metric: metricKey,
          value: observedValue,
          baseline: median,
          score: Number(absoluteScore.toFixed(2)),
          severity: result.severity,
        });

        continue;
      }

      /* ---------------------------------------------
         RESOLVE PREVIOUS ANOMALY

         A lower recovery threshold adds hysteresis,
         reducing repeated alert creation/resolution.
      --------------------------------------------- */

      if (absoluteScore <= RECOVERY_THRESHOLD) {
        const resolved = await resolveAnomaly({
          owner: device.owner,
          deviceId,
          sensorId,
          metricKey,
          resolvedAt: receivedAt,
        });

        if (resolved) {
          resolvedAnomalies.push(metricKey);

          console.log("[AI ANOMALY] Resolved", {
            device: deviceId,
            sensor: sensorName,
            metric: metricKey,
            value: observedValue,
          });
        }
      }
    }

    return {
      analyzed: true,
      deviceId,
      sensorId,
      analyzedMetrics,
      anomalyCount: detectedAnomalies.length,
      resolvedCount: resolvedAnomalies.length,
      anomalies: detectedAnomalies,
      resolved: resolvedAnomalies,
    };
  }

  return {
    analyzeReading,
  };
}

module.exports = createAnomalyDetectionService;