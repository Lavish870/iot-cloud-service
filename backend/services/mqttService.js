
const mqtt = require("mqtt");

const TELEMETRY_TOPIC = "cura/devices/+/telemetry";
const OTA_STATUS_TOPIC = "cura/devices/+/ota/status";

const DEVICE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

function createMqttService({
  url,
  username,
  password,
  processTelemetry,
  processOtaStatus,
  onConnect,
} = {}) {
  let client = null;

  // ------------------------------------------------
  // SUBSCRIBE TO A TOPIC
  // ------------------------------------------------

  function subscribeTopic(topic) {
    if (!client || !client.connected) {
      return;
    }

    client.subscribe(
      topic,
      { qos: 1 },
      (error) => {
        if (error) {
          console.error(
            `[MQTT] Subscription failed (${topic}):`,
            error.message
          );

          return;
        }

        console.log(
          `[MQTT] Subscribed to ${topic}`
        );
      }
    );
  }

  // ------------------------------------------------
  // HANDLE SUCCESSFUL MQTT CONNECTION
  // ------------------------------------------------

  async function handleConnection() {
    console.log(
      "[MQTT] Connected to broker."
    );

    subscribeTopic(TELEMETRY_TOPIC);
    subscribeTopic(OTA_STATUS_TOPIC);

    if (typeof onConnect === "function") {
      try {
        await onConnect();

      } catch (error) {
        console.error(
          "[MQTT] Connection callback failed:",
          error.message
        );
      }
    }
  }

  // ------------------------------------------------
  // START MQTT CONNECTION
  // ------------------------------------------------

  function start() {
    if (!url || !username || !password) {
      console.warn(
        "[MQTT] Missing configuration. Subscriber is disabled."
      );

      return false;
    }

    if (client) {
      console.warn(
        "[MQTT] Client has already been initialized."
      );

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

      clean: true,
      resubscribe: true,
    });

    // ----------------------------------------------
    // CONNECTION
    // ----------------------------------------------

    client.on("connect", () => {
      handleConnection();
    });

    // ----------------------------------------------
    // INCOMING MESSAGES
    // ----------------------------------------------

    client.on("message", (topic, message) => {
      try {
        if (
          typeof topic !== "string" ||
          !topic.startsWith("cura/devices/")
        ) {
          return;
        }

        // OTA DEVICE STATUS
        if (
          /^cura\/devices\/[a-zA-Z0-9_-]{1,64}\/ota\/status$/.test(
            topic
          )
        ) {
          if (typeof processOtaStatus !== "function") {
            console.warn(
              "[OTA MQTT] Status received, but no OTA handler is configured."
            );

            return;
          }

          Promise.resolve(
            processOtaStatus(topic, message)
          ).catch((error) => {
            console.error(
              "[OTA MQTT] Status processing failed:",
              error.message
            );
          });

          return;
        }

        // SENSOR TELEMETRY
        if (
          /^cura\/devices\/[a-zA-Z0-9_-]{1,64}\/telemetry$/.test(
            topic
          )
        ) {
          processTelemetry(topic, message);
          return;
        }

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
      console.error(
        "[MQTT] Error:",
        error.message
      );
    });

    client.on("reconnect", () => {
      console.log(
        "[MQTT] Reconnecting..."
      );
    });

    client.on("offline", () => {
      console.warn(
        "[MQTT] Subscriber is offline."
      );
    });

    client.on("close", () => {
      console.warn(
        "[MQTT] Connection closed."
      );
    });

    return true;
  }

  // ------------------------------------------------
  // PUBLISH DEVICE COMMAND
  // ------------------------------------------------

  function publishDeviceCommand(deviceId, command) {
    if (!DEVICE_ID_PATTERN.test(deviceId || "")) {
      return Promise.reject(
        new Error("Invalid device ID.")
      );
    }

    if (!client || !client.connected) {
      return Promise.reject(
        new Error(
          "MQTT backend connection is unavailable."
        )
      );
    }

    if (
      !command ||
      typeof command !== "object" ||
      Array.isArray(command)
    ) {
      return Promise.reject(
        new Error("Invalid device command.")
      );
    }

    const topic =
      `cura/devices/${deviceId}/commands`;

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

          console.log(
            "[MQTT] Command published:",
            {
              device: deviceId,
              topic,
              commandType: command.type,
            }
          );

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
      currentClient.end(
        true,
        {},
        () => {
          console.log(
            "[MQTT] Connection closed."
          );

          resolve();
        }
      );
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
