const express = require("express");
const mongoose = require("mongoose");

const Dashboard = require("../models/dashboard");

function serializeDashboard(dashboard) {
  return {
    id: String(dashboard._id),
    name: dashboard.name,
    widgets: dashboard.widgets || [],
    isDefault: dashboard.isDefault,
    createdAt: dashboard.createdAt,
    updatedAt: dashboard.updatedAt,
  };
}

function isValidWidgets(widgets) {
  return (
    Array.isArray(widgets) &&
    widgets.length <= 60 &&
    widgets.every(
      (widget) =>
        widget &&
        typeof widget === "object" &&
        !Array.isArray(widget) &&
        typeof widget.id === "string" &&
        typeof widget.type === "string"
    )
  );
}

module.exports = function createDashboardRoutes(requireAuth) {
  const router = express.Router();

  /* GET ALL DASHBOARDS */

  router.get("/", requireAuth, async (req, res, next) => {
    try {
      const dashboards = await Dashboard.find({
        owner: req.auth.userId,
      }).sort({
        isDefault: -1,
        updatedAt: -1,
      });

      return res.json({
        success: true,
        count: dashboards.length,
        data: dashboards.map(serializeDashboard),
      });
    } catch (error) {
      next(error);
    }
  });

  /* CREATE DASHBOARD */

  router.post("/", requireAuth, async (req, res, next) => {
    try {
      const name =
        typeof req.body.name === "string"
          ? req.body.name.trim()
          : "";

      const widgets = req.body.widgets;

      if (!name || name.length > 60) {
        return res.status(400).json({
          success: false,
          message: "Dashboard name must be 1–60 characters.",
        });
      }

      if (!isValidWidgets(widgets)) {
        return res.status(400).json({
          success: false,
          message: "Invalid widget configuration.",
        });
      }

      const count = await Dashboard.countDocuments({
        owner: req.auth.userId,
      });

      const dashboard = await Dashboard.create({
        owner: req.auth.userId,
        name,
        widgets,
        isDefault: count === 0,
      });

      return res.status(201).json({
        success: true,
        data: serializeDashboard(dashboard),
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "Dashboard name already exists.",
        });
      }

      next(error);
    }
  });

  /* SET DEFAULT DASHBOARD */

  router.patch(
    "/:dashboardId/default",
    requireAuth,
    async (req, res, next) => {
      try {
        const { dashboardId } = req.params;

        if (!mongoose.isValidObjectId(dashboardId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid dashboard ID.",
          });
        }

        const dashboard = await Dashboard.findOne({
          _id: dashboardId,
          owner: req.auth.userId,
        });

        if (!dashboard) {
          return res.status(404).json({
            success: false,
            message: "Dashboard not found.",
          });
        }

        await Dashboard.updateMany(
          { owner: req.auth.userId },
          { $set: { isDefault: false } }
        );

        dashboard.isDefault = true;
        await dashboard.save();

        return res.json({
          success: true,
          data: serializeDashboard(dashboard),
        });
      } catch (error) {
        next(error);
      }
    }
  );

  /* UPDATE DASHBOARD */

  router.put(
    "/:dashboardId",
    requireAuth,
    async (req, res, next) => {
      try {
        const { dashboardId } = req.params;

        if (!mongoose.isValidObjectId(dashboardId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid dashboard ID.",
          });
        }

        const dashboard = await Dashboard.findOne({
          _id: dashboardId,
          owner: req.auth.userId,
        });

        if (!dashboard) {
          return res.status(404).json({
            success: false,
            message: "Dashboard not found.",
          });
        }

        if (req.body.name !== undefined) {
          const name =
            typeof req.body.name === "string"
              ? req.body.name.trim()
              : "";

          if (!name || name.length > 60) {
            return res.status(400).json({
              success: false,
              message: "Invalid dashboard name.",
            });
          }

          dashboard.name = name;
        }

        if (req.body.widgets !== undefined) {
          if (!isValidWidgets(req.body.widgets)) {
            return res.status(400).json({
              success: false,
              message: "Invalid widget configuration.",
            });
          }

          dashboard.widgets = req.body.widgets;
        }

        await dashboard.save();

        return res.json({
          success: true,
          data: serializeDashboard(dashboard),
        });
      } catch (error) {
        if (error.code === 11000) {
          return res.status(409).json({
            success: false,
            message: "Dashboard name already exists.",
          });
        }

        next(error);
      }
    }
  );

  /* DELETE DASHBOARD */

  router.delete(
    "/:dashboardId",
    requireAuth,
    async (req, res, next) => {
      try {
        const { dashboardId } = req.params;

        if (!mongoose.isValidObjectId(dashboardId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid dashboard ID.",
          });
        }

        const dashboard = await Dashboard.findOne({
          _id: dashboardId,
          owner: req.auth.userId,
        });

        if (!dashboard) {
          return res.status(404).json({
            success: false,
            message: "Dashboard not found.",
          });
        }

        const count = await Dashboard.countDocuments({
          owner: req.auth.userId,
        });

        if (count <= 1) {
          return res.status(400).json({
            success: false,
            message: "At least one dashboard must remain.",
          });
        }

        const wasDefault = dashboard.isDefault;

        await dashboard.deleteOne();

        if (wasDefault) {
          const replacement = await Dashboard.findOne({
            owner: req.auth.userId,
          }).sort({ updatedAt: -1 });

          if (replacement) {
            replacement.isDefault = true;
            await replacement.save();
          }
        }

        return res.json({
          success: true,
          message: "Dashboard deleted successfully.",
        });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
};