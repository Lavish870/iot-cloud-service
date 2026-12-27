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

/* =========================================================
   DEVICE HELPERS
========================================================= */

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
        return (
            available.find(
                (reading) => getDeviceId(reading) === deviceId
            ) || null
        );
    }

    return (
        available.find(
            (reading) => reading.is_connected !== false
        ) || available[0] || null
    );
}

function clamp(value, min, max) {
    return Math.min(
        max,
        Math.max(min, Number(value))
    );
}

/* =========================================================
   API HELPERS
========================================================= */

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

/* =========================================================
   SHARED UI
========================================================= */

function WidgetMessage({ children, type = "info" }) {
    return (
        <div className={`cura-control-message is-${type}`}>
            {children}
        </div>
    );
}

function DeviceStatusHeader({
    reading,
    deviceId,
    online,
    badge,
}) {
    return (
        <div className="cura-control-device-row">
            <span
                className={`cura-control-status-dot ${online ? "is-online" : "is-offline"
                    }`}
            />

            <div>
                <strong>
                    {reading
                        ? getDeviceName(reading)
                        : deviceId || "No device selected"}
                </strong>

                <small>
                    {online ? "Device online" : "Device offline"}
                </small>
            </div>

            {badge && (
                <span className="cura-control-type-label">
                    {badge}
                </span>
            )}
        </div>
    );
}

function ControlNotice({ notice }) {
    if (!notice) return null;

    return (
        <WidgetMessage type={notice.type || "info"}>
            {notice.message}
        </WidgetMessage>
    );
}

/* =========================================================
   DEVICE CONTROLLER
   Controls the NodeMCU Built-in LED (D0 / GPIO16)
========================================================= */

export function DeviceControllerWidget({
    widget,
    readings = [],
}) {
    const [pending, setPending] = useState(false);
    const [notice, setNotice] = useState(null);

    const reading = findDeviceReading(
        readings,
        widget.deviceId || ""
    );

    const activeDeviceId =
        widget.deviceId || getDeviceId(reading);

    // New Device Controller widgets target the built-in LED.
    const outputId = widget.outputId || "led_builtin";

    const isBuiltinLed = outputId === "led_builtin";

    const outputLabel = isBuiltinLed
        ? "Built-in LED"
        : "Relay 1";

    const outputBadge = isBuiltinLed
        ? "BUILT-IN LED"
        : "RELAY 01";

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
        setNotice(null);

        try {
            await sendDeviceCommand(activeDeviceId, {
                type: "output",
                outputId,
                state: nextState,

                // The built-in LED does not use the relay auto-off timer.
                autoOffSeconds:
                    !isBuiltinLed && nextState
                        ? Number(reading?.auto_off_seconds ?? 0)
                        : 0,
            });

            setNotice({
                type: "success",
                message: "Command sent. Waiting for device telemetry.",
            });
        } catch (error) {
            setNotice({
                type: "error",
                message: error.message,
            });
        } finally {
            setPending(false);
        }
    }

    return (
        <div className="cura-control-widget">
            <DeviceStatusHeader
                reading={reading}
                deviceId={activeDeviceId}
                online={online}
                badge={outputBadge}
            />

            {!activeDeviceId ? (
                <WidgetMessage type="warning">
                    No device is available. Connect your ESP8266 and
                    select it in widget settings.
                </WidgetMessage>
            ) : !online ? (
                <WidgetMessage type="warning">
                    This device is offline. The control button is
                    disabled until telemetry is received again.
                </WidgetMessage>
            ) : (
                <>
                    <div
                        className={`cura-control-power-panel ${isOn ? "is-active" : "is-inactive"
                            }`}
                    >
                        <div className="cura-control-power-copy">
                            <span className="cura-control-eyebrow">
                                OUTPUT STATUS
                            </span>

                            <strong>
                                {hasOutputState
                                    ? isOn
                                        ? "Output is ON"
                                        : "Output is OFF"
                                    : "Waiting for status"}
                            </strong>

                            <small>
                                {hasOutputState
                                    ? `${outputLabel} is currently ${isOn ? "ON" : "OFF"}`
                                    : "The first telemetry update will confirm the state"}
                            </small>
                        </div>

                        <div
                            className={`cura-control-power-indicator ${isOn ? "is-on" : "is-off"
                                }`}
                        >
                            <span>⏻</span>
                        </div>
                    </div>

                    <button
                        type="button"
                        className={`cura-control-power-button ${isOn ? "is-on" : "is-off"
                            }`}
                        onClick={handleToggle}
                        disabled={pending}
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

                        <span className="cura-control-button-arrow">
                            →
                        </span>
                    </button>

                    <div className="cura-control-bottom-meta">
                        <span>
                            <i className={isOn ? "is-active" : ""} />
                            {outputLabel}
                        </span>

                        <span>
                            {hasOutputState
                                ? isOn
                                    ? "Active"
                                    : "Inactive"
                                : "Unconfirmed"}
                        </span>
                    </div>
                </>
            )}

            <ControlNotice notice={notice} />
        </div>
    );
}

/* =========================================================
   SHARED SLIDER WIDGET
   Each purpose has its own exported widget below.
========================================================= */

function DeviceRangeControl({
    widget,
    readings,
    title,
    description,
    badge,
    min,
    max,
    step,
    initialValue,
    valueSelector,
    commandBuilder,
    formatValue,
    minLabel,
    maxLabel,
}) {
    const [pending, setPending] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [notice, setNotice] = useState(null);

    const reading = findDeviceReading(
        readings,
        widget.deviceId || ""
    );

    const activeDeviceId =
        widget.deviceId || getDeviceId(reading);

    const online =
        Boolean(reading) &&
        reading.is_connected !== false;

    const rawServerValue = reading
        ? valueSelector(reading)
        : initialValue;

    const serverValue = clamp(
        rawServerValue ?? initialValue,
        min,
        max
    );

    const [value, setValue] = useState(
        serverValue
    );

    useEffect(() => {
        if (!dirty) {
            setValue(serverValue);
        }
    }, [serverValue, dirty]);

    const progress = max > min
        ? ((value - min) / (max - min)) * 100
        : 0;

    async function handleApply() {
        if (
            !activeDeviceId ||
            !online ||
            pending ||
            !dirty
        ) {
            return;
        }

        setPending(true);
        setNotice(null);

        try {
            await sendDeviceCommand(
                activeDeviceId,
                commandBuilder(value)
            );

            setDirty(false);

            setNotice({
                type: "success",
                message: "Setting sent. Waiting for device telemetry.",
            });
        } catch (error) {
            setNotice({
                type: "error",
                message: error.message,
            });
        } finally {
            setPending(false);
        }
    }

    function handleSliderChange(event) {
        setValue(Number(event.target.value));
        setDirty(true);
        setNotice(null);
    }

    return (
        <div className="cura-control-widget cura-slider-widget">
            <DeviceStatusHeader
                reading={reading}
                deviceId={activeDeviceId}
                online={online}
                badge={badge}
            />

            {!activeDeviceId ? (
                <WidgetMessage type="warning">
                    No device is available. Connect a device and
                    select it in widget settings.
                </WidgetMessage>
            ) : !online ? (
                <WidgetMessage type="warning">
                    Device is offline. Slider commands are disabled
                    until the device reconnects.
                </WidgetMessage>
            ) : (
                <>
                    <div className="cura-slider-main">
                        <div className="cura-slider-heading">
                            <div>
                                <span className="cura-control-eyebrow">
                                    {badge}
                                </span>

                                <strong>
                                    {widget.title || title}
                                </strong>

                                <small>{description}</small>
                            </div>

                            <div className="cura-slider-value">
                                {formatValue(value)}
                            </div>
                        </div>

                        <div className="cura-slider-track-wrap">
                            <input
                                className="cura-control-range"
                                type="range"
                                min={min}
                                max={max}
                                step={step}
                                value={value}
                                onChange={handleSliderChange}
                                style={{
                                    "--cura-range-progress": `${progress}%`,
                                }}
                                aria-label={title}
                            />
                        </div>

                        <div className="cura-control-range-labels">
                            <span>{minLabel || formatValue(min)}</span>
                            <span>{maxLabel || formatValue(max)}</span>
                        </div>

                        <div className="cura-slider-state-row">
                            <span>
                                <i
                                    className={
                                        dirty
                                            ? "is-unsaved"
                                            : "is-synced"
                                    }
                                />

                                {dirty
                                    ? "Unsaved adjustment"
                                    : "In sync with device"}
                            </span>

                            <span>
                                {formatValue(serverValue)} reported
                            </span>
                        </div>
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
                                ? "Apply changes"
                                : "Setting synchronized"}

                        <span>→</span>
                    </button>

                    <p className="cura-control-hint">
                        Move the slider to adjust the value, then apply
                        the change to send it to your device.
                    </p>
                </>
            )}

            <ControlNotice notice={notice} />
        </div>
    );
}

/* =========================================================
   PWM INTENSITY SLIDER
   Controls PWM output from 0% to 100%.
========================================================= */

export function PwmIntensitySliderWidget({
    widget,
    readings = [],
}) {
    return (
        <DeviceRangeControl
            widget={widget}
            readings={readings}
            title="Output intensity"
            description="Adjust the power level of PWM Output 1."
            badge="PWM OUTPUT"
            min={0}
            max={100}
            step={1}
            initialValue={0}
            valueSelector={(reading) =>
                reading?.pwm_outputs?.pwm_1 ?? 0
            }
            commandBuilder={(value) => ({
                type: "pwm",
                outputId: "pwm_1",
                value,
            })}
            formatValue={(value) => `${value}%`}
            minLabel="0% · OFF"
            maxLabel="100% · MAX"
        />
    );
}

/* =========================================================
   SAMPLING INTERVAL SLIDER
   Controls telemetry sampling frequency.
========================================================= */

export function SamplingIntervalSliderWidget({
    widget,
    readings = [],
}) {
    return (
        <DeviceRangeControl
            widget={widget}
            readings={readings}
            title="Sampling interval"
            description="Choose how frequently your device publishes sensor readings."
            badge="SENSOR FREQUENCY"
            min={1}
            max={60}
            step={1}
            initialValue={5}
            valueSelector={(reading) =>
                reading?.sampling_interval_seconds ?? 5
            }
            commandBuilder={(value) => ({
                type: "sampling_interval",
                seconds: value,
            })}
            formatValue={(value) => `${value} sec`}
            minLabel="1 sec · FAST"
            maxLabel="60 sec · SLOW"
        />
    );
}

/* =========================================================
   AUTO-OFF TIMER SLIDER
   Controls Relay 1's automatic shut-off duration.
========================================================= */

export function AutoOffTimerSliderWidget({
    widget,
    readings = [],
}) {
    return (
        <DeviceRangeControl
            widget={widget}
            readings={readings}
            title="Auto-off timer"
            description="Set how long Relay 1 should remain active before switching OFF."
            badge="RELAY TIMER"
            min={0}
            max={3600}
            step={60}
            initialValue={0}
            valueSelector={(reading) =>
                reading?.auto_off_seconds ?? 0
            }
            commandBuilder={(value) => ({
                type: "auto_off",
                outputId: "relay_1",
                seconds: value,
            })}
            formatValue={(value) => {
                if (value === 0) return "Disabled";

                const minutes = Math.round(value / 60);

                return `${minutes} min`;
            }}
            minLabel="Disabled"
            maxLabel="60 min"
        />
    );
}

/* =========================================================
   LEGACY UNIVERSAL SLIDER COMPATIBILITY
   Keeps previously saved universal-slider widgets working.
========================================================= */

export function UniversalSliderWidget({
    widget,
    readings = [],
}) {
    const controlType = widget.controlType || "pwm";

    if (controlType === "sampling_interval") {
        return (
            <SamplingIntervalSliderWidget
                widget={widget}
                readings={readings}
            />
        );
    }

    if (controlType === "auto_off") {
        return (
            <AutoOffTimerSliderWidget
                widget={widget}
                readings={readings}
            />
        );
    }

    return (
        <PwmIntensitySliderWidget
            widget={widget}
            readings={readings}
        />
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
    const [notice, setNotice] = useState(null);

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
        setNotice(null);

        try {
            const result = await sendApiRequest(
                "/api/control/automations"
            );

            setRules(
                Array.isArray(result.data) ? result.data : []
            );
        } catch (error) {
            setNotice({
                type: "error",
                message: error.message,
            });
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
        setNotice(null);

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

            setNotice({
                type: "success",
                message: "Automation rule created successfully.",
            });
        } catch (error) {
            setNotice({
                type: "error",
                message: error.message,
            });
        } finally {
            setSaving(false);
        }
    }

    async function handleToggleRule(rule) {
        setNotice(null);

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
            setNotice({
                type: "error",
                message: error.message,
            });
        }
    }

    async function handleDeleteRule(ruleId) {
        const confirmed = window.confirm(
            "Delete this automation rule?"
        );

        if (!confirmed) return;

        setNotice(null);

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

            setNotice({
                type: "success",
                message: "Automation rule deleted.",
            });
        } catch (error) {
            setNotice({
                type: "error",
                message: error.message,
            });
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
                        setNotice(null);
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
                            <option value="above">
                                Turn ON when value rises
                            </option>

                            <option value="below">
                                Turn ON when value falls
                            </option>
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
                <WidgetMessage>
                    Loading automation rules...
                </WidgetMessage>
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
                                    className={`cura-automation-toggle ${rule.enabled ? "is-enabled" : ""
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

            <ControlNotice notice={notice} />
        </div>
    );
}