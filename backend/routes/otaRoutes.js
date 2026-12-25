
const express = require("express");
const mongoose = require("mongoose");

const Device = require("../models/device");
const FirmwareRelease = require("../models/firmwareRelease");
const OtaDeployment = require("../models/otaDeployment");

const DEVICE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

function compareVersions(left, right) {
  const pattern =
    /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

  const a = String(left || "").match(pattern);
  const b = String(right || "").match(pattern);

  if (!a || !b) return 0;

  for (let i = 1; i <= 3; i += 1) {
    const difference = Number(a[i]) - Number(b[i]);

    if (difference !== 0) {
      return difference > 0 ? 1 : -1;
    }
  }

  // A stable release is newer than its prerelease.
  if (!a[4] && b[4]) return 1;
  if (a[4] && !b[4]) return -1;
  if (!a[4] && !b[4]) return 0;

  const aParts = a[4].split(".");
  const bParts = b[4].split(".");
  const length = Math.max(aParts.length, bParts.length);

  for (let i = 0; i < length; i += 1) {
    if (aParts[i] === undefined) return -1;
    if (bParts[i] === undefined) return 1;
    if (aParts[i] === bParts[i]) continue;

    const aNumeric = /^\d+$/.test(aParts[i]);
    const bNumeric = /^\d+$/.test(bParts[i]);

    if (aNumeric && bNumeric) {
      return Number(aParts[i]) > Number(bParts[i]) ? 1 : -1;
    }

    if (aNumeric !== bNumeric) {
      return aNumeric ? -1 : 1;
    }

    return aParts[i] > bParts[i] ? 1 : -1;
  }

  return 0;
}

function toPublicRelease(release) {
  return {
    id: String(release._id),
    name: release.name,
    version: release.version,
    deviceFamily: release.deviceFamily,
    updateType: release.updateType,
    artifactName: release.artifactName,
    artifactSize: release.artifactSize,
    sha256: release.sha256,
    releaseNotes: release.releaseNotes,
    publishedAt: release.publishedAt,
  };
}

function toPublicDevice(device, isOnline, availableUpdatesCount = 0) {
  return {
    id: String(device._id),
    deviceId: device.deviceId,
    name: device.name,
    deviceFamily: device.deviceFamily,
    hardwareRevision: device.hardwareRevision,
    applicationVersion: device.applicationVersion,
    runtimeVersion: device.runtimeVersion,
    status: device.status,
    isOnline,
    lastSeenAt: device.lastSeenAt,
    otaCapabilities: device.otaCapabilities || [],
    availableUpdatesCount,
  };
}

module.exports = function createOtaRoutes({
  otaService,
  isDeviceOnline,
}) {
  if (!otaService || typeof otaService.startDeployment !== "function") {
    throw new Error(
      "OTA routes require an otaService with startDeployment()."
    );
  }

  if (typeof isDeviceOnline !== "function") {
    throw new Error(
      "OTA routes require an isDeviceOnline() function."
    );
  }

  const router = express.Router();

  // ------------------------------------------------
  // GET CONSUMER'S REGISTERED DEVICES
  // GET /api/ota/devices
  // ------------------------------------------------

  router.get("/devices", async (req, res, next) => {
    try {
      const devices = await Device.find({
        owner: req.auth.userId,
        status: { $ne: "disabled" },
      })
        .sort({ updatedAt: -1 })
        .lean();

      const deviceFamilies = [
        ...new Set(devices.map((device) => device.deviceFamily)),
      ];

      const releases = deviceFamilies.length
        ? await FirmwareRelease.find({
            deviceFamily: { $in: deviceFamilies },
            status: "published",
          })
            .sort({ publishedAt: -1 })
            .lean()
        : [];

      const data = devices.map((device) => {
        const availableUpdates = releases.filter((release) => {
          if (
            release.deviceFamily !== device.deviceFamily ||
            release.updateType !== "application" ||
            !(device.otaCapabilities || []).includes("application")
          ) {
            return false;
          }

          if (!device.applicationVersion) {
            return true;
          }

          return (
            compareVersions(
              release.version,
              device.applicationVersion
            ) > 0
          );
        });

        return toPublicDevice(
          device,
          isDeviceOnline(device.deviceId),
          availableUpdates.length
        );
      });

      return res.json({
        success: true,
        count: data.length,
        data,
      });
    } catch (error) {
      return next(error);
    }
  });

  // ------------------------------------------------
  // GET AVAILABLE UPDATES FOR ONE OWNED DEVICE
  // GET /api/ota/devices/:deviceId/updates
  // ------------------------------------------------

  router.get(
    "/devices/:deviceId/updates",
    async (req, res, next) => {
      try {
        const { deviceId } = req.params;

        if (!DEVICE_ID_PATTERN.test(deviceId)) {
          return sendError(res, 400, "Invalid device ID.");
        }

        const device = await Device.findOne({
          deviceId,
          owner: req.auth.userId,
          status: { $ne: "disabled" },
        }).lean();

        if (!device) {
          return sendError(
            res,
            404,
            "Device not found in your account."
          );
        }

        if (
          !(device.otaCapabilities || []).includes("application")
        ) {
          return res.json({
            success: true,
            data: [],
            message: "This device does not support application OTA updates.",
          });
        }

        const releases = await FirmwareRelease.find({
          deviceFamily: device.deviceFamily,
          updateType: "application",
          status: "published",
        })
          .sort({ publishedAt: -1 })
          .lean();

        const availableUpdates = releases
          .filter((release) => {
            if (!device.applicationVersion) return true;

            return (
              compareVersions(
                release.version,
                device.applicationVersion
              ) > 0
            );
          })
          .map(toPublicRelease);

        return res.json({
          success: true,
          count: availableUpdates.length,
          data: availableUpdates,
          device: {
            deviceId: device.deviceId,
            name: device.name,
            currentVersion: device.applicationVersion || null,
          },
        });
      } catch (error) {
        return next(error);
      }
    }
  );

  // ------------------------------------------------
  // START OTA DEPLOYMENT
  // POST /api/ota/deployments
  // Body: { deviceId, releaseId }
  // ------------------------------------------------

  router.post("/deployments", async (req, res, next) => {
    try {
      const deviceId =
        typeof req.body?.deviceId === "string"
          ? req.body.deviceId.trim()
          : "";

      const releaseId =
        typeof req.body?.releaseId === "string"
          ? req.body.releaseId.trim()
          : "";

      if (!DEVICE_ID_PATTERN.test(deviceId)) {
        return sendError(res, 400, "Invalid device ID.");
      }

      if (!mongoose.isValidObjectId(releaseId)) {
        return sendError(res, 400, "Invalid firmware release ID.");
      }

      const device = await Device.findOne({
        deviceId,
        owner: req.auth.userId,
      });

      if (!device || device.status !== "active") {
        return sendError(
          res,
          404,
          "An active registered device was not found."
        );
      }

      if (!isDeviceOnline(deviceId)) {
        return sendError(
          res,
          409,
          "Device is offline. Connect it before starting an update."
        );
      }

      if (
        !(device.otaCapabilities || []).includes("application")
      ) {
        return sendError(
          res,
          400,
          "This device does not support application OTA updates."
        );
      }

      const release = await FirmwareRelease.findOne({
        _id: releaseId,
        deviceFamily: device.deviceFamily,
        updateType: "application",
        status: "published",
      });

      if (!release) {
        return sendError(
          res,
          404,
          "Published compatible firmware release not found."
        );
      }

      if (
        device.applicationVersion &&
        compareVersions(
          release.version,
          device.applicationVersion
        ) <= 0
      ) {
        return sendError(
          res,
          409,
          "This firmware is not newer than the installed version."
        );
      }

      const deployment = await otaService.startDeployment({
        ownerId: req.auth.userId,
        deviceId,
        releaseId,
      });

      return res.status(201).json({
        success: true,
        message: "OTA deployment has been queued.",
        data: deployment,
      });
    } catch (error) {
      return next(error);
    }
  });

  // ------------------------------------------------
  // GET CONSUMER'S DEPLOYMENT HISTORY
  // GET /api/ota/deployments
  // ------------------------------------------------

  router.get("/deployments", async (req, res, next) => {
    try {
      const deployments = await OtaDeployment.find({
        owner: req.auth.userId,
      })
        .populate("device", "deviceId name")
        .populate("release", "name version")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();

      return res.json({
        success: true,
        count: deployments.length,
        data: deployments,
      });
    } catch (error) {
      return next(error);
    }
  });

  // ------------------------------------------------
  // GET ONE DEPLOYMENT
  // GET /api/ota/deployments/:deploymentId
  // ------------------------------------------------

  router.get(
    "/deployments/:deploymentId",
    async (req, res, next) => {
      try {
        const { deploymentId } = req.params;

        if (!mongoose.isValidObjectId(deploymentId)) {
          return sendError(
            res,
            400,
            "Invalid deployment ID."
          );
        }

        const deployment = await OtaDeployment.findOne({
          _id: deploymentId,
          owner: req.auth.userId,
        })
          .populate("device", "deviceId name")
          .populate("release", "name version")
          .lean();

        if (!deployment) {
          return sendError(
            res,
            404,
            "OTA deployment not found."
          );
        }

        return res.json({
          success: true,
          data: deployment,
        });
      } catch (error) {
        return next(error);
      }
    }
  );

  return router;
};
