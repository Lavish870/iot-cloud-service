const express = require("express");

const Device = require("../models/device");
const User = require("../models/user");
const AutomationRule = require("../models/automationRule");

const DEVICE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

const VERSION_PATTERN =
  /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

const VALID_DEVICE_FAMILIES = [
  "esp8266-micropython",
];

const VALID_STATUSES = [
  "pending",
  "active",
  "disabled",
];

const VALID_OTA_CAPABILITIES = [
  "application",
];

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

function optionalText(value, maxLength, fieldName) {
  if (value === undefined || value === null) {
    return { value: undefined };
  }

  if (typeof value !== "string") {
    return {
      error: `${fieldName} must be text.`,
    };
  }

  const normalized = value.trim();

  if (normalized.length > maxLength) {
    return {
      error: `${fieldName} cannot exceed ${maxLength} characters.`,
    };
  }

  return { value: normalized };
}

module.exports = function createAdminDeviceRoutes({
  isDeviceOnline,
}) {
  if (typeof isDeviceOnline !== "function") {
    throw new Error(
      "Admin device routes require isDeviceOnline()."
    );
  }

  const router = express.Router();

  // --------------------------------------------------
  // GET ALL REGISTERED DEVICES
  // GET /api/admin/devices
  // --------------------------------------------------

  router.get("/", async (req, res, next) => {
    try {
      const devices = await Device.find({})
        .populate("owner", "email")
        .sort({ createdAt: -1 })
        .lean();

      const data = devices.map((device) => ({
        ...device,
        isOnline: isDeviceOnline(device.deviceId),
      }));

      return res.json({
        success: true,
        count: data.length,
        data,
      });
    } catch (error) {
      return next(error);
    }
  });

  // --------------------------------------------------
  // REGISTER A DEVICE AND ASSIGN IT TO A USER
  // POST /api/admin/devices
  // --------------------------------------------------

  router.post("/", async (req, res, next) => {
    try {
      const deviceId =
        typeof req.body?.deviceId === "string"
          ? req.body.deviceId.trim()
          : "";

      const name =
        typeof req.body?.name === "string"
          ? req.body.name.trim()
          : "";

      const ownerEmail =
        typeof req.body?.ownerEmail === "string"
          ? req.body.ownerEmail.trim().toLowerCase()
          : "";

      const deviceFamily =
        req.body?.deviceFamily || "esp8266-micropython";

      const hardwareRevision = optionalText(
        req.body?.hardwareRevision,
        64,
        "Hardware revision"
      );

      const applicationVersion = optionalText(
        req.body?.applicationVersion,
        32,
        "Application version"
      );

      const runtimeVersion = optionalText(
        req.body?.runtimeVersion,
        64,
        "Runtime version"
      );

      if (!DEVICE_ID_PATTERN.test(deviceId)) {
        return sendError(
          res,
          400,
          "Device ID must contain 1–64 letters, numbers, underscores or hyphens."
        );
      }

      if (!name || name.length > 80) {
        return sendError(
          res,
          400,
          "Device name must contain 1–80 characters."
        );
      }

      if (
        !ownerEmail ||
        ownerEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)
      ) {
        return sendError(
          res,
          400,
          "Enter a valid owner email address."
        );
      }

      if (!VALID_DEVICE_FAMILIES.includes(deviceFamily)) {
        return sendError(
          res,
          400,
          "Unsupported device family."
        );
      }

      if (
        hardwareRevision.error ||
        applicationVersion.error ||
        runtimeVersion.error
      ) {
        return sendError(
          res,
          400,
          hardwareRevision.error ||
            applicationVersion.error ||
            runtimeVersion.error
        );
      }

      const initialVersion = applicationVersion.value || "";

      if (
        initialVersion &&
        !VERSION_PATTERN.test(initialVersion)
      ) {
        return sendError(
          res,
          400,
          "Application version must use semantic versioning, e.g. 1.0.0."
        );
      }

      const requestedCapabilities =
        req.body?.otaCapabilities === undefined
          ? ["application"]
          : req.body.otaCapabilities;

      if (
        !Array.isArray(requestedCapabilities) ||
        requestedCapabilities.length > VALID_OTA_CAPABILITIES.length ||
        requestedCapabilities.some(
          (capability) =>
            !VALID_OTA_CAPABILITIES.includes(capability)
        ) ||
        new Set(requestedCapabilities).size !==
          requestedCapabilities.length
      ) {
        return sendError(
          res,
          400,
          "Invalid OTA capabilities."
        );
      }

      const owner = await User.findOne({
        email: ownerEmail,
      }).select("_id email");

      if (!owner) {
        return sendError(
          res,
          404,
          "No CURA account exists with that email address."
        );
      }

      const existingDevice = await Device.findOne({
        deviceId,
      }).select("_id");

      if (existingDevice) {
        return sendError(
          res,
          409,
          "This device ID is already registered."
        );
      }

      const device = await Device.create({
        owner: owner._id,
        deviceId,
        name,
        deviceFamily,
        hardwareRevision: hardwareRevision.value || "",
        applicationVersion: initialVersion,
        runtimeVersion: runtimeVersion.value || "",
        otaCapabilities: requestedCapabilities,
        status: "active",
        provisionedAt: new Date(),
      });

      const populatedDevice = await Device.findById(device._id)
        .populate("owner", "email")
        .lean();

      return res.status(201).json({
        success: true,
        message: "Device registered and assigned successfully.",
        data: {
          ...populatedDevice,
          isOnline: isDeviceOnline(deviceId),
        },
      });
    } catch (error) {
      if (error.code === 11000) {
        return sendError(
          res,
          409,
          "A device with this ID is already registered."
        );
      }

      return next(error);
    }
  });

  // --------------------------------------------------
  // UPDATE DEVICE OWNER, NAME OR STATUS
  // PATCH /api/admin/devices/:deviceId
  // --------------------------------------------------

  router.patch("/:deviceId", async (req, res, next) => {
    try {
      const { deviceId } = req.params;

      if (!DEVICE_ID_PATTERN.test(deviceId)) {
        return sendError(res, 400, "Invalid device ID.");
      }

      const device = await Device.findOne({ deviceId });

      if (!device) {
        return sendError(
          res,
          404,
          "Registered device not found."
        );
      }

      const originalOwnerId = String(device.owner);
      let ownerChanged = false;

      const hasOwnerEmail = Object.prototype.hasOwnProperty.call(
        req.body || {},
        "ownerEmail"
      );

      if (hasOwnerEmail) {
        const ownerEmail =
          typeof req.body.ownerEmail === "string"
            ? req.body.ownerEmail.trim().toLowerCase()
            : "";

        if (
          !ownerEmail ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)
        ) {
          return sendError(
            res,
            400,
            "Enter a valid owner email address."
          );
        }

        const owner = await User.findOne({
          email: ownerEmail,
        }).select("_id");

        if (!owner) {
          return sendError(
            res,
            404,
            "No CURA account exists with that email address."
          );
        }

        ownerChanged = String(owner._id) !== originalOwnerId;
        device.owner = owner._id;
      }

      if (
        Object.prototype.hasOwnProperty.call(
          req.body || {},
          "name"
        )
      ) {
        const name =
          typeof req.body.name === "string"
            ? req.body.name.trim()
            : "";

        if (!name || name.length > 80) {
          return sendError(
            res,
            400,
            "Device name must contain 1–80 characters."
          );
        }

        device.name = name;
      }

      if (
        Object.prototype.hasOwnProperty.call(
          req.body || {},
          "status"
        )
      ) {
        if (!VALID_STATUSES.includes(req.body.status)) {
          return sendError(
            res,
            400,
            "Status must be pending, active or disabled."
          );
        }

        device.status = req.body.status;
      }

      // Disable existing automation rules when a device is
      // reassigned or becomes unavailable.
      const deviceBecomesUnavailable = device.status !== "active";

      if (ownerChanged || deviceBecomesUnavailable) {
        await AutomationRule.updateMany(
          { deviceId },
          {
            $set: {
              enabled: false,
              lastState: "off",
            },
          }
        );
      }

      await device.save();

      const updatedDevice = await Device.findById(device._id)
        .populate("owner", "email")
        .lean();

      return res.json({
        success: true,
        message: "Device updated successfully.",
        data: {
          ...updatedDevice,
          isOnline: isDeviceOnline(deviceId),
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
};