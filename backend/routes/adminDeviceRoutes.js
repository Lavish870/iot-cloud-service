const express = require("express");

const Device = require("../models/device");
const User = require("../models/user");
const AutomationRule = require("../models/automationRule");

const DEVICE_ID_PATTERN =
  /^[a-zA-Z0-9_-]{1,64}$/;

const VALID_STATUSES = [
  "pending",
  "active",
  "disabled",
];


/* =========================================================
   RESPONSE HELPERS
========================================================= */

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}


/* =========================================================
   ADMIN DEVICE MANAGEMENT
========================================================= */

module.exports = function createAdminDeviceRoutes({
  isDeviceOnline,
}) {
  if (typeof isDeviceOnline !== "function") {
    throw new Error(
      "Admin device routes require isDeviceOnline()."
    );
  }

  const router = express.Router();


  /* =====================================================
     GET ALL REGISTERED DEVICES
     GET /api/admin/devices
  ===================================================== */

  router.get("/", async (req, res, next) => {
    try {
      const devices = await Device.find({})
        .populate("owner", "email")
        .sort({
          createdAt: -1,
        })
        .lean();

      const data = devices.map((device) => ({
        ...device,
        isOnline: isDeviceOnline(device.deviceId),
      }));

      return res.json({
        success: true,
        count: data.length,
        data,
      });

    } catch (error) {
      return next(error);
    }
  });


  /* =====================================================
     UPDATE DEVICE OWNER, NAME OR STATUS
     PATCH /api/admin/devices/:deviceId

     Admin can:
     - Reassign device ownership.
     - Update device name.
     - Activate or disable a device.

     Manual device registration is intentionally removed.
  ===================================================== */

  router.patch(
    "/:deviceId",
    async (req, res, next) => {
      try {
        const { deviceId } = req.params;

        if (!DEVICE_ID_PATTERN.test(deviceId)) {
          return sendError(
            res,
            400,
            "Invalid device ID."
          );
        }


        /* -------------------------------------------
           FIND DEVICE
        ------------------------------------------- */

        const device = await Device.findOne({
          deviceId,
        });

        if (!device) {
          return sendError(
            res,
            404,
            "Registered device not found."
          );
        }


        /* -------------------------------------------
           TRACK ORIGINAL OWNERSHIP
        ------------------------------------------- */

        const originalOwnerId = String(
          device.owner
        );

        let ownerChanged = false;


        /* -------------------------------------------
           UPDATE DEVICE OWNER
        ------------------------------------------- */

        const hasOwnerEmail =
          Object.prototype.hasOwnProperty.call(
            req.body || {},
            "ownerEmail"
          );

        if (hasOwnerEmail) {
          const ownerEmail =
            typeof req.body.ownerEmail === "string"
              ? req.body.ownerEmail
                  .trim()
                  .toLowerCase()
              : "";

          if (
            !ownerEmail ||
            ownerEmail.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
              ownerEmail
            )
          ) {
            return sendError(
              res,
              400,
              "Enter a valid owner email address."
            );
          }

          const owner = await User.findOne({
            email: ownerEmail,
          }).select("_id");

          if (!owner) {
            return sendError(
              res,
              404,
              "No CURA account exists with that email address."
            );
          }

          ownerChanged =
            String(owner._id) !== originalOwnerId;

          device.owner = owner._id;
        }


        /* -------------------------------------------
           UPDATE DEVICE NAME
        ------------------------------------------- */

        if (
          Object.prototype.hasOwnProperty.call(
            req.body || {},
            "name"
          )
        ) {
          const name =
            typeof req.body.name === "string"
              ? req.body.name.trim()
              : "";

          if (!name || name.length > 80) {
            return sendError(
              res,
              400,
              "Device name must contain 1–80 characters."
            );
          }

          device.name = name;
        }


        /* -------------------------------------------
           UPDATE DEVICE STATUS
        ------------------------------------------- */

        if (
          Object.prototype.hasOwnProperty.call(
            req.body || {},
            "status"
          )
        ) {
          if (
            !VALID_STATUSES.includes(req.body.status)
          ) {
            return sendError(
              res,
              400,
              "Status must be pending, active or disabled."
            );
          }

          device.status = req.body.status;
        }


        /* -------------------------------------------
           DISABLE AUTOMATIONS WHEN REQUIRED
        ------------------------------------------- */

        const deviceBecomesUnavailable =
          device.status !== "active";

        if (
          ownerChanged ||
          deviceBecomesUnavailable
        ) {
          await AutomationRule.updateMany(
            {
              deviceId,
            },
            {
              $set: {
                enabled: false,
                lastState: "off",
              },
            }
          );
        }


        /* -------------------------------------------
           SAVE DEVICE
        ------------------------------------------- */

        await device.save();


        /* -------------------------------------------
           RETURN UPDATED DEVICE
        ------------------------------------------- */

        const updatedDevice =
          await Device.findById(device._id)
            .populate("owner", "email")
            .lean();

        return res.json({
          success: true,
          message: "Device updated successfully.",
          data: {
            ...updatedDevice,
            isOnline: isDeviceOnline(deviceId),
          },
        });

      } catch (error) {
        return next(error);
      }
    }
  );


  return router;
};