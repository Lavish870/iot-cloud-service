
const crypto = require("node:crypto");

const ApiKey = require("../models/apiKey");

// --------------------------------------------------
// API KEY VALIDATION
// --------------------------------------------------

async function authenticateApiKey(req, res, next) {
  try {
    const authorization = req.get("authorization") || "";

    const match = authorization.match(
      /^Bearer (cura_live_[a-f0-9]{24}_[A-Za-z0-9_-]{43})$/i
    );

    if (!match) {
      return res.status(401).json({
        success: false,
        message: "A valid API key is required.",
      });
    }

    const rawApiKey = match[1];

    const identifierMatch = rawApiKey.match(
      /^cura_live_([a-f0-9]{24})_/i
    );

    if (!identifierMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid API key.",
      });
    }

    const keyId = identifierMatch[1];

    // Find the active key record.
    const apiKey = await ApiKey.findOne({
      keyId,
      revokedAt: null,
    }).select("+keyHash");

    if (!apiKey) {
      return res.status(401).json({
        success: false,
        message: "Invalid or revoked API key.",
      });
    }

    // Check expiration.
    if (
      apiKey.expiresAt &&
      apiKey.expiresAt.getTime() <= Date.now()
    ) {
      return res.status(401).json({
        success: false,
        message: "This API key has expired.",
      });
    }

    // Calculate the hash of the presented key.
    const providedHash = crypto
      .createHash("sha256")
      .update(rawApiKey)
      .digest();

    const storedHash = Buffer.from(
      apiKey.keyHash,
      "hex"
    );

    // Constant-time hash comparison.
    const hashMatches =
      storedHash.length === providedHash.length &&
      crypto.timingSafeEqual(
        storedHash,
        providedHash
      );

    if (!hashMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid API key.",
      });
    }

    // Attach API key identity and permissions.
    req.apiKey = {
      id: String(apiKey._id),
      keyId: apiKey.keyId,
      name: apiKey.name,
      owner: String(apiKey.owner),
      scopes: apiKey.scopes,
    };

    req.apiAuth = {
      ownerId: String(apiKey.owner),
    };

    // Update last-used information without delaying
    // the API response.
    void ApiKey.updateOne(
      {
        _id: apiKey._id,
        revokedAt: null,
      },
      {
        $set: {
          lastUsedAt: new Date(),
        },
      }
    ).catch((error) => {
      console.error(
        "[API KEY] Last-used update failed:",
        error.message
      );
    });

    return next();
  } catch (error) {
    return next(error);
  }
}

// --------------------------------------------------
// API KEY PERMISSION CHECK
// --------------------------------------------------

function requireApiKeyScope(requiredScope) {
  return (req, res, next) => {
    if (!req.apiKey) {
      return res.status(401).json({
        success: false,
        message: "API key authentication required.",
      });
    }

    if (!req.apiKey.scopes.includes(requiredScope)) {
      return res.status(403).json({
        success: false,
        message: `Missing API permission: ${requiredScope}`,
      });
    }

    next();
  };
}

module.exports = {
  authenticateApiKey,
  requireApiKeyScope,
};
