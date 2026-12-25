const path = require("path");
const http = require("http");

require("dotenv").config({
  path: path.join(__dirname, ".env"),
});

const express = require("express");
const mqtt = require("mqtt");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const { rateLimit } = require("express-rate-limit");

const User = require("./models/user");
const dashboardRoutes = require("./routes/dashboardRoutes");
const createDeviceControlRoutes = require("./routes/deviceControlRoutes");
const { evaluateAutomationRules } = require("./services/automationEngine");

const app = express();
const server = http.createServer(app);

const PORT = Number(process.env.PORT) || 5000;

const {
  MONGODB_URI,
  AUTH_TOKEN_SECRET,
  FRONTEND_URL,
  NODE_ENV,
  MQTT_URL,
  MQTT_USERNAME,
  MQTT_PASSWORD,
} = process.env;

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const isProduction = NODE_ENV === "production";

const AUTH_COOKIE = "cura_auth";
const TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

const DEVICE_OFFLINE_AFTER_MS = 30 * 1000;
const MQTT_TOPIC = "cura/devices/+/telemetry";

const FRONTEND_ORIGINS = (
  FRONTEND_URL || "http://localhost:3000"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (!MONGODB_URI) {
  console.error("[CURA] MONGODB_URI is missing in backend/.env");
  process.exit(1);
}

if (
  !AUTH_TOKEN_SECRET ||
  Buffer.byteLength(AUTH_TOKEN_SECRET) < 32
) {
  console.error(
    "[CURA] AUTH_TOKEN_SECRET must be at least 32 bytes."
  );
  process.exit(1);
}

// --------------------------------------------------
// Middleware
// --------------------------------------------------

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || FRONTEND_ORIGINS.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

// Validate origin for authentication write requests.

app.use("/api/auth", (req, res, next) => {
  const writeMethods = ["POST", "PUT", "PATCH", "DELETE"];
  const origin = req.get("origin");

  if (
    writeMethods.includes(req.method) &&
    origin &&
    !FRONTEND_ORIGINS.includes(origin)
  ) {
    return res.status(403).json({
      success: false,
      message: "Request origin is not allowed.",
    });
  }

  next();
});

// --------------------------------------------------
// Authentication configuration
// --------------------------------------------------

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many attempts. Please try again after 15 minutes.",
  },
});

const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: "lax",
  maxAge: TOKEN_MAX_AGE,
  path: "/",
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const commonPasswords = [
  "password",
  "passw0rd",
  "123456",
  "12345678",
  "123123",
  "654321",
  "111111",
  "000000",
  "qwerty",
  "qwertyuiop",
  "letmein",
  "admin",
  "welcome",
  "iloveyou",
  "monkey",
  "dragon",
  "abc123",
  "sunshine",
  "princess",
  "login",
  "master",
  "hello",
  "freedom",
  "shadow",
  "superman",
  "batman",
  "secret",
];

function isCommonPassword(password) {
  const leetMap = {
    0: "o",
    1: "i",
    3: "e",
    4: "a",
    5: "s",
    7: "t",
    "@": "a",
    $: "s",
    "!": "i",
  };

  const lower = password.toLowerCase();

  const plain = lower
    .replace(/[013457@$!]/g, (character) => leetMap[character])
    .replace(/[^a-z]/g, "");

  return commonPasswords.some(
    (word) =>
      word.length >= password.length * 0.5 &&
      (lower.includes(word) || (plain && plain.includes(word)))
  );
}

// --------------------------------------------------
// JWT helpers
// --------------------------------------------------

function createAuthToken(userId) {
  return jwt.sign({}, AUTH_TOKEN_SECRET, {
    subject: String(userId),
    issuer: "cura-api",
    expiresIn: "7d",
  });
}

function setAuthCookie(res, userId) {
  const token = createAuthToken(userId);

  res.cookie(AUTH_COOKIE, token, cookieOptions);
}

function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
  });
}

// --------------------------------------------------
// Authentication middleware
// --------------------------------------------------

async function requireAuth(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please sign in.",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(token, AUTH_TOKEN_SECRET, {
      issuer: "cura-api",
      algorithms: ["HS256"],
    });

    if (
      !decoded ||
      typeof decoded.sub !== "string" ||
      !mongoose.isValidObjectId(decoded.sub)
    ) {
      throw new Error("Invalid token subject");
    }
  } catch (error) {
    clearAuthCookie(res);

    return res.status(401).json({
      success: false,
      message: "Invalid or expired session. Please sign in again.",
    });
  }

  try {
    const user = await User.findById(decoded.sub);

    if (!user) {
      clearAuthCookie(res);

      return res.status(401).json({
        success: false,
        message: "User account no longer exists.",
      });
    }

    req.user = user;
    req.auth = {
      userId: String(user._id),
    };

    return next();
  } catch (error) {
    return next(error);
  }
}

function publicUser(user) {
  return {
    id: String(user._id),
    email: user.email,
    createdAt: user.createdAt,
  };
}

// --------------------------------------------------
// DASHBOARD ROUTES
// --------------------------------------------------

app.use(
  "/api/dashboards",
  requireAuth,
  dashboardRoutes
);

// --------------------------------------------------
// MQTT telemetry configuration
// --------------------------------------------------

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

let mqttClient = null;

const latestReadings = new Map();

// --------------------------------------------------
// Telemetry normalization
// --------------------------------------------------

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

  // Generic metric format support.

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

// --------------------------------------------------
// Device connection status
// --------------------------------------------------

function addConnectionStatus(reading, now = Date.now()) {
  const receivedAt = Date.parse(reading.received_at);

  const ageMs = Number.isFinite(receivedAt)
    ? Math.max(0, now - receivedAt)
    : Number.POSITIVE_INFINITY;

  const isConnected = ageMs <= DEVICE_OFFLINE_AFTER_MS;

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

// --------------------------------------------------
// Device control API and MQTT command publishing
// --------------------------------------------------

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
      String(a.device_name).localeCompare(String(b.device_name))
    );
}

function isDeviceOnline(deviceId) {
  return getDeviceSnapshots().some(
    (device) =>
      device.device_id === deviceId &&
      device.is_connected
  );
}

function publishDeviceCommand(deviceId, command) {
  if (!mqttClient || !mqttClient.connected) {
    return Promise.reject(
      new Error("MQTT backend connection is unavailable.")
    );
  }

  const topic = `cura/devices/${deviceId}/commands`;

  return new Promise((resolve, reject) => {
    mqttClient.publish(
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

app.use(
  "/api/control",
  requireAuth,
  createDeviceControlRoutes({
    getDevices: getDeviceSnapshots,
    isDeviceOnline,
    publishDeviceCommand,
  })
);

// --------------------------------------------------
// Actuator state normalization
// --------------------------------------------------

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

// --------------------------------------------------
// MQTT telemetry processor
// --------------------------------------------------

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

  latestReadings.set(readingId, reading);

  // Evaluate saved automation rules for this device.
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

  console.log("[MQTT] Telemetry received", {
    device: deviceId,
    sensor: sensorName,
    measurements: sensorValues,
  });
}

// --------------------------------------------------
// MQTT subscriber
// NOTE: Aedes broker runs separately in broker.js
// --------------------------------------------------

function startMqtt() {
  if (!MQTT_URL || !MQTT_USERNAME || !MQTT_PASSWORD) {
    console.warn(
      "[MQTT] Missing configuration. Telemetry subscriber is disabled."
    );
    return;
  }

  mqttClient = mqtt.connect(MQTT_URL, {
    username: MQTT_USERNAME,
    password: MQTT_PASSWORD,

    clientId: `cura-backend-${process.pid}`,

    reconnectPeriod: 3000,
    connectTimeout: 10000,
  });

  mqttClient.on("connect", () => {
    console.log("[MQTT] Connected to broker.");

    mqttClient.subscribe(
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

  mqttClient.on("message", (topic, message) => {
    try {
      processTelemetry(topic, message);
    } catch (error) {
      console.error(
        "[MQTT] Message processing error:",
        error.message
      );
    }
  });

  mqttClient.on("error", (error) => {
    console.error("[MQTT] Error:", error.message);
  });

  mqttClient.on("reconnect", () => {
    console.log("[MQTT] Reconnecting...");
  });

  mqttClient.on("offline", () => {
    console.warn("[MQTT] Subscriber is offline.");
  });
}

// --------------------------------------------------
// Health check
// --------------------------------------------------

app.get("/api/health", (req, res) => {
  const onlineCount = Array.from(
    latestReadings.values()
  ).filter(
    (reading) => addConnectionStatus(reading).is_connected
  ).length;

  res.json({
    status: "running",

    database_connected:
      mongoose.connection.readyState === 1,

    mqtt_connected:
      Boolean(mqttClient?.connected),

    connected_sensors: onlineCount,

    offline_after_seconds:
      DEVICE_OFFLINE_AFTER_MS / 1000,
  });
});

// --------------------------------------------------
// Signup
// --------------------------------------------------

app.post(
  "/api/auth/signup",
  authLimiter,
  async (req, res, next) => {
    try {
      const email =
        typeof req.body?.email === "string"
          ? req.body.email.trim().toLowerCase()
          : "";

      const password =
        typeof req.body?.password === "string"
          ? req.body.password
          : "";

      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: "Email and password are required.",
        });
      }

      if (
        email.length > 254 ||
        !emailPattern.test(email)
      ) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid email address.",
        });
      }

      if (password.length < 8) {
        return res.status(400).json({
          success: false,
          message: "Password must contain at least 8 characters.",
        });
      }

      if (Buffer.byteLength(password, "utf8") > 72) {
        return res.status(400).json({
          success: false,
          message: "Password is too long. Maximum size is 72 UTF-8 bytes.",
        });
      }

      if (isCommonPassword(password)) {
        return res.status(400).json({
          success: false,
          message: "Please choose a less common password.",
        });
      }

      const existingUser = await User.findOne({
        email,
      }).lean();

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists.",
        });
      }

      const passwordHash = await bcrypt.hash(
        password,
        12
      );

      const user = await User.create({
        email,
        passwordHash,
      });

      setAuthCookie(res, user._id);

      return res.status(201).json({
        success: true,
        message: "Account created successfully.",
        user: publicUser(user),
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists.",
        });
      }

      return next(error);
    }
  }
);

// --------------------------------------------------
// Signin
// --------------------------------------------------

app.post(
  "/api/auth/signin",
  authLimiter,
  async (req, res, next) => {
    try {
      const email =
        typeof req.body?.email === "string"
          ? req.body.email.trim().toLowerCase()
          : "";

      const password =
        typeof req.body?.password === "string"
          ? req.body.password
          : "";

      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: "Email and password are required.",
        });
      }

      if (
        email.length > 254 ||
        !emailPattern.test(email)
      ) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password.",
        });
      }

      const user = await User.findOne({
        email,
      }).select("+passwordHash");

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password.",
        });
      }

      const passwordMatches = await bcrypt.compare(
        password,
        user.passwordHash
      );

      if (!passwordMatches) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password.",
        });
      }

      setAuthCookie(res, user._id);

      return res.json({
        success: true,
        message: "Signed in successfully.",
        user: publicUser(user),
      });
    } catch (error) {
      return next(error);
    }
  }
);

// --------------------------------------------------
// Current user
// --------------------------------------------------

app.get("/api/auth/me", requireAuth, (req, res) => {
  return res.json({
    success: true,
    user: publicUser(req.user),
  });
});

// --------------------------------------------------
// Logout
// --------------------------------------------------

app.post("/api/auth/logout", (req, res) => {
  clearAuthCookie(res);

  return res.json({
    success: true,
    message: "Signed out successfully.",
  });
});

// --------------------------------------------------
// Protected sensor routes
// --------------------------------------------------

// Get latest readings from all sensors.

app.get(
  "/api/readings",
  requireAuth,
  (req, res) => {
    const now = Date.now();

    const data = Array.from(
      latestReadings.values()
    ).map((reading) =>
      addConnectionStatus(reading, now)
    );

    const connectedCount = data.filter(
      (reading) => reading.is_connected
    ).length;

    return res.json({
      success: true,

      count: data.length,

      connected_count: connectedCount,

      offline_count: data.length - connectedCount,

      offline_after_seconds:
        DEVICE_OFFLINE_AFTER_MS / 1000,

      server_time: new Date(now).toISOString(),

      data,
    });
  }
);

// Get readings for a specific device or reading ID.

app.get(
  "/api/readings/:deviceId",
  requireAuth,
  (req, res) => {
    const requestedId = req.params.deviceId;

    const directReading = latestReadings.get(
      requestedId
    );

    const matches = directReading
      ? [directReading]
      : Array.from(latestReadings.values()).filter(
          (reading) =>
            reading.device_id === requestedId
        );

    if (matches.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Device reading not found.",
      });
    }

    const now = Date.now();

    const data = matches.map((reading) =>
      addConnectionStatus(reading, now)
    );

    return res.json({
      success: true,

      count: data.length,

      data: data.length === 1
        ? data[0]
        : data,
    });
  }
);

// --------------------------------------------------
// Error handler
// --------------------------------------------------

app.use((error, req, res, next) => {
  console.error("[CURA API ERROR]", error.message);

  if (res.headersSent) {
    return next(error);
  }

  const statusCode =
    error.message === "Origin not allowed by CORS"
      ? 403
      : 500;

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode === 403
        ? "Request origin is not allowed."
        : "Internal server error.",
  });
});

// --------------------------------------------------
// Start server
// --------------------------------------------------

async function startServer() {
  try {
    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log(
      "[DATABASE] MongoDB connected successfully."
    );

    mongoose.connection.on("error", (error) => {
      console.error(
        "[DATABASE] MongoDB error:",
        error.message
      );
    });

    // Existing MQTT connection handles telemetry and commands.
    startMqtt();

    server.listen(PORT, "0.0.0.0", () => {
      console.log(`[CURA] API running on port ${PORT}`);

      console.log(
        `[CURA] Sensor offline threshold: ${
          DEVICE_OFFLINE_AFTER_MS / 1000
        } seconds`
      );
    });
  } catch (error) {
    console.error(
      "[CURA] Backend startup failed:",
      error.message
    );

    process.exit(1);
  }
}

// --------------------------------------------------
// Graceful shutdown
// --------------------------------------------------

async function shutdown(signal) {
  console.log(
    `[CURA] ${signal} received. Shutting down...`
  );

  if (mqttClient) {
    mqttClient.end(true);
  }

  server.close(async () => {
    try {
      await mongoose.disconnect();

      console.log("[CURA] Shutdown complete.");

      process.exit(0);
    } catch (error) {
      console.error(
        "[CURA] Shutdown error:",
        error.message
      );

      process.exit(1);
    }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();