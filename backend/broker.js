
const net = require("node:net");
const path = require("node:path");
const { timingSafeEqual } = require("node:crypto");

require("dotenv").config({
  path: path.join(__dirname, ".env"),
});

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const HOST = process.env.MQTT_HOST || "0.0.0.0";
const PORT = Number(process.env.MQTT_PORT) || 1883;

const BACKEND_USERNAME = process.env.MQTT_USERNAME;
const BACKEND_PASSWORD = process.env.MQTT_PASSWORD;

const DEVICE_USERNAME = process.env.MQTT_DEVICE_USERNAME;
const DEVICE_PASSWORD = process.env.MQTT_DEVICE_PASSWORD;

const TELEMETRY_TOPIC = "cura/devices/+/telemetry";
const OTA_STATUS_TOPIC = "cura/devices/+/ota/status";

// --------------------------------------------------
// Validate environment variables
// --------------------------------------------------

function validateConfig() {
  const required = {
    MQTT_USERNAME: BACKEND_USERNAME,
    MQTT_PASSWORD: BACKEND_PASSWORD,
    MQTT_DEVICE_USERNAME: DEVICE_USERNAME,
    MQTT_DEVICE_PASSWORD: DEVICE_PASSWORD,
  };

  for (const [key, value] of Object.entries(required)) {
    if (!value || !value.trim()) {
      throw new Error(`${key} is missing in backend/.env`);
    }
  }

  if (BACKEND_USERNAME === DEVICE_USERNAME) {
    throw new Error(
      "Backend and device usernames must be different."
    );
  }

  if (
    !Number.isInteger(PORT) ||
    PORT < 1 ||
    PORT > 65535
  ) {
    throw new Error("Invalid MQTT port.");
  }
}

// --------------------------------------------------
// Secure credential comparison
// --------------------------------------------------

function compareSecret(provided, expected) {
  if (!provided || !expected) {
    return false;
  }

  const providedBuffer = Buffer.isBuffer(provided)
    ? provided
    : Buffer.from(String(provided));

  const expectedBuffer = Buffer.from(expected);

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(
    providedBuffer,
    expectedBuffer
  );
}

// --------------------------------------------------
// Device identity
// --------------------------------------------------

function getDeviceId(clientId) {
  const prefix = "cura-";

  if (
    typeof clientId !== "string" ||
    !clientId.startsWith(prefix)
  ) {
    return null;
  }

  const deviceId = clientId.slice(prefix.length);

  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(deviceId)) {
    return null;
  }

  return deviceId;
}

// --------------------------------------------------
// Topic helpers
// --------------------------------------------------

function isValidDeviceId(deviceId) {
  return /^[a-zA-Z0-9_-]{1,64}$/.test(deviceId);
}

function isDeviceTelemetryTopic(topic, deviceId) {
  return (
    topic ===
    `cura/devices/${deviceId}/telemetry`
  );
}

function isDeviceOTAStatusTopic(topic, deviceId) {
  return (
    topic ===
    `cura/devices/${deviceId}/ota/status`
  );
}

function isDeviceCommandTopic(topic) {
  return /^cura\/devices\/[a-zA-Z0-9_-]{1,64}\/commands$/.test(
    topic
  );
}

// --------------------------------------------------
// Topic authorization
// --------------------------------------------------

function authorizePublish(client, packet, callback) {
  if (!client) {
    return callback(null);
  }

  const topic = packet.topic;

  if (
    typeof topic !== "string" ||
    topic.startsWith("$SYS/")
  ) {
    return callback(
      new Error("Not authorized.")
    );
  }

  // Backend can publish only device commands.
  if (client.curaRole === "backend") {
    return callback(
      isDeviceCommandTopic(topic)
        ? null
        : new Error("Not authorized.")
    );
  }

  // Device can publish only its own telemetry
  // and OTA status.
  if (client.curaRole === "device") {
    const deviceId = client.curaDeviceId;

    const allowed =
      isDeviceTelemetryTopic(topic, deviceId) ||
      isDeviceOTAStatusTopic(topic, deviceId);

    return callback(
      allowed
        ? null
        : new Error("Not authorized.")
    );
  }

  return callback(
    new Error("Not authorized.")
  );
}

function authorizeSubscribe(
  client,
  subscription,
  callback
) {
  if (client.curaRole === "backend") {
    const allowedTopics = [
      TELEMETRY_TOPIC,
      OTA_STATUS_TOPIC,
    ];

    const allowed = allowedTopics.includes(
      subscription.topic
    );

    return callback(
      null,
      allowed ? subscription : null
    );
  }

  if (client.curaRole === "device") {
    const expectedTopic =
      `cura/devices/${client.curaDeviceId}/commands`;

    return callback(
      null,
      subscription.topic === expectedTopic
        ? subscription
        : null
    );
  }

  return callback(null, null);
}

// --------------------------------------------------
// Start Aedes broker
// --------------------------------------------------

async function startBroker() {
  validateConfig();

  const { Aedes } = await import("aedes");

  const aedes = await Aedes.createBroker({
    drainTimeout: 30000,
    maxSubscriptions: 20,
    maxInflightInbound: 100,
  });

  // ------------------------------------------------
  // Authentication
  // ------------------------------------------------

  aedes.authenticate = (
    client,
    username,
    password,
    callback
  ) => {
    // Backend authentication.
    if (
      username === BACKEND_USERNAME &&
      compareSecret(password, BACKEND_PASSWORD)
    ) {
      if (!client.id.startsWith("cura-backend-")) {
        return callback(null, false);
      }

      client.curaRole = "backend";

      console.log(
        `[AUTH] Backend authenticated: ${client.id}`
      );

      return callback(null, true);
    }

    // ESP8266 device authentication.
    if (
      username === DEVICE_USERNAME &&
      compareSecret(password, DEVICE_PASSWORD)
    ) {
      const deviceId = getDeviceId(client.id);

      if (!deviceId) {
        return callback(null, false);
      }

      client.curaRole = "device";
      client.curaDeviceId = deviceId;

      console.log(
        `[AUTH] Device authenticated: ${deviceId}`
      );

      return callback(null, true);
    }

    console.warn(
      `[AUTH] Authentication rejected: ${client.id}`
    );

    return callback(null, false);
  };

  // ------------------------------------------------
  // Authorization
  // ------------------------------------------------

  aedes.authorizePublish = authorizePublish;
  aedes.authorizeSubscribe = authorizeSubscribe;

  // ------------------------------------------------
  // Broker events
  // ------------------------------------------------

  aedes.on("clientReady", (client) => {
    console.log(
      `[MQTT] Client connected: ${client.id}`
    );
  });

  aedes.on("clientDisconnect", (client) => {
    console.log(
      `[MQTT] Client disconnected: ${client.id}`
    );
  });

  aedes.on("clientError", (client, error) => {
    console.error(
      `[MQTT] Client error (${client.id}):`,
      error.message
    );
  });

  aedes.on("connectionError", (client, error) => {
    console.error(
      `[MQTT] Connection error: ${error.message}`
    );
  });

  aedes.on("publish", (packet, client) => {
    if (!client) return;

    if (packet.topic.endsWith("/ota/status")) {
      console.log(
        `[OTA MQTT] Device status received: ${packet.topic}`
      );

      return;
    }

    console.log(
      `[MQTT] Published by ${client.id}: ${packet.topic}`
    );
  });

  // ------------------------------------------------
  // TCP server
  // ------------------------------------------------

  const server = net.createServer(aedes.handle);

  server.on("error", (error) => {
    console.error(
      "[BROKER] Server error:",
      error.message
    );
  });

  await new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off("listening", onListening);
      reject(error);
    };

    const onListening = () => {
      server.off("error", onError);
      resolve();
    };

    server.once("error", onError);
    server.once("listening", onListening);

    server.listen(PORT, HOST);
  });

  console.log("-----------------------------------");
  console.log("[CURA MQTT] Aedes broker started");
  console.log(`[CURA MQTT] Host: ${HOST}`);
  console.log(`[CURA MQTT] Port: ${PORT}`);
  console.log("[CURA MQTT] Authentication enabled");
  console.log("[CURA MQTT] OTA status channel enabled");
  console.log("-----------------------------------");

  // ------------------------------------------------
  // Graceful shutdown
  // ------------------------------------------------

  let shuttingDown = false;

  async function shutdown(signal) {
    if (shuttingDown) return;

    shuttingDown = true;

    console.log(
      `\n[BROKER] ${signal} received. Closing broker...`
    );

    const serverClosed = new Promise((resolve) => {
      if (!server.listening) {
        return resolve();
      }

      server.close(() => resolve());
    });

    try {
      await new Promise((resolve) => {
        aedes.close(() => resolve());
      });

      await serverClosed;

      console.log("[BROKER] Broker stopped.");

      process.exit(0);
    } catch (error) {
      console.error(
        "[BROKER] Shutdown error:",
        error.message
      );

      process.exit(1);
    }
  }

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

// --------------------------------------------------
// Application entry point
// --------------------------------------------------

startBroker().catch((error) => {
  console.error(
    "[CURA MQTT] Failed to start broker:",
    error.message
  );

  process.exit(1);
});
