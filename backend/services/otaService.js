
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

const FINDABLE_STATUSES = [
  ...ACTIVE_STATUSES,
  "succeeded",
  "failed",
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

  const activeTransfers = new Map();
  const deviceReadyLocks = new Set();


  // ==================================================
  // VALIDATION
  // ==================================================

  function requireObjectId(value) {
    return (
      typeof value === "string" &&
      /^[a-f0-9]{24}$/i.test(value)
    );
  }


  // ==================================================
  // LOAD FIRMWARE FROM GRIDFS
  // ==================================================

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
          // Ignore cleanup errors.
        }

        reject(error);
      }


      stream.on("data", (chunk) => {

        if (settled) return;

        totalBytes += chunk.length;

        if (totalBytes > MAX_ARTIFACT_SIZE) {

          fail(
            new Error(
              "Firmware exceeds the maximum allowed size."
            )
          );

          return;
        }

        chunks.push(chunk);

      });


      stream.once("error", fail);


      stream.once("end", () => {

        if (settled) return;

        settled = true;

        resolve(
          Buffer.concat(chunks, totalBytes)
        );

      });

    });
  }


  // ==================================================
  // VERIFY STORED FIRMWARE
  // ==================================================

  async function getVerifiedFirmware(release) {

    if (!release) {
      throw new Error(
        "Firmware release record is missing."
      );
    }

    if (
      release.artifactName !== "main.py" ||
      !Number.isInteger(release.artifactSize) ||
      release.artifactSize < 1 ||
      release.artifactSize > MAX_ARTIFACT_SIZE
    ) {
      throw new Error(
        "Unsupported firmware artifact."
      );
    }

    const buffer = await loadFirmware(
      release.storageId
    );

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
        "Stored firmware failed SHA-256 verification."
      );
    }

    return buffer;
  }


  // ==================================================
  // DEVICE COMMAND
  // ==================================================

  async function sendCommand(deviceId, command) {

    await publishDeviceCommand(
      deviceId,
      command
    );

  }


  // ==================================================
  // DEPLOYMENT FAILURE HANDLER
  // ==================================================

  async function failDeployment(
    deployment,
    message,
    errorCode = "OTA_FAILED"
  ) {

    deployment.status = "failed";

    deployment.errorCode = errorCode;

    deployment.errorMessage = String(message).slice(
      0,
      500
    );

    deployment.completedAt = new Date();
    deployment.lastReportedAt = new Date();

    await deployment.save();

    activeTransfers.delete(
      String(deployment._id)
    );

    console.error(
      "[OTA] Deployment failed:",
      {
        deploymentId: String(deployment._id),
        error: message,
      }
    );

    return deployment;
  }


  // ==================================================
  // SUCCESS ACKNOWLEDGEMENT
  // ==================================================

  async function acknowledgeSuccessfulDeployment(
    deviceId,
    deploymentId,
    version
  ) {

    try {

      await sendCommand(
        deviceId,
        {
          type: "ota_ack",
          deploymentId,
          version,
        }
      );

      console.log(
        "[OTA] Success ACK sent:",
        deploymentId
      );

      return true;

    } catch (error) {

      console.error(
        "[OTA] Success ACK failed:",
        error.message
      );

      return false;
    }
  }


  // ==================================================
  // FAILURE ACKNOWLEDGEMENT
  // ==================================================

  async function acknowledgeFailedDeployment(
    deviceId,
    deploymentId
  ) {

    try {

      await sendCommand(
        deviceId,
        {
          type: "ota_failure_ack",
          deploymentId,
        }
      );

      console.log(
        "[OTA] Failure ACK sent:",
        deploymentId
      );

      return true;

    } catch (error) {

      console.error(
        "[OTA] Failure ACK failed:",
        error.message
      );

      return false;
    }
  }


  // ==================================================
  // PREPARE TRANSFER
  // ==================================================

  async function prepareTransfer(
    deployment,
    deviceId,
    release,
    buffer,
    startingIndex = 0
  ) {

    const chunkCount = Math.ceil(
      buffer.length / CHUNK_SIZE
    );

    if (
      !Number.isInteger(startingIndex) ||
      startingIndex < 0 ||
      startingIndex > chunkCount
    ) {
      throw new Error(
        "Invalid firmware transfer starting index."
      );
    }

    const transfer = {
      deviceId,
      buffer,
      chunkCount,
      nextChunk: startingIndex,
      releaseHash: release.sha256,
    };

    activeTransfers.set(
      String(deployment._id),
      transfer
    );

    deployment.chunkSize = CHUNK_SIZE;
    deployment.chunkCount = chunkCount;
    deployment.nextChunk = startingIndex;

    deployment.transferUpdatedAt = new Date();

    await deployment.save();

    return transfer;
  }


  // ==================================================
  // SEND NEXT FIRMWARE CHUNK
  // ==================================================

  async function sendNextChunk(
    deployment,
    transfer
  ) {

    const index = transfer.nextChunk;

    // All chunks have been acknowledged.
    if (index >= transfer.chunkCount) {

      deployment.status = "verifying";
      deployment.progress = 99;

      deployment.transferUpdatedAt = new Date();
      deployment.lastReportedAt = new Date();

      await deployment.save();

      await sendCommand(
        transfer.deviceId,
        {
          type: "ota_verify",
          deploymentId: String(deployment._id),
        }
      );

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

    console.log(
      "[OTA] Chunk sent:",
      {
        deploymentId: String(deployment._id),
        deviceId: transfer.deviceId,
        index,
        total: transfer.chunkCount,
      }
    );
  }


  // ==================================================
  // HANDLE DEVICE READY / STATE HANDSHAKE
  // ==================================================

  async function handleDeviceReady(
    deviceId,
    device,
    payload
  ) {

    if (deviceReadyLocks.has(deviceId)) {
      console.log(
        "[OTA] Device handshake already in progress:",
        deviceId
      );

      return;
    }

    deviceReadyLocks.add(deviceId);

    try {

      console.log(
        "[OTA] Device state received:",
        {
          deviceId,
          otaStatus: payload.otaStatus,
          nextChunk: payload.nextChunk,
        }
      );

      const deployment = await OtaDeployment.findOne({
        device: device._id,
        owner: device.owner,
        status: {
          $in: ACTIVE_STATUSES,
        },
      })
        .sort({ createdAt: -1 })
        .populate("release");

      if (!deployment) {

        console.log(
          "[OTA] No active deployment for:",
          deviceId
        );

        return;
      }

      const release = deployment.release;

      if (!release) {

        await failDeployment(
          deployment,
          "Firmware release reference is missing.",
          "OTA_RELEASE_MISSING"
        );

        return;
      }

      const buffer = await getVerifiedFirmware(
        release
      );

      const chunkCount = Math.ceil(
        buffer.length / CHUNK_SIZE
      );

      const deviceStatus =
        typeof payload.otaStatus === "string"
          ? payload.otaStatus
          : "idle";


      // ----------------------------------------------
      // DEVICE HAS ALREADY VERIFIED FIRMWARE
      // ----------------------------------------------

      if (deviceStatus === "verified") {

        if (
          typeof payload.sha256 !== "string" ||
          payload.sha256.toLowerCase() !== release.sha256
        ) {

          await failDeployment(
            deployment,
            "Device verified checksum does not match the release.",
            "OTA_CHECKSUM_MISMATCH"
          );

          return;
        }

        if (
          payload.version &&
          payload.version !== deployment.targetVersion
        ) {

          await failDeployment(
            deployment,
            "Verified firmware version does not match deployment.",
            "OTA_VERSION_MISMATCH"
          );

          return;
        }

        activeTransfers.delete(
          String(deployment._id)
        );

        deployment.status = "installing";
        deployment.progress = 99;

        deployment.chunkSize = CHUNK_SIZE;
        deployment.chunkCount = chunkCount;
        deployment.nextChunk = chunkCount;

        await deployment.save();

        await sendCommand(
          deviceId,
          {
            type: "ota_install",
            deploymentId: String(deployment._id),
          }
        );

        console.log(
          "[OTA] Previously verified firmware installation resumed:",
          String(deployment._id)
        );

        return;
      }


      // ----------------------------------------------
      // DEVICE IS ALREADY INSTALLING OR REBOOTING
      // ----------------------------------------------

      if (
        deviceStatus === "installing" ||
        deviceStatus === "rebooting" ||
        deviceStatus === "trial" ||
        deviceStatus === "confirmed"
      ) {

        console.log(
          "[OTA] Device is in an installation state. Waiting for result."
        );

        return;
      }


      // ----------------------------------------------
      // DETERMINE THE STARTING CHUNK
      // ----------------------------------------------

      let startingIndex = 0;

      if (deviceStatus === "downloading") {

        const deviceNextChunk = payload.nextChunk;

        if (
          !Number.isInteger(deviceNextChunk) ||
          deviceNextChunk < 0 ||
          deviceNextChunk > chunkCount
        ) {

          await failDeployment(
            deployment,
            "Device reported invalid transfer progress.",
            "OTA_INVALID_DEVICE_PROGRESS"
          );

          return;
        }

        const backendNextChunk =
          deployment.nextChunk || 0;

        // Device must not be behind an already acknowledged
        // backend position. That would mean its local
        // transfer state is inconsistent.
        if (deviceNextChunk < backendNextChunk) {

          await failDeployment(
            deployment,
            "Device transfer progress is behind the backend's saved progress. Start a new deployment.",
            "OTA_TRANSFER_STATE_MISMATCH"
          );

          return;
        }

        // The device is the source of truth for data that
        // is physically saved in its local staging file.
        // This also handles a lost chunk ACK.
        startingIndex = deviceNextChunk;
      }


      // ----------------------------------------------
      // IDLE DEVICE: START FROM THE FIRST CHUNK
      // ----------------------------------------------

      if (deviceStatus !== "idle" &&
          deviceStatus !== "downloading") {

        console.warn(
          "[OTA] Unknown device state. A fresh transfer will be attempted:",
          deviceStatus
        );

        startingIndex = 0;
      }


      // ----------------------------------------------
      // PREPARE AND SAVE TRANSFER
      // ----------------------------------------------

      const transfer = await prepareTransfer(
        deployment,
        deviceId,
        release,
        buffer,
        startingIndex
      );

      deployment.status = "notified";

      deployment.progress = chunkCount
        ? Math.floor(startingIndex * 100 / chunkCount)
        : 0;

      deployment.notifiedAt = new Date();

      await deployment.save();


      // ----------------------------------------------
      // RESUME OR START FIRMWARE DOWNLOAD
      // ----------------------------------------------

      await sendCommand(
        deviceId,
        {
          type: "ota_start",
          deploymentId: String(deployment._id),
          version: deployment.targetVersion,
          artifactName: release.artifactName,
          artifactSize: buffer.length,
          sha256: release.sha256,
          chunkSize: CHUNK_SIZE,
          chunkCount: transfer.chunkCount,
        }
      );

      console.log(
        "[OTA] Device transfer initialized:",
        {
          deviceId,
          deploymentId: String(deployment._id),
          startingIndex,
          chunkCount,
        }
      );

    } catch (error) {

      console.error(
        "[OTA] Device-ready handling failed:",
        error.message
      );

      // Keep the deployment active if command publishing
      // fails, allowing the next device handshake to retry.
      if (
        error.message.includes("Firmware") ||
        error.message.includes("release")
      ) {

        const deployment = await OtaDeployment.findOne({
          device: device._id,
          owner: device.owner,
          status: {
            $in: ACTIVE_STATUSES,
          },
        }).sort({ createdAt: -1 });

        if (deployment) {

          await failDeployment(
            deployment,
            error.message,
            "OTA_DEVICE_RECOVERY_FAILED"
          );
        }
      }

    } finally {

      deviceReadyLocks.delete(deviceId);
    }
  }


  // ==================================================
  // START CONSUMER DEPLOYMENT
  // ==================================================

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
      throw new Error(
        "Invalid device identifier."
      );
    }

    if (!requireObjectId(releaseId)) {
      throw new Error(
        "Invalid firmware release identifier."
      );
    }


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

    if (
      !device.otaCapabilities ||
      !device.otaCapabilities.includes("application")
    ) {
      throw new Error(
        "This device does not support application OTA updates."
      );
    }


    const existingDeployment = await OtaDeployment.findOne({
      device: device._id,
      status: {
        $in: ACTIVE_STATUSES,
      },
    });

    if (existingDeployment) {
      throw new Error(
        "This device already has an active OTA deployment."
      );
    }


    const release = await FirmwareRelease.findOne({
      _id: releaseId,
      status: "published",
      deviceFamily: device.deviceFamily,
      updateType: "application",
    });

    if (!release) {
      throw new Error(
        "Published compatible firmware was not found."
      );
    }


    const buffer = await getVerifiedFirmware(
      release
    );

    const chunkCount = Math.ceil(
      buffer.length / CHUNK_SIZE
    );


    const deployment = await OtaDeployment.create({

      owner: ownerId,
      device: device._id,
      release: release._id,
      initiatedBy: ownerId,

      previousVersion:
        device.applicationVersion || "unknown",

      targetVersion: release.version,

      status: "queued",
      progress: 0,
      attempts: 1,

      chunkSize: CHUNK_SIZE,
      chunkCount,
      nextChunk: 0,

      transferUpdatedAt: new Date(),
    });


    const transfer = await prepareTransfer(
      deployment,
      deviceId,
      release,
      buffer,
      0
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
          chunkCount: transfer.chunkCount,
        }
      );


      console.log(
        "[OTA] Deployment notified:",
        {
          deploymentId: String(deployment._id),
          deviceId,
          version: release.version,
        }
      );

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


  // ==================================================
  // RECOVER ACTIVE DEPLOYMENTS AFTER BACKEND RESTART
  // ==================================================

  async function recoverActiveDeployments() {

    console.log(
      "[OTA] Recovering active deployments..."
    );

    const deployments = await OtaDeployment.find({
      status: {
        $in: ACTIVE_STATUSES,
      },
    })
      .populate("device")
      .populate("release");


    let restored = 0;
    let failed = 0;


    for (const deployment of deployments) {

      try {

        if (
          !deployment.device ||
          !deployment.device.deviceId ||
          !deployment.release
        ) {
          throw new Error(
            "Deployment device or firmware release is missing."
          );
        }

        const buffer = await getVerifiedFirmware(
          deployment.release
        );

        const chunkCount = Math.ceil(
          buffer.length / CHUNK_SIZE
        );

        const savedChunk = deployment.nextChunk || 0;

        if (
          !Number.isInteger(savedChunk) ||
          savedChunk < 0 ||
          savedChunk > chunkCount
        ) {
          throw new Error(
            "Saved transfer progress is invalid."
          );
        }

        await prepareTransfer(
          deployment,
          deployment.device.deviceId,
          deployment.release,
          buffer,
          savedChunk
        );

        restored += 1;

        console.log(
          "[OTA] Transfer memory restored:",
          {
            deploymentId: String(deployment._id),
            savedChunk,
            chunkCount,
          }
        );


        // Request actual device state.
        // If device is offline, it will send device_ready
        // on its next MQTT connection.
        try {

          await sendCommand(
            deployment.device.deviceId,
            {
              type: "ota_status_request",
              deploymentId: String(deployment._id),
            }
          );

        } catch (error) {

          console.warn(
            "[OTA] Device status request could not be delivered:",
            {
              deviceId: deployment.device.deviceId,
              error: error.message,
            }
          );
        }

      } catch (error) {

        console.error(
          "[OTA] Transfer restoration failed:",
          {
            deploymentId: String(deployment._id),
            error: error.message,
          }
        );

        await failDeployment(
          deployment,
          error.message,
          "OTA_RECOVERY_FAILED"
        );

        failed += 1;
      }
    }


    console.log(
      "[OTA] Recovery completed:",
      {
        total: deployments.length,
        restored,
        failed,
      }
    );


    return {
      total: deployments.length,
      restored,
      failed,
    };
  }


  // ==================================================
  // PROCESS DEVICE OTA STATUS
  // ==================================================

  async function processOtaStatus(topic, message) {

    const topicMatch = topic.match(
      STATUS_TOPIC_PATTERN
    );

    if (!topicMatch) {
      console.warn(
        "[OTA] Invalid status topic."
      );

      return;
    }

    const topicDeviceId = topicMatch[1];

    let payload;

    try {

      payload = JSON.parse(
        message.toString()
      );

    } catch {

      console.warn(
        "[OTA] Invalid JSON status."
      );

      return;
    }

    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload)
    ) {
      return;
    }


    const incomingStatus = payload.status;

    if (typeof incomingStatus !== "string") {
      return;
    }


    const device = await Device.findOne({
      deviceId: topicDeviceId,
      status: "active",
    });

    if (!device) {

      console.warn(
        "[OTA] Status from unregistered device:",
        topicDeviceId
      );

      return;
    }


    // ----------------------------------------------
    // DEVICE READY / STATE HANDSHAKE
    // ----------------------------------------------

    if (incomingStatus === "device_ready") {

      await handleDeviceReady(
        topicDeviceId,
        device,
        payload
      );

      return;
    }


    // ----------------------------------------------
    // VALIDATE DEPLOYMENT
    // ----------------------------------------------

    const deploymentId = payload.deploymentId;

    if (!requireObjectId(deploymentId)) {
      console.warn(
        "[OTA] Invalid deployment ID."
      );

      return;
    }


    const deployment = await OtaDeployment.findOne({
      _id: deploymentId,
      device: device._id,
      owner: device.owner,
      status: {
        $in: FINDABLE_STATUSES,
      },
    });


    if (!deployment) {

      console.warn(
        "[OTA] No matching deployment:",
        deploymentId
      );

      return;
    }


    const transfer = activeTransfers.get(
      String(deployment._id)
    );


    // ----------------------------------------------
    // DUPLICATE SUCCESS REPORT
    // ----------------------------------------------

    if (deployment.status === "succeeded") {

      if (
        incomingStatus !== "succeeded" ||
        payload.version !== deployment.targetVersion
      ) {
        return;
      }

      device.applicationVersion =
        deployment.targetVersion;

      device.lastSeenAt = new Date();

      await device.save();

      deployment.lastReportedAt = new Date();

      await deployment.save();

      await acknowledgeSuccessfulDeployment(
        topicDeviceId,
        String(deployment._id),
        deployment.targetVersion
      );

      return;
    }


    // ----------------------------------------------
    // DUPLICATE FAILURE REPORT
    // ----------------------------------------------

    if (deployment.status === "failed") {

      if (incomingStatus !== "failed") {
        return;
      }

      deployment.lastReportedAt = new Date();

      await deployment.save();

      await acknowledgeFailedDeployment(
        topicDeviceId,
        String(deployment._id)
      );

      return;
    }


    deployment.lastReportedAt = new Date();


    // ----------------------------------------------
    // DEVICE READY FOR CHUNKS
    // ----------------------------------------------

    if (incomingStatus === "ready_for_chunks") {

      if (!transfer) {

        await failDeployment(
          deployment,
          "Transfer session is unavailable.",
          "OTA_TRANSFER_STATE_MISSING"
        );

        return;
      }

      deployment.status = "downloading";

      deployment.startedAt =
        deployment.startedAt || new Date();

      await deployment.save();

      try {

        await sendNextChunk(
          deployment,
          transfer
        );

      } catch (error) {

        console.error(
          "[OTA] Chunk send failed:",
          error.message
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
          "Transfer session is unavailable.",
          "OTA_TRANSFER_STATE_MISSING"
        );

        return;
      }

      if (
        !Number.isInteger(payload.chunkIndex) ||
        payload.chunkIndex !== transfer.nextChunk
      ) {

        console.warn(
          "[OTA] Unexpected chunk acknowledgement:",
          {
            expected: transfer.nextChunk,
            received: payload.chunkIndex,
          }
        );

        return;
      }


      transfer.nextChunk += 1;

      deployment.nextChunk = transfer.nextChunk;

      deployment.chunkCount = transfer.chunkCount;

      deployment.chunkSize = CHUNK_SIZE;

      deployment.transferUpdatedAt = new Date();

      deployment.status =
        transfer.nextChunk >= transfer.chunkCount
          ? "verifying"
          : "downloading";

      deployment.progress = Math.min(
        99,
        Math.floor(
          transfer.nextChunk * 100 /
          transfer.chunkCount
        )
      );


      // Persist progress before sending another chunk.
      await deployment.save();


      try {

        await sendNextChunk(
          deployment,
          transfer
        );

      } catch (error) {

        console.error(
          "[OTA] Next chunk send failed:",
          error.message
        );
      }

      return;
    }


    // ----------------------------------------------
    // CHECKSUM VERIFIED
    // ----------------------------------------------

    if (incomingStatus === "verified") {

      const expectedHash = transfer
        ? transfer.releaseHash
        : null;

      if (
        !expectedHash ||
        typeof payload.sha256 !== "string" ||
        payload.sha256.toLowerCase() !== expectedHash
      ) {

        await failDeployment(
          deployment,
          "Device checksum does not match the firmware release.",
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

        console.error(
          "[OTA] Install command failed:",
          error.message
        );
      }

      return;
    }


    // ----------------------------------------------
    // INSTALLING
    // ----------------------------------------------

    if (incomingStatus === "installing") {

      deployment.status = "installing";

      await deployment.save();

      return;
    }


    // ----------------------------------------------
    // REBOOTING
    // ----------------------------------------------

    if (incomingStatus === "rebooting") {

      deployment.status = "rebooting";

      await deployment.save();

      return;
    }


    // ----------------------------------------------
    // SUCCESS
    // ----------------------------------------------

    if (incomingStatus === "succeeded") {

      if (
        payload.version !== deployment.targetVersion
      ) {

        await failDeployment(
          deployment,
          "Installed firmware version mismatch.",
          "OTA_VERSION_MISMATCH"
        );

        return;
      }


      if (
        transfer &&
        (
          typeof payload.sha256 !== "string" ||
          payload.sha256.toLowerCase() !== transfer.releaseHash
        )
      ) {

        await failDeployment(
          deployment,
          "Installed firmware checksum mismatch.",
          "OTA_SUCCESS_CHECKSUM_MISMATCH"
        );

        return;
      }


      deployment.status = "succeeded";

      deployment.progress = 100;

      deployment.completedAt = new Date();

      await deployment.save();


      device.applicationVersion =
        deployment.targetVersion;

      device.lastSeenAt = new Date();

      await device.save();


      activeTransfers.delete(
        String(deployment._id)
      );


      console.log(
        "[OTA] Deployment succeeded:",
        String(deployment._id)
      );


      await acknowledgeSuccessfulDeployment(
        topicDeviceId,
        String(deployment._id),
        deployment.targetVersion
      );

      return;
    }


    // ----------------------------------------------
    // FAILURE / ROLLBACK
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


      await acknowledgeFailedDeployment(
        topicDeviceId,
        String(deployment._id)
      );

      return;
    }


    console.warn(
      "[OTA] Unsupported status:",
      incomingStatus
    );
  }


  // ==================================================
  // PUBLIC METHODS
  // ==================================================

  function getActiveTransferCount() {
    return activeTransfers.size;
  }


  return {
    startDeployment,
    processOtaStatus,
    recoverActiveDeployments,
    getActiveTransferCount,
  };

}


module.exports = createOtaService;
