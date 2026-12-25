
const express = require("express");
const crypto = require("node:crypto");
const rateLimit = require("express-rate-limit");

const ApiKey = require("../models/apiKey");

const AVAILABLE_SCOPES = [
  "read:readings",
  "control:devices",
];

const ALLOWED_EXPIRY_DAYS = [7, 30, 90, 180, 365];

function publicApiKey(apiKey) {
  return {
    id: String(apiKey._id),
    name: apiKey.name,
    keyId: apiKey.keyId,
    keyPrefix: apiKey.keyPrefix,
    scopes: apiKey.scopes,
    lastUsedAt: apiKey.lastUsedAt,
    expiresAt: apiKey.expiresAt,
    revokedAt: apiKey.revokedAt,
    createdAt: apiKey.createdAt,
  };
}

function validateOrigin(frontendOrigins) {
  const allowedOrigins = new Set(frontendOrigins);

  return (req, res, next) => {
    const origin = req.get("origin");

    if (
      origin &&
      !allowedOrigins.has(origin) &&
      ["POST", "PUT", "PATCH", "DELETE"].includes(req.method)
    ) {
      return res.status(403).json({
        success: false,
        message: "Origin not allowed.",
      });
    }

    next();
  };
}

function createApiKeyRoutes({ frontendOrigins = [] } = {}) {
  const router = express.Router();

  router.use(validateOrigin(frontendOrigins));

  const createKeyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many API keys created. Try again later.",
    },
  });

  // GET ALL KEYS
  router.get("/", async (req, res, next) => {
    try {
      const keys = await ApiKey.find({
        owner: req.auth.userId,
      })
        .sort({ createdAt: -1 })
        .select("-keyHash");

      return res.json({
        success: true,
        keys: keys.map(publicApiKey),
      });
    } catch (error) {
      next(error);
    }
  });

  // CREATE KEY
  router.post("/", createKeyLimiter, async (req, res, next) => {
    try {
      const name =
        typeof req.body.name === "string"
          ? req.body.name.trim()
          : "";

      const scopes =
        req.body.scopes ?? ["read:readings"];

      // Preserve explicit null for "Never expires".
      const expiresInDays =
        Object.prototype.hasOwnProperty.call(
          req.body,
          "expiresInDays"
        )
          ? req.body.expiresInDays
          : 30;

      if (!name || name.length > 60) {
        return res.status(400).json({
          success: false,
          message: "Name must be between 1 and 60 characters.",
        });
      }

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

      if (
        expiresInDays !== null &&
        !ALLOWED_EXPIRY_DAYS.includes(expiresInDays)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid API key expiration period.",
        });
      }

      const now = new Date();

      const activeKeysCount = await ApiKey.countDocuments({
        owner: req.auth.userId,
        revokedAt: null,
        $or: [
          { expiresAt: null },
          { expiresAt: { $gt: now } },
        ],
      });

      if (activeKeysCount >= 20) {
        return res.status(400).json({
          success: false,
          message: "You can have a maximum of 20 active API keys.",
        });
      }

      const keyId = crypto.randomBytes(12).toString("hex");
      const secret = crypto.randomBytes(32).toString("base64url");

      const rawApiKey = `cura_live_${keyId}_${secret}`;

      const keyHash = crypto
        .createHash("sha256")
        .update(rawApiKey)
        .digest("hex");

      const expiresAt =
        expiresInDays === null
          ? null
          : new Date(
              Date.now() + expiresInDays * 24 * 60 * 60 * 1000
            );

      const apiKey = await ApiKey.create({
        owner: req.auth.userId,
        name,
        keyId,
        keyHash,
        keyPrefix: `cura_live_${keyId}`,
        scopes,
        expiresAt,
      });

      return res.status(201).json({
        success: true,
        message: "API key created successfully.",
        key: publicApiKey(apiKey),
        secret: rawApiKey,
        warning: "Copy this secret now. It will not be shown again.",
      });
    } catch (error) {
      next(error);
    }
  });

  // REVOKE KEY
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
          message: "API key not found or already revoked.",
        });
      }

      apiKey.revokedAt = new Date();
      await apiKey.save();

      return res.json({
        success: true,
        message: "API key revoked successfully.",
        key: publicApiKey(apiKey),
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = createApiKeyRoutes;
