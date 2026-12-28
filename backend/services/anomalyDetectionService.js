const Device = require("../models/device");
const TelemetryReading = require("../models/telemetryReading");
const AnomalyEvent = require("../models/anomalyEvent");

const createGeminiAnomalyReportService = require(
  "./geminiAnomalyReportService"
);


/* =========================================================
   DETECTION CONFIGURATION
========================================================= */

const MIN_BASELINE_SAMPLES = 20;
const MAX_BASELINE_SAMPLES = 100;
const MAX_BASELINE_DOCUMENTS = 500;

const ANOMALY_THRESHOLD = 3.5;
const RECOVERY_THRESHOLD = 2.5;

/*
  Temperature and humidity use absolute deviation
  from their historical median.

  These thresholds prevent normal small fluctuations
  from creating false anomaly incidents.

  minimumDeviation:
    Deviation required to trigger an anomaly.

  recoveryDeviation:
    Deviation at which an existing anomaly is resolved.

  The gap between these thresholds provides hysteresis.
*/

const METRIC_CONFIG = {
  temperature_c: {
    label: "Temperature",
    unit: "°C",
    noiseFloor: 0.3,

    minimumDeviation: 10,
    recoveryDeviation: 5,
  },

  humidity_percent: {
    label: "Humidity",
    unit: "%",
    noiseFloor: 1,

    minimumDeviation: 10,
    recoveryDeviation: 5,
  },

  // Other metrics retain their original statistical detection.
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


function calculateMAD(values, median) {
  const deviations = values.map((value) =>
    Math.abs(value - median)
  );

  return calculateMedian(deviations);
}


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
   DETECTION RULE HELPERS
========================================================= */

function usesAbsoluteDeviation(config) {
  return (
    typeof config.minimumDeviation === "number" &&
    Number.isFinite(config.minimumDeviation)
  );
}


function isAnomalyDetected({
  absoluteScore,
  deviation,
  config,
}) {
  /*
    Temperature and humidity:
    Only trigger when the meaningful absolute deviation
    threshold is reached.

    A 1°C or 2°C fluctuation will not trigger an anomaly,
    even if its Modified Z-Score is high.
  */

  if (usesAbsoluteDeviation(config)) {
    return deviation >= config.minimumDeviation;
  }

  /*
    All other metrics continue using the original
    Modified Z-Score detection.
  */

  return absoluteScore >= ANOMALY_THRESHOLD;
}


function isAnomalyRecovered({
  absoluteScore,
  deviation,
  config,
}) {
  /*
    Temperature and humidity:
    Resolve an active anomaly when the deviation
    returns to the recovery threshold.
  */

  if (usesAbsoluteDeviation(config)) {
    return deviation <= config.recoveryDeviation;
  }

  /*
    Other metrics retain the original recovery threshold.
  */

  return absoluteScore <= RECOVERY_THRESHOLD;
}


function getDetectionThreshold(config) {
  return usesAbsoluteDeviation(config)
    ? config.minimumDeviation
    : ANOMALY_THRESHOLD;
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

  const severity = getSeverity(anomalyScore);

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

    threshold: getDetectionThreshold(metricConfig),

    sampleCount,

    severity,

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


  /* -----------------------------------------------
     CHECK EXISTING ACTIVE INCIDENT
  ----------------------------------------------- */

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
      eventId: existing._id,
      severity,
      score: anomalyScore,
    };
  }


  /* -----------------------------------------------
     CREATE NEW INCIDENT

     Report status starts as pending.
     Gemini will process this event only once.
  ----------------------------------------------- */

  try {
    const createdEvent = await AnomalyEvent.create({
      ...activeFilter,

      ...eventData,

      firstDetectedAt: detectedAt,

      occurrences: 1,

      aiReport: {
        status: "pending",

        analysisSnapshot: {
          observedValue,

          baselineMedian: median,

          anomalyScore,

          modifiedZScore: score,

          direction,

          sampleCount,

          detectedAt,
        },
      },
    });

    return {
      created: true,
      updated: false,
      eventId: createdEvent._id,
      severity,
      score: anomalyScore,
    };

  } catch (error) {

    /* ---------------------------------------------
       HANDLE DUPLICATE ACTIVE INCIDENT
    --------------------------------------------- */

    if (error.code !== 11000) {
      throw error;
    }

    const updatedEvent = await AnomalyEvent.findOneAndUpdate(
      activeFilter,

      {
        $set: eventData,

        $inc: {
          occurrences: 1,
        },
      },

      {
        returnDocument: "after",
      }
    )
      .select("_id")
      .lean();

    return {
      created: false,
      updated: true,
      eventId: updatedEvent?._id,
      severity,
      score: anomalyScore,
    };
  }
}


/* =========================================================
   GEMINI REPORT GENERATION AND STORAGE
========================================================= */

async function generateAndStoreGeminiReport({
  eventId,
  anomalyContext,
  geminiReportService,
}) {
  try {

    /* ---------------------------------------------
       CLAIM REPORT GENERATION
    --------------------------------------------- */

    const claim = await AnomalyEvent.updateOne(
      {
        _id: eventId,
        "aiReport.status": "pending",
      },

      {
        $set: {
          "aiReport.status": "generating",

          "aiReport.attemptedAt": new Date(),

          "aiReport.errorMessage": "",
        },
      }
    );

    if (claim.modifiedCount === 0) {
      console.log(
        "[GEMINI] Report generation skipped.",
        {
          eventId: String(eventId),
          reason: "REPORT_ALREADY_CLAIMED",
        }
      );

      return;
    }


    /* ---------------------------------------------
       CALL GEMINI API
    --------------------------------------------- */

    console.log(
      "[GEMINI] Analyzing anomaly...",
      {
        eventId: String(eventId),
        device: anomalyContext.deviceId,
        metric: anomalyContext.metricKey,
      }
    );

    const report =
      await geminiReportService.generateReport(
        anomalyContext
      );


    /* ---------------------------------------------
       SAVE GENERATED REPORT
    --------------------------------------------- */

    await AnomalyEvent.updateOne(
      {
        _id: eventId,

        "aiReport.status": "generating",
      },

      {
        $set: {
          "aiReport.status": "generated",

          "aiReport.title": report.title,

          "aiReport.summary": report.summary,

          "aiReport.possibleCauses":
            report.possibleCauses,

          "aiReport.recommendedActions":
            report.recommendedActions,

          "aiReport.impact": report.impact,

          "aiReport.confidence":
            report.confidence,

          "aiReport.severityAssessment":
            report.severityAssessment,

          "aiReport.limitations":
            report.limitations,

          "aiReport.model": report.model,

          "aiReport.generatedAt":
            report.generatedAt,

          "aiReport.errorMessage": "",
        },
      }
    );

    console.log(
      "[GEMINI] Report saved successfully.",
      {
        eventId: String(eventId),
        device: anomalyContext.deviceId,
        metric: anomalyContext.metricKey,
      }
    );

  } catch (error) {

    /* ---------------------------------------------
       GEMINI FAILURE
    --------------------------------------------- */

    console.error(
      "[GEMINI] Report generation failed.",
      {
        eventId: String(eventId),
        error: error.message,
      }
    );

    try {
      await AnomalyEvent.updateOne(
        {
          _id: eventId,

          "aiReport.status": "generating",
        },

        {
          $set: {
            "aiReport.status": "failed",

            "aiReport.errorMessage":
              "Gemini report generation failed. Check backend logs and retry later.",
          },
        }
      );

    } catch (databaseError) {
      console.error(
        "[GEMINI] Failed to update report status:",
        databaseError.message
      );
    }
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

  const geminiReportService =
    createGeminiAnomalyReportService();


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


      const baselineValues = historicalDocuments
        .map((document) =>
          getHistoricalMetric(document, metricKey)
        )
        .filter((value) => value !== null)
        .slice(0, MAX_BASELINE_SAMPLES);


      // Wait until sufficient historical data exists.
      if (
        baselineValues.length < MIN_BASELINE_SAMPLES
      ) {
        continue;
      }

      analyzedMetrics += 1;


      /* ---------------------------------------------
         CALCULATE HISTORICAL BASELINE
      --------------------------------------------- */

      const median = calculateMedian(baselineValues);

      const mad = calculateMAD(
        baselineValues,
        median
      );


      /* ---------------------------------------------
         CALCULATE DEVIATION
      --------------------------------------------- */

      const deviation = Math.abs(
        observedValue - median
      );


      /* ---------------------------------------------
         CALCULATE MODIFIED Z-SCORE
      --------------------------------------------- */

      const score = calculateModifiedZScore(
        observedValue,
        median,
        mad,
        metricConfig.noiseFloor
      );

      const absoluteScore = Math.abs(score);


      /* ---------------------------------------------
         SELECT DETECTION STRATEGY
      --------------------------------------------- */

      const absoluteDeviationMode =
        usesAbsoluteDeviation(metricConfig);


      const anomalyDetected = isAnomalyDetected({
        absoluteScore,
        deviation,
        config: metricConfig,
      });


      /* ---------------------------------------------
         DETECT ANOMALY
      --------------------------------------------- */

      if (anomalyDetected) {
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

          deviation,

          score: absoluteScore,

          severity: result.severity,

          direction: score >= 0 ? "high" : "low",

          detectionMethod: absoluteDeviationMode
            ? "absolute_deviation"
            : "modified_z_score",

          created: result.created,

          updated: result.updated,

          reportStatus: result.created
            ? "pending"
            : undefined,
        };


        detectedAnomalies.push(anomaly);


        console.warn("[AI ANOMALY] Detected", {
          device: deviceId,
          sensor: sensorName,
          metric: metricKey,

          value: observedValue,

          baseline: median,

          deviation: Number(deviation.toFixed(2)),

          score: Number(absoluteScore.toFixed(2)),

          detectionMethod: anomaly.detectionMethod,

          threshold: getDetectionThreshold(metricConfig),

          severity: result.severity,

          newIncident: result.created,
        });


        /* -------------------------------------------
           GENERATE GEMINI REPORT ONLY FOR NEW EVENTS

           Statistical detection happens first.
           Gemini explains the detected incident.
        ------------------------------------------- */

        if (result.created && result.eventId) {
          const anomalyContext = {
            deviceId,

            deviceName:
              device.name || "IoT Device",

            sensorId,

            sensorName,

            metricKey,

            metricLabel: metricConfig.label,

            unit: metricConfig.unit,

            observedValue,

            baselineMedian: median,

            anomalyScore: absoluteScore,

            modifiedZScore: score,

            sampleCount: baselineValues.length,

            direction:
              score >= 0 ? "high" : "low",

            severity: result.severity,

            occurrences: 1,

            detectedAt: receivedAt,
          };


          void generateAndStoreGeminiReport({
            eventId: result.eventId,

            anomalyContext,

            geminiReportService,
          });
        }

        continue;
      }


      /* ---------------------------------------------
         RESOLVE PREVIOUS ANOMALY

         Absolute-deviation metrics use their own
         recovery threshold.

         Other metrics retain Modified Z-Score
         recovery behaviour.
      --------------------------------------------- */

      const recovered = isAnomalyRecovered({
        absoluteScore,
        deviation,
        config: metricConfig,
      });


      if (recovered) {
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

            baseline: median,

            deviation: Number(deviation.toFixed(2)),
          });
        }
      }
    }


    /* -----------------------------------------------
       ANALYSIS RESULT
    ----------------------------------------------- */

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