"use client";

import { useEffect, useMemo, useState } from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const metricOptions = [
  { key: "temperature_c", label: "Temperature", unit: "°C" },
  { key: "humidity_percent", label: "Humidity", unit: "%" },
  { key: "pressure_hpa", label: "Pressure", unit: "hPa" },
  { key: "voltage_v", label: "Voltage", unit: "V" },
  { key: "air_quality_ppm", label: "Air Quality", unit: "ppm" },
  { key: "light_lux", label: "Light Intensity", unit: "lux" },
  { key: "soil_moisture_percent", label: "Soil Moisture", unit: "%" },
  { key: "health_score", label: "Health Score", unit: "/100" },
  { key: "battery_percent", label: "Battery", unit: "%" },
  { key: "signal_strength_dbm", label: "Signal Strength", unit: "dBm" },
];

function getDeviceId(reading) {
  return String(
    reading?.device_id ||
    reading?.deviceId ||
    ""
  );
}

function getDeviceName(reading) {
  return (
    reading?.device_name ||
    reading?.deviceName ||
    getDeviceId(reading) ||
    "Unknown device"
  );
}

function getAvailableDevices(readings = []) {
  const devices = new Map();

  readings.forEach((reading) => {
    const deviceId = getDeviceId(reading);

    if (!deviceId) return;

    const current = devices.get(deviceId);

    if (
      !current ||
      new Date(reading.received_at || 0).getTime() >
        new Date(current.received_at || 0).getTime()
    ) {
      devices.set(deviceId, reading);
    }
  });

  return Array.from(devices.values());
}

function findDeviceReading(readings = [], deviceId) {
  if (!Array.isArray(readings) || readings.length === 0) {
    return null;
  }

  const available = getAvailableDevices(readings);

  if (deviceId) {
    return available.find(
      (reading) => getDeviceId(reading) === deviceId
    ) || null;
  }

  return (
    available.find(
      (reading) => reading.is_connected !== false
    ) || available[0] || null
  );
}

async function sendApiRequest(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error("The server returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(
      result.message || `Request failed (${response.status}).`
    );
  }

  return result;
}

function sendDeviceCommand(deviceId, command) {
  return sendApiRequest(
    `/api/control/devices/${encodeURIComponent(deviceId)}/commands`,
    {
      method: "POST",
      body: JSON.stringify(command),
    }
  );
}

function WidgetMessage({ children, type = "info" }) {
  return (
    <div className={`cura-control-message is-${type}`}>
      {children}
    </div>
  );
}

function DeviceSelector({ readings, value, onChange }) {
  const devices = useMemo(
    () => getAvailableDevices(readings),
    [readings]
  );

  return (
    <select
      className="cura-control-select"
      value={value || ""}
      onChange={(event) => onChange(event.target.value)}
      aria-label="Select device"
    >
      <option value="" disabled>
        Select device
      </option>

      {devices.map((device) => (
        <option
          key={getDeviceId(device)}
          value={getDeviceId(device)}
        >
          {getDeviceName(device)}
        </option>
      ))}
    </select>
  );
}

/* =========================================================
   DEVICE CONTROLLER
========================================================= */

export function DeviceControllerWidget({
  widget,
  readings = [],
}) {
  const [autoOffSeconds, setAutoOffSeconds] = useState(
    Number(widget.autoOffSeconds || 0)
  );

  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");

  const deviceId = widget.deviceId || "";

  const reading = findDeviceReading(
    readings,
    deviceId
  );

  const activeDeviceId =
    deviceId || getDeviceId(reading);

  const outputId = widget.outputId || "relay_1";

  const online =
    Boolean(reading) &&
    reading.is_connected !== false;

  const hasOutputState =
    typeof reading?.outputs?.[outputId] === "boolean";

  const isOn =
    reading?.outputs?.[outputId] === true;

  async function handleToggle() {
    if (!activeDeviceId || !online || pending) {
      return;
    }

    const nextState = !isOn;

    setPending(true);
    setNotice("");

    try {
      await sendDeviceCommand(activeDeviceId, {
        type: "output",
        outputId,
        state: nextState,
        autoOffSeconds: nextState
          ? autoOffSeconds
          : 0,
      });

      setNotice(
        "Command published. Waiting for device confirmation."
      );
    } catch (error) {
      setNotice(error.message);
    } finally {
      setPending(false);
    }
  }

  function formatDuration(seconds) {
    if (!seconds) return "Disabled";

    if (seconds < 3600) {
      return `${seconds / 60} min`;
    }

    const hours = seconds / 3600;

    return `${hours} hour${hours === 1 ? "" : "s"}`;
  }

  return (
    <div className="cura-control-widget">
      <div className="cura-control-device-row">
        <span
          className={`cura-control-status-dot ${
            online ? "is-online" : "is-offline"
          }`}
        />

        <div>
          <strong>
            {reading
              ? getDeviceName(reading)
              : widget.deviceId || "No device selected"}
          </strong>

          <small>
            {online ? "Device online" : "Device offline"}
          </small>
        </div>

        <span
          className={`cura-control-state ${
            isOn ? "is-on" : "is-off"
          }`}
        >
          {hasOutputState
            ? isOn
              ? "ON"
              : "OFF"
            : "UNKNOWN"}
        </span>
      </div>

      {!activeDeviceId ? (
        <WidgetMessage type="warning">
          No device is available. Connect your ESP8266 and
          configure this widget using its settings.
        </WidgetMessage>
      ) : !online ? (
        <WidgetMessage type="warning">
          This device is offline. Commands are disabled until
          telemetry is received again.
        </WidgetMessage>
      ) : (
        <>
          <button
            type="button"
            className={`cura-control-power-button ${
              isOn ? "is-on" : "is-off"
            }`}
            onClick={handleToggle}
            disabled={pending || !online}
          >
            <span className="cura-control-power-icon">
              ⏻
            </span>

            <span>
              {pending
                ? "Sending command..."
                : isOn
                  ? "Turn OFF"
                  : "Turn ON"}
            </span>
          </button>

          <div className="cura-control-divider" />

          <div className="cura-control-setting-heading">
            <div>
              <strong>Auto-off timer</strong>

              <small>
                Turn the output OFF automatically after this duration.
              </small>
            </div>

            <span>
              {formatDuration(autoOffSeconds)}
            </span>
          </div>

          <input
            className="cura-control-range"
            type="range"
            min="0"
            max="3600"
            step="60"
            value={autoOffSeconds}
            onChange={(event) =>
              setAutoOffSeconds(Number(event.target.value))
            }
            aria-label="Automatic turn off duration"
          />

          <div className="cura-control-range-labels">
            <span>Disabled</span>
            <span>60 min</span>
          </div>

          <p className="cura-control-hint">
            The timer is applied the next time you turn this
            output ON.
          </p>
        </>
      )}

      {notice && (
        <WidgetMessage
          type={
            notice.toLowerCase().includes("failed") ||
            notice.toLowerCase().includes("offline")
              ? "error"
              : "success"
          }
        >
          {notice}
        </WidgetMessage>
      )}
    </div>
  );
}

/* =========================================================
   UNIVERSAL CONTROL SLIDER
========================================================= */

export function UniversalSliderWidget({
  widget,
  readings = [],
}) {
  const controlType = widget.controlType || "pwm";
  const outputId =
    widget.outputId ||
    (controlType === "pwm" ? "pwm_1" : "relay_1");

  const minValue = Number(widget.minValue ?? (
    controlType === "auto_off" ? 0 : 1
  ));

  const maxValue = Number(widget.maxValue ?? (
    controlType === "pwm"
      ? 100
      : controlType === "auto_off"
        ? 3600
        : 60
  ));

  const step = Number(widget.step ?? (
    controlType === "auto_off" ? 60 : 1
  ));

  const reading = findDeviceReading(
    readings,
    widget.deviceId || ""
  );

  const activeDeviceId =
    widget.deviceId || getDeviceId(reading);

  const online =
    Boolean(reading) &&
    reading.is_connected !== false;

  let serverValue = minValue;

  if (controlType === "pwm") {
    serverValue =
      reading?.pwm_outputs?.[outputId] ?? 0;
  } else if (controlType === "sampling_interval") {
    serverValue =
      reading?.sampling_interval_seconds ?? 5;
  } else if (controlType === "auto_off") {
    serverValue =
      reading?.auto_off_seconds ?? 0;
  }

  const boundedServerValue = Math.min(
    maxValue,
    Math.max(minValue, Number(serverValue))
  );

  const [value, setValue] = useState(boundedServerValue);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!dirty) {
      setValue(boundedServerValue);
    }
  }, [boundedServerValue, dirty]);

  const controlLabel =
    controlType === "pwm"
      ? "Output intensity"
      : controlType === "sampling_interval"
        ? "Sampling interval"
        : "Automatic turn-off";

  const controlUnit =
    controlType === "pwm"
      ? "%"
      : controlType === "sampling_interval"
        ? "sec"
        : "sec";

  async function handleApply() {
    if (!activeDeviceId || !online || pending) {
      return;
    }

    let command;

    if (controlType === "pwm") {
      command = {
        type: "pwm",
        outputId: "pwm_1",
        value,
      };
    } else if (controlType === "sampling_interval") {
      command = {
        type: "sampling_interval",
        seconds: value,
      };
    } else {
      command = {
        type: "auto_off",
        outputId: "relay_1",
        seconds: value,
      };
    }

    setPending(true);
    setNotice("");

    try {
      await sendDeviceCommand(
        activeDeviceId,
        command
      );

      setDirty(false);

      setNotice(
        "Setting published. Waiting for device confirmation."
      );
    } catch (error) {
      setNotice(error.message);
    } finally {
      setPending(false);
    }
  }

  function formatValue(displayValue) {
    if (controlType === "auto_off" && displayValue === 0) {
      return "Disabled";
    }

    if (controlType === "auto_off") {
      return `${Math.round(displayValue / 60)} min`;
    }

    if (controlType === "sampling_interval") {
      return `${displayValue} sec`;
    }

    return `${displayValue}%`;
  }

  return (
    <div className="cura-control-widget">
      <div className="cura-control-device-row">
        <span
          className={`cura-control-status-dot ${
            online ? "is-online" : "is-offline"
          }`}
        />

        <div>
          <strong>
            {reading
              ? getDeviceName(reading)
              : widget.deviceId || "No device selected"}
          </strong>

          <small>
            {online ? "Device online" : "Device offline"}
          </small>
        </div>

        <span className="cura-control-type-label">
          {controlType === "pwm"
            ? "PWM"
            : controlType === "sampling_interval"
              ? "SAMPLING"
              : "AUTO-OFF"}
        </span>
      </div>

      {!activeDeviceId ? (
        <WidgetMessage type="warning">
          No device is available. Connect a device and select
          it in widget settings.
        </WidgetMessage>
      ) : !online ? (
        <WidgetMessage type="warning">
          Device is offline. Slider commands are disabled.
        </WidgetMessage>
      ) : (
        <>
          <div className="cura-control-setting-heading">
            <div>
              <strong>{widget.title || controlLabel}</strong>
              <small>{controlLabel}</small>
            </div>

            <span className="cura-control-slider-value">
              {formatValue(value)}
            </span>
          </div>

          <input
            className="cura-control-range"
            type="range"
            min={minValue}
            max={maxValue}
            step={step}
            value={value}
            onChange={(event) => {
              setValue(Number(event.target.value));
              setDirty(true);
              setNotice("");
            }}
            aria-label={controlLabel}
          />

          <div className="cura-control-range-labels">
            <span>{formatValue(minValue)}</span>
            <span>{formatValue(maxValue)}</span>
          </div>

          <button
            type="button"
            className="cura-control-apply-button"
            onClick={handleApply}
            disabled={!dirty || pending}
          >
            {pending
              ? "Applying..."
              : dirty
                ? "Apply setting"
                : "Setting synchronized"}
          </button>
        </>
      )}

      {notice && (
        <WidgetMessage
          type={
            notice.toLowerCase().includes("failed") ||
            notice.toLowerCase().includes("offline")
              ? "error"
              : "success"
          }
        >
          {notice}
        </WidgetMessage>
      )}
    </div>
  );
}

/* =========================================================
   AUTOMATION RULES WIDGET
========================================================= */

export function AutomationRulesWidget({
  widget,
  readings = [],
}) {
  const devices = useMemo(
    () => getAvailableDevices(readings),
    [readings]
  );

  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState("");

  const [form, setForm] = useState({
    name: "Temperature safety",
    deviceId: widget.deviceId || "",
    metricKey: "temperature_c",
    mode: "above",
    triggerValue: "32",
    resetValue: "29",
    outputId: "relay_1",
  });

  useEffect(() => {
    if (!form.deviceId && devices.length > 0) {
      setForm((current) => ({
        ...current,
        deviceId: getDeviceId(devices[0]),
      }));
    }
  }, [devices, form.deviceId]);

  async function loadRules() {
    setLoading(true);
    setNotice("");

    try {
      const result = await sendApiRequest(
        "/api/control/automations"
      );

      setRules(
        Array.isArray(result.data) ? result.data : []
      );
    } catch (error) {
      setNotice(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRules();
  }, []);

  const visibleRules = widget.deviceId
    ? rules.filter(
        (rule) => rule.deviceId === widget.deviceId
      )
    : rules;

  function updateForm(key, value) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  async function handleCreateRule(event) {
    event.preventDefault();

    if (saving) return;

    const payload = {
      ...form,
      triggerValue: Number(form.triggerValue),
      resetValue: Number(form.resetValue),
      outputId: "relay_1",
    };

    setSaving(true);
    setNotice("");

    try {
      const result = await sendApiRequest(
        "/api/control/automations",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );

      setRules((current) => [
        result.data,
        ...current,
      ]);

      setShowForm(false);

      setNotice("Automation rule created successfully.");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleRule(rule) {
    setNotice("");

    try {
      const result = await sendApiRequest(
        `/api/control/automations/${rule._id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            enabled: !rule.enabled,
          }),
        }
      );

      setRules((current) =>
        current.map((item) =>
          item._id === rule._id
            ? result.data
            : item
        )
      );
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function handleDeleteRule(ruleId) {
    const confirmed = window.confirm(
      "Delete this automation rule?"
    );

    if (!confirmed) return;

    setNotice("");

    try {
      await sendApiRequest(
        `/api/control/automations/${ruleId}`,
        {
          method: "DELETE",
        }
      );

      setRules((current) =>
        current.filter(
          (rule) => rule._id !== ruleId
        )
      );
    } catch (error) {
      setNotice(error.message);
    }
  }

  function getRuleDescription(rule) {
    const metric = metricOptions.find(
      (item) => item.key === rule.metricKey
    );

    const metricName = metric?.label || rule.metricKey;
    const unit = metric?.unit || "";

    if (rule.mode === "above") {
      return `${metricName} ≥ ${rule.triggerValue}${unit} → ON · ≤ ${rule.resetValue}${unit} → OFF`;
    }

    return `${metricName} ≤ ${rule.triggerValue}${unit} → ON · ≥ ${rule.resetValue}${unit} → OFF`;
  }

  return (
    <div className="cura-automation-widget">
      <div className="cura-automation-toolbar">
        <div>
          <span className="cura-automation-count">
            {visibleRules.length}
          </span>

          <span>configured rules</span>
        </div>

        <button
          type="button"
          className="cura-automation-add-button"
          onClick={() => {
            setShowForm((current) => !current);
            setNotice("");
          }}
          disabled={devices.length === 0}
        >
          {showForm ? "Cancel" : "+ Add Rule"}
        </button>
      </div>

      {showForm && (
        <form
          className="cura-automation-form"
          onSubmit={handleCreateRule}
        >
          <label>
            Rule name

            <input
              type="text"
              value={form.name}
              onChange={(event) =>
                updateForm("name", event.target.value)
              }
              maxLength={80}
              required
            />
          </label>

          <label>
            Device

            <select
              value={form.deviceId}
              onChange={(event) =>
                updateForm("deviceId", event.target.value)
              }
              required
            >
              <option value="" disabled>
                Select device
              </option>

              {devices.map((device) => (
                <option
                  key={getDeviceId(device)}
                  value={getDeviceId(device)}
                >
                  {getDeviceName(device)}
                </option>
              ))}
            </select>
          </label>

          <label>
            Sensor metric

            <select
              value={form.metricKey}
              onChange={(event) =>
                updateForm("metricKey", event.target.value)
              }
            >
              {metricOptions.map((metric) => (
                <option
                  key={metric.key}
                  value={metric.key}
                >
                  {metric.label} ({metric.unit})
                </option>
              ))}
            </select>
          </label>

          <label>
            Trigger direction

            <select
              value={form.mode}
              onChange={(event) =>
                updateForm("mode", event.target.value)
              }
            >
              <option value="above">Turn ON when value rises</option>
              <option value="below">Turn ON when value falls</option>
            </select>
          </label>

          <div className="cura-automation-threshold-grid">
            <label>
              Turn ON threshold

              <input
                type="number"
                value={form.triggerValue}
                onChange={(event) =>
                  updateForm("triggerValue", event.target.value)
                }
                step="any"
                required
              />
            </label>

            <label>
              Turn OFF recovery threshold

              <input
                type="number"
                value={form.resetValue}
                onChange={(event) =>
                  updateForm("resetValue", event.target.value)
                }
                step="any"
                required
              />
            </label>
          </div>

          <div className="cura-automation-action-preview">
            <span>OUTPUT ACTION</span>
            <strong>Relay 1</strong>
            <small>ON at trigger · OFF at recovery</small>
          </div>

          <button
            type="submit"
            className="cura-control-apply-button"
            disabled={saving || !form.deviceId}
          >
            {saving ? "Creating rule..." : "Create automation"}
          </button>
        </form>
      )}

      {loading ? (
        <WidgetMessage>Loading automation rules...</WidgetMessage>
      ) : visibleRules.length === 0 ? (
        <WidgetMessage>
          No automation rules yet. Add a rule to automatically
          control Relay 1 using sensor thresholds.
        </WidgetMessage>
      ) : (
        <div className="cura-automation-list">
          {visibleRules.map((rule) => (
            <article
              className="cura-automation-rule"
              key={rule._id}
            >
              <div className="cura-automation-rule-indicator">
                <i className={rule.enabled ? "is-active" : ""} />
              </div>

              <div className="cura-automation-rule-copy">
                <strong>{rule.name}</strong>

                <p>{getRuleDescription(rule)}</p>

                <small>
                  {rule.deviceId} · Relay 1
                </small>
              </div>

              <div className="cura-automation-rule-actions">
                <button
                  type="button"
                  className={`cura-automation-toggle ${
                    rule.enabled ? "is-enabled" : ""
                  }`}
                  onClick={() => handleToggleRule(rule)}
                  aria-label={
                    rule.enabled
                      ? "Disable rule"
                      : "Enable rule"
                  }
                >
                  {rule.enabled ? "ON" : "OFF"}
                </button>

                <button
                  type="button"
                  className="cura-automation-delete"
                  onClick={() => handleDeleteRule(rule._id)}
                  aria-label="Delete automation rule"
                >
                  ×
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {devices.length === 0 && (
        <WidgetMessage type="warning">
          Connect a device before creating automation rules.
        </WidgetMessage>
      )}

      {notice && (
        <WidgetMessage
          type={
            notice.toLowerCase().includes("failed") ||
            notice.toLowerCase().includes("invalid") ||
            notice.toLowerCase().includes("offline")
              ? "error"
              : "success"
          }
        >
          {notice}
        </WidgetMessage>
      )}
    </div>
  );
}