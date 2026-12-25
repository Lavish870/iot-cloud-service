
const crypto = require("node:crypto");

const Device = require("../models/device");
const FirmwareRelease = require("../models/firmwareRelease");
const OtaDeployment = require("../models/otaDeployment");

const CHUNK_SIZE = 384;
const MAX_ARTIFACT_SIZE = 128 * 1024;

const ACTIVE_STATUSES = [
  "queued",
  "notified",
  "downloading",
  "verifying",
  "installing",
  "rebooting",
];

const STATUS_TOPIC_PATTERN =
  /^cura\/devices\/([a-zA-Z0-9_-]{1,64})\/ota\/status$/;

function createOtaService({
  firmwareStorageService,
  publishDeviceCommand,
} = {}) {
  if (!firmwareStorageService) {
    throw new Error(
      "OTA service requires firmwareStorageService."
    );
  }

  if (typeof publishDeviceCommand !== "function") {
    throw new Error(
      "OTA service requires publishDeviceCommand."
    );
  }

  // Active transfers are kept in memory.
  // Firmware metadata and deployment history stay in MongoDB.
  const activeTransfers = new Map();

  // --------------------------------------------------
  // LOAD FIRMWARE FROM GRIDFS
  // --------------------------------------------------

  function loadFirmware(storageId) {
    return new Promise((resolve, reject) => {
      const stream =
        firmwareStorageService.openDownloadStream(storageId);

      const chunks = [];
      let totalBytes = 0;
      let settled = false;

      function fail(error) {
        if (settled) return;

        settled = true;

        try {
          stream.destroy();
        } catch {
          // Ignore stream cleanup errors.
        }

        reject(error);
      }

      stream.on("data", (chunk) => {
        if (settled) return;

        totalBytes += chunk.length;

        if (totalBytes > MAX_ARTIFACT_SIZE) {
          fail(
            new Error("Firmware exceeds the maximum allowed size.")
          );

          return;
        }

        chunks.push(chunk);
      });

      stream.once("error", fail);

      stream.once("end", () => {
        if (settled) return;

        settled = true;

        resolve(Buffer.concat(chunks, totalBytes));
      });
    });
  }

  // --------------------------------------------------
  // DEPLOYMENT FAILURE HANDLER
  // --------------------------------------------------

  async function failDeployment(
    deployment,
    message,
    errorCode = "OTA_FAILED"
  ) {
    deployment.status = "failed";
    deployment.errorCode = errorCode;
    deployment.errorMessage = String(message).slice(0, 500);
    deployment.completedAt = new Date();
    deployment.lastReportedAt = new Date();

    await deployment.save();

    activeTransfers.delete(
      String(deployment._id)
    );

    console.error("[OTA] Deployment failed:", {
      deploymentId: String(deployment._id),
      deviceId: String(deployment.device),
      error: message,
    });

    return deployment;
  }

  // --------------------------------------------------
  // SEND COMMAND TO DEVICE
  // --------------------------------------------------

  async function sendCommand(deviceId, command) {
    await publishDeviceCommand(
      deviceId,
      command
    );
  }

  // --------------------------------------------------
  // SEND NEXT FIRMWARE CHUNK
  // --------------------------------------------------

  async function sendNextChunk(
    deployment,
    transfer
  ) {
    const index = transfer.nextChunk;

    if (index >= transfer.chunkCount) {
      await sendCommand(
        transfer.deviceId,
        {
          type: "ota_verify",
          deploymentId: String(deployment._id),
        }
      );

      deployment.status = "verifying";
      deployment.progress = 99;
      deployment.lastReportedAt = new Date();

      await deployment.save();

      console.log(
        "[OTA] Verification requested:",
        String(deployment._id)
      );

      return;
    }

    const offset = index * CHUNK_SIZE;

    const chunk = transfer.buffer.subarray(
      offset,
      Math.min(
        offset + CHUNK_SIZE,
        transfer.buffer.length
      )
    );

    await sendCommand(
      transfer.deviceId,
      {
        type: "ota_chunk",
        deploymentId: String(deployment._id),
        index,
        data: chunk.toString("base64"),
      }
    );

    console.log("[OTA] Chunk sent:", {
      deploymentId: String(deployment._id),
      deviceId: transfer.deviceId,
      index,
      total: transfer.chunkCount,
    });
  }

  // --------------------------------------------------
  // START CONSUMER DEPLOYMENT
  // --------------------------------------------------

  async function startDeployment({
    ownerId,
    deviceId,
    releaseId,
  }) {
    if (!ownerId || !deviceId || !releaseId) {
      throw new Error(
        "Owner, device and firmware release are required."
      );
    }

    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(deviceId)) {
      throw new Error("Invalid device identifier.");
    }

    if (!requireObjectId(releaseId)) {
      throw new Error("Invalid firmware release identifier.");
    }

    // Device must belong to the requesting consumer.
    const device = await Device.findOne({
      owner: ownerId,
      deviceId,
      status: "active",
    });

    if (!device) {
      throw new Error(
        "Device not found or is not active in your account."
      );
    }

    if (!device.otaCapabilities.includes("application")) {
      throw new Error(
        "This device does not support application OTA updates."
      );
    }

    // Release must be published and compatible.
    const release = await FirmwareRelease.findOne({
      _id: releaseId,
      status: "published",
      deviceFamily: device.deviceFamily,
      updateType: "application",
    });

    if (!release) {
      throw new Error(
        "Published firmware compatible with this device was not found."
      );
    }

    if (
      release.artifactName !== "main.py" ||
      !Number.isInteger(release.artifactSize) ||
      release.artifactSize < 1 ||
      release.artifactSize > MAX_ARTIFACT_SIZE
    ) {
      throw new Error(
        "Firmware release contains an unsupported application artifact."
      );
    }

    // Prevent simultaneous updates to the same device.
    const existingDeployment = await OtaDeployment.findOne({
      device: device._id,
      status: { $in: ACTIVE_STATUSES },
    });

    if (existingDeployment) {
      throw new Error(
        "This device already has an active OTA deployment."
      );
    }

    // Load and independently verify the stored artifact.
    const buffer = await loadFirmware(release.storageId);

    if (buffer.length !== release.artifactSize) {
      throw new Error(
        "Stored firmware size does not match release metadata."
      );
    }

    const actualHash = crypto
      .createHash("sha256")
      .update(buffer)
      .digest("hex");

    if (actualHash !== release.sha256) {
      throw new Error(
        "Stored firmware failed SHA-256 integrity verification."
      );
    }

    const chunkCount = Math.ceil(
      buffer.length / CHUNK_SIZE
    );

    const deployment = await OtaDeployment.create({
      owner: ownerId,
      device: device._id,
      release: release._id,
      initiatedBy: ownerId,

      previousVersion: device.applicationVersion || "unknown",
      targetVersion: release.version,

      status: "queued",
      progress: 0,
      attempts: 1,
    });

    const transfer = {
      deviceId,
      buffer,
      chunkCount,
      nextChunk: 0,
      releaseHash: release.sha256,
    };

    activeTransfers.set(
      String(deployment._id),
      transfer
    );

    try {
      deployment.status = "notified";
      deployment.notifiedAt = new Date();

      await deployment.save();

      await sendCommand(
        deviceId,
        {
          type: "ota_start",
          deploymentId: String(deployment._id),
          version: release.version,
          artifactName: release.artifactName,
          artifactSize: buffer.length,
          sha256: release.sha256,
          chunkSize: CHUNK_SIZE,
          chunkCount,
        }
      );

      console.log("[OTA] Deployment notified:", {
        deploymentId: String(deployment._id),
        deviceId,
        version: release.version,
      });

      return deployment;
    } catch (error) {
      await failDeployment(
        deployment,
        error.message,
        "OTA_NOTIFICATION_FAILED"
      );

      throw error;
    }
  }

  // --------------------------------------------------
  // PROCESS DEVICE OTA STATUS
  // --------------------------------------------------

  async function processOtaStatus(topic, message) {
    const topicMatch = topic.match(
      STATUS_TOPIC_PATTERN
    );

    if (!topicMatch) {
      console.warn("[OTA] Invalid status topic.");
      return;
    }

    const topicDeviceId = topicMatch[1];

    let payload;

    try {
      payload = JSON.parse(message.toString());
    } catch {
      console.warn("[OTA] Invalid JSON status received.");
      return;
    }

    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload)
    ) {
      return;
    }

    const deploymentId = payload.deploymentId;

    if (!requireObjectId(deploymentId)) {
      console.warn("[OTA] Invalid deployment identifier.");
      return;
    }

    // Resolve device identity from the registered device.
    const device = await Device.findOne({
      deviceId: topicDeviceId,
      status: "active",
    });

    if (!device) {
      console.warn(
        "[OTA] Status received from an unregistered device:",
        topicDeviceId
      );

      return;
    }

    const deployment = await OtaDeployment.findOne({
      _id: deploymentId,
      device: device._id,
      owner: device.owner,
      status: { $in: ACTIVE_STATUSES },
    });

    if (!deployment) {
      console.warn("[OTA] No matching active deployment:", {
        deviceId: topicDeviceId,
        deploymentId,
      });

      return;
    }

    const transfer = activeTransfers.get(
      String(deployment._id)
    );

    const incomingStatus = payload.status;

    deployment.lastReportedAt = new Date();

    // ----------------------------------------------
    // DEVICE READY
    // ----------------------------------------------

    if (incomingStatus === "ready_for_chunks") {
      if (!transfer) {
        await failDeployment(
          deployment,
          "Transfer state is unavailable. Start a new deployment.",
          "OTA_TRANSFER_STATE_MISSING"
        );

        return;
      }

      deployment.status = "downloading";
      deployment.startedAt = deployment.startedAt || new Date();

      await deployment.save();

      try {
        await sendNextChunk(
          deployment,
          transfer
        );
      } catch (error) {
        await failDeployment(
          deployment,
          error.message,
          "OTA_CHUNK_SEND_FAILED"
        );
      }

      return;
    }

    // ----------------------------------------------
    // CHUNK ACKNOWLEDGEMENT
    // ----------------------------------------------

    if (incomingStatus === "chunk_received") {
      if (!transfer) {
        await failDeployment(
          deployment,
          "OTA transfer session has expired.",
          "OTA_TRANSFER_STATE_MISSING"
        );

        return;
      }

      if (
        !Number.isInteger(payload.chunkIndex) ||
        payload.chunkIndex !== transfer.nextChunk
      ) {
        console.warn("[OTA] Unexpected chunk acknowledgement:", {
          expected: transfer.nextChunk,
          received: payload.chunkIndex,
        });

        return;
      }

      transfer.nextChunk += 1;

      deployment.status =
        transfer.nextChunk >= transfer.chunkCount
          ? "verifying"
          : "downloading";

      deployment.progress = Math.min(
        99,
        Math.floor(
          transfer.nextChunk * 100 / transfer.chunkCount
        )
      );

      await deployment.save();

      try {
        await sendNextChunk(
          deployment,
          transfer
        );
      } catch (error) {
        await failDeployment(
          deployment,
          error.message,
          "OTA_CHUNK_SEND_FAILED"
        );
      }

      return;
    }

    // ----------------------------------------------
    // CHECKSUM VERIFIED
    // ----------------------------------------------

    if (incomingStatus === "verified") {
      if (!transfer) {
        await failDeployment(
          deployment,
          "OTA transfer session has expired.",
          "OTA_TRANSFER_STATE_MISSING"
        );

        return;
      }

      if (
        typeof payload.sha256 !== "string" ||
        payload.sha256.toLowerCase() !== transfer.releaseHash
      ) {
        await failDeployment(
          deployment,
          "Device checksum confirmation does not match the release.",
          "OTA_CHECKSUM_MISMATCH"
        );

        return;
      }

      deployment.status = "installing";
      deployment.progress = 99;

      await deployment.save();

      try {
        await sendCommand(
          topicDeviceId,
          {
            type: "ota_install",
            deploymentId: String(deployment._id),
          }
        );
      } catch (error) {
        await failDeployment(
          deployment,
          error.message,
          "OTA_INSTALL_COMMAND_FAILED"
        );
      }

      return;
    }

    // ----------------------------------------------
    // INSTALLATION / REBOOT STATUS
    // ----------------------------------------------

    if (incomingStatus === "installing") {
      deployment.status = "installing";
      await deployment.save();
      return;
    }

    if (incomingStatus === "rebooting") {
      deployment.status = "rebooting";
      await deployment.save();
      return;
    }

    // ----------------------------------------------
    // SUCCESSFUL UPDATE
    // ----------------------------------------------

    if (incomingStatus === "succeeded") {
      const reportedVersion = payload.version;

      if (reportedVersion !== deployment.targetVersion) {
        await failDeployment(
          deployment,
          "Device reported an unexpected installed firmware version.",
          "OTA_VERSION_MISMATCH"
        );

        return;
      }

      deployment.status = "succeeded";
      deployment.progress = 100;
      deployment.completedAt = new Date();

      await deployment.save();

      device.applicationVersion = deployment.targetVersion;
      device.lastSeenAt = new Date();

      await device.save();

      activeTransfers.delete(
        String(deployment._id)
      );

      console.log("[OTA] Deployment succeeded:", {
        deviceId: topicDeviceId,
        version: deployment.targetVersion,
      });

      return;
    }

    // ----------------------------------------------
    // UPDATE FAILURE
    // ----------------------------------------------

    if (incomingStatus === "failed") {
      const messageText =
        typeof payload.message === "string"
          ? payload.message
          : "Device reported an OTA failure.";

      await failDeployment(
        deployment,
        messageText,
        "DEVICE_OTA_FAILED"
      );

      return;
    }

    console.warn(
      "[OTA] Unsupported device status:",
      incomingStatus
    );
  }

  // --------------------------------------------------
  // HELPERS
  // --------------------------------------------------

  function requireObjectId(value) {
    return (
      typeof value === "string" &&
      /^[a-f0-9]{24}$/i.test(value)
    );
  }

  function getActiveTransferCount() {
    return activeTransfers.size;
  }

  return {
    startDeployment,
    processOtaStatus,
    getActiveTransferCount,
  };
}

module.exports = createOtaService;
