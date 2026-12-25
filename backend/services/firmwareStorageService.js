
const { Readable } = require("node:stream");

function createFirmwareStorageService({
  mongoose,
  bucketName = "curaFirmware",
} = {}) {
  if (!mongoose) {
    throw new Error(
      "Firmware storage requires a Mongoose instance."
    );
  }

  function getBucket() {
    const database = mongoose.connection?.db;

    if (!database) {
      throw new Error(
        "MongoDB is not connected. Firmware storage is unavailable."
      );
    }

    return new mongoose.mongo.GridFSBucket(database, {
      bucketName,
    });
  }

  // --------------------------------------------------
  // SAVE FIRMWARE FILE
  // --------------------------------------------------

  function saveFirmware({
    buffer,
    filename,
    metadata = {},
  }) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new Error("A non-empty firmware buffer is required.");
    }

    if (
      typeof filename !== "string" ||
      !filename.trim()
    ) {
      throw new Error("A valid firmware filename is required.");
    }

    const bucket = getBucket();

    return new Promise((resolve, reject) => {
      const uploadStream = bucket.openUploadStream(
        filename,
        {
          metadata: {
            ...metadata,
            uploadedAt: new Date(),
          },
        }
      );

      uploadStream.once("error", reject);

      uploadStream.once("finish", () => {
        resolve({
          id: uploadStream.id,
          filename,
          size: buffer.length,
        });
      });

      Readable.from([buffer]).pipe(uploadStream);
    });
  }

  // --------------------------------------------------
  // OPEN FIRMWARE DOWNLOAD STREAM
  // --------------------------------------------------

  function openDownloadStream(storageId) {
    if (!mongoose.isValidObjectId(storageId)) {
      throw new Error("Invalid firmware storage identifier.");
    }

    const objectId = new mongoose.Types.ObjectId(
      String(storageId)
    );

    return getBucket().openDownloadStream(objectId);
  }

  // --------------------------------------------------
  // DELETE FIRMWARE FILE
  // --------------------------------------------------

  async function deleteFirmware(storageId) {
    if (!mongoose.isValidObjectId(storageId)) {
      throw new Error("Invalid firmware storage identifier.");
    }

    const objectId = new mongoose.Types.ObjectId(
      String(storageId)
    );

    await getBucket().delete(objectId);

    return true;
  }

  return {
    saveFirmware,
    openDownloadStream,
    deleteFirmware,
  };
}

module.exports = createFirmwareStorageService;
