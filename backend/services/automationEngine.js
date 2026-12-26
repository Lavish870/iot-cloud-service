const Device = require("../models/device");
const AutomationRule = require("../models/automationRule");

// Prevent overlapping telemetry events from evaluating
// the same rule simultaneously inside this backend process.
const activeEvaluations = new Set();

function shouldTurnOn(rule, value) {
  if (rule.mode === "above") {
    return value >= rule.triggerValue;
  }

  return value <= rule.triggerValue;
}

function shouldTurnOff(rule, value) {
  if (rule.mode === "above") {
    return value <= rule.resetValue;
  }

  return value >= rule.resetValue;
}

async function evaluateAutomationRules({
  deviceId,
  reading,
  publishDeviceCommand,
}) {
  if (!deviceId || !reading || !publishDeviceCommand) {
    return;
  }

  // Resolve the current registered owner of this device.
  // This prevents old owner's automation rules from
  // controlling a device after reassignment.
  const device = await Device.findOne({
    deviceId,
    status: "active",
  })
    .select("owner")
    .lean();

  if (!device?.owner) {
    return;
  }

  // Only evaluate rules belonging to the current device owner.
  const rules = await AutomationRule.find({
    deviceId,
    owner: device.owner,
    enabled: true,
  });

  for (const rule of rules) {
    const ruleId = String(rule._id);

    if (activeEvaluations.has(ruleId)) {
      continue;
    }

    const value = reading[rule.metricKey];

    if (
      typeof value !== "number" ||
      !Number.isFinite(value)
    ) {
      continue;
    }

    const currentState = rule.lastState || "off";

    let nextState = null;

    if (
      currentState === "off" &&
      shouldTurnOn(rule, value)
    ) {
      nextState = "on";
    }

    if (
      currentState === "on" &&
      shouldTurnOff(rule, value)
    ) {
      nextState = "off";
    }

    if (!nextState || nextState === currentState) {
      continue;
    }

    activeEvaluations.add(ruleId);

    try {
      // Re-check current ownership immediately before publishing.
      const currentDevice = await Device.findOne({
        deviceId,
        owner: device.owner,
        status: "active",
      })
        .select("_id")
        .lean();

      if (!currentDevice) {
        continue;
      }

      await publishDeviceCommand(deviceId, {
        type: "output",
        outputId: rule.outputId,
        state: nextState === "on",
        autoOffSeconds: 0,
        source: "automation",
        ruleId,
      });

      await AutomationRule.updateOne(
        {
          _id: rule._id,
          owner: device.owner,
          enabled: true,
          lastState: currentState,
        },
        {
          $set: {
            lastState: nextState,
            lastTriggeredAt: new Date(),
          },
        }
      );

      console.log("[AUTOMATION] Rule executed", {
        rule: rule.name,
        device: deviceId,
        metric: rule.metricKey,
        value,
        output: rule.outputId,
        state: nextState,
      });
    } catch (error) {
      console.error(
        `[AUTOMATION] Failed to execute "${rule.name}":`,
        error.message
      );
    } finally {
      activeEvaluations.delete(ruleId);
    }
  }
}

module.exports = {
  evaluateAutomationRules,
};