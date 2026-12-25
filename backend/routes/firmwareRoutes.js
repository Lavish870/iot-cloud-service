
const express = require("express");
const multer = require("multer");
const crypto = require("node:crypto");

const FirmwareRelease = require("../models/firmwareRelease");

const MAX_FIRMWARE_SIZE = 128 * 1024;

const VERSION_PATTERN =
  /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

function createFirmwareRoutes({
  firmwareStorageService,
} = {}) {
  if (!firmwareStorageService) {
    throw new Error(
      "Firmware routes require firmwareStorageService."
    );
  }

  const router = express.Router();

  // --------------------------------------------------
  // MULTER CONFIGURATION
  // --------------------------------------------------

  const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
      fileSize: MAX_FIRMWARE_SIZE,
      files: 1,
      fields: 4,
      fieldSize: 4096,
    },

    fileFilter(req, file, callback) {
      if (file.originalname !== "main.py") {
        return callback(
          new Error(
            "Only a file named main.py can be uploaded."
          )
        );
      }

      callback(null, true);
    },
  });

  function handleUpload(req, res, next) {
    upload.single("firmware")(
      req,
      res,
      (error) => {
        if (!error) {
          return next();
        }

        if (error.code === "LIMIT_FILE_SIZE") {
          return res.status(413).json({
            success: false,
            message: "Firmware file cannot exceed 128 KB.",
          });
        }

        if (error.code === "LIMIT_FILE_COUNT") {
          return res.status(400).json({
            success: false,
            message: "Only one firmware file is allowed.",
          });
        }

        return res.status(400).json({
          success: false,
          message: error.message || "Invalid firmware upload.",
        });
      }
    );
  }

  // --------------------------------------------------
  // PUBLIC RELEASE RESPONSE
  // --------------------------------------------------

  function publicRelease(release) {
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
      status: release.status,
      publishedAt: release.publishedAt,
      createdAt: release.createdAt,
      updatedAt: release.updatedAt,
    };
  }

  // --------------------------------------------------
  // GET FIRMWARE RELEASES
  // GET /api/admin/firmware
  // --------------------------------------------------

  router.get("/", async (req, res, next) => {
    try {
      const releases = await FirmwareRelease.find()
        .sort({ createdAt: -1 })
        .limit(100);

      return res.json({
        success: true,
        count: releases.length,
        data: releases.map(publicRelease),
      });
    } catch (error) {
      next(error);
    }
  });

  // --------------------------------------------------
  // UPLOAD FIRMWARE
  // POST /api/admin/firmware
  // --------------------------------------------------

  router.post(
    "/",
    handleUpload,
    async (req, res, next) => {
      let savedFirmware = null;

      try {
        const name =
          typeof req.body?.name === "string"
            ? req.body.name.trim()
            : "";

        const version =
          typeof req.body?.version === "string"
            ? req.body.version.trim()
            : "";

        const releaseNotes =
          typeof req.body?.releaseNotes === "string"
            ? req.body.releaseNotes.trim()
            : "";

        const deviceFamily =
          req.body?.deviceFamily ||
          "esp8266-micropython";

        if (!req.file) {
          return res.status(400).json({
            success: false,
            message: "Please select a main.py firmware file.",
          });
        }

        if (!name || name.length > 80) {
          return res.status(400).json({
            success: false,
            message: "Release name must contain 1–80 characters.",
          });
        }

        if (!VERSION_PATTERN.test(version)) {
          return res.status(400).json({
            success: false,
            message: "Use a valid version such as 1.0.0.",
          });
        }

        if (releaseNotes.length > 2000) {
          return res.status(400).json({
            success: false,
            message: "Release notes cannot exceed 2000 characters.",
          });
        }

        if (deviceFamily !== "esp8266-micropython") {
          return res.status(400).json({
            success: false,
            message: "Unsupported device family.",
          });
        }

        const buffer = req.file.buffer;

        if (
          !Buffer.isBuffer(buffer) ||
          buffer.length === 0 ||
          buffer.length > MAX_FIRMWARE_SIZE
        ) {
          return res.status(400).json({
            success: false,
            message: "Invalid firmware file.",
          });
        }

        // Ensure the uploaded file is valid UTF-8 text.
        const sourceCode = buffer.toString("utf8");

        if (
          sourceCode.includes("\u0000") ||
          !Buffer.from(sourceCode, "utf8").equals(buffer)
        ) {
          return res.status(400).json({
            success: false,
            message: "Firmware must be a valid UTF-8 Python source file.",
          });
        }

        // Reject an existing release version.
        const existingRelease = await FirmwareRelease.findOne({
          deviceFamily,
          version,
        });

        if (existingRelease) {
          return res.status(409).json({
            success: false,
            message: "This firmware version already exists.",
          });
        }

        // Calculate SHA-256 before storage.
        const sha256 = crypto
          .createHash("sha256")
          .update(buffer)
          .digest("hex");

        // Store firmware in MongoDB GridFS.
        savedFirmware =
          await firmwareStorageService.saveFirmware({
            buffer,
            filename: `cura-${deviceFamily}-${version}-main.py`,
            metadata: {
              deviceFamily,
              version,
              sha256,
              uploadedBy: req.auth.userId,
            },
          });

        const release = await FirmwareRelease.create({
          uploadedBy: req.auth.userId,

          name,
          version,
          deviceFamily,

          updateType: "application",
          artifactName: "main.py",

          storageId: savedFirmware.id,
          artifactSize: buffer.length,
          sha256,

          releaseNotes,
          status: "draft",
        });

        return res.status(201).json({
          success: true,
          message: "Firmware uploaded successfully as a draft.",
          data: publicRelease(release),
        });
      } catch (error) {
        // Remove the stored file if metadata creation fails.
        if (savedFirmware?.id) {
          try {
            await firmwareStorageService.deleteFirmware(
              savedFirmware.id
            );
          } catch (cleanupError) {
            console.error(
              "[OTA] Firmware cleanup failed:",
              cleanupError.message
            );
          }
        }

        if (error.code === 11000) {
          return res.status(409).json({
            success: false,
            message: "This firmware version already exists.",
          });
        }

        next(error);
      }
    }
  );

  // --------------------------------------------------
  // PUBLISH FIRMWARE RELEASE
  // PATCH /api/admin/firmware/:releaseId/publish
  // --------------------------------------------------

  router.patch(
    "/:releaseId/publish",
    async (req, res, next) => {
      try {
        const { releaseId } = req.params;

        if (!/^[a-f0-9]{24}$/i.test(releaseId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid firmware release ID.",
          });
        }

        const release = await FirmwareRelease.findById(
          releaseId
        );

        if (!release) {
          return res.status(404).json({
            success: false,
            message: "Firmware release not found.",
          });
        }

        if (release.status !== "draft") {
          return res.status(409).json({
            success: false,
            message: "Only draft releases can be published.",
          });
        }

        release.status = "published";
        release.publishedAt = new Date();

        await release.save();

        return res.json({
          success: true,
          message: "Firmware release published successfully.",
          data: publicRelease(release),
        });
      } catch (error) {
        next(error);
      }
    }
  );

  // --------------------------------------------------
  // ARCHIVE FIRMWARE RELEASE
  // PATCH /api/admin/firmware/:releaseId/archive
  // --------------------------------------------------

  router.patch(
    "/:releaseId/archive",
    async (req, res, next) => {
      try {
        const { releaseId } = req.params;

        if (!/^[a-f0-9]{24}$/i.test(releaseId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid firmware release ID.",
          });
        }

        const release = await FirmwareRelease.findById(
          releaseId
        );

        if (!release) {
          return res.status(404).json({
            success: false,
            message: "Firmware release not found.",
          });
        }

        if (release.status === "archived") {
          return res.status(409).json({
            success: false,
            message: "Firmware release is already archived.",
          });
        }

        release.status = "archived";

        await release.save();

        return res.json({
          success: true,
          message: "Firmware release archived successfully.",
          data: publicRelease(release),
        });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}

module.exports = createFirmwareRoutes;
