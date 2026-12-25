"use client";

import { useEffect, useState } from "react";

const metrics = [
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

function getReadingId(reading, index) {
  return String(
    reading.reading_id ||
    reading.device_id ||
    reading.deviceId ||
    reading.sensor_id ||
    reading.sensorId ||
    reading.device ||
    reading.sensor ||
    `Device ${index + 1}`
  );
}

function getReadingName(reading, index) {
  return (
    reading.device_name ||
    reading.deviceName ||
    [
      reading.device_id || reading.deviceId,
      reading.sensor,
    ]
      .filter(Boolean)
      .join(" · ") ||
    `Device ${index + 1}`
  );
}

function getControlDevices(readings = []) {
  const devices = new Map();

  readings.forEach((reading) => {
    const deviceId =
      reading.device_id ||
      reading.deviceId;

    if (!deviceId) return;

    if (!devices.has(deviceId)) {
      devices.set(deviceId, {
        id: deviceId,
        name: reading.device_name ||
          reading.deviceName ||
          deviceId,
      });
    }
  });

  return Array.from(devices.values());
}

function getSliderDefaults(controlType) {
  if (controlType === "sampling_interval") {
    return {
      minValue: 1,
      maxValue: 60,
      step: 1,
    };
  }

  if (controlType === "auto_off") {
    return {
      minValue: 0,
      maxValue: 3600,
      step: 60,
    };
  }

  return {
    minValue: 0,
    maxValue: 100,
    step: 1,
  };
}

export default function WidgetSettingsModal({
  widget,
  readings = [],
  onClose,
  onSave,
}) {
  const safeWidget = widget || {};

  const [title, setTitle] = useState(
    safeWidget.title || ""
  );

  const [size, setSize] = useState(
    safeWidget.size || "small"
  );

  const [readingId, setReadingId] = useState(
    safeWidget.readingId || safeWidget.deviceId || ""
  );

  const [metricKey, setMetricKey] = useState(
    safeWidget.metricKey || "temperature_c"
  );

  const [deviceId, setDeviceId] = useState(
    safeWidget.deviceId || ""
  );

  const [outputId, setOutputId] = useState(
    safeWidget.outputId || "relay_1"
  );

  const [autoOffSeconds, setAutoOffSeconds] = useState(
    Number(safeWidget.autoOffSeconds || 0)
  );

  const [controlType, setControlType] = useState(
    safeWidget.controlType || "pwm"
  );

  const [minValue, setMinValue] = useState(
    Number(safeWidget.minValue ?? 0)
  );

  const [maxValue, setMaxValue] = useState(
    Number(safeWidget.maxValue ?? 100)
  );

  const [step, setStep] = useState(
    Number(safeWidget.step ?? 1)
  );

  const devices = getControlDevices(readings);

  useEffect(() => {
    if (!widget) return;

    setTitle(widget.title || "");
    setSize(widget.size || "small");

    setReadingId(
      widget.readingId || widget.deviceId || ""
    );

    setMetricKey(
      widget.metricKey || "temperature_c"
    );

    setDeviceId(widget.deviceId || "");

    setOutputId(
      widget.outputId ||
      (widget.controlType === "pwm" ? "pwm_1" : "relay_1")
    );

    setAutoOffSeconds(
      Number(widget.autoOffSeconds || 0)
    );

    const nextControlType =
      widget.controlType || "pwm";

    setControlType(nextControlType);

    const defaults = getSliderDefaults(nextControlType);

    setMinValue(
      Number(widget.minValue ?? defaults.minValue)
    );

    setMaxValue(
      Number(widget.maxValue ?? defaults.maxValue)
    );

    setStep(
      Number(widget.step ?? defaults.step)
    );
  }, [widget]);

  if (!widget) return null;

  function handleControlTypeChange(nextType) {
    setControlType(nextType);

    const defaults = getSliderDefaults(nextType);

    setMinValue(defaults.minValue);
    setMaxValue(defaults.maxValue);
    setStep(defaults.step);

    if (nextType === "pwm") {
      setOutputId("pwm_1");
    } else if (nextType === "auto_off") {
      setOutputId("relay_1");
    }
  }

  function handleSubmit(event) {
    event.preventDefault();

    const updatedWidget = {
      ...widget,
      title: title.trim(),
      size,
    };

    if (widget.type === "sensor-metric") {
      const selectedReading = readings.find(
        (reading, index) =>
          getReadingId(reading, index) === readingId
      );

      const selectedMetric = metrics.find(
        (metric) => metric.key === metricKey
      );

      updatedWidget.readingId = readingId;
      updatedWidget.deviceId = readingId;
      updatedWidget.metricKey = metricKey;
      updatedWidget.unit = selectedMetric?.unit || "";

      updatedWidget.deviceLabel = selectedReading
        ? getReadingName(
            selectedReading,
            readings.indexOf(selectedReading)
          )
        : "";

      updatedWidget.description =
        `${updatedWidget.deviceLabel} · ${selectedMetric?.unit || ""}`;
    }

    if (widget.type === "device-controller") {
      const selectedDevice = devices.find(
        (device) => device.id === deviceId
      );

      updatedWidget.deviceId = deviceId;
      updatedWidget.outputId = "relay_1";
      updatedWidget.autoOffSeconds = autoOffSeconds;
      updatedWidget.deviceLabel =
        selectedDevice?.name || deviceId;
    }

    if (widget.type === "universal-slider") {
      const selectedDevice = devices.find(
        (device) => device.id === deviceId
      );

      updatedWidget.deviceId = deviceId;
      updatedWidget.controlType = controlType;
      updatedWidget.minValue = minValue;
      updatedWidget.maxValue = maxValue;
      updatedWidget.step = step;

      updatedWidget.outputId =
        controlType === "pwm"
          ? "pwm_1"
          : controlType === "auto_off"
            ? "relay_1"
            : "";

      updatedWidget.deviceLabel =
        selectedDevice?.name || deviceId;

      updatedWidget.description =
        controlType === "pwm"
          ? "PWM output intensity"
          : controlType === "sampling_interval"
            ? "Sensor sampling interval"
            : "Automatic output turn-off";
    }

    if (widget.type === "automation-rules") {
      updatedWidget.deviceId = deviceId;
      updatedWidget.deviceLabel =
        deviceId
          ? devices.find((device) => device.id === deviceId)?.name || deviceId
          : "All devices";
    }

    onSave(updatedWidget);
  }

  const requiresDevice =
    widget.type === "device-controller" ||
    widget.type === "universal-slider";

  const invalidSliderRange =
    widget.type === "universal-slider" &&
    (
      !Number.isFinite(minValue) ||
      !Number.isFinite(maxValue) ||
      !Number.isFinite(step) ||
      maxValue <= minValue ||
      step <= 0
    );

  return (
    <div
      className="cura-config-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <form
        className="cura-config-modal"
        onSubmit={handleSubmit}
      >
        <header className="cura-config-header">
          <div>
            <span>WIDGET CONFIGURATION</span>

            <h2>Widget Settings</h2>

            <p>
              Customize how this widget appears on your dashboard.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
          >
            ×
          </button>
        </header>

        <div className="cura-config-body">
          <label>
            Widget title

            <input
              type="text"
              value={title}
              onChange={(event) =>
                setTitle(event.target.value)
              }
              maxLength={60}
              required
            />
          </label>

          <label>
            Widget size

            <select
              value={size}
              onChange={(event) =>
                setSize(event.target.value)
              }
            >
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="full">Full width</option>
            </select>
          </label>

          {/* SENSOR METRIC SETTINGS */}

          {widget.type === "sensor-metric" && (
            <>
              <div className="cura-config-divider" />

              <div className="cura-config-section-title">
                SENSOR CONFIGURATION
              </div>

              <label>
                Select sensor

                <select
                  value={readingId}
                  onChange={(event) =>
                    setReadingId(event.target.value)
                  }
                  required
                >
                  <option value="" disabled>
                    Choose a sensor
                  </option>

                  {readings.map((reading, index) => (
                    <option
                      key={getReadingId(reading, index)}
                      value={getReadingId(reading, index)}
                    >
                      {getReadingName(reading, index)}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Select metric

                <select
                  value={metricKey}
                  onChange={(event) =>
                    setMetricKey(event.target.value)
                  }
                >
                  {metrics.map((metric) => (
                    <option
                      value={metric.key}
                      key={metric.key}
                    >
                      {metric.label} ({metric.unit})
                    </option>
                  ))}
                </select>
              </label>

              {readings.length === 0 && (
                <p className="cura-config-hint">
                  No sensor readings are currently available.
                </p>
              )}
            </>
          )}

          {/* DEVICE CONTROLLER SETTINGS */}

          {widget.type === "device-controller" && (
            <>
              <div className="cura-config-divider" />

              <div className="cura-config-section-title">
                DEVICE CONTROLLER
              </div>

              <label>
                Select device

                <select
                  value={deviceId}
                  onChange={(event) =>
                    setDeviceId(event.target.value)
                  }
                  required
                >
                  <option value="" disabled>
                    Choose a device
                  </option>

                  {devices.map((device) => (
                    <option
                      value={device.id}
                      key={device.id}
                    >
                      {device.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Output

                <select
                  value={outputId}
                  onChange={(event) =>
                    setOutputId(event.target.value)
                  }
                  disabled
                >
                  <option value="relay_1">Relay 1</option>
                </select>
              </label>

              <label>
                Default auto-off duration (seconds)

                <input
                  type="number"
                  min="0"
                  max="3600"
                  step="60"
                  value={autoOffSeconds}
                  onChange={(event) =>
                    setAutoOffSeconds(
                      Number(event.target.value)
                    )
                  }
                />
              </label>

              <p className="cura-config-hint">
                Set 0 for no automatic turn-off. You can also
                change the duration directly from the widget.
              </p>
            </>
          )}

          {/* UNIVERSAL SLIDER SETTINGS */}

          {widget.type === "universal-slider" && (
            <>
              <div className="cura-config-divider" />

              <div className="cura-config-section-title">
                SLIDER CONFIGURATION
              </div>

              <label>
                Select device

                <select
                  value={deviceId}
                  onChange={(event) =>
                    setDeviceId(event.target.value)
                  }
                  required
                >
                  <option value="" disabled>
                    Choose a device
                  </option>

                  {devices.map((device) => (
                    <option
                      value={device.id}
                      key={device.id}
                    >
                      {device.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Slider purpose

                <select
                  value={controlType}
                  onChange={(event) =>
                    handleControlTypeChange(event.target.value)
                  }
                >
                  <option value="pwm">
                    Output intensity (PWM)
                  </option>

                  <option value="sampling_interval">
                    Sensor sampling interval
                  </option>

                  <option value="auto_off">
                    Automatic turn-off timer
                  </option>
                </select>
              </label>

              {controlType !== "sampling_interval" && (
                <label>
                  Output

                  <select
                    value={outputId}
                    onChange={(event) =>
                      setOutputId(event.target.value)
                    }
                    disabled
                  >
                    {controlType === "pwm" ? (
                      <option value="pwm_1">
                        PWM Output 1
                      </option>
                    ) : (
                      <option value="relay_1">
                        Relay 1
                      </option>
                    )}
                  </select>
                </label>
              )}

              <div className="cura-config-control-grid">
                <label>
                  Minimum

                  <input
                    type="number"
                    value={minValue}
                    onChange={(event) =>
                      setMinValue(Number(event.target.value))
                    }
                    required
                  />
                </label>

                <label>
                  Maximum

                  <input
                    type="number"
                    value={maxValue}
                    onChange={(event) =>
                      setMaxValue(Number(event.target.value))
                    }
                    required
                  />
                </label>

                <label>
                  Step

                  <input
                    type="number"
                    min="0.1"
                    value={step}
                    onChange={(event) =>
                      setStep(Number(event.target.value))
                    }
                    required
                  />
                </label>
              </div>

              <p className="cura-config-hint">
                {controlType === "pwm"
                  ? "The slider controls output intensity from 0 to 100%."
                  : controlType === "sampling_interval"
                    ? "The slider changes how frequently the device publishes sensor readings."
                    : "The slider changes the automatic turn-off duration for Relay 1. Set 0 to disable the timer."}
              </p>

              {invalidSliderRange && (
                <p className="cura-config-error">
                  Maximum must be greater than minimum, and step must be positive.
                </p>
              )}
            </>
          )}

          {/* AUTOMATION WIDGET SETTINGS */}

          {widget.type === "automation-rules" && (
            <>
              <div className="cura-config-divider" />

              <div className="cura-config-section-title">
                AUTOMATION FILTER
              </div>

              <label>
                Device filter

                <select
                  value={deviceId}
                  onChange={(event) =>
                    setDeviceId(event.target.value)
                  }
                >
                  <option value="">
                    Show rules from all devices
                  </option>

                  {devices.map((device) => (
                    <option
                      value={device.id}
                      key={device.id}
                    >
                      {device.name}
                    </option>
                  ))}
                </select>
              </label>

              <p className="cura-config-hint">
                The Automation Rules widget can manage threshold
                rules for the selected device or all devices.
              </p>
            </>
          )}
        </div>

        <footer className="cura-config-footer">
          <button
            type="button"
            className="cura-config-cancel"
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="cura-config-save"
            disabled={
              !title.trim() ||
              (widget.type === "sensor-metric" && !readingId) ||
              (requiresDevice && !deviceId) ||
              invalidSliderRange
            }
          >
            Save Settings
          </button>
        </footer>
      </form>
    </div>
  );
}