
const DEVICE_PREFIX = "demo_";

const DEFAULT_STATE = {
  outputs: {
    relay_1: false,
  },
  pwm_outputs: {
    pwm_1: 25,
  },
  sampling_interval_seconds: 5,
  auto_off_seconds: 0,
};

function createDemoSensorService({
  evaluateAutomationRules,
} = {}) {
  const sensors = new Map();

  // ------------------------------------------------
  // HELPERS
  // ------------------------------------------------

  function getDeviceId(ownerId) {
    return `${DEVICE_PREFIX}${String(ownerId)}`;
  }

  function isValidOwnerId(ownerId) {
    return /^[a-zA-Z0-9_-]{1,50}$/.test(
      String(ownerId || "")
    );
  }

  function getOwnerFromDeviceId(deviceId) {
    if (
      typeof deviceId !== "string" ||
      !deviceId.startsWith(DEVICE_PREFIX)
    ) {
      return null;
    }

    const ownerId = deviceId.slice(DEVICE_PREFIX.length);

    return isValidOwnerId(ownerId) ? ownerId : null;
  }

  function round(value, decimals = 1) {
    return Number(value.toFixed(decimals));
  }

  function randomNoise(amount) {
    return (Math.random() - 0.5) * amount;
  }

  function clearAutoOffTimer(sensor) {
    if (sensor.autoOffTimer) {
      clearTimeout(sensor.autoOffTimer);
      sensor.autoOffTimer = null;
    }
  }

  // ------------------------------------------------
  // CREATE SENSOR
  // ------------------------------------------------

  function createSensor(ownerId) {
    const now = Date.now();

    const sensor = {
      ownerId: String(ownerId),
      deviceId: getDeviceId(ownerId),
      startedAt: now,
      tick: 0,
      reading: null,
      sampleTimer: null,
      autoOffTimer: null,
      ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    };

    sensors.set(sensor.ownerId, sensor);

    updateReading(sensor);
    scheduleNextReading(sensor);

    console.log("[DEMO SENSOR] Created", {
      deviceId: sensor.deviceId,
      ownerId: sensor.ownerId,
    });

    return sensor;
  }

  function getSensor(ownerId) {
    if (!isValidOwnerId(ownerId)) {
      throw new Error("Invalid demo sensor owner.");
    }

    const key = String(ownerId);

    return sensors.get(key) || createSensor(key);
  }

  // ------------------------------------------------
  // GENERATE SENSOR VALUES
  // ------------------------------------------------

  function buildReading(sensor) {
    const time = Date.now();
    const elapsed = (time - sensor.startedAt) / 1000;

    const temperature = round(
      25.5 +
      Math.sin(elapsed / 35) * 2.3 +
      randomNoise(0.6),
      1
    );

    const humidity = round(
      56 -
      (temperature - 25.5) * 1.4 +
      randomNoise(2),
      1
    );

    const pressure = round(
      1013.2 +
      Math.sin(elapsed / 60) * 3 +
      randomNoise(0.8),
      1
    );

    const voltage = round(
      3.82 + Math.sin(elapsed / 90) * 0.04,
      2
    );

    const airQuality = Math.round(
      430 +
      Math.sin(elapsed / 25) * 85 +
      randomNoise(25)
    );

    const light = Math.max(
      20,
      Math.round(
        580 +
        Math.sin(elapsed / 45) * 420 +
        randomNoise(30)
      )
    );

    const soilMoisture = round(
      48 + Math.sin(elapsed / 120) * 2,
      1
    );

    const healthScore = Math.max(
      70,
      Math.min(
        100,
        Math.round(
          97 -
          Math.max(0, temperature - 29) * 2 -
          Math.max(0, airQuality - 600) / 100
        )
      )
    );

    const battery = Math.max(
      80,
      round(
        96 - (elapsed / 3600) * 0.05,
        1
      )
    );

    const signal = Math.round(
      -56 + randomNoise(6)
    );

    return {
      reading_id: `${sensor.deviceId}::demo-sensor-01`,
      device_id: sensor.deviceId,
      device_name: "CURA Demo Sensor",

      sensor_id: "demo-sensor-01",
      sensor: "Environmental Sensor",
      device_type: "demo",
      source: "demo",

      temperature_c: temperature,
      humidity_percent: humidity,
      pressure_hpa: pressure,
      voltage_v: voltage,
      air_quality_ppm: airQuality,
      light_lux: light,
      soil_moisture_percent: soilMoisture,
      health_score: healthScore,
      battery_percent: battery,
      signal_strength_dbm: signal,

      outputs: { ...sensor.outputs },
      pwm_outputs: { ...sensor.pwm_outputs },

      sampling_interval_seconds:
        sensor.sampling_interval_seconds,

      auto_off_seconds: sensor.auto_off_seconds,

      received_at: new Date(time).toISOString(),

      is_connected: true,
      connection_status: "online",
      last_seen_seconds: 0,
    };
  }

  // ------------------------------------------------
  // UPDATE READINGS
  // ------------------------------------------------

  function updateReading(sensor) {
    sensor.tick += 1;

    sensor.reading = buildReading(sensor);

    if (typeof evaluateAutomationRules === "function") {
      void evaluateAutomationRules({
        deviceId: sensor.deviceId,
        reading: sensor.reading,
        publishDeviceCommand: applyAutomationCommand,
      }).catch((error) => {
        console.error(
          "[DEMO SENSOR] Automation error:",
          error.message
        );
      });
    }

    return sensor.reading;
  }

  // ------------------------------------------------
  // READING SCHEDULER
  // ------------------------------------------------

  function scheduleNextReading(sensor) {
    if (sensor.sampleTimer) {
      clearTimeout(sensor.sampleTimer);
    }

    const interval =
      sensor.sampling_interval_seconds * 1000;

    sensor.sampleTimer = setTimeout(() => {
      updateReading(sensor);
      scheduleNextReading(sensor);
    }, interval);

    sensor.sampleTimer.unref?.();
  }

  // ------------------------------------------------
  // AUTO OFF
  // ------------------------------------------------

  function scheduleAutoOff(sensor, seconds) {
    clearAutoOffTimer(sensor);

    if (!seconds || seconds <= 0) {
      return;
    }

    sensor.autoOffTimer = setTimeout(() => {
      sensor.outputs.relay_1 = false;
      sensor.auto_off_seconds = 0;
      sensor.autoOffTimer = null;

      updateReading(sensor);

      console.log(
        "[DEMO SENSOR] Relay automatically switched OFF",
        sensor.deviceId
      );
    }, seconds * 1000);

    sensor.autoOffTimer.unref?.();
  }

  // ------------------------------------------------
  // APPLY SIMULATED COMMAND
  // ------------------------------------------------

  function applyCommand(ownerId, deviceId, command) {
    const sensor = getSensor(ownerId);

    if (sensor.deviceId !== deviceId) {
      throw new Error(
        "Demo device does not belong to this admin."
      );
    }

    if (!command || typeof command !== "object") {
      throw new Error("Invalid demo command.");
    }

    switch (command.type) {
      case "output": {
        if (command.outputId !== "relay_1") {
          throw new Error("Unsupported demo output.");
        }

        sensor.outputs.relay_1 = command.state;

        sensor.auto_off_seconds = command.state
          ? Number(command.autoOffSeconds) || 0
          : 0;

        scheduleAutoOff(
          sensor,
          sensor.auto_off_seconds
        );

        break;
      }

      case "pwm": {
        if (
          command.outputId !== "pwm_1" ||
          !Number.isFinite(command.value) ||
          command.value < 0 ||
          command.value > 100
        ) {
          throw new Error("Invalid demo PWM command.");
        }

        sensor.pwm_outputs.pwm_1 = command.value;

        break;
      }

      case "sampling_interval": {
        const seconds = Number(command.seconds);

        if (
          !Number.isInteger(seconds) ||
          seconds < 1 ||
          seconds > 3600
        ) {
          throw new Error(
            "Invalid demo sampling interval."
          );
        }

        sensor.sampling_interval_seconds = seconds;

        break;
      }

      case "auto_off": {
        if (command.outputId !== "relay_1") {
          throw new Error("Unsupported demo output.");
        }

        const seconds = Number(command.seconds);

        if (
          !Number.isInteger(seconds) ||
          seconds < 0 ||
          seconds > 86400
        ) {
          throw new Error("Invalid demo auto-off value.");
        }

        sensor.auto_off_seconds = seconds;

        if (sensor.outputs.relay_1) {
          scheduleAutoOff(sensor, seconds);
        }

        break;
      }

      default:
        throw new Error(
          "Unsupported demo sensor command."
        );
    }

    const reading = updateReading(sensor);

    // Keep the scheduler aligned with the new sample interval.
    if (command.type === "sampling_interval") {
      scheduleNextReading(sensor);
    }

    console.log("[DEMO SENSOR] Simulated command", {
      deviceId,
      command,
    });

    return reading;
  }

  // ------------------------------------------------
  // AUTOMATION COMMAND ROUTING
  // ------------------------------------------------

  function applyAutomationCommand(deviceId, command) {
    const ownerId = getOwnerFromDeviceId(deviceId);

    if (!ownerId || !sensors.has(ownerId)) {
      return Promise.reject(
        new Error("Demo sensor is not available.")
      );
    }

    try {
      applyCommand(ownerId, deviceId, command);
      return Promise.resolve();
    } catch (error) {
      return Promise.reject(error);
    }
  }

  // ------------------------------------------------
  // PUBLIC READING METHODS
  // ------------------------------------------------

  function getReading(ownerId) {
    return getSensor(ownerId).reading;
  }

  function getReadings(ownerId) {
    return [getReading(ownerId)];
  }

  function getDeviceSnapshots(ownerId) {
    return [getReading(ownerId)];
  }

  function isDemoDevice(deviceId, ownerId) {
    const parsedOwnerId = getOwnerFromDeviceId(deviceId);

    if (!parsedOwnerId) {
      return false;
    }

    if (
      ownerId !== undefined &&
      parsedOwnerId !== String(ownerId)
    ) {
      return false;
    }

    return sensors.has(parsedOwnerId);
  }

  function isDeviceOnline(deviceId, ownerId) {
    return isDemoDevice(deviceId, ownerId);
  }

  // ------------------------------------------------
  // SHUTDOWN
  // ------------------------------------------------

  function stop() {
    for (const sensor of sensors.values()) {
      if (sensor.sampleTimer) {
        clearTimeout(sensor.sampleTimer);
      }

      clearAutoOffTimer(sensor);
    }

    sensors.clear();

    console.log("[DEMO SENSOR] Simulation stopped.");
  }

  return {
    getDeviceId,
    getReading,
    getReadings,
    getDeviceSnapshots,
    isDemoDevice,
    isDeviceOnline,
    applyCommand,
    applyAutomationCommand,
    stop,
  };
}

module.exports = createDemoSensorService;