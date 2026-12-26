"use client";

import { useEffect, useState } from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const metricDetails = {
  temperature_c: { label: "Temperature", unit: "°C" },
  humidity_percent: { label: "Humidity", unit: "%" },
  pressure_hpa: { label: "Pressure", unit: "hPa" },
  voltage_v: { label: "Voltage", unit: "V" },
  air_quality_ppm: { label: "Air Quality", unit: "ppm" },
  light_lux: { label: "Light Intensity", unit: "lux" },
  soil_moisture_percent: { label: "Soil Moisture", unit: "%" },
  health_score: { label: "Health Score", unit: "/100" },
  battery_percent: { label: "Battery", unit: "%" },
  signal_strength_dbm: { label: "Signal Strength", unit: "dBm" },
};

function formatValue(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }

  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDate(value, range = "24h") {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  if (range === "1h") {
    return date.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  if (range === "24h") {
    return date.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

function ChartMessage({ icon, title, message, action }) {
  return (
    <div className="cura-history-message">
      <span className="cura-history-message-icon">
        {icon}
      </span>

      <strong>{title}</strong>

      <p>{message}</p>

      {action}
    </div>
  );
}

function ChartSummary({ summary, unit }) {
  const items = [
    {
      label: "AVERAGE",
      value: summary?.average,
    },
    {
      label: "MINIMUM",
      value: summary?.minimum,
    },
    {
      label: "MAXIMUM",
      value: summary?.maximum,
    },
    {
      label: "SAMPLES",
      value: summary?.samples ?? 0,
      isCount: true,
    },
  ];

  return (
    <div className="cura-history-summary">
      {items.map((item) => (
        <div
          className="cura-history-summary-item"
          key={item.label}
        >
          <span>{item.label}</span>

          <strong>
            {item.isCount
              ? formatValue(item.value)
              : item.value === null || item.value === undefined
                ? "—"
                : `${formatValue(item.value)}${unit}`}
          </strong>
        </div>
      ))}
    </div>
  );
}

function ChartAxisLabels({ points, range, width, left, right, bottom }) {
  if (points.length === 0) return null;

  const positions = [
    0,
    Math.floor((points.length - 1) / 2),
    points.length - 1,
  ];

  const uniquePositions = [...new Set(positions)];

  const chartWidth = width - left - right;

  return (
    <>
      {uniquePositions.map((index) => {
        const x =
          left +
          (points.length === 1
            ? chartWidth / 2
            : (index / (points.length - 1)) * chartWidth);

        return (
          <text
            key={index}
            x={x}
            y={bottom + 23}
            textAnchor="middle"
            className="cura-history-axis-label"
          >
            {formatDate(points[index].timestamp, range)}
          </text>
        );
      })}
    </>
  );
}

function TimeSeriesChart({ points, type, unit, range }) {
  const width = 760;
  const height = 250;

  const left = 55;
  const right = 18;
  const top = 18;
  const bottom = 205;

  const chartWidth = width - left - right;
  const chartHeight = bottom - top;

  const values = points.map((point) => Number(point.value));

  let minimum = Math.min(...values);
  let maximum = Math.max(...values);

  if (minimum === maximum) {
    const padding = Math.abs(minimum) * 0.1 || 1;
    minimum -= padding;
    maximum += padding;
  } else {
    const padding = (maximum - minimum) * 0.12;
    minimum -= padding;
    maximum += padding;
  }

  const getX = (index) => {
    if (points.length <= 1) {
      return left + chartWidth / 2;
    }

    return left + (index / (points.length - 1)) * chartWidth;
  };

  const getY = (value) => {
    return (
      bottom -
      ((value - minimum) / (maximum - minimum)) * chartHeight
    );
  };

  const coordinates = points.map((point, index) => ({
    x: getX(index),
    y: getY(Number(point.value)),
    value: Number(point.value),
  }));

  const linePath = coordinates
    .map((point, index) => {
      return `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`;
    })
    .join(" ");

  const areaPath =
    coordinates.length > 0
      ? `${linePath} L ${coordinates[coordinates.length - 1].x} ${bottom} L ${coordinates[0].x} ${bottom} Z`
      : "";

  const barWidth = Math.max(
    2,
    Math.min(24, (chartWidth / Math.max(points.length, 1)) * 0.62)
  );

  return (
    <div className="cura-history-chart-container">
      <div className="cura-history-chart-unit">
        Measurement ({unit || "units"})
      </div>

      <div className="cura-history-svg-wrap">
        <svg
          viewBox={`0 0 ${width} ${height + 12}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${type} chart displaying historical sensor readings`}
        >
          {/* Y-axis grid */}

          {[0, 1, 2, 3, 4].map((step) => {
            const y = top + (chartHeight / 4) * step;

            const value =
              maximum - ((maximum - minimum) / 4) * step;

            return (
              <g key={step}>
                <line
                  x1={left}
                  y1={y}
                  x2={width - right}
                  y2={y}
                  className="cura-history-grid-line"
                />

                <text
                  x={left - 9}
                  y={y + 4}
                  textAnchor="end"
                  className="cura-history-axis-label"
                >
                  {formatValue(value)}
                </text>
              </g>
            );
          })}

          {/* AREA CHART */}

          {type === "area-chart" && (
            <path
              d={areaPath}
              className="cura-history-area-path"
            />
          )}

          {/* BAR CHART */}

          {type === "bar-chart" &&
            coordinates.map((point, index) => (
              <rect
                key={index}
                x={point.x - barWidth / 2}
                y={point.y}
                width={barWidth}
                height={Math.max(0, bottom - point.y)}
                rx="3"
                className="cura-history-bar"
              >
                <title>
                  {formatValue(point.value)}
                  {unit} · {formatDate(points[index].timestamp, range)}
                </title>
              </rect>
            ))}

          {/* LINE AND AREA OUTLINES */}

          {(type === "line-chart" || type === "area-chart") && (
            <>
              <path
                d={linePath}
                className="cura-history-line-path"
              />

              {coordinates.length <= 80 &&
                coordinates.map((point, index) => (
                  <circle
                    key={index}
                    cx={point.x}
                    cy={point.y}
                    r="3"
                    className="cura-history-point"
                  >
                    <title>
                      {formatValue(point.value)}
                      {unit} · {formatDate(points[index].timestamp, range)}
                    </title>
                  </circle>
                ))}
            </>
          )}

          <ChartAxisLabels
            points={points}
            range={range}
            width={width}
            left={left}
            right={right}
            bottom={bottom}
          />
        </svg>
      </div>
    </div>
  );
}

function HeatmapChart({ points, unit }) {
  const values = points.map((point) => Number(point.value));

  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const difference = maximum - minimum;

  return (
    <div className="cura-history-heatmap">
      <div className="cura-history-heatmap-labels">
        <span>LOW INTENSITY</span>
        <span>HIGH INTENSITY</span>
      </div>

      <div className="cura-history-heatmap-grid">
        {points.map((point, index) => {
          const value = Number(point.value);

          const intensity =
            difference === 0
              ? 0.5
              : (value - minimum) / difference;

          const opacity = 0.15 + intensity * 0.85;

          return (
            <div
              key={`${point.timestamp}-${index}`}
              className="cura-history-heatmap-cell"
              style={{
                "--cura-history-intensity": opacity,
              }}
              title={`${formatValue(value)}${unit} · ${formatDate(point.timestamp)}`}
            />
          );
        })}
      </div>

      <div className="cura-history-heatmap-range">
        <span>{formatValue(minimum)}{unit}</span>
        <span>{formatValue(maximum)}{unit}</span>
      </div>
    </div>
  );
}

export default function HistoricalChartWidget({ widget }) {
  const [history, setHistory] = useState(null);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const deviceId =
    widget?.chartDeviceId ||
    widget?.deviceId ||
    "";

  const sensorId = widget?.sensorId || "";
  const metricKey = widget?.metricKey || "";
  const range = widget?.range || "24h";

  const metric = metricDetails[metricKey] || {
    label: metricKey,
    unit: "",
  };

  const isConfigured =
    Boolean(deviceId && sensorId && metricKey);

  useEffect(() => {
    if (!isConfigured) {
      setHistory(null);
      setStatus("idle");
      setError("");
      return;
    }

    let active = true;
    let firstRequest = true;
    let controller;

    async function fetchHistory() {
      controller?.abort();
      controller = new AbortController();

      setStatus((current) =>
        current === "ready" ? "refreshing" : "loading"
      );

      try {
        const params = new URLSearchParams({
          deviceId,
          sensorId,
          metric: metricKey,
          range,
        });

        const response = await fetch(
          `${API_URL}/api/readings/history?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (!active) return;

        if (!response.ok) {
          if (response.status === 401) {
            throw new Error(
              "Your session has expired. Please sign in again."
            );
          }

          throw new Error(
            result.message ||
            `Unable to load historical data (${response.status}).`
          );
        }

        setHistory(result);
        setError("");
        setStatus("ready");
      } catch (fetchError) {
        if (
          !active ||
          fetchError.name === "AbortError"
        ) {
          return;
        }

        console.error(
          "[CURA] Historical data request failed:",
          fetchError.message
        );

        setError(fetchError.message);
        setStatus("error");
      } finally {
        firstRequest = false;
      }
    }

    fetchHistory();

    const refreshInterval = window.setInterval(
      fetchHistory,
      30000
    );

    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(refreshInterval);
    };
  }, [
    deviceId,
    sensorId,
    metricKey,
    range,
    isConfigured,
    refreshKey,
  ]);

  if (!isConfigured) {
    return (
      <ChartMessage
        icon="⌁"
        title="Chart not configured"
        message="Open widget settings and select a device, sensor, metric and time range."
      />
    );
  }

  if (status === "loading" && !history) {
    return (
      <ChartMessage
        icon="◌"
        title="Loading historical data"
        message="Fetching sensor readings from CURA Cloud..."
      />
    );
  }

  if (status === "error" && !history) {
    return (
      <ChartMessage
        icon="!"
        title="Unable to load chart"
        message={error}
        action={
          <button
            type="button"
            className="cura-history-retry"
            onClick={() => setRefreshKey((value) => value + 1)}
          >
            Try again
          </button>
        }
      />
    );
  }

  const points = Array.isArray(history?.points)
    ? history.points.filter(
        (point) =>
          Number.isFinite(Number(point.value)) &&
          point.timestamp
      )
    : [];

  if (points.length === 0) {
    return (
      <ChartMessage
        icon="⌁"
        title="No historical readings"
        message={`No ${metric.label.toLowerCase()} data was found for the selected ${range} period. Keep your device publishing telemetry and try again.`}
        action={
          <button
            type="button"
            className="cura-history-retry"
            onClick={() => setRefreshKey((value) => value + 1)}
          >
            Refresh data
          </button>
        }
      />
    );
  }

  const chartType = widget.type;

  return (
    <div className="cura-history-widget">
      <div className="cura-history-topline">
        <div>
          <strong>{metric.label}</strong>
          <span>
            {widget.sensorLabel || sensorId}
          </span>
        </div>

        <div className="cura-history-live-status">
          <i />
          {status === "refreshing" ? "UPDATING" : "HISTORY"}
        </div>
      </div>

      <div className="cura-history-current-value">
        <strong>
          {formatValue(history?.summary?.average)}
          <small>{metric.unit}</small>
        </strong>

        <span>
          Average over {range}
        </span>
      </div>

      <ChartSummary
        summary={history?.summary}
        unit={metric.unit}
      />

      {chartType === "heatmap" ? (
        <HeatmapChart
          points={points}
          unit={metric.unit}
        />
      ) : (
        <TimeSeriesChart
          points={points}
          type={chartType}
          unit={metric.unit}
          range={range}
        />
      )}

      <div className="cura-history-footer">
        <span>
          {points.length} time buckets · {history?.summary?.samples || 0} raw readings
        </span>

        <span>
          {history?.time?.bucket_seconds
            ? `${history.time.bucket_seconds / 60 >= 60
                ? `${history.time.bucket_seconds / 3600}h`
                : `${history.time.bucket_seconds / 60}m`} intervals`
            : ""}
        </span>
      </div>

      {status === "error" && (
        <p className="cura-history-inline-error">
          Refresh failed: {error}
        </p>
      )}
    </div>
  );
}