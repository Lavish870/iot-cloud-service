const express = require("express");
const crypto = require("node:crypto");
const { rateLimit } = require("express-rate-limit");

const ApiKey = require("../models/apiKey");
const Device = require("../models/device");


/* =========================================================
   CONFIGURATION
========================================================= */

const AVAILABLE_SCOPES = [
  "device:connect",
  "read:readings",
  "control:devices",
];

const DEFAULT_SCOPES = [
  "device:connect",
];

const ALLOWED_EXPIRY_DAYS = [
  7,
  30,
  90,
  180,
  365,
];

const DEVICE_ID_PATTERN =
  /^[a-zA-Z0-9_-]{1,64}$/;


/* =========================================================
   PUBLIC API KEY RESPONSE
========================================================= */

function publicApiKey(apiKey) {
  return {
    id: String(apiKey._id),
    name: apiKey.name,
    deviceId: apiKey.deviceId || null,
    keyId: apiKey.keyId,
    keyPrefix: apiKey.keyPrefix,
    scopes: apiKey.scopes,
    lastUsedAt: apiKey.lastUsedAt,
    expiresAt: apiKey.expiresAt,
    revokedAt: apiKey.revokedAt,
    createdAt: apiKey.createdAt,
  };
}


/* =========================================================
   ORIGIN VALIDATION
========================================================= */

function validateOrigin(frontendOrigins) {
  const allowedOrigins = new Set(frontendOrigins);

  return (req, res, next) => {
    const origin = req.get("origin");

    if (
      origin &&
      !allowedOrigins.has(origin) &&
      ["POST", "PUT", "PATCH", "DELETE"].includes(
        req.method
      )
    ) {
      return res.status(403).json({
        success: false,
        message: "Origin not allowed.",
      });
    }

    next();
  };
}


/* =========================================================
   API KEY ROUTES
========================================================= */

function createApiKeyRoutes({
  frontendOrigins = [],
} = {}) {
  const router = express.Router();

  router.use(validateOrigin(frontendOrigins));


  /* =====================================================
     RATE LIMITER
  ===================================================== */

  const createKeyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message:
        "Too many credentials generated. Try again later.",
    },
  });


  /* =====================================================
     GET ALL API KEYS
     GET /api/keys
  ===================================================== */

  router.get("/", async (req, res, next) => {
    try {
      const keys = await ApiKey.find({
        owner: req.auth.userId,
      })
        .sort({
          createdAt: -1,
        })
        .select("-keyHash");

      return res.json({
        success: true,
        keys: keys.map(publicApiKey),
      });

    } catch (error) {
      return next(error);
    }
  });


  /* =====================================================
     GENERATE DEVICE API KEY
     POST /api/keys

     IMPORTANT:
     This endpoint DOES NOT create a Device document.

     Device registration happens only after successful
     first MQTT authentication by the physical hardware.
  ===================================================== */

  router.post(
    "/",
    createKeyLimiter,
    async (req, res, next) => {
      try {

        /* -------------------------------------------
           AUTHENTICATED USER
        ------------------------------------------- */

        const ownerId = req.auth?.userId;

        if (!ownerId) {
          return res.status(401).json({
            success: false,
            message: "Authentication required.",
          });
        }


        /* -------------------------------------------
           INPUT VALIDATION
        ------------------------------------------- */

        const name =
          typeof req.body?.name === "string"
            ? req.body.name.trim()
            : "";

        const deviceId =
          typeof req.body?.deviceId === "string"
            ? req.body.deviceId.trim()
            : "";


        if (!name || name.length > 60) {
          return res.status(400).json({
            success: false,
            message:
              "Device name must contain 1–60 characters.",
          });
        }


        if (!DEVICE_ID_PATTERN.test(deviceId)) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid device ID. Use letters, numbers, underscores or hyphens.",
          });
        }


        /* -------------------------------------------
           VALIDATE API KEY PERMISSIONS
        ------------------------------------------- */

        const scopes =
          req.body?.scopes ?? DEFAULT_SCOPES;

        if (
          !Array.isArray(scopes) ||
          scopes.length === 0 ||
          new Set(scopes).size !== scopes.length ||
          !scopes.every((scope) =>
            AVAILABLE_SCOPES.includes(scope)
          )
        ) {
          return res.status(400).json({
            success: false,
            message: "Invalid API key permissions.",
          });
        }


        if (!scopes.includes("device:connect")) {
          return res.status(400).json({
            success: false,
            message:
              "Device connection permission is required.",
          });
        }


        /* -------------------------------------------
           VALIDATE EXPIRATION
        ------------------------------------------- */

        const expiresInDays =
          Object.prototype.hasOwnProperty.call(
            req.body || {},
            "expiresInDays"
          )
            ? req.body.expiresInDays
            : 30;

        if (
          expiresInDays !== null &&
          !ALLOWED_EXPIRY_DAYS.includes(expiresInDays)
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid API key expiration period.",
          });
        }


        /* -------------------------------------------
           CHECK ACTIVE API KEY LIMIT
        ------------------------------------------- */

        const now = new Date();

        const activeKeysCount =
          await ApiKey.countDocuments({
            owner: ownerId,
            revokedAt: null,
            $or: [
              { expiresAt: null },
              { expiresAt: { $gt: now } },
            ],
          });

        if (activeKeysCount >= 20) {
          return res.status(400).json({
            success: false,
            message:
              "You can have a maximum of 20 active API keys.",
          });
        }


        /* -------------------------------------------
           CHECK EXISTING DEVICE OWNERSHIP

           Existing devices may receive additional
           credentials for key rotation.

           But another user's device cannot be claimed.
        ------------------------------------------- */

        const existingDevice = await Device.findOne({
          deviceId,
        }).select("owner status name");

        if (existingDevice) {

          if (
            String(existingDevice.owner) !==
            String(ownerId)
          ) {
            return res.status(409).json({
              success: false,
              message:
                "This device ID already belongs to another account.",
            });
          }


          if (existingDevice.status === "disabled") {
            return res.status(409).json({
              success: false,
              message:
                "This device is disabled. Contact an administrator.",
            });
          }
        }


        /* -------------------------------------------
           RESERVE UNREGISTERED DEVICE ID

           Prevent a different account from generating
           a competing active credential for this ID.
        ------------------------------------------- */

        if (!existingDevice) {
          const pendingCredential =
            await ApiKey.findOne({
              deviceId,

              owner: {
                $ne: ownerId,
              },

              revokedAt: null,

              $or: [
                { expiresAt: null },
                { expiresAt: { $gt: now } },
              ],
            }).select("_id");

          if (pendingCredential) {
            return res.status(409).json({
              success: false,
              message:
                "This device ID already has an active provisioning credential.",
            });
          }
        }


        /* -------------------------------------------
           GENERATE UNIQUE KEY IDENTIFIER
        ------------------------------------------- */

        const keyId = crypto
          .randomBytes(12)
          .toString("hex");


        /* -------------------------------------------
           GENERATE SECURE SECRET
        ------------------------------------------- */

        const secret = crypto
          .randomBytes(32)
          .toString("base64url");


        /* -------------------------------------------
           COMPLETE API KEY
        ------------------------------------------- */

        const rawApiKey =
          `cura_live_${keyId}_${secret}`;


        /* -------------------------------------------
           HASH API KEY

           Raw secret is never stored in MongoDB.
        ------------------------------------------- */

        const keyHash = crypto
          .createHash("sha256")
          .update(rawApiKey)
          .digest("hex");


        /* -------------------------------------------
           CALCULATE EXPIRATION
        ------------------------------------------- */

        const expiresAt =
          expiresInDays === null
            ? null
            : new Date(
                Date.now() +
                expiresInDays * 24 * 60 * 60 * 1000
              );


        /* -------------------------------------------
           SAVE API KEY ONLY

           No Device.create() here.

           The actual Device document will be created
           by the MQTT broker after hardware authentication.
        ------------------------------------------- */

        const apiKey = await ApiKey.create({
          owner: ownerId,
          name,
          deviceId,
          keyId,
          keyHash,
          keyPrefix: `cura_live_${keyId}`,
          scopes,
          expiresAt,
        });


        /* -------------------------------------------
           LOG PROVISIONING CREDENTIAL

           Never log the raw API key.
        ------------------------------------------- */

        console.log(
          "[API KEY] Device provisioning credential generated",
          {
            deviceId,
            owner: String(ownerId),
            keyId,
          }
        );


        /* -------------------------------------------
           RESPONSE
        ------------------------------------------- */

        return res.status(201).json({
          success: true,

          message:
            "Device credentials generated. Connect your hardware to complete registration.",

          provisioning: {
            deviceId,
            name,
            status: "awaiting_first_connection",
          },

          key: publicApiKey(apiKey),

          secret: rawApiKey,

          warning:
            "Save this secret securely. It will not be displayed again.",
        });

      } catch (error) {

        if (error.code === 11000) {
          return res.status(409).json({
            success: false,
            message:
              "A device credential with this identifier already exists.",
          });
        }

        return next(error);
      }
    }
  );


  /* =====================================================
     REVOKE API KEY
     DELETE /api/keys/:keyId
  ===================================================== */

  router.delete("/:keyId", async (req, res, next) => {
    try {
      const { keyId } = req.params;

      if (!/^[a-f0-9]{24}$/i.test(keyId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid API key identifier.",
        });
      }


      const apiKey = await ApiKey.findOne({
        keyId,
        owner: req.auth.userId,
        revokedAt: null,
      });

      if (!apiKey) {
        return res.status(404).json({
          success: false,
          message:
            "API key not found or already revoked.",
        });
      }


      apiKey.revokedAt = new Date();

      await apiKey.save();


      console.log("[API KEY] Credential revoked", {
        keyId,
        deviceId: apiKey.deviceId || null,
      });


      return res.json({
        success: true,
        message:
          "API key revoked successfully.",
        key: publicApiKey(apiKey),
      });

    } catch (error) {
      return next(error);
    }
  });


  return router;
}


module.exports = createApiKeyRoutes;  