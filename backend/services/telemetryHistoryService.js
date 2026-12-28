const Device = require("../models/device");
const TelemetryReading = require("../models/telemetryReading");

/* =========================================================
   SUPPORTED SENSOR METRICS
========================================================= */

const SUPPORTED_METRICS = [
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
];


/* =========================================================
   OBJECT SANITIZATION
========================================================= */

function sanitizeOutputs(value) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return {};
  }

  const result = {};

  for (const [key, state] of Object.entries(value)) {
    if (
      /^[a-zA-Z0-9_-]{1,32}$/.test(key) &&
      typeof state === "boolean"
    ) {
      result[key] = state;
    }
  }

  return result;
}


function sanitizePwmOutputs(value) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return {};
  }

  const result = {};

  for (const [key, level] of Object.entries(value)) {
    if (
      /^[a-zA-Z0-9_-]{1,32}$/.test(key) &&
      typeof level === "number" &&
      Number.isFinite(level) &&
      level >= 0 &&
      level <= 100
    ) {
      result[key] = level;
    }
  }

  return result;
}


/* =========================================================
   METRIC NORMALIZATION
========================================================= */

function sanitizeMetrics(reading) {
  const metrics = {};

  for (const key of SUPPORTED_METRICS) {
    const value = reading[key];

    if (
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      metrics[key] = value;
    }
  }

  return metrics;
}


/* =========================================================
   TELEMETRY HISTORY SERVICE
========================================================= */

function createTelemetryHistoryService() {

  /* =======================================================
     SAVE HISTORICAL READING
  ======================================================= */

  async function saveReading(reading) {
    if (
      !reading ||
      typeof reading !== "object" ||
      Array.isArray(reading)
    ) {
      throw new Error(
        "Invalid telemetry reading."
      );
    }


    /* -----------------------------------------------
       DEVICE ID
    ----------------------------------------------- */

    const deviceId =
      typeof reading.device_id === "string"
        ? reading.device_id.trim()
        : "";

    if (
      !/^[a-zA-Z0-9_-]{1,64}$/.test(deviceId)
    ) {
      throw new Error(
        "Invalid telemetry device ID."
      );
    }


    /* -----------------------------------------------
       SENSOR INFORMATION
    ----------------------------------------------- */

    const sensorId =
      typeof reading.sensor_id === "string" &&
      reading.sensor_id.trim()
        ? reading.sensor_id.trim()
        : "default";

    const sensorName =
      typeof reading.sensor === "string" &&
      reading.sensor.trim()
        ? reading.sensor.trim()
        : "Sensor";


    /* -----------------------------------------------
       VERIFY DEVICE REGISTRATION AND OWNERSHIP
    ----------------------------------------------- */

    const device = await Device.findOne({
      deviceId,
      status: "active",
    })
      .select("owner name deviceId")
      .lean();

    if (!device) {
      return {
        saved: false,
        reason: "DEVICE_NOT_REGISTERED_OR_INACTIVE",
      };
    }


    /* -----------------------------------------------
       EXTRACT VALID SENSOR METRICS
    ----------------------------------------------- */

    const metrics = sanitizeMetrics(reading);

    if (Object.keys(metrics).length === 0) {
      return {
        saved: false,
        reason: "NO_SUPPORTED_METRICS",
      };
    }


    /* -----------------------------------------------
       VALIDATE RECEIVED TIMESTAMP
    ----------------------------------------------- */

    const receivedAt = reading.received_at
      ? new Date(reading.received_at)
      : new Date();

    if (Number.isNaN(receivedAt.getTime())) {
      throw new Error(
        "Invalid telemetry timestamp."
      );
    }


    /* -----------------------------------------------
       SAVE HISTORICAL READING
    ----------------------------------------------- */

    const historicalReading =
      await TelemetryReading.create({
        owner: device.owner,

        deviceId: device.deviceId,

        deviceName:
          device.name ||
          reading.device_name ||
          deviceId,

        sensorId,

        sensorName,

        metrics,

        outputs: sanitizeOutputs(
          reading.outputs
        ),

        pwmOutputs: sanitizePwmOutputs(
          reading.pwm_outputs
        ),

        samplingIntervalSeconds:
          typeof reading.sampling_interval_seconds === "number" &&
          Number.isFinite(reading.sampling_interval_seconds) &&
          reading.sampling_interval_seconds >= 0
            ? reading.sampling_interval_seconds
            : null,

        autoOffSeconds:
          typeof reading.auto_off_seconds === "number" &&
          Number.isFinite(reading.auto_off_seconds) &&
          reading.auto_off_seconds >= 0
            ? reading.auto_off_seconds
            : 0,

        receivedAt,
      });


    /* -----------------------------------------------
       UPDATE DEVICE LAST SEEN

       $max ensures an older telemetry timestamp
       cannot overwrite a newer lastSeenAt value.
    ----------------------------------------------- */

    try {
      await Device.updateOne(
        {
          _id: device._id,
          status: "active",
        },
        {
          $max: {
            lastSeenAt: receivedAt,
          },
        }
      );

    } catch (error) {
      console.error(
        "[HISTORY] Failed to update device lastSeenAt:",
        {
          device: deviceId,
          error: error.message,
        }
      );
    }


    /* -----------------------------------------------
       RETURN RESULT
    ----------------------------------------------- */

    return {
      saved: true,
      id: historicalReading._id,
      deviceId,
      sensorId,
      lastSeenAt: receivedAt,
    };
  }


  /* =======================================================
     EXPORT SERVICE METHODS
  ======================================================= */

  return {
    saveReading,
  };
}

module.exports = createTelemetryHistoryService;