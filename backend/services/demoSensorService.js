
const DEVICE_PREFIX = "demo_";

const DEFAULT_STATE = {
  relay_1: false,
  pwm_1: 25,
  sampling_interval_seconds: 3,
  auto_off_seconds: 0,
};

function createDemoSensorService({
  evaluateAutomationRules,
} = {}) {
  const sensors = new Map();

  // --------------------------------------------------
  // HELPERS
  // --------------------------------------------------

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

    return isValidOwnerId(ownerId)
      ? ownerId
      : null;
  }

  function round(value, decimals = 1) {
    return Number(value.toFixed(decimals));
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function randomNoise(amount) {
    return (Math.random() - 0.5) * amount;
  }

  function wave(elapsed, period, phase = 0) {
    return Math.sin(
      (elapsed / period) * Math.PI * 2 + phase
    );
  }

  function clearAutoOffTimer(sensor) {
    if (sensor.autoOffTimer) {
      clearTimeout(sensor.autoOffTimer);
      sensor.autoOffTimer = null;
    }
  }

  // --------------------------------------------------
  // CREATE DEMO SENSOR
  // --------------------------------------------------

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

      outputs: {
        relay_1: DEFAULT_STATE.relay_1,
      },

      pwm_outputs: {
        pwm_1: DEFAULT_STATE.pwm_1,
      },

      sampling_interval_seconds:
        DEFAULT_STATE.sampling_interval_seconds,

      auto_off_seconds:
        DEFAULT_STATE.auto_off_seconds,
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

  // --------------------------------------------------
  // GENERATE LIVE SENSOR READINGS
  // --------------------------------------------------

  function buildReading(sensor) {
    const time = Date.now();

    const elapsed =
      (time - sensor.startedAt) / 1000;

    const tick = sensor.tick;

    // Each metric has its own movement pattern.
    // Small random variations make the simulation
    // feel less repetitive.

    // 1. Temperature: 21°C - 30°C
    const temperature = round(
      25 +
      wave(elapsed, 19, 0.2) * 3.2 +
      randomNoise(0.65),
      1
    );

    // 2. Humidity: 40% - 70%
    const humidity = round(
      55 -
      wave(elapsed, 27, 0.8) * 8 +
      randomNoise(1.4),
      1
    );

    // 3. Atmospheric pressure: approximately 1008-1018 hPa
    const pressure = round(
      1013 +
      wave(elapsed, 38, 1.2) * 4.2 +
      randomNoise(0.9),
      1
    );

    // 4. Sensor voltage: approximately 3.65V - 3.95V
    const voltage = round(
      3.8 +
      wave(elapsed, 24, 0.5) * 0.105 +
      randomNoise(0.025),
      2
    );

    // 5. Air quality: approximately 320-680 ppm
    const airQuality = Math.round(
      490 +
      wave(elapsed, 16, 2) * 145 +
      randomNoise(24)
    );

    // 6. Ambient light: approximately 80-900 lux
    const light = Math.round(
      490 +
      wave(elapsed, 31, 0.4) * 380 +
      randomNoise(35)
    );

    // 7. Soil moisture: approximately 41%-53%
    const soilMoisture = round(
      47 +
      wave(elapsed, 65, 1.4) * 4 +
      randomNoise(0.45),
      1
    );

    // 8. Device health: approximately 86-100
    const healthScore = Math.round(
      clamp(
        94 +
        wave(elapsed, 22, 0.9) * 4 +
        randomNoise(1.8),
        86,
        100
      )
    );

    // 9. Battery: slow discharge with slight simulation variation
    const battery = round(
      clamp(
        96 -
        elapsed * 0.00008 +
        wave(elapsed, 85, 0.6) * 0.25 +
        randomNoise(0.08),
        80,
        100
      ),
      1
    );

    // 10. Signal strength: approximately -72 to -46 dBm
    const signal = Math.round(
      -59 +
      wave(elapsed, 13, 1.6) * 9 +
      randomNoise(2.5)
    );

    return {
      reading_id: `${sensor.deviceId}::demo-sensor-01`,

      device_id: sensor.deviceId,
      device_name: "CURA Demo Sensor",

      sensor_id: "demo-sensor-01",
      sensor: "Environmental Sensor",

      device_type: "demo",
      source: "demo",

      // Environmental metrics
      temperature_c: temperature,
      humidity_percent: humidity,
      pressure_hpa: pressure,

      // Electrical metrics
      voltage_v: voltage,
      battery_percent: battery,

      // Environmental sensors
      air_quality_ppm: airQuality,
      light_lux: Math.max(20, light),
      soil_moisture_percent: soilMoisture,

      // Device diagnostics
      health_score: healthScore,
      signal_strength_dbm: signal,

      // Actuator states
      outputs: {
        ...sensor.outputs,
      },

      pwm_outputs: {
        ...sensor.pwm_outputs,
      },

      // Sensor configuration
      sampling_interval_seconds:
        sensor.sampling_interval_seconds,

      auto_off_seconds:
        sensor.auto_off_seconds,

      // Live metadata
      simulation_tick: tick,

      received_at: new Date(time).toISOString(),

      is_connected: true,
      connection_status: "online",
      last_seen_seconds: 0,
    };
  }

  // --------------------------------------------------
  // UPDATE READING
  // --------------------------------------------------

  function updateReading(sensor) {
    sensor.tick += 1;

    sensor.reading = buildReading(sensor);

    // Run automation rules using simulated readings.
    // Automation commands are applied locally.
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

  // --------------------------------------------------
  // AUTOMATIC READING SCHEDULER
  // --------------------------------------------------

  function scheduleNextReading(sensor) {
    if (sensor.sampleTimer) {
      clearTimeout(sensor.sampleTimer);
    }

    const interval = Math.max(
      1,
      sensor.sampling_interval_seconds
    ) * 1000;

    sensor.sampleTimer = setTimeout(() => {
      updateReading(sensor);

      scheduleNextReading(sensor);
    }, interval);

    sensor.sampleTimer.unref?.();
  }

  // --------------------------------------------------
  // RELAY AUTOMATIC SHUTDOWN
  // --------------------------------------------------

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

  // --------------------------------------------------
  // APPLY SIMULATED COMMAND
  // --------------------------------------------------

  function applyCommand(ownerId, deviceId, command) {
    const sensor = getSensor(ownerId);

    if (sensor.deviceId !== deviceId) {
      throw new Error(
        "Demo device does not belong to this admin."
      );
    }

    if (
      !command ||
      typeof command !== "object" ||
      Array.isArray(command)
    ) {
      throw new Error("Invalid demo command.");
    }

    switch (command.type) {
      // ----------------------------------------------
      // RELAY ON / OFF
      // ----------------------------------------------

      case "output": {
        if (
          command.outputId !== "relay_1" ||
          typeof command.state !== "boolean"
        ) {
          throw new Error("Invalid demo relay command.");
        }

        const autoOffSeconds =
          command.state
            ? Number(command.autoOffSeconds) || 0
            : 0;

        if (
          !Number.isInteger(autoOffSeconds) ||
          autoOffSeconds < 0 ||
          autoOffSeconds > 86400
        ) {
          throw new Error("Invalid demo auto-off value.");
        }

        sensor.outputs.relay_1 = command.state;

        sensor.auto_off_seconds = autoOffSeconds;

        scheduleAutoOff(
          sensor,
          autoOffSeconds
        );

        break;
      }

      // ----------------------------------------------
      // PWM INTENSITY
      // ----------------------------------------------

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

      // ----------------------------------------------
      // SAMPLING INTERVAL
      // ----------------------------------------------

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

      // ----------------------------------------------
      // AUTO OFF CONFIGURATION
      // ----------------------------------------------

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

    // Reconfigure the scheduler when sampling interval changes.
    if (command.type === "sampling_interval") {
      scheduleNextReading(sensor);
    }

    console.log("[DEMO SENSOR] Simulated command", {
      deviceId,
      command,
    });

    return reading;
  }

  // --------------------------------------------------
  // DEMO AUTOMATION COMMAND ROUTING
  // --------------------------------------------------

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

  // --------------------------------------------------
  // GET READING
  // --------------------------------------------------

  function getReading(ownerId) {
    return getSensor(ownerId).reading;
  }

  function getReadings(ownerId) {
    return [getReading(ownerId)];
  }

  function getDeviceSnapshots(ownerId) {
    return [getReading(ownerId)];
  }

  // --------------------------------------------------
  // DEVICE VALIDATION
  // --------------------------------------------------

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

  // --------------------------------------------------
  // STOP SIMULATION
  // --------------------------------------------------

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

  // --------------------------------------------------
  // PUBLIC API
  // --------------------------------------------------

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
