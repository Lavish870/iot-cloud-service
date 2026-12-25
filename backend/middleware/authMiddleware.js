
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const User = require("../models/user");

const AUTH_COOKIE = "cura_auth";
const TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

const isProduction = process.env.NODE_ENV === "production";

const AUTH_TOKEN_SECRET = process.env.AUTH_TOKEN_SECRET;

function createAuthToken(userId) {
  return jwt.sign({}, AUTH_TOKEN_SECRET, {
    subject: String(userId),
    issuer: "cura-api",
    expiresIn: "7d",
  });
}

function setAuthCookie(res, userId) {
  const token = createAuthToken(userId);

  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    maxAge: TOKEN_MAX_AGE,
    path: "/",
  });
}

function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
  });
}

async function requireAuth(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please sign in.",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(token, AUTH_TOKEN_SECRET, {
      issuer: "cura-api",
      algorithms: ["HS256"],
    });

    if (
      !decoded ||
      typeof decoded.sub !== "string" ||
      !mongoose.isValidObjectId(decoded.sub)
    ) {
      throw new Error("Invalid token subject");
    }
  } catch (error) {
    clearAuthCookie(res);

    return res.status(401).json({
      success: false,
      message: "Invalid or expired session. Please sign in again.",
    });
  }

  try {
    const user = await User.findById(decoded.sub);

    if (!user) {
      clearAuthCookie(res);

      return res.status(401).json({
        success: false,
        message: "User account no longer exists.",
      });
    }

    req.user = user;

    req.auth = {
      userId: String(user._id),
    };

    return next();
  } catch (error) {
    return next(error);
  }
}

function publicUser(user) {
  return {
    id: String(user._id),
    email: user.email,
    role: user.role || "user",
    createdAt: user.createdAt,
  };
}

module.exports = {
  requireAuth,
  createAuthToken,
  setAuthCookie,
  clearAuthCookie,
  publicUser,
};
