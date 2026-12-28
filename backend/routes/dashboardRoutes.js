const express = require("express");
const mongoose = require("mongoose");

const Dashboard = require("../models/dashboard");

const router = express.Router();

const MAX_WIDGETS = 60;
const MAX_NAME_LENGTH = 60;

// --------------------------------------------------
// Validation
// --------------------------------------------------

function validateDashboardName(name) {
  return (
    typeof name === "string" &&
    name.trim().length >= 1 &&
    name.trim().length <= MAX_NAME_LENGTH
  );
}

function validateWidgets(widgets) {
  if (!Array.isArray(widgets)) {
    return false;
  }

  if (widgets.length > MAX_WIDGETS) {
    return false;
  }

  return widgets.every((widget) => {
    return (
      widget &&
      typeof widget === "object" &&
      !Array.isArray(widget) &&
      typeof widget.id === "string" &&
      widget.id.length > 0 &&
      typeof widget.type === "string" &&
      widget.type.length > 0
    );
  });
}

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

// --------------------------------------------------
// GET ALL DASHBOARDS
// GET /api/dashboards
// --------------------------------------------------

router.get("/", async (req, res) => {
  const dashboards = await Dashboard.find({
    owner: req.auth.userId,
  })
    .sort({
      isDefault: -1,
      updatedAt: -1,
    })
    .lean();

  return res.json({
    success: true,
    count: dashboards.length,
    data: dashboards,
  });
});

// --------------------------------------------------
// CREATE DASHBOARD
// POST /api/dashboards
// --------------------------------------------------

router.post("/", async (req, res) => {
  const { name, widgets } = req.body;

  if (!validateDashboardName(name)) {
    return sendError(
      res,
      400,
      "Dashboard name must contain 1–60 characters."
    );
  }

  const dashboardWidgets =
    widgets === undefined ? [] : widgets;

  if (!validateWidgets(dashboardWidgets)) {
    return sendError(
      res,
      400,
      "Invalid widget configuration."
    );
  }

  const existingCount = await Dashboard.countDocuments({
    owner: req.auth.userId,
  });

  try {
    const dashboard = await Dashboard.create({
      owner: req.auth.userId,
      name: name.trim(),
      widgets: dashboardWidgets,
      isDefault: existingCount === 0,
    });

    return res.status(201).json({
      success: true,
      message: "Dashboard created successfully.",
      data: dashboard,
    });
  } catch (error) {
    if (error.code === 11000) {
      return sendError(
        res,
        409,
        "A dashboard with this name already exists."
      );
    }

    throw error;
  }
});

// --------------------------------------------------
// UPDATE DASHBOARD
// PUT /api/dashboards/:dashboardId
// --------------------------------------------------

router.put("/:dashboardId", async (req, res) => {
  const { dashboardId } = req.params;
  const { name, widgets } = req.body;

  if (!mongoose.isValidObjectId(dashboardId)) {
    return sendError(res, 400, "Invalid dashboard ID.");
  }

  const updates = {};

  if (name !== undefined) {
    if (!validateDashboardName(name)) {
      return sendError(
        res,
        400,
        "Dashboard name must contain 1–60 characters."
      );
    }

    updates.name = name.trim();
  }

  if (widgets !== undefined) {
    if (!validateWidgets(widgets)) {
      return sendError(
        res,
        400,
        "Invalid widget configuration."
      );
    }

    updates.widgets = widgets;
  }

  if (Object.keys(updates).length === 0) {
    return sendError(
      res,
      400,
      "No dashboard changes provided."
    );
  }

  try {
    const dashboard = await Dashboard.findOneAndUpdate(
      {
        _id: dashboardId,
        owner: req.auth.userId,
      },
      {
        $set: updates,
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!dashboard) {
      return sendError(
        res,
        404,
        "Dashboard not found."
      );
    }

    return res.json({
      success: true,
      message: "Dashboard saved successfully.",
      data: dashboard,
    });
  } catch (error) {
    if (error.code === 11000) {
      return sendError(
        res,
        409,
        "A dashboard with this name already exists."
      );
    }

    throw error;
  }
});

// --------------------------------------------------
// SET DEFAULT DASHBOARD
// PATCH /api/dashboards/:dashboardId/default
// --------------------------------------------------

router.patch(
  "/:dashboardId/default",
  async (req, res) => {
    const { dashboardId } = req.params;
    const owner = req.auth.userId;

    if (!mongoose.isValidObjectId(dashboardId)) {
      return sendError(
        res,
        400,
        "Invalid dashboard ID."
      );
    }

    const dashboard = await Dashboard.findOne({
      _id: dashboardId,
      owner,
    });

    if (!dashboard) {
      return sendError(
        res,
        404,
        "Dashboard not found."
      );
    }

    await Dashboard.updateMany(
      { owner },
      { $set: { isDefault: false } }
    );

    dashboard.isDefault = true;
    await dashboard.save();

    return res.json({
      success: true,
      message: "Default dashboard updated.",
      data: dashboard,
    });
  }
);

// --------------------------------------------------
// DELETE DASHBOARD
// DELETE /api/dashboards/:dashboardId
// --------------------------------------------------

router.delete("/:dashboardId", async (req, res) => {
  const { dashboardId } = req.params;
  const owner = req.auth.userId;

  if (!mongoose.isValidObjectId(dashboardId)) {
    return sendError(
      res,
      400,
      "Invalid dashboard ID."
    );
  }

  const dashboard = await Dashboard.findOne({
    _id: dashboardId,
    owner,
  });

  if (!dashboard) {
    return sendError(
      res,
      404,
      "Dashboard not found."
    );
  }

  const wasDefault = dashboard.isDefault;

  await Dashboard.deleteOne({
    _id: dashboardId,
    owner,
  });

  // Select another dashboard as default if required.
  if (wasDefault) {
    const nextDashboard = await Dashboard.findOne({
      owner,
    }).sort({
      updatedAt: -1,
    });

    if (nextDashboard) {
      nextDashboard.isDefault = true;
      await nextDashboard.save();
    }
  }

  return res.json({
    success: true,
    message: "Dashboard deleted successfully.",
    deletedId: dashboardId,
  });
});

module.exports = router;