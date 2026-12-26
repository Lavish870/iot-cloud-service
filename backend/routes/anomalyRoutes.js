const express = require("express");
const mongoose = require("mongoose");

const AnomalyEvent = require("../models/anomalyEvent");

/* =========================================================
   ANOMALY API ROUTES
========================================================= */

function createAnomalyRoutes() {
  const router = express.Router();

  /* =======================================================
     GET ANOMALY EVENTS

     GET /api/anomalies

     Query parameters:
     status = all | active | resolved
     severity = warning | high | critical
     reportStatus = all | pending | generating | generated | failed
     deviceId = optional
     page = 1
     limit = 20
  ======================================================= */

  router.get("/", async (req, res, next) => {
    try {
      const {
        status = "all",
        severity,
        reportStatus,
        deviceId,
      } = req.query;

      // ------------------------------------------------
      // VALIDATE FILTERS
      // ------------------------------------------------

      const allowedStatuses = [
        "all",
        "active",
        "resolved",
      ];

      const allowedSeverities = [
        "warning",
        "high",
        "critical",
      ];

      const allowedReportStatuses = [
        "all",
        "not_generated",
        "pending",
        "generating",
        "generated",
        "failed",
      ];

      if (
        typeof status !== "string" ||
        !allowedStatuses.includes(status)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid anomaly status.",
          supported: allowedStatuses,
        });
      }

      if (
        severity &&
        (
          typeof severity !== "string" ||
          !allowedSeverities.includes(severity)
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid severity filter.",
          supported: allowedSeverities,
        });
      }

      if (
        reportStatus &&
        (
          typeof reportStatus !== "string" ||
          !allowedReportStatuses.includes(reportStatus)
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid report status.",
          supported: allowedReportStatuses,
        });
      }

      if (
        deviceId &&
        (
          typeof deviceId !== "string" ||
          !/^[a-zA-Z0-9_-]{1,64}$/.test(deviceId)
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid deviceId.",
        });
      }

      // ------------------------------------------------
      // PAGINATION
      // ------------------------------------------------

      const page = Number(req.query.page) || 1;
      const limit = Number(req.query.limit) || 20;

      if (
        !Number.isInteger(page) ||
        page < 1 ||
        page > 100000 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid pagination parameters.",
          maximum_limit: 100,
        });
      }

      const skip = (page - 1) * limit;

      // ------------------------------------------------
      // BUILD DATABASE QUERY
      // ------------------------------------------------

      const query = {};

      const isAdmin = req.user?.role === "admin";

      if (!isAdmin) {
        query.owner = req.auth.userId;
      }

      if (status !== "all") {
        query.status = status;
      }

      if (severity) {
        query.severity = severity;
      }

      if (deviceId) {
        query.deviceId = deviceId;
      }

      if (reportStatus && reportStatus !== "all") {
        query["aiReport.status"] = reportStatus;
      }

      // ------------------------------------------------
      // FETCH EVENTS
      // ------------------------------------------------

      const [events, total] = await Promise.all([
        AnomalyEvent.find(query)
          .select(
            [
              "deviceId",
              "deviceName",
              "sensorId",
              "sensorName",
              "metricKey",
              "metricLabel",
              "unit",
              "status",
              "severity",
              "direction",
              "observedValue",
              "baselineMedian",
              "baselineMad",
              "modifiedZScore",
              "anomalyScore",
              "threshold",
              "sampleCount",
              "occurrences",
              "firstDetectedAt",
              "lastDetectedAt",
              "resolvedAt",
              "aiReport",
              "createdAt",
              "updatedAt",
            ].join(" ")
          )
          .sort({
            lastDetectedAt: -1,
            _id: -1,
          })
          .skip(skip)
          .limit(limit)
          .lean(),

        AnomalyEvent.countDocuments(query),
      ]);

      // ------------------------------------------------
      // RESPONSE
      // ------------------------------------------------

      return res.json({
        success: true,

        count: events.length,

        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: skip + events.length < total,
          hasPreviousPage: page > 1,
        },

        filters: {
          status,
          severity: severity || "all",
          reportStatus: reportStatus || "all",
          deviceId: deviceId || null,
        },

        data: events,
      });

    } catch (error) {
      return next(error);
    }
  });

  /* =======================================================
     GET SINGLE ANOMALY EVENT

     GET /api/anomalies/:eventId
  ======================================================= */

  router.get("/:eventId", async (req, res, next) => {
    try {
      const { eventId } = req.params;

      // ------------------------------------------------
      // VALIDATE MONGODB ID
      // ------------------------------------------------

      if (!mongoose.isValidObjectId(eventId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid anomaly event ID.",
        });
      }

      // ------------------------------------------------
      // ACCESS CONTROL
      // ------------------------------------------------

      const query = {
        _id: eventId,
      };

      const isAdmin = req.user?.role === "admin";

      if (!isAdmin) {
        query.owner = req.auth.userId;
      }

      // ------------------------------------------------
      // FETCH EVENT
      // ------------------------------------------------

      const event = await AnomalyEvent.findOne(query)
        .select("-owner")
        .lean();

      if (!event) {
        return res.status(404).json({
          success: false,
          message: "Anomaly event not found.",
        });
      }

      // ------------------------------------------------
      // RESPONSE
      // ------------------------------------------------

      return res.json({
        success: true,
        data: event,
      });

    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = createAnomalyRoutes;