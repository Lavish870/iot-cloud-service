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

const chartTypes = [
  "line-chart",
  "bar-chart",
  "area-chart",
  "heatmap",
];

const timeRanges = [
  { value: "1h", label: "Last 1 hour" },
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
];

const sliderTypes = [
  "pwm-slider",
  "sampling-interval-slider",
  "auto-off-slider",
  "universal-slider",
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
        name:
          reading.device_name ||
          reading.deviceName ||
          deviceId,
      });
    }
  });

  return Array.from(devices.values());
}

// Build a list of actual device/sensor combinations.
// Historical charts need both IDs to query the API.
function getChartSensors(readings = []) {
  const sensors = new Map();

  readings.forEach((reading) => {
    const deviceId =
      reading.device_id ||
      reading.deviceId;

    const sensorId =
      reading.sensor_id ||
      reading.sensorId ||
      reading.sensor_name ||
      reading.sensor;

    if (!deviceId || !sensorId) return;

    const key = `${deviceId}::${sensorId}`;

    if (!sensors.has(key)) {
      sensors.set(key, {
        deviceId: String(deviceId),
        sensorId: String(sensorId),

        deviceName:
          reading.device_name ||
          reading.deviceName ||
          deviceId,

        sensorName:
          reading.sensor_name ||
          reading.sensor ||
          sensorId,
      });
    }
  });

  return Array.from(sensors.values());
}

function getControlDetails(widget) {
  switch (widget.type) {
    case "device-controller":
      return {
        section: "DEVICE BUTTON",
        output: "Built-in LED (D0 / GPIO16)",
        description:
          "This widget sends ON and OFF commands to your NodeMCU built-in LED.",
      };

    case "pwm-slider":
      return {
        section: "PWM INTENSITY",
        output: "PWM Output 1",
        description:
          "Control the PWM output from 0% to 100% using the slider.",
      };

    case "sampling-interval-slider":
      return {
        section: "SAMPLING INTERVAL",
        output: "Sensor telemetry",
        description:
          "Adjust how frequently the device publishes sensor readings.",
      };

    case "auto-off-slider":
      return {
        section: "AUTO-OFF TIMER",
        output: "Relay 1",
        description:
          "Set a timer that automatically switches Relay 1 OFF.",
      };

    case "universal-slider":
      return {
        section: "LEGACY SLIDER",
        output:
          widget.controlType === "pwm"
            ? "PWM Output 1"
            : widget.controlType === "sampling_interval"
              ? "Sensor telemetry"
              : "Relay 1",
        description:
          "This is a previously saved slider. Its existing purpose is preserved.",
      };

    default:
      return null;
  }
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
    safeWidget.readingId ||
    safeWidget.deviceId ||
    ""
  );

  const [metricKey, setMetricKey] = useState(
    safeWidget.metricKey || "temperature_c"
  );

  const [deviceId, setDeviceId] = useState(
    safeWidget.deviceId || ""
  );

  // Historical chart configuration.
  const [chartDeviceId, setChartDeviceId] = useState(
    safeWidget.chartDeviceId ||
    safeWidget.deviceId ||
    ""
  );

  const [chartSensorId, setChartSensorId] = useState(
    safeWidget.sensorId || ""
  );

  const [chartMetricKey, setChartMetricKey] = useState(
    safeWidget.metricKey || "temperature_c"
  );

  const [chartRange, setChartRange] = useState(
    safeWidget.range || "24h"
  );

  const devices = getControlDevices(readings);
  const chartSensors = getChartSensors(readings);

  const availableChartSensors = chartSensors.filter(
    (sensor) => sensor.deviceId === chartDeviceId
  );

  const isChartWidget = chartTypes.includes(widget?.type);

  useEffect(() => {
    if (!widget) return;

    setTitle(widget.title || "");
    setSize(widget.size || "small");

    setReadingId(
      widget.readingId ||
      widget.deviceId ||
      ""
    );

    setMetricKey(
      widget.metricKey || "temperature_c"
    );

    setDeviceId(widget.deviceId || "");

    setChartDeviceId(
      widget.chartDeviceId ||
      widget.deviceId ||
      ""
    );

    setChartSensorId(widget.sensorId || "");

    setChartMetricKey(
      widget.metricKey || "temperature_c"
    );

    setChartRange(widget.range || "24h");
  }, [widget]);

  if (!widget) return null;

  const controlDetails = getControlDetails(widget);

  const requiresDevice =
    widget.type === "device-controller" ||
    sliderTypes.includes(widget.type);

  function handleSubmit(event) {
    event.preventDefault();

    const updatedWidget = {
      ...widget,
      title: title.trim(),
      size,
    };

    /* SENSOR METRIC */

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

    /* HISTORICAL CHART WIDGETS */

    if (chartTypes.includes(widget.type)) {
      const selectedDevice = devices.find(
        (device) => device.id === chartDeviceId
      );

      const selectedSensor = chartSensors.find(
        (sensor) =>
          sensor.deviceId === chartDeviceId &&
          sensor.sensorId === chartSensorId
      );

      const selectedMetric = metrics.find(
        (metric) => metric.key === chartMetricKey
      );

      updatedWidget.deviceId = chartDeviceId;
      updatedWidget.chartDeviceId = chartDeviceId;
      updatedWidget.sensorId = chartSensorId;
      updatedWidget.metricKey = chartMetricKey;
      updatedWidget.range = chartRange;
      updatedWidget.unit = selectedMetric?.unit || "";

      updatedWidget.deviceLabel =
        selectedDevice?.name || chartDeviceId;

      updatedWidget.sensorLabel =
        selectedSensor?.sensorName || chartSensorId;

      updatedWidget.description = [
        selectedDevice?.name || chartDeviceId,
        selectedSensor?.sensorName || chartSensorId,
        selectedMetric?.label || chartMetricKey,
        chartRange,
      ].join(" · ");
    }

    /* DEVICE BUTTON - BUILT-IN LED */

    if (widget.type === "device-controller") {
      const selectedDevice = devices.find(
        (device) => device.id === deviceId
      );

      updatedWidget.deviceId = deviceId;
      updatedWidget.outputId = "led_builtin";

      updatedWidget.deviceLabel =
        selectedDevice?.name || deviceId;

      updatedWidget.description =
        `${selectedDevice?.name || deviceId} · Built-in LED (D0)`;
    }

    /* NEW SEPARATE SLIDER WIDGETS */

    if (
      widget.type === "pwm-slider" ||
      widget.type === "sampling-interval-slider" ||
      widget.type === "auto-off-slider"
    ) {
      const selectedDevice = devices.find(
        (device) => device.id === deviceId
      );

      updatedWidget.deviceId = deviceId;

      updatedWidget.deviceLabel =
        selectedDevice?.name || deviceId;

      if (widget.type === "pwm-slider") {
        updatedWidget.outputId = "pwm_1";

        updatedWidget.description =
          `${selectedDevice?.name || deviceId} · PWM Output 1`;
      }

      if (widget.type === "sampling-interval-slider") {
        updatedWidget.description =
          `${selectedDevice?.name || deviceId} · Sensor frequency`;
      }

      if (widget.type === "auto-off-slider") {
        updatedWidget.outputId = "relay_1";

        updatedWidget.description =
          `${selectedDevice?.name || deviceId} · Relay timer`;
      }
    }

    /* LEGACY UNIVERSAL SLIDER */

    if (widget.type === "universal-slider") {
      const selectedDevice = devices.find(
        (device) => device.id === deviceId
      );

      updatedWidget.deviceId = deviceId;

      updatedWidget.deviceLabel =
        selectedDevice?.name || deviceId;

      updatedWidget.outputId =
        widget.controlType === "pwm"
          ? "pwm_1"
          : widget.controlType === "auto_off"
            ? "relay_1"
            : "";

      updatedWidget.description =
        `${selectedDevice?.name || deviceId} · Existing slider`;
    }

    /* AUTOMATION WIDGET */

    if (widget.type === "automation-rules") {
      updatedWidget.deviceId = deviceId;

      updatedWidget.deviceLabel = deviceId
        ? devices.find(
            (device) => device.id === deviceId
          )?.name || deviceId
        : "All devices";
    }

    onSave(updatedWidget);
  }

  const canSaveChart =
    !isChartWidget ||
    (
      Boolean(chartDeviceId) &&
      Boolean(chartSensorId) &&
      Boolean(chartMetricKey) &&
      Boolean(chartRange)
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
          {/* GENERAL SETTINGS */}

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

          {/* HISTORICAL CHART SETTINGS */}

          {isChartWidget && (
            <>
              <div className="cura-config-divider" />

              <div className="cura-config-section-title">
                HISTORICAL DATA CONFIGURATION
              </div>

              <label>
                Select device

                <select
                  value={chartDeviceId}
                  onChange={(event) => {
                    setChartDeviceId(event.target.value);
                    setChartSensorId("");
                  }}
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
                Select sensor

                <select
                  value={chartSensorId}
                  onChange={(event) =>
                    setChartSensorId(event.target.value)
                  }
                  disabled={!chartDeviceId || availableChartSensors.length === 0}
                  required
                >
                  <option value="" disabled>
                    Choose a sensor
                  </option>

                  {availableChartSensors.map((sensor) => (
                    <option
                      value={sensor.sensorId}
                      key={`${sensor.deviceId}-${sensor.sensorId}`}
                    >
                      {sensor.sensorName}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Select metric

                <select
                  value={chartMetricKey}
                  onChange={(event) =>
                    setChartMetricKey(event.target.value)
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

              <label>
                Time range

                <select
                  value={chartRange}
                  onChange={(event) =>
                    setChartRange(event.target.value)
                  }
                >
                  {timeRanges.map((range) => (
                    <option
                      value={range.value}
                      key={range.value}
                    >
                      {range.label}
                    </option>
                  ))}
                </select>
              </label>

              {devices.length === 0 && (
                <p className="cura-config-hint">
                  No devices are currently reporting telemetry.
                  Connect a device before configuring this chart.
                </p>
              )}

              {chartDeviceId && availableChartSensors.length === 0 && (
                <p className="cura-config-hint">
                  No sensor identity is available for this device.
                  Make sure its telemetry includes a sensor ID.
                </p>
              )}

              <div className="cura-config-control-preview">
                <span>CHART CONFIGURATION</span>

                <strong>
                  {widget.type.replace("-", " ").toUpperCase()}
                </strong>

                <p>
                  Historical readings will be loaded for the selected
                  device, sensor, metric and time range.
                </p>
              </div>
            </>
          )}

          {/* DEVICE BUTTON AND SLIDER SETTINGS */}

          {requiresDevice && (
            <>
              <div className="cura-config-divider" />

              <div className="cura-config-section-title">
                {controlDetails.section}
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

              <div className="cura-config-control-preview">
                <span>CONTROL TARGET</span>

                <strong>
                  {controlDetails.output}
                </strong>

                <p>
                  {controlDetails.description}
                </p>
              </div>

              {devices.length === 0 && (
                <p className="cura-config-hint">
                  No devices are currently reporting telemetry.
                  Connect a device before configuring this control.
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
              !canSaveChart
            }
          >
            Save Settings
          </button>
        </footer>
      </form>
    </div>
  );
}