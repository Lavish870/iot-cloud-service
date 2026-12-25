"use client";

import {
  DeviceControllerWidget,
  PwmIntensitySliderWidget,
  SamplingIntervalSliderWidget,
  AutoOffTimerSliderWidget,
  UniversalSliderWidget,
  AutomationRulesWidget,
} from "./DeviceControlWidgets";

/* =========================================================
   READING HELPERS
========================================================= */

function getDeviceId(reading, index = 0) {
  if (!reading) return `Device ${index + 1}`;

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

function getDeviceName(reading, index = 0) {
  if (!reading) return `Device ${index + 1}`;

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

function isConnected(reading) {
  return reading?.is_connected !== false;
}

function getMetricValue(reading, key) {
  if (!reading) return null;

  const aliases = {
    temperature_c: [
      "temperature_c",
      "temperature",
      "temp_c",
      "temp",
    ],
    humidity_percent: [
      "humidity_percent",
      "humidity",
      "relative_humidity",
    ],
    pressure_hpa: [
      "pressure_hpa",
      "pressure",
    ],
    voltage_v: [
      "voltage_v",
      "voltage",
      "battery_voltage",
    ],
    air_quality_ppm: [
      "air_quality_ppm",
      "air_quality",
      "co2_ppm",
      "ppm",
    ],
    light_lux: [
      "light_lux",
      "light",
      "illuminance",
    ],
    soil_moisture_percent: [
      "soil_moisture_percent",
      "soil_moisture",
    ],
    health_score: [
      "health_score",
      "device_health",
    ],
    battery_percent: [
      "battery_percent",
      "battery_level",
    ],
    signal_strength_dbm: [
      "signal_strength_dbm",
      "rssi",
    ],
  };

  const keys = aliases[key] || [key];

  for (const candidate of keys) {
    const value = reading[candidate];

    if (
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      return value;
    }
  }

  return null;
}

function formatValue(value, maximumFractionDigits = 1) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return "—";
  }

  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits,
  }).format(value);
}

function formatTimestamp(value) {
  if (!value) return "Timestamp unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Timestamp unavailable";
  }

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getLastSeenText(reading) {
  if (
    typeof reading?.last_seen_seconds === "number"
  ) {
    const seconds = reading.last_seen_seconds;

    if (seconds < 60) {
      return `${seconds}s ago`;
    }

    return `${Math.floor(seconds / 60)}m ago`;
  }

  return formatTimestamp(reading?.received_at);
}

/* =========================================================
   CONNECTION MESSAGE
========================================================= */

function SensorConnectionMessage({
  title = "Sensor not connected",
  message = "Connect a compatible sensor to view live data here.",
  lastSeen,
}) {
  return (
    <div className="cura-widget-empty cura-sensor-empty">
      <span className="cura-sensor-empty-icon">
        <svg
          viewBox="0 0 24 24"
          width="25"
          height="25"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="M8 10h8M8 14h5" />
          <path d="m16 16 4 4m0-4-4 4" />
        </svg>
      </span>

      <strong>{title}</strong>
      <p>{message}</p>

      {lastSeen && (
        <small className="cura-sensor-last-seen">
          Last received: {lastSeen}
        </small>
      )}
    </div>
  );
}

/* =========================================================
   WIDGET GLYPHS
========================================================= */

function WidgetGlyph({ type }) {
  const glyphs = {
    "live-telemetry": "⌁",
    "sensor-deviation": "⌁",
    "device-health": "◉",
    "device-connectivity": "⌘",
    "sensor-activity": "▦",
    "sensor-performance": "⌁",
    "sensor-metric": "◈",
    "metric-card": "123",
    "circular-gauge": "◉",
    "line-chart": "⌁",
    "bar-chart": "▥",
    "area-chart": "◢",
    heatmap: "▦",
    "device-status": "⌘",
    "telemetry-table": "▤",
    "activity-timeline": "◷",
    alerts: "⚠",
    "device-controller": "⏻",
    "universal-slider": "≋",
    "pwm-slider": "≋",
    "sampling-interval-slider": "◷",
    "auto-off-slider": "◴",
    "automation-rules": "⚙",
  };

  return (
    <span aria-hidden="true">
      {glyphs[type] || "◈"}
    </span>
  );
}

function ConnectionBadge({ connected }) {
  return (
    <span
      className={`cura-widget-connection-badge ${
        connected ? "is-online" : "is-offline"
      }`}
    >
      <i />
      {connected ? "CONNECTED" : "OFFLINE"}
    </span>
  );
}

/* =========================================================
   LIVE TELEMETRY
========================================================= */

function LiveTelemetryBody({ readings }) {
  const connectedReadings = readings.filter(isConnected);

  const metrics = [
    {
      key: "temperature_c",
      label: "Temperature",
      unit: "°C",
    },
    {
      key: "humidity_percent",
      label: "Humidity",
      unit: "%",
    },
    {
      key: "pressure_hpa",
      label: "Pressure",
      unit: "hPa",
    },
    {
      key: "voltage_v",
      label: "Voltage",
      unit: "V",
    },
    {
      key: "air_quality_ppm",
      label: "Air Quality",
      unit: "ppm",
    },
    {
      key: "light_lux",
      label: "Light",
      unit: "lux",
    },
  ];

  if (connectedReadings.length === 0) {
    const hasOffline = readings.length > 0;

    return (
      <SensorConnectionMessage
        title={
          hasOffline
            ? "All sensors are offline"
            : "No sensors connected"
        }
        message="Connect a sensor and start sending MQTT telemetry to see live readings."
      />
    );
  }

  return (
    <div className="cura-telemetry-list">
      {connectedReadings.map((reading, index) => {
        const availableMetrics = metrics.filter(
          (metric) =>
            getMetricValue(reading, metric.key) !== null
        );

        return (
          <div
            className="cura-telemetry-device"
            key={getDeviceId(reading, index)}
          >
            <div className="cura-telemetry-device-heading">
              <span className="cura-live-dot" />

              <strong>
                {getDeviceName(reading, index)}
              </strong>

              <ConnectionBadge connected />
            </div>

            {availableMetrics.length > 0 ? (
              <div className="cura-telemetry-metrics">
                {availableMetrics.map((metric) => (
                  <div key={metric.key}>
                    <span>{metric.label}</span>

                    <strong>
                      {formatValue(
                        getMetricValue(reading, metric.key)
                      )}
                      {metric.unit}
                    </strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="cura-widget-empty-text">
                This sensor is connected but has not supplied
                a supported numeric measurement.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* =========================================================
   SENSOR-SPECIFIC METRIC
========================================================= */

function SensorMetricBody({ widget, readings }) {
  const targetReadingId = String(
    widget.readingId ||
    widget.deviceId ||
    ""
  );

  const reading = readings.find(
    (item, index) =>
      getDeviceId(item, index) === targetReadingId
  );

  if (!reading) {
    return (
      <SensorConnectionMessage
        title="Sensor not connected"
        message={`Connect ${widget.deviceLabel || "the selected sensor"} and send telemetry to view ${widget.title.toLowerCase()}.`}
      />
    );
  }

  if (!isConnected(reading)) {
    return (
      <SensorConnectionMessage
        title="Sensor disconnected"
        message="No recent telemetry has been received. Check the device power, Wi-Fi and MQTT connection."
        lastSeen={getLastSeenText(reading)}
      />
    );
  }

  const value = getMetricValue(
    reading,
    widget.metricKey
  );

  if (value === null) {
    return (
      <SensorConnectionMessage
        title="Reading unavailable"
        message={`${getDeviceName(reading)} is connected, but it is not currently reporting ${widget.title.toLowerCase()}.`}
      />
    );
  }

  return (
    <div className="cura-sensor-metric-body">
      <ConnectionBadge connected />

      <strong className="cura-widget-large-value">
        {formatValue(value)}
        <small>{widget.unit}</small>
      </strong>

      <div className="cura-widget-live-caption">
        <i />
        Live sensor reading
      </div>

      <div className="cura-widget-device-reference">
        {getDeviceName(reading)}
      </div>

      <small className="cura-sensor-reading-time">
        Updated {getLastSeenText(reading)}
      </small>
    </div>
  );
}

/* =========================================================
   SENSOR DEVIATION
========================================================= */

function SensorDeviationBody({ readings }) {
  const connectedReadings = readings.filter(isConnected);

  if (connectedReadings.length === 0) {
    return (
      <SensorConnectionMessage
        title="Sensor not connected"
        message="Connect a compatible sensor to calculate deviation."
      />
    );
  }

  const reading = connectedReadings.find(
    (item) =>
      typeof item.deviation_percent === "number"
  );

  if (!reading) {
    return (
      <SensorConnectionMessage
        title="Threshold not configured"
        message="A live sensor is connected, but deviation data is not available. Configure a threshold and deviation calculation first."
      />
    );
  }

  return (
    <div className="cura-deviation-body">
      <ConnectionBadge connected />

      <strong className="cura-widget-large-value">
        {formatValue(reading.deviation_percent)}%
      </strong>

      <p className="cura-widget-description">
        Current sensor threshold deviation.
      </p>

      <span className="cura-widget-device-reference">
        {getDeviceName(reading)}
      </span>
    </div>
  );
}

/* =========================================================
   DEVICE HEALTH
========================================================= */

function DeviceHealthBody({ readings }) {
  const connectedReadings = readings.filter(isConnected);

  if (connectedReadings.length === 0) {
    return (
      <SensorConnectionMessage
        title="No connected devices"
        message="Connect a device to start monitoring its health."
      />
    );
  }

  const healthReading = connectedReadings.find(
    (reading) =>
      typeof reading.health_score === "number"
  );

  if (!healthReading) {
    return (
      <SensorConnectionMessage
        title="Health data unavailable"
        message="Connected sensors are reporting, but none is providing a health_score value."
      />
    );
  }

  const score = Math.min(
    100,
    Math.max(0, healthReading.health_score)
  );

  return (
    <div className="cura-health-body">
      <div
        className="cura-health-gauge"
        style={{
          "--cura-health-score": `${score}%`,
        }}
      >
        <div className="cura-health-gauge-inner">
          <strong>{formatValue(score, 0)}</strong>
          <span>/100</span>
        </div>
      </div>

      <div className="cura-health-details">
        {[
          ["Connectivity", healthReading.connectivity_percent],
          ["Battery", healthReading.battery_percent],
          ["Signal", healthReading.signal_strength_dbm],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>

            <small>
              {typeof value === "number"
                ? `${formatValue(value)}${
                    label === "Signal" ? " dBm" : "%"
                  }`
                : "—"}
            </small>
          </div>
        ))}
      </div>

      <div className="cura-widget-device-reference">
        {getDeviceName(healthReading)}
      </div>
    </div>
  );
}

/* =========================================================
   DEVICE CONNECTIVITY
========================================================= */

function DeviceConnectivityBody({ readings }) {
  if (readings.length === 0) {
    return (
      <SensorConnectionMessage
        title="No devices connected"
        message="Connect an IoT device and send telemetry to see your device status."
      />
    );
  }

  const onlineCount = readings.filter(isConnected).length;
  const offlineCount = readings.length - onlineCount;

  return (
    <div className="cura-connectivity-body">
      <div className="cura-connectivity-total">
        <strong>{readings.length}</strong>

        <div>
          <span>Known sensor identities</span>
          <small>Latest MQTT telemetry</small>
        </div>
      </div>

      <div className="cura-connectivity-status">
        <div>
          <span>
            <i className="green" />
            Connected
          </span>

          <strong>{onlineCount}</strong>
        </div>

        <div>
          <span>
            <i className="grey" />
            Offline
          </span>

          <strong>{offlineCount}</strong>
        </div>
      </div>

      <p className="cura-widget-footnote">
        A sensor is marked offline when no MQTT telemetry
        arrives for 30 seconds.
      </p>
    </div>
  );
}

/* =========================================================
   SENSOR ACTIVITY
========================================================= */

function SensorActivityBody({ readings }) {
  if (readings.length === 0) {
    return (
      <SensorConnectionMessage
        title="No sensor activity"
        message="Connect a sensor to start receiving telemetry events."
      />
    );
  }

  const sortedReadings = [...readings].sort(
    (a, b) =>
      new Date(b.received_at || 0).getTime() -
      new Date(a.received_at || 0).getTime()
  );

  return (
    <div className="cura-activity-list">
      {sortedReadings.slice(0, 8).map((reading, index) => (
        <div
          className="cura-activity-line"
          key={getDeviceId(reading, index)}
        >
          <i
            className={
              isConnected(reading)
                ? "is-online"
                : "is-offline"
            }
          />

          <div>
            <strong>
              {getDeviceName(reading, index)}
            </strong>

            <span>
              {isConnected(reading)
                ? "Telemetry received"
                : "Sensor offline"}
            </span>
          </div>

          <small>
            {getLastSeenText(reading)}
          </small>
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   SENSOR PERFORMANCE
========================================================= */

function SensorPerformanceBody({ readings }) {
  const connectedReadings = readings.filter(isConnected);

  if (connectedReadings.length === 0) {
    return (
      <SensorConnectionMessage
        title="Sensor not connected"
        message="Connect a temperature or humidity sensor to view live performance readings."
      />
    );
  }

  const metricReadings = connectedReadings.filter(
    (reading) =>
      getMetricValue(reading, "temperature_c") !== null ||
      getMetricValue(reading, "humidity_percent") !== null
  );

  if (metricReadings.length === 0) {
    return (
      <SensorConnectionMessage
        title="Compatible readings unavailable"
        message="Connected devices are not reporting temperature or humidity values."
      />
    );
  }

  return (
    <div className="cura-performance-list">
      {metricReadings.slice(0, 8).map((reading, index) => {
        const temperature = getMetricValue(
          reading,
          "temperature_c"
        );

        const humidity = getMetricValue(
          reading,
          "humidity_percent"
        );

        return (
          <div
            className="cura-performance-row"
            key={getDeviceId(reading, index)}
          >
            <div>
              <strong>
                {getDeviceName(reading, index)}
              </strong>

              <span>
                {temperature !== null
                  ? `${formatValue(temperature)}°C`
                  : "Temperature unavailable"}
              </span>
            </div>

            <div className="cura-performance-bar">
              <i
                style={{
                  width: `${
                    humidity === null
                      ? 0
                      : Math.min(100, Math.max(0, humidity))
                  }%`,
                }}
              />
            </div>

            <small>
              {humidity !== null
                ? `${formatValue(humidity)}%`
                : "—"}
            </small>
          </div>
        );
      })}

      <p className="cura-widget-footnote">
        Latest live values only. Historical trends are not
        available because the backend currently stores only
        each sensor's latest reading.
      </p>
    </div>
  );
}

/* =========================================================
   GENERIC METRIC CARD
========================================================= */

function GenericMetricBody({ readings }) {
  if (readings.filter(isConnected).length === 0) {
    return (
      <SensorConnectionMessage
        title="No sensors connected"
        message="Connect a sensor first, then select its metric from the Sensors category."
      />
    );
  }

  return (
    <SensorConnectionMessage
      title="No metric selected"
      message="Choose a specific sensor metric from the Sensors category to display its reading here."
    />
  );
}

/* =========================================================
   CIRCULAR GAUGE
========================================================= */

function CircularGaugeBody({ readings }) {
  const connectedReadings = readings.filter(isConnected);

  if (connectedReadings.length === 0) {
    return (
      <SensorConnectionMessage
        title="Sensor not connected"
        message="Connect a compatible device to display a live gauge."
      />
    );
  }

  const reading = connectedReadings.find(
    (item) => typeof item.health_score === "number"
  );

  if (!reading) {
    return (
      <SensorConnectionMessage
        title="Gauge data unavailable"
        message="A connected device must provide a numeric health_score to power this gauge."
      />
    );
  }

  const value = Math.min(
    100,
    Math.max(0, reading.health_score)
  );

  return (
    <div className="cura-gauge-unavailable">
      <div
        className="cura-health-gauge"
        style={{
          "--cura-health-score": `${value}%`,
        }}
      >
        <div className="cura-health-gauge-inner">
          <strong>{formatValue(value, 0)}</strong>
          <span>/100</span>
        </div>
      </div>

      <span className="cura-widget-device-reference">
        {getDeviceName(reading)}
      </span>
    </div>
  );
}

/* =========================================================
   CHART WIDGETS
========================================================= */

function ChartPreviewBody({ readings }) {
  const connectedReadings = readings.filter(isConnected);

  if (connectedReadings.length === 0) {
    return (
      <SensorConnectionMessage
        title="Sensor not connected"
        message="Connect a compatible sensor to start collecting data for this chart."
      />
    );
  }

  return (
    <div className="cura-widget-empty">
      <span>⌁</span>

      <strong>Historical data unavailable</strong>

      <p>
        Live sensors are connected, but CURA currently stores
        only the latest readings. Historical charts require
        time-series storage.
      </p>

      <small className="cura-widget-source-count">
        {connectedReadings.length} connected sensor(s)
      </small>
    </div>
  );
}

/* =========================================================
   DEVICE STATUS
========================================================= */

function DeviceStatusBody({ readings }) {
  if (readings.length === 0) {
    return (
      <SensorConnectionMessage
        title="No devices connected"
        message="Connect an IoT device and start sending telemetry to see its connection status."
      />
    );
  }

  return (
    <div className="cura-device-status-list">
      {readings.map((reading, index) => (
        <div
          key={getDeviceId(reading, index)}
          className="cura-device-status-row"
        >
          <span
            className={
              isConnected(reading)
                ? "cura-live-dot"
                : "cura-offline-dot"
            }
          />

          <strong>
            {getDeviceName(reading, index)}
          </strong>

          <ConnectionBadge
            connected={isConnected(reading)}
          />
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   TELEMETRY TABLE
========================================================= */

function TelemetryTableBody({ readings }) {
  if (readings.length === 0) {
    return (
      <SensorConnectionMessage
        title="No telemetry received"
        message="Connect a sensor to populate this table with live readings."
      />
    );
  }

  return (
    <div className="cura-telemetry-table-wrap">
      <table className="cura-telemetry-table">
        <thead>
          <tr>
            <th>Sensor</th>
            <th>Temperature</th>
            <th>Humidity</th>
            <th>Pressure</th>
            <th>Voltage</th>
            <th>Status</th>
          </tr>
        </thead>

        <tbody>
          {readings.map((reading, index) => {
            const online = isConnected(reading);

            const temperature = getMetricValue(
              reading,
              "temperature_c"
            );

            const humidity = getMetricValue(
              reading,
              "humidity_percent"
            );

            const pressure = getMetricValue(
              reading,
              "pressure_hpa"
            );

            const voltage = getMetricValue(
              reading,
              "voltage_v"
            );

            return (
              <tr key={getDeviceId(reading, index)}>
                <td>
                  {getDeviceName(reading, index)}
                </td>

                <td>
                  {online && temperature !== null
                    ? `${formatValue(temperature)}°C`
                    : "—"}
                </td>

                <td>
                  {online && humidity !== null
                    ? `${formatValue(humidity)}%`
                    : "—"}
                </td>

                <td>
                  {online && pressure !== null
                    ? `${formatValue(pressure)} hPa`
                    : "—"}
                </td>

                <td>
                  {online && voltage !== null
                    ? `${formatValue(voltage)} V`
                    : "—"}
                </td>

                <td>
                  <ConnectionBadge connected={online} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* =========================================================
   ACTIVITY TIMELINE
========================================================= */

function ActivityTimelineBody({ readings }) {
  if (readings.length === 0) {
    return (
      <SensorConnectionMessage
        title="No sensor activity"
        message="Device telemetry events will appear here after a sensor connects."
      />
    );
  }

  const sorted = [...readings].sort(
    (a, b) =>
      new Date(b.received_at || 0).getTime() -
      new Date(a.received_at || 0).getTime()
  );

  return (
    <div className="cura-activity-list">
      {sorted.slice(0, 8).map((reading, index) => (
        <div
          className="cura-activity-line"
          key={getDeviceId(reading, index)}
        >
          <i
            className={
              isConnected(reading)
                ? "is-online"
                : "is-offline"
            }
          />

          <div>
            <strong>
              {getDeviceName(reading, index)}
            </strong>

            <span>
              {isConnected(reading)
                ? "Latest telemetry received"
                : "Sensor offline"}
            </span>
          </div>

          <small>
            {formatTimestamp(reading.received_at)}
          </small>
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   ALERTS
========================================================= */

function AlertsBody() {
  return (
    <div className="cura-widget-empty">
      <span>⚠</span>

      <strong>Alert feed not connected</strong>

      <p>
        Connect the CURA alerts service to display live
        incidents here.
      </p>
    </div>
  );
}

/* =========================================================
   WIDGET CONTENT ROUTER
========================================================= */

function WidgetContent({ widget, readings }) {
  switch (widget.type) {
    case "live-telemetry":
      return <LiveTelemetryBody readings={readings} />;

    case "sensor-metric":
      return (
        <SensorMetricBody
          widget={widget}
          readings={readings}
        />
      );

    case "sensor-deviation":
      return <SensorDeviationBody readings={readings} />;

    case "device-health":
      return <DeviceHealthBody readings={readings} />;

    case "device-connectivity":
      return <DeviceConnectivityBody readings={readings} />;

    case "sensor-activity":
      return <SensorActivityBody readings={readings} />;

    case "sensor-performance":
      return <SensorPerformanceBody readings={readings} />;

    case "metric-card":
      return <GenericMetricBody readings={readings} />;

    case "circular-gauge":
      return <CircularGaugeBody readings={readings} />;

    case "line-chart":
    case "bar-chart":
    case "area-chart":
    case "heatmap":
      return (
        <ChartPreviewBody readings={readings} />
      );

    case "device-status":
      return <DeviceStatusBody readings={readings} />;

    case "telemetry-table":
      return <TelemetryTableBody readings={readings} />;

    case "activity-timeline":
      return <ActivityTimelineBody readings={readings} />;

    case "alerts":
      return <AlertsBody />;

    case "device-controller":
      return (
        <DeviceControllerWidget
          widget={widget}
          readings={readings}
        />
      );

    case "pwm-slider":
      return (
        <PwmIntensitySliderWidget
          widget={widget}
          readings={readings}
        />
      );

    case "sampling-interval-slider":
      return (
        <SamplingIntervalSliderWidget
          widget={widget}
          readings={readings}
        />
      );

    case "auto-off-slider":
      return (
        <AutoOffTimerSliderWidget
          widget={widget}
          readings={readings}
        />
      );

    // Keep previously saved universal-slider widgets working.
    case "universal-slider":
      return (
        <UniversalSliderWidget
          widget={widget}
          readings={readings}
        />
      );

    case "automation-rules":
      return (
        <AutomationRulesWidget
          widget={widget}
          readings={readings}
        />
      );

    default:
      return (
        <div className="cura-widget-empty">
          <strong>Unsupported widget</strong>
          <p>This widget type is not registered.</p>
        </div>
      );
  }
}

/* =========================================================
   DASHBOARD WIDGET COMPONENT
========================================================= */

function DashboardWidget({
  widget,
  readings = [],
  index,
  isDragging = false,
  isDropBefore = false,
  isDropAfter = false,
  onStartDrag,
  onRemove,
  onSettings,
}) {
  // Invalid or empty widget entries must not crash the dashboard.
  if (
    !widget ||
    typeof widget !== "object" ||
    Array.isArray(widget) ||
    typeof widget.type !== "string"
  ) {
    console.warn(
      "[CURA] Skipping invalid dashboard widget:",
      widget
    );

    return null;
  }

  const subtitle =
    widget.deviceLabel ||
    widget.description ||
    "CURA Cloud widget";

  return (
    <article
      className={[
        "cura-dashboard-widget",
        `is-${widget.size || "small"}`,
        isDragging ? "is-being-dragged" : "",
        isDropBefore ? "is-drop-before" : "",
        isDropAfter ? "is-drop-after" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-cura-widget-index={index}
    >
      <header className="cura-widget-header">
        <div className="cura-widget-heading">
          <span className="cura-widget-heading-icon">
            <WidgetGlyph type={widget.type} />
          </span>

          <div>
            <h3>{widget.title || "Untitled Widget"}</h3>
            <p>{subtitle}</p>
          </div>
        </div>

        <div className="cura-widget-actions">

          {/* SETTINGS */}

          <button
            type="button"
            className="cura-widget-settings"
            onClick={() => onSettings?.(widget)}
            aria-label={`Settings for ${widget.title || "widget"}`}
            title="Widget settings"
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="m19.4 15 .1.1a1.8 1.8 0 0 1-2.5 2.5l-.1-.1a1.8 1.8 0 0 0-3 .9v.2a1.8 1.8 0 0 1-3.6 0v-.2a1.8 1.8 0 0 0-3-.9l-.1.1a1.8 1.8 0 0 1-2.5-2.5l.1-.1a1.8 1.8 0 0 0-.9-3H3.7a1.8 1.8 0 0 1 0-3.6h.2a1.8 1.8 0 0 0 .9-3l-.1-.1a1.8 1.8 0 0 1 2.5-2.5l.1.1a1.8 1.8 0 0 0 3-.9v-.2a1.8 1.8 0 0 1 3.6 0v.2a1.8 1.8 0 0 0 3 .9l.1-.1a1.8 1.8 0 0 1 2.5 2.5l-.1.1a1.8 1.8 0 0 0 .9 3h.2a1.8 1.8 0 0 1 0 3.6h-.2a1.8 1.8 0 0 0-.9 3Z" />
            </svg>
          </button>

          {/* DRAG HANDLE */}

          <button
            type="button"
            className="cura-widget-drag-handle"
            onPointerDown={(event) =>
              onStartDrag?.(event, widget)
            }
            aria-label={`Drag ${widget.title || "widget"}`}
            title="Drag to rearrange"
          >
            <span>⠿</span>
          </button>

          {/* REMOVE */}

          <button
            type="button"
            className="cura-widget-remove"
            onClick={() => onRemove?.(widget.id)}
            aria-label={`Remove ${widget.title || "widget"}`}
            title="Remove widget"
          >
            ×
          </button>
        </div>
      </header>

      <div className="cura-widget-content">
        <WidgetContent
          widget={widget}
          readings={Array.isArray(readings) ? readings : []}
        />
      </div>
    </article>
  );
}

/* =========================================================
   EXPORTS
========================================================= */

export { DashboardWidget };

export default DashboardWidget;