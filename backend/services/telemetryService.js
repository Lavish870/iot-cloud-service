const SENSOR_FIELD_ALIASES = {
  temperature_c: [
    "temperature_c",
    "temperature",
    "temp_c",
    "temp",
  ],

  humidity_percent: [
    "humidity_percent",
    "humidity",
    "relative_humidity",
  ],

  pressure_hpa: [
    "pressure_hpa",
    "pressure",
  ],

  voltage_v: [
    "voltage_v",
    "voltage",
    "battery_voltage",
  ],

  air_quality_ppm: [
    "air_quality_ppm",
    "air_quality",
    "co2_ppm",
    "ppm",
  ],

  light_lux: [
    "light_lux",
    "light",
    "illuminance",
  ],

  soil_moisture_percent: [
    "soil_moisture_percent",
    "soil_moisture",
  ],

  health_score: [
    "health_score",
    "device_health",
  ],

  battery_percent: [
    "battery_percent",
    "battery_level",
  ],

  signal_strength_dbm: [
    "signal_strength_dbm",
    "rssi",
  ],
};

/* =========================================================
   TELEMETRY SERVICE
========================================================= */

function createTelemetryService({
  offlineAfterMs = 30000,
  evaluateAutomationRules,
  publishDeviceCommand,
  saveHistoricalReading,
  analyzeAnomaly,
} = {}) {
  const latestReadings = new Map();

  // Sequential processing queue for each sensor.
  const sensorProcessingQueues = new Map();

  // ------------------------------------------------
  // SENSOR FIELD NORMALIZATION
  // ------------------------------------------------

  function normalizeSensorFields(data) {
    const nestedReadings =
      data.readings &&
      typeof data.readings === "object" &&
      !Array.isArray(data.readings)
        ? data.readings
        : {};

    const source = {
      ...data,
      ...nestedReadings,
    };

    const normalized = {};

    for (const [canonicalKey, aliases] of Object.entries(
      SENSOR_FIELD_ALIASES
    )) {
      const matchedAlias = aliases.find(
        (alias) =>
          typeof source[alias] === "number" &&
          Number.isFinite(source[alias])
      );

      if (matchedAlias) {
        normalized[canonicalKey] = source[matchedAlias];
      }
    }

    // Support generic metric payloads.
    if (
      typeof source.metric_key === "string" &&
      typeof source.value === "number" &&
      Number.isFinite(source.value)
    ) {
      const requestedKey = source.metric_key.trim();

      for (const [canonicalKey, aliases] of Object.entries(
        SENSOR_FIELD_ALIASES
      )) {
        if (
          canonicalKey === requestedKey ||
          aliases.includes(requestedKey)
        ) {
          normalized[canonicalKey] = source.value;
          break;
        }
      }
    }

    return normalized;
  }

  // ------------------------------------------------
  // ACTUATOR STATE NORMALIZATION
  // ------------------------------------------------

  function normalizeOutputStates(value) {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      return {};
    }

    const outputs = {};

    for (const [key, state] of Object.entries(value)) {
      if (
        /^[a-zA-Z0-9_-]{1,32}$/.test(key) &&
        typeof state === "boolean"
      ) {
        outputs[key] = state;
      }
    }

    return outputs;
  }

  function normalizePwmOutputs(value) {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      return {};
    }

    const outputs = {};

    for (const [key, level] of Object.entries(value)) {
      if (
        /^[a-zA-Z0-9_-]{1,32}$/.test(key) &&
        typeof level === "number" &&
        Number.isFinite(level) &&
        level >= 0 &&
        level <= 100
      ) {
        outputs[key] = level;
      }
    }

    return outputs;
  }

  // ------------------------------------------------
  // CONNECTION STATUS
  // ------------------------------------------------

  function addConnectionStatus(reading, now = Date.now()) {
    const receivedAt = Date.parse(reading.received_at);

    const ageMs = Number.isFinite(receivedAt)
      ? Math.max(0, now - receivedAt)
      : Number.POSITIVE_INFINITY;

    const isConnected = ageMs <= offlineAfterMs;

    return {
      ...reading,

      is_connected: isConnected,

      connection_status: isConnected
        ? "online"
        : "offline",

      last_seen_seconds: Number.isFinite(ageMs)
        ? Math.floor(ageMs / 1000)
        : null,
    };
  }

  // ------------------------------------------------
  // HISTORICAL STORAGE + ANOMALY DETECTION
  // ------------------------------------------------

  function processHistoricalAndAnomaly(reading) {
    const sensorKey =
      `${reading.device_id}::${reading.sensor_id}`;

    const previousTask =
      sensorProcessingQueues.get(sensorKey) ||
      Promise.resolve();

    const nextTask = previousTask
      .catch(() => undefined)

      .then(async () => {

        // --------------------------------------------
        // SAVE HISTORICAL READING
        // --------------------------------------------

        if (typeof saveHistoricalReading === "function") {
          try {
            const result = await saveHistoricalReading(reading);

            if (result?.saved === false) {
              console.warn(
                "[HISTORY] Reading was not saved:",
                {
                  device: reading.device_id,
                  reason: result.reason,
                }
              );
            }
          } catch (error) {
            console.error(
              "[HISTORY] Failed to save telemetry:",
              {
                device: reading.device_id,
                sensor: reading.sensor,
                error: error.message,
              }
            );
          }
        }

        // --------------------------------------------
        // AI ANOMALY DETECTION
        // --------------------------------------------

        if (typeof analyzeAnomaly === "function") {
          try {
            await analyzeAnomaly(reading);
          } catch (error) {
            console.error(
              "[AI ANOMALY] Detection failed:",
              {
                device: reading.device_id,
                sensor: reading.sensor,
                error: error.message,
              }
            );
          }
        }
      })

      .finally(() => {
        // Remove completed queues to avoid unnecessary memory usage.
        if (
          sensorProcessingQueues.get(sensorKey) === nextTask
        ) {
          sensorProcessingQueues.delete(sensorKey);
        }
      });

    sensorProcessingQueues.set(sensorKey, nextTask);
  }

  // ------------------------------------------------
  // PROCESS MQTT TELEMETRY
  // ------------------------------------------------

  function processTelemetry(topic, message) {
    const data = JSON.parse(message.toString());

    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data)
    ) {
      console.warn("[MQTT] Invalid telemetry payload.");
      return;
    }

    const topicParts = topic.split("/");

    const topicDeviceId =
      topicParts[0] === "cura" &&
      topicParts[1] === "devices" &&
      topicParts[3] === "telemetry"
        ? topicParts[2]
        : null;

    const payloadDeviceId =
      typeof data.device_id === "string"
        ? data.device_id.trim()
        : "";

    const deviceId = (
      topicDeviceId || payloadDeviceId
    ).trim();

    if (!deviceId || deviceId.length > 128) {
      console.warn("[MQTT] Missing or invalid device ID.");
      return;
    }

    if (
      topicDeviceId &&
      payloadDeviceId &&
      topicDeviceId !== payloadDeviceId
    ) {
      console.warn(
        `[MQTT] Device ID mismatch. Using topic ID "${topicDeviceId}".`
      );
    }

    const sensorName = String(
      data.sensor_name ||
      data.sensor ||
      data.sensor_type ||
      "Sensor"
    )
      .trim()
      .slice(0, 80);

    const sensorIdentity = String(
      data.sensor_id ||
      data.sensor ||
      data.sensor_type ||
      data.sensor_name ||
      "default"
    )
      .trim()
      .slice(0, 80);

    const sensorValues = normalizeSensorFields(data);

    if (Object.keys(sensorValues).length === 0) {
      console.warn(
        `[MQTT] No supported numeric telemetry for ${deviceId}/${sensorName}.`
      );
      return;
    }

    const readingId = `${deviceId}::${sensorIdentity}`;

    const reading = {
      reading_id: readingId,
      device_id: deviceId,

      device_name:
        typeof data.device_name === "string" &&
        data.device_name.trim()
          ? data.device_name.trim().slice(0, 120)
          : `${deviceId} · ${sensorName}`,

      sensor_id: sensorIdentity,
      sensor: sensorName,

      ...sensorValues,

      outputs: normalizeOutputStates(data.outputs),

      pwm_outputs: normalizePwmOutputs(data.pwm_outputs),

      sampling_interval_seconds:
        typeof data.sampling_interval_seconds === "number" &&
        Number.isFinite(data.sampling_interval_seconds)
          ? data.sampling_interval_seconds
          : null,

      auto_off_seconds:
        typeof data.auto_off_seconds === "number" &&
        Number.isFinite(data.auto_off_seconds)
          ? data.auto_off_seconds
          : 0,

      received_at: new Date().toISOString(),
    };

    // ----------------------------------------------
    // UPDATE LIVE READING
    // ----------------------------------------------

    latestReadings.set(readingId, reading);

    // ----------------------------------------------
    // HISTORICAL STORAGE + ANOMALY DETECTION
    // ----------------------------------------------

    processHistoricalAndAnomaly(reading);

    // ----------------------------------------------
    // AUTOMATION ENGINE
    // ----------------------------------------------

    if (typeof evaluateAutomationRules === "function") {
      void evaluateAutomationRules({
        deviceId,
        reading,
        publishDeviceCommand,
      }).catch((error) => {
        console.error(
          "[AUTOMATION] Evaluation failed:",
          error.message
        );
      });
    }

    // ----------------------------------------------
    // TELEMETRY LOG
    // ----------------------------------------------

    console.log("[MQTT] Telemetry received", {
      device: deviceId,
      sensor: sensorName,
      measurements: sensorValues,
    });
  }

  // ------------------------------------------------
  // DEVICE SNAPSHOTS
  // ------------------------------------------------

  function getDeviceSnapshots() {
    const latestByDevice = new Map();

    for (const reading of latestReadings.values()) {
      const current = latestByDevice.get(reading.device_id);

      if (
        !current ||
        Date.parse(reading.received_at) >
          Date.parse(current.received_at)
      ) {
        latestByDevice.set(reading.device_id, reading);
      }
    }

    return Array.from(latestByDevice.values())
      .map((reading) => addConnectionStatus(reading))
      .sort((a, b) =>
        String(a.device_name).localeCompare(
          String(b.device_name)
        )
      );
  }

  // ------------------------------------------------
  // DEVICE ONLINE STATUS
  // ------------------------------------------------

  function isDeviceOnline(deviceId) {
    return getDeviceSnapshots().some(
      (device) =>
        device.device_id === deviceId &&
        device.is_connected
    );
  }

  // ------------------------------------------------
  // LATEST READING QUERIES
  // ------------------------------------------------

  function getLatestReadings(now = Date.now()) {
    return Array.from(latestReadings.values()).map(
      (reading) => addConnectionStatus(reading, now)
    );
  }

  function getReadingsForDevice(deviceId, now = Date.now()) {
    const directReading = latestReadings.get(deviceId);

    const matches = directReading
      ? [directReading]
      : Array.from(latestReadings.values()).filter(
          (reading) => reading.device_id === deviceId
        );

    return matches.map((reading) =>
      addConnectionStatus(reading, now)
    );
  }

  // ------------------------------------------------
  // EXPORT SERVICE METHODS
  // ------------------------------------------------

  return {
    processTelemetry,
    getDeviceSnapshots,
    getLatestReadings,
    getReadingsForDevice,
    isDeviceOnline,
  };
}

module.exports = createTelemetryService;