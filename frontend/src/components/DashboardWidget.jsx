"use client";

function getDeviceId(reading, index) {
  return String(
    reading.device_id ||
    reading.deviceId ||
    reading.sensor_id ||
    reading.sensorId ||
    reading.device ||
    reading.sensor ||
    `Device ${index + 1}`
  );
}

function getDeviceName(reading, index) {
  return (
    reading.device_name ||
    reading.deviceName ||
    reading.sensor_name ||
    reading.sensorName ||
    reading.sensor ||
    reading.device_id ||
    `Device ${index + 1}`
  );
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
      "pressure_hpa",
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
    health_score: [
      "health_score",
      "device_health",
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
  if (typeof value !== "number" || !Number.isFinite(value)) {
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
  });
}

function getReadingStatus(reading) {
  if (!reading) return "Waiting";

  const timestamp = reading.received_at
    ? new Date(reading.received_at).getTime()
    : null;

  if (!timestamp || Number.isNaN(timestamp)) {
    return "Receiving";
  }

  const age = Date.now() - timestamp;

  return age <= 60000 ? "Receiving" : "Last reading";
}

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
  };

  return <span aria-hidden="true">{glyphs[type] || "◈"}</span>;
}

function PreviewTag() {
  return (
    <span className="cura-widget-preview-tag">
      PREVIEW
    </span>
  );
}

/* =========================================================
   LIVE TELEMETRY
========================================================= */

function LiveTelemetryBody({ readings }) {
  const metrics = [
    {
      key: "temperature_c",
      label: "Temperature",
      unit: "°C",
      symbol: "♨",
    },
    {
      key: "humidity_percent",
      label: "Humidity",
      unit: "%",
      symbol: "◌",
    },
    {
      key: "pressure_hpa",
      label: "Pressure",
      unit: "hPa",
      symbol: "◉",
    },
    {
      key: "voltage_v",
      label: "Voltage",
      unit: "V",
      symbol: "ϟ",
    },
  ];

  if (readings.length > 0) {
    return (
      <div className="cura-telemetry-list">
        {readings.slice(0, 4).map((reading, index) => {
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

                <small>
                  {getReadingStatus(reading)}
                </small>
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
                  No supported numeric sensor fields found.
                </p>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  const previewMetrics = [
    {
      label: "Temperature",
      value: "28.4°C",
      trend: "+1.2°C",
      symbol: "♨",
    },
    {
      label: "Humidity",
      value: "64%",
      trend: "+3%",
      symbol: "◌",
    },
    {
      label: "Pressure",
      value: "1012 hPa",
      trend: "— 2 hPa",
      symbol: "◉",
    },
    {
      label: "Voltage",
      value: "3.7 V",
      trend: "+0.1 V",
      symbol: "ϟ",
    },
  ];

  return (
    <div className="cura-telemetry-list">
      {previewMetrics.map((metric) => (
        <div
          className="cura-telemetry-preview-row"
          key={metric.label}
        >
          <span className="cura-telemetry-symbol">
            {metric.symbol}
          </span>

          <div>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
          </div>

          <small>{metric.trend}</small>
        </div>
      ))}

      <PreviewTag />
    </div>
  );
}

/* =========================================================
   SENSOR METRIC
========================================================= */

function SensorMetricBody({ widget, readings }) {
  const reading = readings.find(
    (item, index) =>
      getDeviceId(item, index) === String(widget.deviceId)
  );

  const value = getMetricValue(
    reading,
    widget.metricKey
  );

  return (
    <div className="cura-sensor-metric-body">
      {value === null ? (
        <>
          <strong className="cura-widget-large-value">
            —
          </strong>

          <p className="cura-widget-empty-text">
            Waiting for a reading from {widget.deviceLabel}.
          </p>
        </>
      ) : (
        <>
          <strong className="cura-widget-large-value">
            {formatValue(value)}
            <small>{widget.unit}</small>
          </strong>

          <div className="cura-widget-live-caption">
            <i />
            Latest sensor reading
          </div>
        </>
      )}

      <div className="cura-widget-device-reference">
        {widget.deviceLabel || widget.deviceId}
      </div>
    </div>
  );
}

/* =========================================================
   SENSOR DEVIATION
========================================================= */

function SensorDeviationBody({ readings }) {
  const reading = readings.find(
    (item) => typeof item.deviation_percent === "number"
  );

  if (!reading) {
    return (
      <div className="cura-deviation-body">
        <strong className="cura-widget-large-value">
          —
        </strong>

        <p className="cura-widget-empty-text">
          Configure a sensor threshold to calculate deviation.
        </p>

        {readings.length === 0 && <PreviewTag />}
      </div>
    );
  }

  return (
    <div className="cura-deviation-body">
      <strong className="cura-widget-large-value">
        {formatValue(reading.deviation_percent)}%
      </strong>

      <p className="cura-widget-description">
        Current deviation reported by the sensor.
      </p>
    </div>
  );
}

/* =========================================================
   DEVICE HEALTH
========================================================= */

function DeviceHealthBody({ readings }) {
  const healthReading = readings.find(
    (reading) =>
      typeof reading.health_score === "number"
  );

  if (!healthReading && readings.length > 0) {
    return (
      <div className="cura-health-body">
        <div className="cura-health-number">
          {readings.length}
          <span> reporting sensors</span>
        </div>

        <p className="cura-widget-empty-text">
          The current telemetry API does not provide a device
          health score yet.
        </p>
      </div>
    );
  }

  const score = healthReading
    ? healthReading.health_score
    : 92;

  return (
    <div className="cura-health-body">
      <div
        className="cura-health-gauge"
        style={{ "--cura-health-score": `${score}%` }}
      >
        <div className="cura-health-gauge-inner">
          <strong>{formatValue(score, 0)}</strong>
          <span>/100</span>
        </div>
      </div>

      <div className="cura-health-details">
        {[
          ["Connectivity", "96%"],
          ["Battery", "88%"],
          ["Signal", "91%"],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <small>{value}</small>
          </div>
        ))}
      </div>

      {!healthReading && <PreviewTag />}
    </div>
  );
}

/* =========================================================
   DEVICE CONNECTIVITY
========================================================= */

function DeviceConnectivityBody({ readings }) {
  const preview = readings.length === 0;

  const count = preview ? 48 : readings.length;

  return (
    <div className="cura-connectivity-body">
      <div className="cura-connectivity-total">
        <strong>{count}</strong>

        <div>
          <span>
            {preview ? "Total Devices" : "Reporting Sensors"}
          </span>

          <small>
            {preview ? "Preview fleet" : "Latest telemetry available"}
          </small>
        </div>
      </div>

      <div className="cura-connectivity-status">
        <div>
          <span>
            <i className="green" />
            Receiving telemetry
          </span>
          <strong>{preview ? "42" : readings.length}</strong>
        </div>

        <div>
          <span>
            <i className="grey" />
            Offline status
          </span>
          <strong>—</strong>
        </div>

        <div>
          <span>
            <i className="yellow" />
            Needs attention
          </span>
          <strong>—</strong>
        </div>
      </div>

      <p className="cura-widget-footnote">
        Offline and warning counts require device-status data.
      </p>

      {preview && <PreviewTag />}
    </div>
  );
}

/* =========================================================
   SENSOR ACTIVITY
========================================================= */

function SensorActivityBody({ readings }) {
  if (readings.length === 0) {
    return (
      <div className="cura-activity-empty">
        <div className="cura-activity-line">
          <i />
          <div>
            <strong>Telemetry received</strong>
            <span>Sample device event</span>
          </div>
          <small>Now</small>
        </div>

        <div className="cura-activity-line">
          <i />
          <div>
            <strong>Sensor heartbeat</strong>
            <span>Sample device event</span>
          </div>
          <small>2m ago</small>
        </div>

        <PreviewTag />
      </div>
    );
  }

  return (
    <div className="cura-activity-list">
      {readings.slice(0, 5).map((reading, index) => (
        <div
          className="cura-activity-line"
          key={getDeviceId(reading, index)}
        >
          <i />

          <div>
            <strong>
              {getDeviceName(reading, index)}
            </strong>

            <span>Telemetry received</span>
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
   SENSOR PERFORMANCE
========================================================= */

function SensorPerformanceBody({ readings }) {
  if (readings.length === 0) {
    return (
      <div className="cura-performance-preview">
        <div className="cura-performance-preview-top">
          <div>
            <span>Temperature</span>
            <strong>28.4°C</strong>
          </div>

          <div>
            <span>Humidity</span>
            <strong>64%</strong>
          </div>
        </div>

        <div className="cura-preview-chart">
          <svg
            viewBox="0 0 700 150"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0 95 C40 70 55 110 95 75 S160 95 205 62 S270 94 310 52 S375 80 420 40 S480 76 530 45 S630 70 700 28"
              fill="none"
              stroke="#ffc21a"
              strokeWidth="3"
            />

            <path
              d="M0 120 C45 90 70 130 110 104 S180 120 225 88 S290 124 340 83 S400 116 455 85 S530 110 575 76 S650 108 700 66"
              fill="none"
              stroke="#e6e6e8"
              strokeWidth="2"
            />
          </svg>

          <div className="cura-preview-chart-labels">
            {["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map(
              (month) => (
                <span key={month}>{month}</span>
              )
            )}
          </div>
        </div>

        <PreviewTag />
      </div>
    );
  }

  return (
    <div className="cura-performance-list">
      {readings.slice(0, 6).map((reading, index) => {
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
        Latest readings by device. Historical trends require a
        time-series data source.
      </p>
    </div>
  );
}

/* =========================================================
   GENERIC METRIC CARD
========================================================= */

function GenericMetricBody({ readings }) {
  return (
    <div className="cura-generic-metric">
      <strong className="cura-widget-large-value">
        {readings.length}
      </strong>

      <span>
        {readings.length === 1
          ? "Reporting sensor"
          : "Reporting sensors"}
      </span>

      <div className="cura-widget-live-caption">
        <i />
        Latest API snapshot
      </div>
    </div>
  );
}

/* =========================================================
   CIRCULAR GAUGE
========================================================= */

function CircularGaugeBody({ readings }) {
  const reading = readings.find(
    (item) =>
      typeof item.health_score === "number"
  );

  const value = reading?.health_score;

  if (typeof value !== "number") {
    return (
      <div className="cura-gauge-unavailable">
        <div className="cura-gauge-visual">
          <span>◉</span>
        </div>

        <strong>
          {readings.length === 0
            ? "Preview gauge"
            : "No gauge metric"}
        </strong>

        <p className="cura-widget-empty-text">
          Provide a numeric health_score field to display a
          live gauge.
        </p>

        {readings.length === 0 && <PreviewTag />}
      </div>
    );
  }

  return (
    <div className="cura-gauge-unavailable">
      <div
        className="cura-health-gauge"
        style={{ "--cura-health-score": `${value}%` }}
      >
        <div className="cura-health-gauge-inner">
          <strong>{formatValue(value, 0)}</strong>
          <span>/100</span>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   CHART PREVIEW
========================================================= */

function ChartPreviewBody({ widget, readings }) {
  const hasHistory = readings.some(
    (reading) => Array.isArray(reading.history)
  );

  return (
    <div className="cura-chart-widget-body">
      <div className="cura-chart-widget-visual">
        {widget.type === "heatmap" ? (
          <div className="cura-heatmap-preview">
            {Array.from({ length: 42 }).map((_, index) => (
              <i
                key={index}
                className={`tone-${index % 5}`}
              />
            ))}
          </div>
        ) : (
          <svg
            viewBox="0 0 500 130"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0 100 L42 80 L84 93 L126 50 L168 68 L210 37 L252 63 L294 25 L336 50 L378 18 L420 35 L500 8"
              fill="none"
              stroke="#ff701e"
              strokeWidth="3"
            />

            {widget.type === "area-chart" && (
              <path
                d="M0 100 L42 80 L84 93 L126 50 L168 68 L210 37 L252 63 L294 25 L336 50 L378 18 L420 35 L500 8 L500 130 L0 130Z"
                fill="rgba(255, 79, 0, .18)"
                stroke="none"
              />
            )}
          </svg>
        )}
      </div>

      <div className="cura-chart-preview-caption">
        {hasHistory
          ? "Historical samples detected"
          : "Historical data source not available yet"}
      </div>

      {!hasHistory && <PreviewTag />}
    </div>
  );
}

/* =========================================================
   DEVICE STATUS
========================================================= */

function DeviceStatusBody({ readings }) {
  if (readings.length === 0) {
    return (
      <div className="cura-device-status-empty">
        <span className="cura-live-dot" />
        <div>
          <strong>Waiting for sensors</strong>
          <span>No live telemetry has been received.</span>
        </div>
        <PreviewTag />
      </div>
    );
  }

  return (
    <div className="cura-device-status-list">
      {readings.slice(0, 6).map((reading, index) => (
        <div
          key={getDeviceId(reading, index)}
          className="cura-device-status-row"
        >
          <span className="cura-live-dot" />

          <strong>
            {getDeviceName(reading, index)}
          </strong>

          <small>{getReadingStatus(reading)}</small>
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
      <div className="cura-widget-empty">
        <span>⌁</span>
        <strong>No telemetry yet</strong>
        <p>Connect a sensor to populate this table.</p>
      </div>
    );
  }

  return (
    <div className="cura-telemetry-table-wrap">
      <table className="cura-telemetry-table">
        <thead>
          <tr>
            <th>Device</th>
            <th>Temp.</th>
            <th>Humidity</th>
          </tr>
        </thead>

        <tbody>
          {readings.slice(0, 8).map((reading, index) => (
            <tr key={getDeviceId(reading, index)}>
              <td>
                {getDeviceName(reading, index)}
              </td>

              <td>
                {formatValue(
                  getMetricValue(reading, "temperature_c")
                )}
                {getMetricValue(reading, "temperature_c") !== null
                  ? "°C"
                  : ""}
              </td>

              <td>
                {formatValue(
                  getMetricValue(reading, "humidity_percent")
                )}
                {getMetricValue(reading, "humidity_percent") !== null
                  ? "%"
                  : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* =========================================================
   ACTIVITY TIMELINE
========================================================= */

function ActivityTimelineBody({ readings }) {
  return (
    <div className="cura-activity-list">
      {readings.length === 0 ? (
        <div className="cura-widget-empty">
          <span>◷</span>
          <strong>No activity events</strong>
          <p>Device telemetry events will appear here.</p>
        </div>
      ) : (
        readings.slice(0, 6).map((reading, index) => (
          <div
            className="cura-activity-line"
            key={getDeviceId(reading, index)}
          >
            <i />

            <div>
              <strong>
                {getDeviceName(reading, index)}
              </strong>

              <span>Latest telemetry received</span>
            </div>

            <small>
              {formatTimestamp(reading.received_at)}
            </small>
          </div>
        ))
      )}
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
        Connect an alerts endpoint to display live incidents
        here.
      </p>
    </div>
  );
}

/* =========================================================
   WIDGET CONTENT SWITCH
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
        <ChartPreviewBody
          widget={widget}
          readings={readings}
        />
      );

    case "device-status":
      return <DeviceStatusBody readings={readings} />;

    case "telemetry-table":
      return <TelemetryTableBody readings={readings} />;

    case "activity-timeline":
      return <ActivityTimelineBody readings={readings} />;

    case "alerts":
      return <AlertsBody />;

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
   EXPORTED WIDGET
========================================================= */

export default function DashboardWidget({
  widget,
  readings = [],
  index,
  isDragging = false,
  isDropBefore = false,
  isDropAfter = false,
  onStartDrag,
  onRemove,
}) {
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
      ].filter(Boolean).join(" ")}
      data-cura-widget-index={index}
    >
      <header className="cura-widget-header">
        <div className="cura-widget-heading">
          <span className="cura-widget-heading-icon">
            <WidgetGlyph type={widget.type} />
          </span>

          <div>
            <h3>{widget.title}</h3>
            <p>{subtitle}</p>
          </div>
        </div>

        <div className="cura-widget-actions">
          <button
            type="button"
            className="cura-widget-drag-handle"
            onPointerDown={(event) =>
              onStartDrag(event, widget)
            }
            aria-label={`Drag ${widget.title}`}
            title="Drag to rearrange"
          >
            <span>⠿</span>
          </button>

          <button
            type="button"
            className="cura-widget-remove"
            onClick={() => onRemove(widget.id)}
            aria-label={`Remove ${widget.title}`}
            title="Remove widget"
          >
            ×
          </button>
        </div>
      </header>

      <div className="cura-widget-content">
        <WidgetContent
          widget={widget}
          readings={readings}
        />
      </div>
    </article>
  );
}