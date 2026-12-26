const express = require("express");

const Device = require("../models/device");
const TelemetryReading = require("../models/telemetryReading");

const SUPPORTED_METRICS = [
  "temperature_c",
  "humidity_percent",
  "pressure_hpa",
  "voltage_v",
  "air_quality_ppm",
  "light_lux",
  "soil_moisture_percent",
  "health_score",
  "battery_percent",
  "signal_strength_dbm",
];

const TIME_RANGES = {
  "1h": {
    durationMs: 60 * 60 * 1000,
    bucketMs: 60 * 1000,
  },

  "24h": {
    durationMs: 24 * 60 * 60 * 1000,
    bucketMs: 15 * 60 * 1000,
  },

  "7d": {
    durationMs: 7 * 24 * 60 * 60 * 1000,
    bucketMs: 60 * 60 * 1000,
  },

  "30d": {
    durationMs: 30 * 24 * 60 * 60 * 1000,
    bucketMs: 6 * 60 * 60 * 1000,
  },
};

function createReadingRoutes({
  telemetryService,
  offlineAfterMs = 30000,
}) {
  if (!telemetryService) {
    throw new Error(
      "Reading routes require a telemetryService."
    );
  }

  const router = express.Router();

  // --------------------------------------------------
  // GET LATEST SENSOR READINGS
  // GET /api/readings
  // --------------------------------------------------

  router.get("/", async (req, res, next) => {
    try {
      const isAdmin = req.user?.role === "admin";

      const deviceQuery = {
        status: "active",
      };

      if (!isAdmin) {
        deviceQuery.owner = req.auth.userId;
      }

      const ownedDevices = await Device.find(deviceQuery)
        .select("deviceId")
        .lean();

      const allowedDeviceIds = new Set(
        ownedDevices.map((device) => device.deviceId)
      );

      const now = Date.now();

      const allReadings =
        telemetryService.getLatestReadings(now);

      const data = allReadings.filter((reading) =>
        allowedDeviceIds.has(reading.device_id)
      );

      const connectedCount = data.filter(
        (reading) => reading.is_connected
      ).length;

      return res.json({
        success: true,
        count: data.length,
        connected_count: connectedCount,
        offline_count: data.length - connectedCount,
        offline_after_seconds: offlineAfterMs / 1000,
        server_time: new Date(now).toISOString(),
        data,
      });
    } catch (error) {
      return next(error);
    }
  });

  // --------------------------------------------------
  // GET HISTORICAL SENSOR DATA
  // GET /api/readings/history
  //
  // Query parameters:
  // deviceId
  // sensorId
  // metric
  // range = 1h | 24h | 7d | 30d
  // --------------------------------------------------

  router.get("/history", async (req, res, next) => {
    try {
      const {
        deviceId,
        sensorId,
        metric,
        range = "24h",
      } = req.query;

      // Validate required parameters.
      if (!deviceId || !sensorId || !metric) {
        return res.status(400).json({
          success: false,
          message:
            "deviceId, sensorId and metric are required.",
        });
      }

      // Validate device ID.
      if (
        typeof deviceId !== "string" ||
        !/^[a-zA-Z0-9_-]{1,64}$/.test(deviceId)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid deviceId.",
        });
      }

      // Validate sensor ID.
      if (
        typeof sensorId !== "string" ||
        sensorId.length > 80
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid sensorId.",
        });
      }

      // Prevent arbitrary MongoDB field queries.
      if (!SUPPORTED_METRICS.includes(metric)) {
        return res.status(400).json({
          success: false,
          message: "Unsupported metric.",
          supported_metrics: SUPPORTED_METRICS,
        });
      }

      // Validate selected time range.
      if (!Object.prototype.hasOwnProperty.call(TIME_RANGES, range)) {
        return res.status(400).json({
          success: false,
          message: "Invalid time range.",
          supported_ranges: Object.keys(TIME_RANGES),
        });
      }

      const isAdmin = req.user?.role === "admin";

      // ------------------------------------------------
      // DEVICE OWNERSHIP VALIDATION
      // ------------------------------------------------

      const deviceQuery = {
        deviceId,
        status: "active",
      };

      if (!isAdmin) {
        deviceQuery.owner = req.auth.userId;
      }

      const device = await Device.findOne(deviceQuery)
        .select("deviceId name owner")
        .lean();

      if (!device) {
        return res.status(404).json({
          success: false,
          message: "Device not found or access denied.",
        });
      }

      // ------------------------------------------------
      // TIME RANGE
      // ------------------------------------------------

      const selectedRange = TIME_RANGES[range];

      const endTime = new Date();

      const startTime = new Date(
        endTime.getTime() - selectedRange.durationMs
      );

      const bucketMs = selectedRange.bucketMs;

      // ------------------------------------------------
      // DATABASE QUERY
      // ------------------------------------------------

      const metricPath = `metrics.${metric}`;

      const readings = await TelemetryReading.aggregate([
        {
          $match: {
            owner: device.owner,
            deviceId: device.deviceId,
            sensorId,
            receivedAt: {
              $gte: startTime,
              $lte: endTime,
            },
            [metricPath]: {
              $type: "number",
            },
          },
        },

        {
          $project: {
            receivedAt: 1,
            value: `$${metricPath}`,
          },
        },

        {
          $facet: {
            // Group readings into time buckets for charts.
            points: [
              {
                $group: {
                  _id: {
                    $toDate: {
                      $multiply: [
                        {
                          $floor: {
                            $divide: [
                              { $toLong: "$receivedAt" },
                              bucketMs,
                            ],
                          },
                        },
                        bucketMs,
                      ],
                    },
                  },

                  average: {
                    $avg: "$value",
                  },

                  minimum: {
                    $min: "$value",
                  },

                  maximum: {
                    $max: "$value",
                  },

                  samples: {
                    $sum: 1,
                  },
                },
              },

              {
                $sort: {
                  _id: 1,
                },
              },

              {
                $project: {
                  _id: 0,
                  timestamp: "$_id",
                  value: "$average",
                  minimum: 1,
                  maximum: 1,
                  samples: 1,
                },
              },
            ],

            // Calculate overall statistics for the selected range.
            summary: [
              {
                $group: {
                  _id: null,

                  average: {
                    $avg: "$value",
                  },

                  minimum: {
                    $min: "$value",
                  },

                  maximum: {
                    $max: "$value",
                  },

                  samples: {
                    $sum: 1,
                  },
                },
              },

              {
                $project: {
                  _id: 0,
                  average: 1,
                  minimum: 1,
                  maximum: 1,
                  samples: 1,
                },
              },
            ],
          },
        },
      ]);

      const result = readings[0] || {
        points: [],
        summary: [],
      };

      const summary = result.summary[0] || {
        average: null,
        minimum: null,
        maximum: null,
        samples: 0,
      };

      // ------------------------------------------------
      // RESPONSE
      // ------------------------------------------------

      return res.json({
        success: true,

        device: {
          device_id: device.deviceId,
          name: device.name,
        },

        sensor: {
          sensor_id: sensorId,
        },

        metric,

        range,

        time: {
          from: startTime.toISOString(),
          to: endTime.toISOString(),
          bucket_seconds: bucketMs / 1000,
        },

        count: result.points.length,

        summary,

        points: result.points,
      });
    } catch (error) {
      return next(error);
    }
  });

  // --------------------------------------------------
  // GET READINGS FOR A PARTICULAR DEVICE
  // GET /api/readings/:deviceId
  // --------------------------------------------------

  router.get("/:deviceId", async (req, res, next) => {
    try {
      const requestedId = req.params.deviceId;

      const isAdmin = req.user?.role === "admin";

      const deviceQuery = {
        deviceId: requestedId,
        status: "active",
      };

      if (!isAdmin) {
        deviceQuery.owner = req.auth.userId;
      }

      const device = await Device.findOne(deviceQuery)
        .select("deviceId")
        .lean();

      if (!device) {
        return res.status(404).json({
          success: false,
          message: "Device not found or access denied.",
        });
      }

      const data = telemetryService.getReadingsForDevice(
        requestedId
      );

      if (data.length === 0) {
        return res.status(404).json({
          success: false,
          message: "No sensor readings found for this device.",
        });
      }

      return res.json({
        success: true,
        count: data.length,
        data: data.length === 1 ? data[0] : data,
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = createReadingRoutes;