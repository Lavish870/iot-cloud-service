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

export default function WidgetSettingsModal({
  widget,
  readings = [],
  onClose,
  onSave,
}) {
  const [title, setTitle] = useState(widget.title || "");
  const [size, setSize] = useState(widget.size || "small");
  const [readingId, setReadingId] = useState(
    widget.readingId || widget.deviceId || ""
  );
  const [metricKey, setMetricKey] = useState(
    widget.metricKey || "temperature_c"
  );

  useEffect(() => {
    setTitle(widget.title || "");
    setSize(widget.size || "small");
    setReadingId(widget.readingId || widget.deviceId || "");
    setMetricKey(widget.metricKey || "temperature_c");
  }, [widget]);

  if (!widget) return null;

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

    onSave(updatedWidget);
  }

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
            <p>Customize how this widget appears on your dashboard.</p>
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
              onChange={(event) => setTitle(event.target.value)}
              maxLength={60}
              required
            />
          </label>

          <label>
            Widget size

            <select
              value={size}
              onChange={(event) => setSize(event.target.value)}
            >
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="full">Full width</option>
            </select>
          </label>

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
              (widget.type === "sensor-metric" &&
                !readingId)
            }
          >
            Save Settings
          </button>
        </footer>
      </form>
    </div>
  );
}