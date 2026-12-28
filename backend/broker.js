const net = require("node:net");
const path = require("node:path");
const crypto = require("node:crypto");

require("dotenv").config({
  path: path.join(__dirname, ".env"),
});

const { connectDatabase } = require("./config/database");

const ApiKey = require("./models/apiKey");
const Device = require("./models/device");


/* =========================================================
   CONFIGURATION
========================================================= */

const HOST = process.env.MQTT_HOST || "0.0.0.0";
const PORT = Number(process.env.MQTT_PORT) || 1883;

const MONGODB_URI = process.env.MONGODB_URI;

const BACKEND_USERNAME = process.env.MQTT_USERNAME;
const BACKEND_PASSWORD = process.env.MQTT_PASSWORD;

const DEVICE_USERNAME =
  process.env.MQTT_DEVICE_USERNAME || "cura_device";

const TELEMETRY_TOPIC = "cura/devices/+/telemetry";
const OTA_STATUS_TOPIC = "cura/devices/+/ota/status";

const DEVICE_ID_PATTERN =
  /^[a-zA-Z0-9_-]{1,64}$/;

const API_KEY_PATTERN =
  /^cura_live_([a-f0-9]{24})_([A-Za-z0-9_-]{43})$/;


/* =========================================================
   CONFIGURATION VALIDATION
========================================================= */

function validateConfig() {
  const required = {
    MONGODB_URI,
    MQTT_USERNAME: BACKEND_USERNAME,
    MQTT_PASSWORD: BACKEND_PASSWORD,
  };

  for (const [key, value] of Object.entries(required)) {
    if (
      typeof value !== "string" ||
      !value.trim()
    ) {
      throw new Error(
        `${key} is missing in backend/.env`
      );
    }
  }

  if (BACKEND_USERNAME === DEVICE_USERNAME) {
    throw new Error(
      "Backend and device MQTT usernames must be different."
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


/* =========================================================
   SECURE COMPARISON
========================================================= */

function compareBuffers(provided, expected) {
  if (!provided || !expected) {
    return false;
  }

  const providedBuffer = Buffer.isBuffer(provided)
    ? provided
    : Buffer.from(String(provided));

  const expectedBuffer = Buffer.isBuffer(expected)
    ? expected
    : Buffer.from(String(expected));

  if (
    providedBuffer.length !== expectedBuffer.length
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    providedBuffer,
    expectedBuffer
  );
}


function compareApiKeyHash(providedHash, storedHash) {
  if (
    typeof providedHash !== "string" ||
    typeof storedHash !== "string" ||
    !/^[a-f0-9]{64}$/i.test(providedHash) ||
    !/^[a-f0-9]{64}$/i.test(storedHash)
  ) {
    return false;
  }

  return compareBuffers(
    Buffer.from(providedHash, "hex"),
    Buffer.from(storedHash, "hex")
  );
}


/* =========================================================
   DEVICE ID EXTRACTION
========================================================= */

function getDeviceId(clientId) {
  const prefix = "cura-";

  if (
    typeof clientId !== "string" ||
    !clientId.startsWith(prefix)
  ) {
    return null;
  }

  const deviceId = clientId.slice(prefix.length);

  if (!DEVICE_ID_PATTERN.test(deviceId)) {
    return null;
  }

  return deviceId;
}


/* =========================================================
   API KEY PARSER
========================================================= */

function parseApiKey(password) {
  if (!password) {
    return null;
  }

  const rawApiKey = Buffer.isBuffer(password)
    ? password.toString("utf8")
    : String(password);

  const match = rawApiKey.match(API_KEY_PATTERN);

  if (!match) {
    return null;
  }

  return {
    rawApiKey,
    keyId: match[1],
  };
}


/* =========================================================
   DEVICE OWNERSHIP VALIDATION
========================================================= */

function verifyDeviceOwnership(device, ownerId) {
  if (!device) {
    return false;
  }

  if (
    String(device.owner) !== String(ownerId)
  ) {
    console.warn(
      `[PROVISIONING] Device ownership mismatch: ${device.deviceId}`
    );

    return false;
  }

  if (device.status === "disabled") {
    console.warn(
      `[PROVISIONING] Device is disabled: ${device.deviceId}`
    );

    return false;
  }

  return true;
}


/* =========================================================
   AUTOMATIC DEVICE REGISTRATION
========================================================= */

async function registerDeviceFromApiKey(apiKey, deviceId) {
  const ownerId = apiKey.owner;

  if (!ownerId) {
    throw new Error(
      "API key does not have a valid owner."
    );
  }


  /* -----------------------------------------------
     1. CHECK EXISTING DEVICE
  ----------------------------------------------- */

  let device = await Device.findOne({
    deviceId,
  });


  /* -----------------------------------------------
     2. EXISTING DEVICE
  ----------------------------------------------- */

  if (device) {
    if (!verifyDeviceOwnership(device, ownerId)) {
      return null;
    }

    // Activate previously pending device.
    if (device.status === "pending") {
      device.status = "active";

      if (!device.provisionedAt) {
        device.provisionedAt = new Date();
      }

      await device.save();
    }

    console.log(
      `[PROVISIONING] Existing device authenticated: ${deviceId}`
    );

    return device;
  }


  /* -----------------------------------------------
     3. CREATE DEVICE ON FIRST AUTHENTICATION
  ----------------------------------------------- */

  try {
    device = await Device.create({
      owner: ownerId,

      deviceId,

      // Device name comes from the API key created
      // through the user's CURA dashboard.
      name: apiKey.name,

      deviceFamily: "esp8266-micropython",

      hardwareRevision: "unknown",

      applicationVersion: "unknown",

      runtimeVersion: "unknown",

      otaCapabilities: [],

      status: "active",

      provisionedAt: new Date(),
    });

    console.log("-----------------------------------");
    console.log("[CURA] DEVICE AUTOMATICALLY REGISTERED");
    console.log(`[CURA] Device ID: ${deviceId}`);
    console.log(`[CURA] Device Name: ${device.name}`);
    console.log(`[CURA] Owner ID: ${ownerId}`);
    console.log("-----------------------------------");

    return device;

  } catch (error) {

    /* -------------------------------------------
       4. HANDLE SIMULTANEOUS CONNECTIONS

       Another connection might have registered the
       same device between the initial lookup and
       Device.create().
    ------------------------------------------- */

    if (error.code === 11000) {
      const existingDevice = await Device.findOne({
        deviceId,
      });

      if (
        verifyDeviceOwnership(
          existingDevice,
          ownerId
        )
      ) {
        return existingDevice;
      }

      return null;
    }

    throw error;
  }
}


/* =========================================================
   DEVICE API KEY AUTHENTICATION
========================================================= */

async function authenticateDevice(client, password) {
  try {

    /* -----------------------------------------------
       1. IDENTIFY DEVICE
    ----------------------------------------------- */

    const deviceId = getDeviceId(client.id);

    if (!deviceId) {
      return false;
    }


    /* -----------------------------------------------
       2. PARSE API KEY
    ----------------------------------------------- */

    const parsedKey = parseApiKey(password);

    if (!parsedKey) {
      return false;
    }

    const {
      rawApiKey,
      keyId,
    } = parsedKey;


    /* -----------------------------------------------
       3. HASH PROVIDED API KEY
    ----------------------------------------------- */

    const providedHash = crypto
      .createHash("sha256")
      .update(rawApiKey)
      .digest("hex");


    /* -----------------------------------------------
       4. FIND API KEY
    ----------------------------------------------- */

    const apiKey = await ApiKey.findOne({
      keyId,
      revokedAt: null,
    }).select("+keyHash");

    if (!apiKey) {
      return false;
    }


    /* -----------------------------------------------
       5. VERIFY API KEY HASH
    ----------------------------------------------- */

    if (
      !compareApiKeyHash(
        providedHash,
        apiKey.keyHash
      )
    ) {
      return false;
    }


    /* -----------------------------------------------
       6. CHECK DEVICE CONNECTION SCOPE
    ----------------------------------------------- */

    if (
      !Array.isArray(apiKey.scopes) ||
      !apiKey.scopes.includes("device:connect")
    ) {
      return false;
    }


    /* -----------------------------------------------
       7. VERIFY DEVICE ID BINDING
    ----------------------------------------------- */

    if (
      !apiKey.deviceId ||
      apiKey.deviceId !== deviceId
    ) {
      console.warn(
        `[AUTH] Device ID mismatch for client: ${client.id}`
      );

      return false;
    }


    /* -----------------------------------------------
       8. CHECK EXPIRATION
    ----------------------------------------------- */

    if (
      apiKey.expiresAt &&
      new Date(apiKey.expiresAt).getTime() <= Date.now()
    ) {
      return false;
    }


    /* -----------------------------------------------
       9. AUTOMATICALLY REGISTER DEVICE

       If the device is not in MongoDB, create it.
       Ownership comes from the API key.
    ----------------------------------------------- */

    const device = await registerDeviceFromApiKey(
      apiKey,
      deviceId
    );

    if (!device) {
      return false;
    }


    /* -----------------------------------------------
       10. ATTACH AUTHENTICATED IDENTITY
    ----------------------------------------------- */

    client.curaRole = "device";

    client.curaDeviceId = deviceId;

    client.curaDeviceOwner = String(apiKey.owner);

    client.curaDeviceName = device.name;

    client.curaApiKeyId = apiKey.keyId;


    /* -----------------------------------------------
       11. UPDATE API KEY LAST USED
    ----------------------------------------------- */

    ApiKey.updateOne(
      {
        _id: apiKey._id,
        revokedAt: null,
      },
      {
        $set: {
          lastUsedAt: new Date(),
        },
      }
    ).catch((error) => {
      console.error(
        "[API KEY] Last-used update failed:",
        error.message
      );
    });


    console.log(
      `[AUTH] Device authenticated successfully: ${deviceId}`
    );

    return true;

  } catch (error) {
    console.error(
      "[AUTH] Device authentication error:",
      error.message
    );

    return false;
  }
}


/* =========================================================
   TOPIC HELPERS
========================================================= */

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


/* =========================================================
   PUBLISH AUTHORIZATION
========================================================= */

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


  /* -----------------------------------------------
     BACKEND
     Can publish device commands.
  ----------------------------------------------- */

  if (client.curaRole === "backend") {
    return callback(
      isDeviceCommandTopic(topic)
        ? null
        : new Error("Not authorized.")
    );
  }


  /* -----------------------------------------------
     DEVICE
     Can publish only its own telemetry and OTA status.
  ----------------------------------------------- */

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


/* =========================================================
   SUBSCRIBE AUTHORIZATION
========================================================= */

function authorizeSubscribe(
  client,
  subscription,
  callback
) {

  /* -----------------------------------------------
     BACKEND
  ----------------------------------------------- */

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


  /* -----------------------------------------------
     DEVICE
     Subscribe only to its own command topic.
  ----------------------------------------------- */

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


/* =========================================================
   START AEDES MQTT BROKER
========================================================= */

async function startBroker() {

  validateConfig();


  /* -----------------------------------------------
     CONNECT MONGODB
  ----------------------------------------------- */

  const mongoose = await connectDatabase(
    MONGODB_URI
  );


  /* -----------------------------------------------
     INITIALIZE AEDES
  ----------------------------------------------- */

  const { Aedes } = await import("aedes");

  const aedes = await Aedes.createBroker({
    drainTimeout: 30000,
    maxSubscriptions: 20,
    maxInflightInbound: 100,
  });


  /* =====================================================
     MQTT AUTHENTICATION
  ===================================================== */

  aedes.authenticate = (
    client,
    username,
    password,
    callback
  ) => {

    const usernameText = Buffer.isBuffer(username)
      ? username.toString("utf8")
      : String(username || "");


    async function authenticate() {

      /* -------------------------------------------
         BACKEND AUTHENTICATION
      ------------------------------------------- */

      if (
        usernameText === BACKEND_USERNAME &&
        compareBuffers(password, BACKEND_PASSWORD)
      ) {

        if (
          typeof client.id !== "string" ||
          !client.id.startsWith("cura-backend-")
        ) {
          return false;
        }

        client.curaRole = "backend";

        console.log(
          `[AUTH] Backend authenticated: ${client.id}`
        );

        return true;
      }


      /* -------------------------------------------
         DEVICE AUTHENTICATION
      ------------------------------------------- */

      if (usernameText === DEVICE_USERNAME) {
        return await authenticateDevice(
          client,
          password
        );
      }


      return false;
    }


    authenticate()
      .then((authenticated) => {

        if (!authenticated) {
          console.warn(
            `[AUTH] Authentication rejected: ${client.id}`
          );
        }

        callback(null, authenticated);

      })
      .catch((error) => {

        console.error(
          "[AUTH] Authentication failure:",
          error.message
        );

        callback(null, false);
      });
  };


  /* =====================================================
     TOPIC AUTHORIZATION
  ===================================================== */

  aedes.authorizePublish = authorizePublish;

  aedes.authorizeSubscribe = authorizeSubscribe;


  /* =====================================================
     BROKER EVENTS
  ===================================================== */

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


  /* =====================================================
     TCP SERVER
  ===================================================== */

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
  console.log("[CURA MQTT] MongoDB connected");
  console.log("[CURA MQTT] API key authentication enabled");
  console.log("[CURA MQTT] Automatic device provisioning enabled");
  console.log("[CURA MQTT] Device ownership validation enabled");
  console.log("[CURA MQTT] Topic authorization enabled");
  console.log("-----------------------------------");


  /* =====================================================
     GRACEFUL SHUTDOWN
  ===================================================== */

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

      await mongoose.connection.close();

      console.log(
        "[BROKER] Broker and database stopped."
      );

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


/* =========================================================
   APPLICATION ENTRY POINT
========================================================= */

startBroker().catch((error) => {
  console.error(
    "[CURA MQTT] Failed to start broker:",
    error.message
  );

  process.exit(1);
});