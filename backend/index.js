
const path = require("path");
require("dotenv").config({
    path: path.join(__dirname, ".env")
});

const express = require("express");
const mqtt = require("mqtt");

const app = express();
app.use(express.json());

const PORT = 5000;

// MQTT credentials from .env
const {
    MQTT_URL,
    MQTT_USERNAME,
    MQTT_PASSWORD
} = process.env;

// Check configuration
if (!MQTT_URL || !MQTT_USERNAME || !MQTT_PASSWORD) {
    console.error("[CURA] MQTT configuration missing in .env");
    process.exit(1);
}

// Store latest readings temporarily
const latestReadings = new Map();

// MQTT topic
const MQTT_TOPIC = "cura/devices/+/telemetry";

// Connect to Mosquitto
const mqttClient = mqtt.connect(MQTT_URL, {
    username: MQTT_USERNAME,
    password: MQTT_PASSWORD,
    clientId: `cura-backend-${process.pid}`,
    reconnectPeriod: 3000,
    connectTimeout: 10000
});

// MQTT connection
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

// Receive sensor data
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
            received_at: new Date().toISOString()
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

// MQTT error handling
mqttClient.on("error", (error) => {
    console.error("[MQTT] Error:", error.message);
});

mqttClient.on("reconnect", () => {
    console.log("[MQTT] Reconnecting...");
});

// Health check
app.get("/api/health", (req, res) => {
    res.json({
        status: "running",
        mqtt_connected: mqttClient.connected
    });
});

// Latest sensor readings
app.get("/api/readings", (req, res) => {
    res.json({
        success: true,
        count: latestReadings.size,
        data: Array.from(latestReadings.values())
    });
});

// Individual device reading
app.get("/api/readings/:deviceId", (req, res) => {
    const reading = latestReadings.get(req.params.deviceId);

    if (!reading) {
        return res.status(404).json({
            success: false,
            message: "Device reading not found"
        });
    }

    res.json({
        success: true,
        data: reading
    });
});

// Start backend server
app.listen(PORT, "127.0.0.1", () => {
    console.log(`[CURA] Backend running on http://localhost:${PORT}`);
});
