const crypto = require("node:crypto");

const ApiKey = require("../models/apiKey");

/* =========================================================
   CONFIGURATION
========================================================= */

const API_KEY_PATTERN =
  /^cura_live_([a-f0-9]{24})_([A-Za-z0-9_-]{43})$/i;


/* =========================================================
   SECURE API KEY HASH VALIDATION
========================================================= */

function verifyApiKeyHash(rawApiKey, storedHash) {
  if (
    typeof storedHash !== "string" ||
    !/^[a-f0-9]{64}$/i.test(storedHash)
  ) {
    return false;
  }

  const providedHash = crypto
    .createHash("sha256")
    .update(rawApiKey)
    .digest();

  const expectedHash = Buffer.from(
    storedHash,
    "hex"
  );

  if (
    providedHash.length !== expectedHash.length
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    providedHash,
    expectedHash
  );
}


/* =========================================================
   API KEY AUTHENTICATION
========================================================= */

async function authenticateApiKey(req, res, next) {
  try {

    /* -----------------------------------------------
       1. GET AUTHORIZATION HEADER
    ----------------------------------------------- */

    const authorization =
      req.get("authorization") || "";

    const bearerMatch = authorization.match(
      /^Bearer\s+(cura_live_[a-f0-9]{24}_[A-Za-z0-9_-]{43})$/i
    );

    if (!bearerMatch) {
      return res.status(401).json({
        success: false,
        message: "A valid API key is required.",
      });
    }

    const rawApiKey = bearerMatch[1];


    /* -----------------------------------------------
       2. VALIDATE API KEY FORMAT
    ----------------------------------------------- */

    const keyMatch = rawApiKey.match(
      API_KEY_PATTERN
    );

    if (!keyMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid API key format.",
      });
    }

    const keyId = keyMatch[1];


    /* -----------------------------------------------
       3. FIND API KEY IN MONGODB
    ----------------------------------------------- */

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


    /* -----------------------------------------------
       4. VERIFY API KEY HASH
    ----------------------------------------------- */

    const isValidKey = verifyApiKeyHash(
      rawApiKey,
      apiKey.keyHash
    );

    if (!isValidKey) {
      return res.status(401).json({
        success: false,
        message: "Invalid API key.",
      });
    }


    /* -----------------------------------------------
       5. CHECK EXPIRATION
    ----------------------------------------------- */

    if (apiKey.expiresAt) {
      const expirationTime = new Date(
        apiKey.expiresAt
      ).getTime();

      if (
        !Number.isFinite(expirationTime) ||
        expirationTime <= Date.now()
      ) {
        return res.status(401).json({
          success: false,
          message: "This API key has expired.",
        });
      }
    }


    /* -----------------------------------------------
       6. VERIFY OWNER
    ----------------------------------------------- */

    if (!apiKey.owner) {
      return res.status(401).json({
        success: false,
        message: "API key owner could not be verified.",
      });
    }


    /* -----------------------------------------------
       7. VALIDATE PERMISSIONS
    ----------------------------------------------- */

    const scopes = Array.isArray(apiKey.scopes)
      ? apiKey.scopes
      : [];


    /* -----------------------------------------------
       8. ATTACH API KEY IDENTITY
    ----------------------------------------------- */

    const ownerId = String(apiKey.owner);

    req.apiKey = {
      id: String(apiKey._id),
      keyId: apiKey.keyId,
      name: apiKey.name,
      owner: ownerId,

      // Device associated with this API key.
      deviceId: apiKey.deviceId || null,

      // API permissions.
      scopes,
    };


    /* -----------------------------------------------
       9. ATTACH API AUTHENTICATION CONTEXT
    ----------------------------------------------- */

    req.apiAuth = {
      ownerId,
      deviceId: apiKey.deviceId || null,
    };


    /* -----------------------------------------------
       10. UPDATE LAST USED TIME
       Does not delay the API response.
    ----------------------------------------------- */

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


    /* -----------------------------------------------
       AUTHENTICATION SUCCESSFUL
    ----------------------------------------------- */

    return next();

  } catch (error) {
    return next(error);
  }
}


/* =========================================================
   API KEY PERMISSION CHECK
========================================================= */

function requireApiKeyScope(requiredScope) {
  return (req, res, next) => {

    /* -----------------------------------------------
       CHECK AUTHENTICATION
    ----------------------------------------------- */

    if (!req.apiKey) {
      return res.status(401).json({
        success: false,
        message: "API key authentication required.",
      });
    }


    /* -----------------------------------------------
       CHECK PERMISSION
    ----------------------------------------------- */

    if (
      !Array.isArray(req.apiKey.scopes) ||
      !req.apiKey.scopes.includes(requiredScope)
    ) {
      return res.status(403).json({
        success: false,
        message: `Missing API permission: ${requiredScope}`,
      });
    }

    return next();
  };
}


/* =========================================================
   EXPORT MIDDLEWARE
========================================================= */

module.exports = {
  authenticateApiKey,
  requireApiKeyScope,
};