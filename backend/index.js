const path = require("path");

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

const app = express();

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

/* =========================================================
   CONFIGURATION
========================================================= */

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

const isProduction = NODE_ENV === "production";

if (!MONGODB_URI) {
  console.error("[CURA] MONGODB_URI is missing in backend/.env");
  process.exit(1);
}

if (
  !AUTH_TOKEN_SECRET ||
  Buffer.byteLength(AUTH_TOKEN_SECRET) < 32
) {
  console.error(
    "[CURA] AUTH_TOKEN_SECRET must be at least 32 bytes. Generate a secure secret."
  );

  process.exit(1);
}

/* =========================================================
   SUPPORTED TELEMETRY FIELDS
========================================================= */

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
   MIDDLEWARE
========================================================= */

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || FRONTEND_ORIGINS.includes(origin)) {
        return callback(null, true);
      }

      return callback(
        new Error("Origin not allowed by CORS")
      );
    },

    credentials: true,
  })
);

app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

/* =========================================================
   AUTH WRITE REQUEST ORIGIN CHECK
========================================================= */

app.use("/api/auth", (req, res, next) => {
  const modifyingMethods = [
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
  ];

  const origin = req.get("origin");

  if (
    modifyingMethods.includes(req.method) &&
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

/* =========================================================
   AUTH CONFIGURATION
========================================================= */

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many attempts. Please try again after 15 minutes.",
  },
});

const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: "lax",
  maxAge: TOKEN_MAX_AGE,
  path: "/",
};

const emailPattern =
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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
  const lower = password.toLowerCase();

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

  const plain = lower
    .replace(/[013457@$!]/g, (character) => leetMap[character])
    .replace(/[^a-z]/g, "");

  return commonPasswords.some(
    (word) =>
      word.length >= password.length * 0.5 &&
      (
        lower.includes(word) ||
        (plain && plain.includes(word))
      )
  );
}

/* =========================================================
   JWT CONFIGURATION
========================================================= */

function createAuthToken(userId) {
  return jwt.sign(
    {},
    AUTH_TOKEN_SECRET,
    {
      subject: String(userId),
      issuer: "cura-api",
      expiresIn: "7d",
    }
  );
}

function setAuthCookie(res, userId) {
  const token = createAuthToken(userId);

  res.cookie(
    AUTH_COOKIE,
    token,
    cookieOptions
  );
}

function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
  });
}

/* =========================================================
   JWT AUTHENTICATION
========================================================= */

async function requireAuth(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE];

  if (!token) {
    return res.status(401).json({
      success: false,
      message:
        "Authentication required. Please sign in.",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(
      token,
      AUTH_TOKEN_SECRET,
      {
        issuer: "cura-api",
        algorithms: ["HS256"],
      }
    );

    if (
      !decoded ||
      typeof decoded.sub !== "string" ||
      !mongoose.isValidObjectId(decoded.sub)
    ) {
      throw new Error("Invalid token subject.");
    }
  } catch (error) {
    clearAuthCookie(res);

    return res.status(401).json({
      success: false,
      message:
        "Invalid or expired session. Please sign in again.",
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

/* =========================================================
   MQTT CLIENT
========================================================= */

let mqttClient = null;

const latestReadings = new Map();

/* =========================================================
   TELEMETRY NORMALIZATION

   Supports:
   - temperature_c
   - humidity_percent
   - pressure_hpa
   - voltage_v
   - air_quality_ppm
   - light_lux
   - soil_moisture_percent
   - health_score
   - battery_percent
   - signal_strength_dbm

   Also supports aliases and nested readings objects.
========================================================= */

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

  for (
    const [canonicalKey, aliases]
    of Object.entries(SENSOR_FIELD_ALIASES)
  ) {
    for (const alias of aliases) {
      const value = source[alias];

      if (
        typeof value === "number" &&
        Number.isFinite(value)
      ) {
        normalized[canonicalKey] = value;
        break;
      }
    }
  }

  // Optional generic key/value telemetry format.
  // Example: { metric_key: "temperature_c", value: 25.5 }

  if (
    typeof source.metric_key === "string" &&
    typeof source.value === "number" &&
    Number.isFinite(source.value)
  ) {
    const requestedKey = source.metric_key.trim();

    for (
      const [canonicalKey, aliases]
      of Object.entries(SENSOR_FIELD_ALIASES)
    ) {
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

/* =========================================================
   SENSOR IDENTITY

   One physical device can publish multiple sensor identities.
   Example:
   esp8266-001::DHT11
   esp8266-001::BMP280
========================================================= */

function createReadingIdentity(deviceId, sensorIdentity) {
  return `${deviceId}::${sensorIdentity}`;
}

/* =========================================================
   CONNECTION STATUS

   A sensor is considered connected when its latest MQTT
   heartbeat/telemetry was received within 30 seconds.
========================================================= */

function addConnectionStatus(reading, now = Date.now()) {
  const timestamp = Date.parse(reading.received_at);

  const ageMs = Number.isFinite(timestamp)
    ? Math.max(0, now - timestamp)
    : Number.POSITIVE_INFINITY;

  const isConnected =
    ageMs <= DEVICE_OFFLINE_AFTER_MS;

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

/* =========================================================
   MQTT TELEMETRY PROCESSOR
========================================================= */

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

  if (
    !deviceId ||
    deviceId.length > 128
  ) {
    console.warn("[MQTT] Missing or invalid device ID.");
    return;
  }

  if (
    topicDeviceId &&
    payloadDeviceId &&
    topicDeviceId !== payloadDeviceId
  ) {
    console.warn(
      `[MQTT] Payload device ID mismatch. Topic ID "${topicDeviceId}" will be used.`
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

  const hasNumericReading =
    Object.keys(sensorValues).length > 0;

  if (!hasNumericReading) {
    console.warn(
      `[MQTT] No supported numeric telemetry found for ${deviceId}/${sensorName}.`
    );

    return;
  }

  const readingId = createReadingIdentity(
    deviceId,
    sensorIdentity
  );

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

    received_at: new Date().toISOString(),
  };

  latestReadings.set(readingId, reading);

  console.log("\n========== CURA TELEMETRY ==========");
  console.log("Device:", deviceId);
  console.log("Sensor:", sensorName);
  console.log("Reading ID:", readingId);
  console.log("Measurements:", sensorValues);
  console.log("Received:", reading.received_at);
  console.log("====================================\n");
}

/* =========================================================
   START MQTT
========================================================= */

function startMqtt() {
  if (
    !MQTT_URL ||
    !MQTT_USERNAME ||
    !MQTT_PASSWORD
  ) {
    console.warn(
      "[MQTT] Configuration missing. MQTT is disabled; authentication will still run."
    );

    return;
  }

  mqttClient = mqtt.connect(
    MQTT_URL,
    {
      username: MQTT_USERNAME,
      password: MQTT_PASSWORD,

      clientId: `cura-backend-${process.pid}`,

      reconnectPeriod: 3000,
      connectTimeout: 10000,
    }
  );

  mqttClient.on("connect", () => {
    console.log("[MQTT] Connected to Mosquitto!");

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

        console.log(
          "[MQTT] Subscribed to:",
          MQTT_TOPIC
        );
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
    console.error(
      "[MQTT] Error:",
      error.message
    );
  });

  mqttClient.on("reconnect", () => {
    console.log("[MQTT] Reconnecting...");
  });

  mqttClient.on("offline", () => {
    console.warn("[MQTT] Client is offline.");
  });
}

/* =========================================================
   HEALTH CHECK
========================================================= */

app.get("/api/health", (req, res) => {
  res.json({
    status: "running",

    database_connected:
      mongoose.connection.readyState === 1,

    mqtt_connected:
      mqttClient ? mqttClient.connected : false,

    connected_sensors: Array.from(
      latestReadings.values()
    ).filter(
      (reading) => addConnectionStatus(reading).is_connected
    ).length,

    offline_after_seconds:
      DEVICE_OFFLINE_AFTER_MS / 1000,
  });
});

/* =========================================================
   SIGN UP
========================================================= */

app.post(
  "/api/auth/signup",
  authLimiter,
  async (req, res, next) => {
    try {
      const email =
        typeof req.body.email === "string"
          ? req.body.email.trim().toLowerCase()
          : "";

      const password =
        typeof req.body.password === "string"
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
          message:
            "Password must contain at least 8 characters.",
        });
      }

      if (
        Buffer.byteLength(password, "utf8") > 72
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Password is too long. Maximum size is 72 UTF-8 bytes.",
        });
      }

      if (isCommonPassword(password)) {
        return res.status(400).json({
          success: false,
          message:
            "Please choose a less common password.",
        });
      }

      const existingUser = await User.findOne({
        email,
      }).lean();

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message:
            "An account with this email already exists.",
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
          message:
            "An account with this email already exists.",
        });
      }

      next(error);
    }
  }
);

/* =========================================================
   SIGN IN
========================================================= */

app.post(
  "/api/auth/signin",
  authLimiter,
  async (req, res, next) => {
    try {
      const email =
        typeof req.body.email === "string"
          ? req.body.email.trim().toLowerCase()
          : "";

      const password =
        typeof req.body.password === "string"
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
      next(error);
    }
  }
);

/* =========================================================
   CURRENT USER
========================================================= */

app.get("/api/auth/me", requireAuth, (req, res) => {
  return res.json({
    success: true,
    user: publicUser(req.user),
  });
});

/* =========================================================
   SIGN OUT
========================================================= */

app.post("/api/auth/logout", (req, res) => {
  clearAuthCookie(res);

  return res.json({
    success: true,
    message: "Signed out successfully.",
  });
});

/* =========================================================
   PROTECTED SENSOR ROUTES
========================================================= */

// Return latest reading for every known sensor identity.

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

    const offlineCount =
      data.length - connectedCount;

    return res.json({
      success: true,

      count: data.length,

      connected_count: connectedCount,

      offline_count: offlineCount,

      offline_after_seconds:
        DEVICE_OFFLINE_AFTER_MS / 1000,

      server_time: new Date(now).toISOString(),

      data,
    });
  }
);

// Return all sensor identities for one physical device,
// or one exact reading identity if supplied.

app.get(
  "/api/readings/:deviceId",
  requireAuth,
  (req, res) => {
    const requestedId = req.params.deviceId;

    const directReading =
      latestReadings.get(requestedId);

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

      data: data.length === 1 ? data[0] : data,
    });
  }
);

/* =========================================================
   ERROR HANDLER
========================================================= */

app.use((error, req, res, next) => {
  console.error(
    "[CURA API ERROR]",
    error.message
  );

  if (res.headersSent) {
    return next(error);
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
});

/* =========================================================
   START SERVER
========================================================= */

async function startServer() {
  try {
    await mongoose.connect(
      MONGODB_URI,
      {
        serverSelectionTimeoutMS: 10000,
      }
    );

    console.log(
      "[DATABASE] MongoDB connected successfully."
    );

    mongoose.connection.on("error", (error) => {
      console.error(
        "[DATABASE] MongoDB error:",
        error.message
      );
    });

    startMqtt();

    app.listen(
      PORT,
      "0.0.0.0",
      () => {
        console.log(
          `[CURA] Backend running on port ${PORT}`
        );

        console.log(
          "[CURA] Authentication API is ready."
        );

        console.log(
          `[CURA] Sensor offline threshold: ${
            DEVICE_OFFLINE_AFTER_MS / 1000
          } seconds`
        );
      }
    );
  } catch (error) {
    console.error(
      "[CURA] Backend startup failed:",
      error.message
    );

    process.exit(1);
  }
}

startServer();