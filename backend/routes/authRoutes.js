
const express = require("express");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");

const User = require("../models/user");

const {
  requireAuth,
  setAuthCookie,
  clearAuthCookie,
  publicUser,
} = require("../middleware/authMiddleware");

const {
  validateEmail,
  validatePassword,
} = require("../utils/passwordPolicy");

const router = express.Router();

const FRONTEND_ORIGINS = (
  process.env.FRONTEND_URL || "http://localhost:3000"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// --------------------------------------------------
// Authentication request origin protection
// Must run before the route handlers.
// --------------------------------------------------

router.use((req, res, next) => {
  const writeMethods = ["POST", "PUT", "PATCH", "DELETE"];
  const origin = req.get("origin");

  if (
    writeMethods.includes(req.method) &&
    origin &&
    !FRONTEND_ORIGINS.includes(origin)
  ) {
    return res.status(403).json({
      success: false,
      message: "Request origin is not allowed.",
    });
  }

  next();
});

// --------------------------------------------------
// Rate limiter
// --------------------------------------------------

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many attempts. Please try again after 15 minutes.",
  },
});

// --------------------------------------------------
// SIGNUP
// POST /api/auth/signup
// --------------------------------------------------

router.post(
  "/signup",
  authLimiter,
  async (req, res, next) => {
    try {
      const email =
        typeof req.body?.email === "string"
          ? req.body.email.trim().toLowerCase()
          : "";

      const password =
        typeof req.body?.password === "string"
          ? req.body.password
          : "";

      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: "Email and password are required.",
        });
      }

      if (!validateEmail(email)) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid email address.",
        });
      }

      const passwordValidation = validatePassword(password);

      if (!passwordValidation.valid) {
        return res.status(400).json({
          success: false,
          message: passwordValidation.message,
        });
      }

      const existingUser = await User.findOne({ email }).lean();

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists.",
        });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      // Public signup must always create a regular user.
      const user = await User.create({
        email,
        passwordHash,
        role: "user",
      });

      setAuthCookie(res, user._id);

      return res.status(201).json({
        success: true,
        message: "Account created successfully.",
        user: publicUser(user),
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists.",
        });
      }

      return next(error);
    }
  }
);

// --------------------------------------------------
// SIGNIN
// POST /api/auth/signin
// --------------------------------------------------

router.post(
  "/signin",
  authLimiter,
  async (req, res, next) => {
    try {
      const email =
        typeof req.body?.email === "string"
          ? req.body.email.trim().toLowerCase()
          : "";

      const password =
        typeof req.body?.password === "string"
          ? req.body.password
          : "";

      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: "Email and password are required.",
        });
      }

      if (!validateEmail(email)) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password.",
        });
      }

      const user = await User.findOne({ email }).select(
        "+passwordHash"
      );

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password.",
        });
      }

      const passwordMatches = await bcrypt.compare(
        password,
        user.passwordHash
      );

      if (!passwordMatches) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password.",
        });
      }

      setAuthCookie(res, user._id);

      return res.json({
        success: true,
        message: "Signed in successfully.",
        user: publicUser(user),
      });
    } catch (error) {
      return next(error);
    }
  }
);

// --------------------------------------------------
// CURRENT USER
// GET /api/auth/me
// --------------------------------------------------

router.get("/me", requireAuth, (req, res) => {
  return res.json({
    success: true,
    user: publicUser(req.user),
  });
});

// --------------------------------------------------
// LOGOUT
// POST /api/auth/logout
// --------------------------------------------------

router.post("/logout", (req, res) => {
  clearAuthCookie(res);

  return res.json({
    success: true,
    message: "Signed out successfully.",
  });
});

module.exports = router;
