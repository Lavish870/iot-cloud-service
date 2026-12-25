
const express = require("express");

function createAdminRoutes({ demoSensorService }) {
  const router = express.Router();

  // ------------------------------------------------
  // GET ADMIN DEMO SENSOR READINGS
  // GET /api/admin/demo/readings
  // ------------------------------------------------

  router.get("/demo/readings", (req, res, next) => {
    try {
      const readings = demoSensorService.getReadings(
        req.auth.userId
      );

      return res.json({
        success: true,
        source: "demo",
        count: readings.length,
        data: readings,
      });
    } catch (error) {
      return next(error);
    }
  });

  // ------------------------------------------------
  // SEND SIMULATED DEMO DEVICE COMMAND
  // POST /api/admin/demo/devices/:deviceId/commands
  // ------------------------------------------------

  router.post(
    "/demo/devices/:deviceId/commands",
    (req, res) => {
      const { deviceId } = req.params;

      const expectedDeviceId =
        demoSensorService.getDeviceId(req.auth.userId);

      if (deviceId !== expectedDeviceId) {
        return res.status(403).json({
          success: false,
          message: "This demo device does not belong to you.",
        });
      }

      try {
        const reading = demoSensorService.applyCommand(
          req.auth.userId,
          deviceId,
          req.body
        );

        return res.json({
          success: true,
          message: "Demo command simulated successfully.",
          source: "demo",
          data: reading,
        });
      } catch (error) {
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }
    }
  );

  return router;
}

module.exports = createAdminRoutes;
