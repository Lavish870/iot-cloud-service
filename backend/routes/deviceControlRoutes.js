const express = require("express");
const mongoose = require("mongoose");

const Device = require("../models/device");
const AutomationRule = require("../models/automationRule");

const DEVICE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

const VALID_METRICS = [
  "temperature_c",
  "humidity_percent",
  "pressure_hpa",
  "voltage_v",
  "air_quality_ppm",
  "light_lux",
  "soil_moisture_percent",
  "health_score",
  "battery_percent",
  "signal_strength_dbm",
];

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

function validateCommand(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return null;
  }

  if (body.type === "output") {
    const outputId = body.outputId;

    // Support built-in LED and existing relay output.
    if (
      !["relay_1", "led_builtin"].includes(outputId) ||
      typeof body.state !== "boolean"
    ) {
      return null;
    }

    const autoOffSeconds =
      body.autoOffSeconds === undefined
        ? 0
        : Number(body.autoOffSeconds);

    if (
      !Number.isInteger(autoOffSeconds) ||
      autoOffSeconds < 0 ||
      autoOffSeconds > 86400
    ) {
      return null;
    }

    return {
      type: "output",
      outputId,
      state: body.state,

      // Built-in LED does not use the relay auto-off timer.
      autoOffSeconds:
        outputId === "relay_1" && body.state
          ? autoOffSeconds
          : 0,
    };
  }

  if (body.type === "pwm") {
    const value = Number(body.value);

    if (
      body.outputId !== "pwm_1" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 100
    ) {
      return null;
    }

    return {
      type: "pwm",
      outputId: "pwm_1",
      value,
    };
  }

  if (body.type === "sampling_interval") {
    const seconds = Number(body.seconds);

    if (
      !Number.isInteger(seconds) ||
      seconds < 1 ||
      seconds > 3600
    ) {
      return null;
    }

    return {
      type: "sampling_interval",
      seconds,
    };
  }

  if (body.type === "auto_off") {
    const seconds = Number(body.seconds);

    if (
      body.outputId !== "relay_1" ||
      !Number.isInteger(seconds) ||
      seconds < 0 ||
      seconds > 86400
    ) {
      return null;
    }

    return {
      type: "auto_off",
      outputId: "relay_1",
      seconds,
    };
  }

  return null;
}

function validateRule(body) {
  const name =
    typeof body?.name === "string"
      ? body.name.trim()
      : "";

  const deviceId =
    typeof body?.deviceId === "string"
      ? body.deviceId.trim()
      : "";

  const metricKey = body?.metricKey;
  const mode = body?.mode;
  const outputId = body?.outputId || "relay_1";

  const triggerValue = Number(body?.triggerValue);
  const resetValue = Number(body?.resetValue);

  if (!name || name.length > 80) {
    return {
      error: "Rule name must contain 1–80 characters.",
    };
  }

  if (!DEVICE_ID_PATTERN.test(deviceId)) {
    return {
      error: "Invalid device ID.",
    };
  }

  if (!VALID_METRICS.includes(metricKey)) {
    return {
      error: "Unsupported sensor metric.",
    };
  }

  if (!["above", "below"].includes(mode)) {
    return {
      error: "Mode must be above or below.",
    };
  }

  if (
    !Number.isFinite(triggerValue) ||
    !Number.isFinite(resetValue)
  ) {
    return {
      error: "Both threshold values must be valid numbers.",
    };
  }

  if (outputId !== "relay_1") {
    return {
      error: "Unsupported output.",
    };
  }

  if (mode === "above" && resetValue >= triggerValue) {
    return {
      error: "Recovery threshold must be lower than the trigger threshold.",
    };
  }

  if (mode === "below" && resetValue <= triggerValue) {
    return {
      error: "Recovery threshold must be higher than the trigger threshold.",
    };
  }

  return {
    data: {
      name,
      deviceId,
      metricKey,
      mode,
      triggerValue,
      resetValue,
      outputId,
    },
  };
}

module.exports = function createDeviceControlRoutes({
  getDevices,
  isDeviceOnline,
  publishDeviceCommand,
}) {
  if (typeof getDevices !== "function") {
    throw new Error("Device control routes require getDevices().");
  }

  if (typeof isDeviceOnline !== "function") {
    throw new Error("Device control routes require isDeviceOnline().");
  }

  if (typeof publishDeviceCommand !== "function") {
    throw new Error(
      "Device control routes require publishDeviceCommand()."
    );
  }

  // Create a separate router instance for each route factory.
  const router = express.Router();

  // -----------------------------------------------
  // GET DEVICES OWNED BY THE SIGNED-IN USER
  // GET /api/control/devices
  // -----------------------------------------------

  router.get("/devices", async (req, res, next) => {
    try {
      const ownedDevices = await Device.find({
        owner: req.auth.userId,
        status: "active",
      })
        .select("deviceId")
        .lean();

      const ownedDeviceIds = new Set(
        ownedDevices.map((device) => device.deviceId)
      );

      const allSnapshots = await Promise.resolve(getDevices());

      const data = allSnapshots.filter((device) =>
        ownedDeviceIds.has(device.device_id)
      );

      return res.json({
        success: true,
        count: data.length,
        data,
      });
    } catch (error) {
      return next(error);
    }
  });

  // -----------------------------------------------
  // PUBLISH A COMMAND TO A DEVICE OWNED BY THE USER
  // POST /api/control/devices/:deviceId/commands
  // -----------------------------------------------

  router.post(
    "/devices/:deviceId/commands",
    async (req, res, next) => {
      try {
        const { deviceId } = req.params;

        if (!DEVICE_ID_PATTERN.test(deviceId)) {
          return sendError(res, 400, "Invalid device ID.");
        }

        // Verify ownership before checking device status.
        const device = await Device.findOne({
          deviceId,
          owner: req.auth.userId,
          status: "active",
        })
          .select("_id")
          .lean();

        if (!device) {
          return sendError(
            res,
            404,
            "Active device not found in your account."
          );
        }

        if (!isDeviceOnline(deviceId)) {
          return sendError(
            res,
            409,
            "Device is offline. Connect the device before sending commands."
          );
        }

        const command = validateCommand(req.body);

        if (!command) {
          return sendError(
            res,
            400,
            "Invalid device command or command values."
          );
        }

        await publishDeviceCommand(deviceId, command);

        return res.json({
          success: true,
          message: "Command published to MQTT broker.",
          data: {
            deviceId,
            command,
          },
        });
      } catch (error) {
        return next(error);
      }
    }
  );

  // -----------------------------------------------
  // GET AUTOMATION RULES OWNED BY THE USER
  // GET /api/control/automations
  // -----------------------------------------------

  router.get("/automations", async (req, res, next) => {
    try {
      const rules = await AutomationRule.find({
        owner: req.auth.userId,
      })
        .sort({ updatedAt: -1 })
        .lean();

      return res.json({
        success: true,
        count: rules.length,
        data: rules,
      });
    } catch (error) {
      return next(error);
    }
  });

  // -----------------------------------------------
  // CREATE AN AUTOMATION FOR AN OWNED ACTIVE DEVICE
  // POST /api/control/automations
  // -----------------------------------------------

  router.post("/automations", async (req, res, next) => {
    try {
      const validation = validateRule(req.body);

      if (validation.error) {
        return sendError(res, 400, validation.error);
      }

      const ruleData = validation.data;

      const device = await Device.findOne({
        deviceId: ruleData.deviceId,
        owner: req.auth.userId,
        status: "active",
      })
        .select("_id")
        .lean();

      if (!device) {
        return sendError(
          res,
          404,
          "Active device not found in your account."
        );
      }

      if (!isDeviceOnline(ruleData.deviceId)) {
        return sendError(
          res,
          409,
          "The selected device is offline."
        );
      }

      const rule = await AutomationRule.create({
        ...ruleData,
        owner: req.auth.userId,
        enabled: true,
        lastState: "off",
      });

      return res.status(201).json({
        success: true,
        message: "Automation rule created.",
        data: rule,
      });
    } catch (error) {
      return next(error);
    }
  });

  // -----------------------------------------------
  // UPDATE A RULE OWNED BY THE SIGNED-IN USER
  // PATCH /api/control/automations/:ruleId
  // -----------------------------------------------

  router.patch(
    "/automations/:ruleId",
    async (req, res, next) => {
      try {
        const { ruleId } = req.params;

        if (!mongoose.isValidObjectId(ruleId)) {
          return sendError(res, 400, "Invalid automation rule ID.");
        }

        const rule = await AutomationRule.findOne({
          _id: ruleId,
          owner: req.auth.userId,
        });

        if (!rule) {
          return sendError(res, 404, "Automation rule not found.");
        }

        if (typeof req.body?.enabled === "boolean") {
          const ownedDevice = await Device.findOne({
            deviceId: rule.deviceId,
            owner: req.auth.userId,
          })
            .select("status")
            .lean();

          // Do not re-enable a rule if the device is no longer
          // assigned to this account or is disabled.
          if (
            req.body.enabled &&
            (!ownedDevice || ownedDevice.status !== "active")
          ) {
            return sendError(
              res,
              404,
              "An active device for this automation was not found in your account."
            );
          }

          // Only send a command if this account still owns
          // the active device.
          if (
            !req.body.enabled &&
            rule.lastState === "on" &&
            ownedDevice?.status === "active" &&
            isDeviceOnline(rule.deviceId)
          ) {
            await publishDeviceCommand(rule.deviceId, {
              type: "output",
              outputId: rule.outputId,
              state: false,
              autoOffSeconds: 0,
              source: "automation-disabled",
            });
          }

          rule.enabled = req.body.enabled;
          rule.lastState = "off";
        }

        if (typeof req.body?.name === "string") {
          const name = req.body.name.trim();

          if (!name || name.length > 80) {
            return sendError(
              res,
              400,
              "Rule name must contain 1–80 characters."
            );
          }

          rule.name = name;
        }

        await rule.save();

        return res.json({
          success: true,
          message: "Automation rule updated.",
          data: rule,
        });
      } catch (error) {
        return next(error);
      }
    }
  );

  // -----------------------------------------------
  // DELETE A RULE OWNED BY THE SIGNED-IN USER
  // DELETE /api/control/automations/:ruleId
  // -----------------------------------------------

  router.delete(
    "/automations/:ruleId",
    async (req, res, next) => {
      try {
        const { ruleId } = req.params;

        if (!mongoose.isValidObjectId(ruleId)) {
          return sendError(res, 400, "Invalid automation rule ID.");
        }

        const rule = await AutomationRule.findOne({
          _id: ruleId,
          owner: req.auth.userId,
        });

        if (!rule) {
          return sendError(res, 404, "Automation rule not found.");
        }

        const ownedActiveDevice = await Device.findOne({
          deviceId: rule.deviceId,
          owner: req.auth.userId,
          status: "active",
        })
          .select("_id")
          .lean();

        // Never send a command to a device transferred to
        // another account or disabled.
        if (
          ownedActiveDevice &&
          rule.enabled &&
          rule.lastState === "on" &&
          isDeviceOnline(rule.deviceId)
        ) {
          await publishDeviceCommand(rule.deviceId, {
            type: "output",
            outputId: rule.outputId,
            state: false,
            autoOffSeconds: 0,
            source: "automation-deleted",
          });
        }

        await AutomationRule.deleteOne({
          _id: ruleId,
          owner: req.auth.userId,
        });

        return res.json({
          success: true,
          message: "Automation rule deleted.",
          deletedId: ruleId,
        });
      } catch (error) {
        return next(error);
      }
    }
  );

  return router;
};