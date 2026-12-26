"use client";

import { useMemo, useState } from "react";

/* =========================================================
   SUPPORTED SENSOR FIELDS
========================================================= */

const sensorFields = [
  {
    key: "temperature_c",
    aliases: ["temperature_c", "temperature", "temp_c", "temp"],
    title: "Temperature",
    unit: "°C",
    symbol: "♨",
  },
  {
    key: "humidity_percent",
    aliases: ["humidity_percent", "humidity", "relative_humidity"],
    title: "Humidity",
    unit: "%",
    symbol: "◌",
  },
  {
    key: "pressure_hpa",
    aliases: ["pressure_hpa", "pressure"],
    title: "Pressure",
    unit: "hPa",
    symbol: "◉",
  },
  {
    key: "voltage_v",
    aliases: ["voltage_v", "voltage", "battery_voltage"],
    title: "Voltage",
    unit: "V",
    symbol: "ϟ",
  },
  {
    key: "air_quality_ppm",
    aliases: ["air_quality_ppm", "air_quality", "co2_ppm", "ppm"],
    title: "Air Quality",
    unit: "ppm",
    symbol: "◈",
  },
  {
    key: "light_lux",
    aliases: ["light_lux", "light", "illuminance"],
    title: "Light Intensity",
    unit: "lux",
    symbol: "☼",
  },
  {
    key: "soil_moisture_percent",
    aliases: ["soil_moisture_percent", "soil_moisture"],
    title: "Soil Moisture",
    unit: "%",
    symbol: "◌",
  },
  {
    key: "health_score",
    aliases: ["health_score", "device_health"],
    title: "Health Score",
    unit: "/100",
    symbol: "◉",
  },
  {
    key: "battery_percent",
    aliases: ["battery_percent", "battery_level"],
    title: "Battery",
    unit: "%",
    symbol: "▰",
  },
  {
    key: "signal_strength_dbm",
    aliases: ["signal_strength_dbm", "rssi"],
    title: "Signal Strength",
    unit: "dBm",
    symbol: "⌁",
  },
];

/* =========================================================
   STATIC WIDGET LIBRARY
========================================================= */

const staticWidgets = [
  {
    id: "template-metric-card",
    type: "metric-card",
    title: "Metric Card",
    description: "Single value with a summary",
    category: "Analytics",
    size: "small",
    symbol: "123",
  },
  {
    id: "template-circular-gauge",
    type: "circular-gauge",
    title: "Circular Gauge",
    description: "Visualize a health score",
    category: "Analytics",
    size: "small",
    symbol: "◉",
  },
  {
    id: "template-line-chart",
    type: "line-chart",
    title: "Line Chart",
    description: "Sensor trends over time",
    category: "Analytics",
    size: "medium",
    symbol: "⌁",
  },
  {
    id: "template-bar-chart",
    type: "bar-chart",
    title: "Bar Chart",
    description: "Compare sensor readings",
    category: "Analytics",
    size: "medium",
    symbol: "▥",
  },
  {
    id: "template-area-chart",
    type: "area-chart",
    title: "Area Chart",
    description: "Visualize changes over time",
    category: "Analytics",
    size: "medium",
    symbol: "◢",
  },
  {
    id: "template-heatmap",
    type: "heatmap",
    title: "Heatmap",
    description: "Visualize activity intensity",
    category: "Analytics",
    size: "medium",
    symbol: "▦",
  },

  /* DEVICES */

  {
    id: "template-device-status",
    type: "device-status",
    title: "Device Status",
    description: "Monitor reporting devices",
    category: "Devices",
    size: "small",
    symbol: "⌘",
  },
  {
    id: "template-telemetry-table",
    type: "telemetry-table",
    title: "Telemetry Table",
    description: "Tabular sensor readings",
    category: "Devices",
    size: "medium",
    symbol: "▤",
  },
  {
    id: "template-activity-timeline",
    type: "activity-timeline",
    title: "Activity Timeline",
    description: "Latest device telemetry",
    category: "Devices",
    size: "medium",
    symbol: "◷",
  },
  {
    id: "template-alerts",
    type: "alerts",
    title: "Alerts",
    description: "Incident and warning feed",
    category: "Devices",
    size: "small",
    symbol: "⚠",
  },

  /* AI */

  {
    id: "template-anomaly-reports",
    type: "anomaly-reports",
    title: "AI Anomaly Reports",
    description: "Gemini-powered sensor diagnostics",
    category: "AI",
    size: "full",
    symbol: "✦",
  },

  /* BUTTONS */

  {
    id: "template-device-controller",
    type: "device-controller",
    title: "Relay Button",
    description: "Turn Relay 1 ON or OFF",
    category: "Buttons",
    size: "small",
    symbol: "⏻",
    outputId: "relay_1",
  },

  /* SLIDERS */

  {
    id: "template-pwm-slider",
    type: "pwm-slider",
    title: "PWM Intensity",
    description: "Adjust PWM Output 1 from 0% to 100%",
    category: "Sliders",
    size: "small",
    symbol: "≋",
    deviceId: "",
  },
  {
    id: "template-sampling-slider",
    type: "sampling-interval-slider",
    title: "Sampling Interval",
    description: "Control how frequently sensor data is published",
    category: "Sliders",
    size: "small",
    symbol: "◷",
    deviceId: "",
  },
  {
    id: "template-auto-off-slider",
    type: "auto-off-slider",
    title: "Auto-off Timer",
    description: "Set an automatic shut-off duration for Relay 1",
    category: "Sliders",
    size: "small",
    symbol: "◴",
    deviceId: "",
  },

  /* AUTOMATION */

  {
    id: "template-automation-rules",
    type: "automation-rules",
    title: "Automation Rules",
    description: "Automate outputs from sensor thresholds",
    category: "Automation",
    size: "medium",
    symbol: "⚙",
  },
];

/* =========================================================
   SENSOR HELPERS
========================================================= */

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

function getNumericField(reading, aliases) {
  for (const key of aliases) {
    const value = reading[key];

    if (
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      return value;
    }
  }

  return null;
}

/* =========================================================
   BUILD LIVE SENSOR WIDGET OPTIONS
========================================================= */

export function buildWidgetLibrary(readings = []) {
  const sensorWidgets = [];

  const connectedReadings = readings.filter(
    (reading) => reading.is_connected !== false
  );

  connectedReadings.forEach((reading, index) => {
    const readingId = getReadingId(reading, index);
    const deviceLabel = getReadingName(reading, index);

    sensorFields.forEach((field) => {
      const value = getNumericField(
        reading,
        field.aliases
      );

      if (value === null) return;

      sensorWidgets.push({
        id: `sensor-${encodeURIComponent(readingId)}-${field.key}`,
        type: "sensor-metric",
        title: field.title,
        description: `${deviceLabel} · ${field.unit}`,
        readingId,
        deviceId: readingId,
        deviceLabel,
        metricKey: field.key,
        unit: field.unit,
        symbol: field.symbol,
        category: "Sensors",
        size: "small",
      });
    });
  });

  return [
    ...sensorWidgets,
    ...staticWidgets,
  ];
}

/* =========================================================
   WIDGET THUMBNAILS
========================================================= */

function WidgetThumbnail({ item }) {
  if (
    item.type === "metric-card" ||
    item.type === "sensor-metric"
  ) {
    return (
      <div className="cura-library-thumbnail cura-thumbnail-metric">
        <strong>
          {item.type === "sensor-metric"
            ? item.symbol
            : "123"}
        </strong>

        <span />
      </div>
    );
  }

  if (item.type === "circular-gauge") {
    return (
      <div className="cura-library-thumbnail cura-thumbnail-gauge">
        <div />
      </div>
    );
  }

  if (
    item.type === "line-chart" ||
    item.type === "area-chart"
  ) {
    return (
      <div
        className={`cura-library-thumbnail ${
          item.type === "area-chart"
            ? "cura-thumbnail-area"
            : "cura-thumbnail-line"
        }`}
      >
        <svg viewBox="0 0 120 54" aria-hidden="true">
          <path
            d="M3 44 L20 37 L34 42 L48 24 L62 31 L76 17 L90 24 L105 8 L117 5"
            fill="none"
            stroke="#ff701e"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {item.type === "area-chart" && (
            <path
              d="M3 44 L20 37 L34 42 L48 24 L62 31 L76 17 L90 24 L105 8 L117 5 L117 54 L3 54Z"
              fill="rgba(255,79,0,.18)"
              stroke="none"
            />
          )}
        </svg>
      </div>
    );
  }

  if (item.type === "bar-chart") {
    return (
      <div className="cura-library-thumbnail cura-thumbnail-bars">
        {[28, 43, 34, 62, 78].map((height, index) => (
          <i
            key={index}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
    );
  }

  if (item.type === "heatmap") {
    return (
      <div className="cura-library-thumbnail cura-thumbnail-heatmap">
        {Array.from({ length: 18 }).map((_, index) => (
          <i
            key={index}
            className={`tone-${index % 5}`}
          />
        ))}
      </div>
    );
  }

  if (item.type === "telemetry-table") {
    return (
      <div className="cura-library-thumbnail cura-thumbnail-table">
        {Array.from({ length: 6 }).map((_, index) => (
          <span key={index} />
        ))}
      </div>
    );
  }

  if (item.type === "alerts") {
    return (
      <div className="cura-library-thumbnail cura-thumbnail-alerts">
        <i />
        <span />
        <span />
      </div>
    );
  }

  if (item.type === "anomaly-reports") {
    return (
      <div className="cura-library-thumbnail cura-thumbnail-anomaly">
        <div className="cura-thumbnail-anomaly-heading">
          <span>✦</span>
          <i />
        </div>

        <div className="cura-thumbnail-anomaly-content">
          <strong />
          <span />
          <span />
        </div>

        <div className="cura-thumbnail-anomaly-footer">
          <i />
          <i />
          <i />
        </div>
      </div>
    );
  }

  if (item.type === "device-controller") {
    return (
      <div className="cura-library-thumbnail cura-thumbnail-control">
        <span>⏻</span>
        <i />
      </div>
    );
  }

  if (
    item.type === "pwm-slider" ||
    item.type === "sampling-interval-slider" ||
    item.type === "auto-off-slider"
  ) {
    return (
      <div className="cura-library-thumbnail cura-thumbnail-control-slider">
        <i />
        <span />
        <b />
      </div>
    );
  }

  if (item.type === "automation-rules") {
    return (
      <div className="cura-library-thumbnail cura-thumbnail-automation">
        <i />
        <span />
        <b />
      </div>
    );
  }

  return (
    <div className="cura-library-thumbnail cura-thumbnail-list">
      <i />
      <span />
      <span />
      <span />
    </div>
  );
}

/* =========================================================
   LIBRARY PANEL
========================================================= */

const categories = [
  "All",
  "Sensors",
  "Devices",
  "AI",
  "Buttons",
  "Sliders",
  "Automation",
  "Analytics",
];

export default function AddWidgetPanel({
  open,
  readings = [],
  onClose,
  onAddWidget,
  onStartDrag,
}) {
  const [activeCategory, setActiveCategory] =
    useState("All");

  const [search, setSearch] = useState("");

  const items = useMemo(
    () => buildWidgetLibrary(readings),
    [readings]
  );

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();

    return items.filter((item) => {
      const matchesCategory =
        activeCategory === "All" ||
        item.category === activeCategory;

      const searchableText = [
        item.title,
        item.description,
        item.deviceLabel,
        item.deviceId,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !term || searchableText.includes(term);

      return matchesCategory && matchesSearch;
    });
  }, [items, activeCategory, search]);

  const sensorCount = items.filter(
    (item) => item.category === "Sensors"
  ).length;

  const connectedSensorCount = readings.filter(
    (reading) => reading.is_connected !== false
  ).length;

  return (
    <div
      className={`cura-add-widget-layer ${
        open ? "is-open" : "is-collapsed"
      }`}
      aria-hidden={!open}
    >
      <aside
        className="cura-add-widget-panel"
        aria-label="Add widgets"
      >
        {/* HEADER */}

        <div className="cura-add-panel-header">
          <div className="cura-add-panel-title">
            <span className="cura-add-panel-icon">
              <span>▱</span>
            </span>

            <div>
              <h2>Add Widget</h2>

              <p>
                Choose a widget and drag it to your dashboard
              </p>
            </div>
          </div>

          <button
            type="button"
            className="cura-add-panel-close"
            onClick={onClose}
            aria-label="Close widget library"
            tabIndex={open ? 0 : -1}
          >
            ×
          </button>
        </div>

        {/* SEARCH */}

        <label className="cura-widget-search">
          <span>⌕</span>

          <input
            type="search"
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            placeholder="Search widgets..."
            autoComplete="off"
            tabIndex={open ? 0 : -1}
          />

          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              tabIndex={open ? 0 : -1}
            >
              ×
            </button>
          )}
        </label>

        {/* CATEGORIES */}

        <div
          className="cura-widget-categories"
          role="tablist"
          aria-label="Widget categories"
        >
          {categories.map((category) => (
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === category}
              key={category}
              className={
                activeCategory === category
                  ? "is-active"
                  : ""
              }
              onClick={() => setActiveCategory(category)}
              tabIndex={open ? 0 : -1}
            >
              {category}

              {category === "Sensors" && sensorCount > 0 && (
                <small>{sensorCount}</small>
              )}
            </button>
          ))}
        </div>

        {/* LIBRARY META */}

        <div className="cura-widget-library-meta">
          <span>
            {activeCategory === "All"
              ? "AVAILABLE WIDGETS"
              : activeCategory.toUpperCase()}
          </span>

          <small>{filteredItems.length} widgets</small>
        </div>

        {/* WIDGET GRID */}

        <div className="cura-widget-library-scroll">
          {filteredItems.length > 0 ? (
            <div className="cura-widget-library-grid">
              {filteredItems.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="cura-widget-library-item"
                  onPointerDown={(event) =>
                    onStartDrag(event, item)
                  }
                  onClick={() => onAddWidget(item)}
                  title={`Drag or click to add ${item.title}`}
                  tabIndex={open ? 0 : -1}
                >
                  <WidgetThumbnail item={item} />

                  <div className="cura-widget-library-item-copy">
                    <span>{item.symbol}</span>

                    <strong>{item.title}</strong>
                  </div>

                  <p>{item.description}</p>
                </button>
              ))}
            </div>
          ) : (
            <div className="cura-widget-library-empty">
              {activeCategory === "Sensors" ? (
                <>
                  <span>⌁</span>

                  <strong>
                    {connectedSensorCount === 0
                      ? "No sensors connected"
                      : "No supported metric found"}
                  </strong>

                  <p>
                    {connectedSensorCount === 0
                      ? "Connect your sensor and make sure it is publishing telemetry to the CURA MQTT topic. Its supported readings will appear here automatically."
                      : "Connected sensors have not reported any supported numeric fields yet."}
                  </p>
                </>
              ) : (
                <>
                  <span>⌕</span>

                  <strong>No widgets found</strong>

                  <p>
                    Try another search or category.
                  </p>
                </>
              )}
            </div>
          )}
        </div>

        {/* FOOTER */}

        <div className="cura-add-panel-footer">
          <span>
            <i />
            Drag to place
          </span>

          <span>
            {sensorCount} live metric widgets
          </span>
        </div>
      </aside>
    </div>
  );
}