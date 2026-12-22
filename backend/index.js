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

const AUTH_COOKIE = "cura_auth";
const TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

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

if (!AUTH_TOKEN_SECRET || Buffer.byteLength(AUTH_TOKEN_SECRET) < 32) {
  console.error(
    "[CURA] AUTH_TOKEN_SECRET must be at least 32 bytes. Generate a secure secret."
  );
  process.exit(1);
}

/* =========================================
   MIDDLEWARE
========================================= */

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

app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

// Check browser origins on authentication write requests.
app.use("/api/auth", (req, res, next) => {
  const modifyingMethods = ["POST", "PUT", "PATCH", "DELETE"];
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

/* =========================================
   AUTH CONFIGURATION
========================================= */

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
      (lower.includes(word) || (plain && plain.includes(word)))
  );
}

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
/* =========================================
   JWT AUTHENTICATION MIDDLEWARE
========================================= */

async function requireAuth(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE];

  // No JWT cookie
  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please sign in.",
    });
  }

  let decoded;

  // Verify JWT signature and expiry
  try {
    decoded = jwt.verify(token, AUTH_TOKEN_SECRET, {
      issuer: "cura-api",
      algorithms: ["HS256"],
    });

    if (typeof decoded.sub !== "string" || !decoded.sub) {
      throw new Error("Invalid token subject");
    }
  } catch (error) {
    clearAuthCookie(res);

    return res.status(401).json({
      success: false,
      message: "Session expired or invalid. Please sign in again.",
    });
  }

  // Confirm that the user still exists in MongoDB
  try {
    const userExists = await User.exists({
      _id: decoded.sub,
    });

    if (!userExists) {
      clearAuthCookie(res);

      return res.status(401).json({
        success: false,
        message: "User account no longer exists.",
      });
    }

    req.auth = {
      userId: decoded.sub,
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

/* =========================================
   HEALTH CHECK
========================================= */

app.get("/api/health", (req, res) => {
  res.json({
    status: "running",
    database_connected: mongoose.connection.readyState === 1,
    mqtt_connected: mqttClient ? mqttClient.connected : false,
  });
});

/* =========================================
   AUTHENTICATION ROUTES
========================================= */

// CREATE ACCOUNT
app.post("/api/auth/signup", authLimiter, async (req, res, next) => {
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

    if (email.length > 254 || !emailPattern.test(email)) {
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

    const existingUser = await User.findOne({ email }).lean();

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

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

    next(error);
  }
});

// SIGN IN
app.post("/api/auth/signin", authLimiter, async (req, res, next) => {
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

    if (email.length > 254 || !emailPattern.test(email)) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const user = await User.findOne({ email }).select("+passwordHash");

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
});

// CURRENT USER
// CURRENT AUTHENTICATED USER
app.get("/api/auth/me", requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.auth.userId);

    if (!user) {
      clearAuthCookie(res);

      return res.status(401).json({
        success: false,
        message: "User account not found.",
      });
    }

    return res.json({
      success: true,
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
});

// SIGN OUT
app.post("/api/auth/logout", (req, res) => {
  clearAuthCookie(res);

  return res.json({
    success: true,
    message: "Signed out successfully.",
  });
});

/* =========================================
   MQTT TELEMETRY
========================================= */

const latestReadings = new Map();

const MQTT_TOPIC = "cura/devices/+/telemetry";

let mqttClient = null;

function startMqtt() {
  if (!MQTT_URL || !MQTT_USERNAME || !MQTT_PASSWORD) {
    console.warn(
      "[MQTT] Configuration missing. MQTT is disabled; authentication will still run."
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
    console.log("[MQTT] Connected to Mosquitto!");

    mqttClient.subscribe(MQTT_TOPIC, { qos: 0 }, (error) => {
      if (error) {
        console.error("[MQTT] Subscribe failed:", error.message);
        return;
      }

      console.log("[MQTT] Subscribed to:", MQTT_TOPIC);
    });
  });

  mqttClient.on("message", (topic, message) => {
    try {
      const data = JSON.parse(message.toString());

      const deviceId = data.device_id || topic.split("/")[2];

      if (
        typeof data.temperature_c !== "number" ||
        typeof data.humidity_percent !== "number"
      ) {
        console.log("[MQTT] Invalid sensor readings received");
        return;
      }

      const reading = {
        ...data,
        received_at: new Date().toISOString(),
      };

      latestReadings.set(deviceId, reading);

      console.log("\n========== CURA TELEMETRY ==========");
      console.log("Device:", deviceId);
      console.log("Sensor:", data.sensor);
      console.log("Temperature:", data.temperature_c, "°C");
      console.log("Humidity:", data.humidity_percent, "%");
      console.log("Received:", reading.received_at);
      console.log("====================================\n");
    } catch (error) {
      console.error("[MQTT] Message processing error:", error.message);
    }
  });

  mqttClient.on("error", (error) => {
    console.error("[MQTT] Error:", error.message);
  });

  mqttClient.on("reconnect", () => {
    console.log("[MQTT] Reconnecting...");
  });
}

// Latest sensor readings
app.get("/api/readings", requireAuth, (req, res) => {
  res.json({
    success: true,
    count: latestReadings.size,
    data: Array.from(latestReadings.values()),
  });
});

// Individual device reading
app.get("/api/readings/:deviceId", requireAuth, (req, res) => {
  const reading = latestReadings.get(req.params.deviceId);

  if (!reading) {
    return res.status(404).json({
      success: false,
      message: "Device reading not found.",
    });
  }

  return res.json({
    success: true,
    data: reading,
  });
});

/* =========================================
   ERROR HANDLER
========================================= */

app.use((error, req, res, next) => {
  console.error("[CURA API ERROR]", error.message);

  if (res.headersSent) {
    return next(error);
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
});

/* =========================================
   START SERVER
========================================= */

async function startServer() {
  try {
    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("[DATABASE] MongoDB connected successfully.");

    mongoose.connection.on("error", (error) => {
      console.error("[DATABASE] MongoDB error:", error.message);
    });

    startMqtt();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`[CURA] Backend running on port ${PORT}`);
      console.log("[CURA] Authentication API is ready.");
    });
  } catch (error) {
    console.error("[CURA] Backend startup failed:", error.message);
    process.exit(1);
  }
}

startServer();