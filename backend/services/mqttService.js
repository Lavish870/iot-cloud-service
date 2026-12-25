
const mqtt = require("mqtt");

const MQTT_TOPIC = "cura/devices/+/telemetry";

function createMqttService({
  url,
  username,
  password,
  processTelemetry,
} = {}) {
  let client = null;

  // ------------------------------------------------
  // START MQTT CONNECTION
  // ------------------------------------------------

  function start() {
    if (!url || !username || !password) {
      console.warn(
        "[MQTT] Missing configuration. Telemetry subscriber is disabled."
      );

      return false;
    }

    if (client) {
      console.warn("[MQTT] Client has already been initialized.");
      return false;
    }

    if (typeof processTelemetry !== "function") {
      throw new Error(
        "MQTT service requires a processTelemetry function."
      );
    }

    client = mqtt.connect(url, {
      username,
      password,

      clientId: `cura-backend-${process.pid}`,

      reconnectPeriod: 3000,
      connectTimeout: 10000,
    });

    // ----------------------------------------------
    // CONNECTION
    // ----------------------------------------------

    client.on("connect", () => {
      console.log("[MQTT] Connected to broker.");

      client.subscribe(
        MQTT_TOPIC,
        { qos: 0 },
        (error) => {
          if (error) {
            console.error(
              "[MQTT] Subscribe failed:",
              error.message
            );

            return;
          }

          console.log(`[MQTT] Subscribed to ${MQTT_TOPIC}`);
        }
      );
    });

    // ----------------------------------------------
    // INCOMING TELEMETRY
    // ----------------------------------------------

    client.on("message", (topic, message) => {
      try {
        processTelemetry(topic, message);
      } catch (error) {
        console.error(
          "[MQTT] Message processing error:",
          error.message
        );
      }
    });

    // ----------------------------------------------
    // CONNECTION EVENTS
    // ----------------------------------------------

    client.on("error", (error) => {
      console.error("[MQTT] Error:", error.message);
    });

    client.on("reconnect", () => {
      console.log("[MQTT] Reconnecting...");
    });

    client.on("offline", () => {
      console.warn("[MQTT] Subscriber is offline.");
    });

    return true;
  }

  // ------------------------------------------------
  // PUBLISH DEVICE COMMAND
  // ------------------------------------------------

  function publishDeviceCommand(deviceId, command) {
    if (!client || !client.connected) {
      return Promise.reject(
        new Error("MQTT backend connection is unavailable.")
      );
    }

    const topic = `cura/devices/${deviceId}/commands`;

    return new Promise((resolve, reject) => {
      client.publish(
        topic,
        JSON.stringify(command),
        {
          qos: 1,
          retain: false,
        },
        (error) => {
          if (error) {
            return reject(error);
          }

          console.log("[MQTT] Command published", {
            device: deviceId,
            topic,
            command,
          });

          resolve();
        }
      );
    });
  }

  // ------------------------------------------------
  // CONNECTION STATUS
  // ------------------------------------------------

  function isConnected() {
    return Boolean(client?.connected);
  }

  // ------------------------------------------------
  // STOP MQTT CONNECTION
  // ------------------------------------------------

  function stop() {
    if (!client) {
      return Promise.resolve();
    }

    const currentClient = client;
    client = null;

    return new Promise((resolve) => {
      currentClient.end(true, {}, () => {
        console.log("[MQTT] Connection closed.");
        resolve();
      });
    });
  }

  return {
    start,
    stop,
    isConnected,
    publishDeviceCommand,
  };
}

module.exports = createMqttService;
