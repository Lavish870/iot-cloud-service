"use client";

import { useCallback, useEffect, useState } from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const REFRESH_INTERVAL = 30000;

/* =========================================================
   HELPERS
========================================================= */

function formatValue(value, maximumFractionDigits = 2) {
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
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getSeverityClass(severity) {
  switch (severity) {
    case "critical":
      return "is-critical";

    case "high":
      return "is-high";

    case "warning":
      return "is-warning";

    default:
      return "";
  }
}

function getReportStatusLabel(status) {
  const labels = {
    not_generated: "Not generated",
    pending: "Waiting for analysis",
    generating: "AI analyzing",
    generated: "AI report ready",
    failed: "Report failed",
  };

  return labels[status] || "Unknown";
}

/* =========================================================
   SEVERITY BADGE
========================================================= */

function SeverityBadge({ severity }) {
  return (
    <span
      className={`cura-anomaly-severity ${getSeverityClass(
        severity
      )}`}
    >
      <i />
      {severity || "Unknown"}
    </span>
  );
}

/* =========================================================
   REPORT STATUS
========================================================= */

function ReportStatus({ status }) {
  return (
    <span
      className={`cura-anomaly-report-status is-${status || "unknown"}`}
    >
      <i />
      {getReportStatusLabel(status)}
    </span>
  );
}

/* =========================================================
   POSSIBLE CAUSES
========================================================= */

function PossibleCauses({ causes = [] }) {
  if (!causes.length) {
    return (
      <p className="cura-anomaly-muted">
        No possible causes were returned.
      </p>
    );
  }

  return (
    <div className="cura-anomaly-causes">
      {causes.map((item, index) => (
        <div
          className="cura-anomaly-cause"
          key={`${item.cause}-${index}`}
        >
          <div className="cura-anomaly-cause-heading">
            <strong>{item.cause}</strong>

            <span
              className={`cura-anomaly-likelihood is-${item.likelihood}`}
            >
              {item.likelihood} likelihood
            </span>
          </div>

          <p>{item.reasoning}</p>
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   AI REPORT DETAILS
========================================================= */

function AIReportDetails({ report }) {
  if (!report || report.status !== "generated") {
    return (
      <div className="cura-anomaly-report-pending">
        <div className="cura-anomaly-report-icon">
          {report?.status === "failed" ? "!" : "✦"}
        </div>

        <div>
          <strong>
            {report?.status === "failed"
              ? "AI analysis could not be completed"
              : "AI report is being prepared"}
          </strong>

          <p>
            {report?.status === "failed"
              ? report?.errorMessage ||
                "The anomaly is saved, but Gemini could not generate its report."
              : "CURA has detected the anomaly. The diagnostic report will appear here once Gemini completes its analysis."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="cura-anomaly-ai-report">
      <div className="cura-anomaly-ai-heading">
        <div>
          <span className="cura-anomaly-ai-eyebrow">
            ✦ CURA INTELLIGENCE
          </span>

          <h4>{report.title}</h4>
        </div>

        <span className="cura-anomaly-ai-model">
          GEMINI
        </span>
      </div>

      {/* SUMMARY */}

      <div className="cura-anomaly-report-section">
        <span className="cura-anomaly-section-label">
          ANALYSIS
        </span>

        <p>{report.summary}</p>
      </div>

      {/* POSSIBLE CAUSES */}

      <div className="cura-anomaly-report-section">
        <span className="cura-anomaly-section-label">
          POSSIBLE CAUSES
        </span>

        <PossibleCauses
          causes={report.possibleCauses}
        />
      </div>

      {/* RECOMMENDED ACTIONS */}

      <div className="cura-anomaly-report-section">
        <span className="cura-anomaly-section-label">
          RECOMMENDED ACTIONS
        </span>

        <div className="cura-anomaly-actions-list">
          {report.recommendedActions?.length > 0 ? (
            report.recommendedActions.map(
              (action, index) => (
                <div
                  className="cura-anomaly-action"
                  key={`${index}-${action}`}
                >
                  <span>{index + 1}</span>
                  <p>{action}</p>
                </div>
              )
            )
          ) : (
            <p className="cura-anomaly-muted">
              No recommended actions available.
            </p>
          )}
        </div>
      </div>

      {/* IMPACT */}

      <div className="cura-anomaly-report-section">
        <span className="cura-anomaly-section-label">
          POTENTIAL IMPACT
        </span>

        <p>{report.impact}</p>
      </div>

      {/* AI ASSESSMENT */}

      <div className="cura-anomaly-assessment">
        <div>
          <span>AI Confidence</span>

          <strong className={`is-${report.confidence}`}>
            {report.confidence}
          </strong>
        </div>

        <div>
          <span>AI Severity Assessment</span>

          <strong
            className={getSeverityClass(
              report.severityAssessment
            )}
          >
            {report.severityAssessment}
          </strong>
        </div>
      </div>

      {/* LIMITATIONS */}

      {report.limitations && (
        <div className="cura-anomaly-limitations">
          <strong>Analysis limitations</strong>

          <p>{report.limitations}</p>
        </div>
      )}

      <div className="cura-anomaly-report-footer">
        <span>
          Generated {formatTimestamp(report.generatedAt)}
        </span>

        <span>
          {report.model || "Gemini"}
        </span>
      </div>
    </div>
  );
}

/* =========================================================
   ANOMALY EVENT CARD
========================================================= */

function AnomalyEventCard({
  event,
  expanded,
  onToggle,
}) {
  const reportStatus =
    event.aiReport?.status || "not_generated";

  return (
    <article
      className={`cura-anomaly-event ${getSeverityClass(
        event.severity
      )}`}
    >
      {/* EVENT HEADER */}

      <div className="cura-anomaly-event-top">
        <div className="cura-anomaly-event-title">
          <div className="cura-anomaly-event-icon">
            !
          </div>

          <div>
            <strong>
              {event.metricLabel || event.metricKey}
            </strong>

            <span>
              {event.deviceName} · {event.sensorName}
            </span>
          </div>
        </div>

        <SeverityBadge severity={event.severity} />
      </div>

      {/* VALUES */}

      <div className="cura-anomaly-values">
        <div>
          <span>Observed value</span>

          <strong>
            {formatValue(event.observedValue)}
            <small>{event.unit}</small>
          </strong>
        </div>

        <div>
          <span>Normal baseline</span>

          <strong>
            {formatValue(event.baselineMedian)}
            <small>{event.unit}</small>
          </strong>
        </div>

        <div>
          <span>Anomaly score</span>

          <strong>
            {formatValue(event.anomalyScore)}
          </strong>
        </div>
      </div>

      {/* EVENT META */}

      <div className="cura-anomaly-event-meta">
        <span>
          <i
            className={
              event.status === "active"
                ? "is-active"
                : "is-resolved"
            }
          />

          {event.status}
        </span>

        <span>
          {event.occurrences || 1} occurrence(s)
        </span>

        <span>
          {formatTimestamp(event.lastDetectedAt)}
        </span>
      </div>

      {/* GEMINI STATUS */}

      <div className="cura-anomaly-report-preview">
        <div className="cura-anomaly-report-preview-copy">
          <span>✦</span>

          <div>
            <strong>AI Diagnostic Report</strong>

            <ReportStatus status={reportStatus} />
          </div>
        </div>

        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
        >
          {expanded ? "Hide report" : "View report"}

          <span>{expanded ? "−" : "+"}</span>
        </button>
      </div>

      {/* EXPANDED AI REPORT */}

      {expanded && (
        <div className="cura-anomaly-expanded-report">
          <AIReportDetails
            report={event.aiReport}
          />
        </div>
      )}
    </article>
  );
}

/* =========================================================
   ANOMALY REPORTS WIDGET
========================================================= */

export default function AnomalyReportsWidget() {
  const [events, setEvents] = useState([]);

  const [filter, setFilter] = useState("all");

  const [expandedId, setExpandedId] = useState(null);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const [lastUpdated, setLastUpdated] = useState(null);

  const [total, setTotal] = useState(0);

  /* =======================================================
     FETCH ANOMALY EVENTS
  ======================================================= */

  const fetchEvents = useCallback(
    async (manual = false) => {
      if (manual) {
        setRefreshing(true);
      }

      try {
        setError("");

        const params = new URLSearchParams({
          status: filter,
          page: "1",
          limit: "10",
        });

        const response = await fetch(
          `${API_URL}/api/anomalies?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        if (response.status === 401) {
          throw new Error(
            "Your session has expired. Please sign in again."
          );
        }

        if (!response.ok) {
          const result = await response.json().catch(
            () => ({})
          );

          throw new Error(
            result.message ||
            `Unable to fetch anomaly reports (${response.status}).`
          );
        }

        const result = await response.json();

        if (!result.success) {
          throw new Error(
            result.message || "Failed to load anomaly reports."
          );
        }

        const data = Array.isArray(result.data)
          ? result.data
          : [];

        setEvents(data);

        setTotal(
          result.pagination?.total ?? data.length
        );

        setLastUpdated(new Date());

        // Close an expanded card if it no longer exists
        // in the selected filter result.
        setExpandedId((current) =>
          data.some(
            (event) => String(event._id) === current
          )
            ? current
            : null
        );

      } catch (err) {
        console.error(
          "[CURA] Anomaly report request failed:",
          err.message
        );

        setError(err.message);

      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [filter]
  );

  /* =======================================================
     INITIAL LOAD + AUTO REFRESH
  ======================================================= */

  useEffect(() => {
    fetchEvents();

    const interval = window.setInterval(
      () => fetchEvents(),
      REFRESH_INTERVAL
    );

    return () => {
      window.clearInterval(interval);
    };
  }, [fetchEvents]);

  /* =======================================================
     EXPAND / COLLAPSE
  ======================================================= */

  function toggleReport(eventId) {
    setExpandedId((current) =>
      current === eventId ? null : eventId
    );
  }

  /* =======================================================
     LOADING STATE
  ======================================================= */

  if (loading) {
    return (
      <div className="cura-anomaly-widget">
        <div className="cura-anomaly-loading">
          <span className="cura-anomaly-spinner" />

          <strong>Loading anomaly reports</strong>

          <p>
            Fetching incidents and AI analysis from CURA Cloud.
          </p>
        </div>
      </div>
    );
  }

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className="cura-anomaly-widget">

      {/* TOOLBAR */}

      <div className="cura-anomaly-toolbar">
        <div className="cura-anomaly-filter">
          {["all", "active", "resolved"].map((item) => (
            <button
              type="button"
              key={item}
              className={
                filter === item
                  ? "is-active"
                  : ""
              }
              onClick={() => setFilter(item)}
              aria-pressed={filter === item}
            >
              {item}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="cura-anomaly-refresh"
          onClick={() => fetchEvents(true)}
          disabled={refreshing}
          aria-label="Refresh anomaly reports"
        >
          <span className={refreshing ? "is-spinning" : ""}>
            ↻
          </span>

          Refresh
        </button>
      </div>

      {/* ERROR */}

      {error && (
        <div className="cura-anomaly-error">
          <span>!</span>

          <div>
            <strong>Unable to load anomaly reports</strong>
            <p>{error}</p>
          </div>

          <button
            type="button"
            onClick={() => fetchEvents(true)}
          >
            Retry
          </button>
        </div>
      )}

      {/* SUMMARY */}

      <div className="cura-anomaly-summary">
        <div>
          <span>INCIDENTS</span>
          <strong>{total}</strong>
        </div>

        <div>
          <span>SHOWING</span>
          <strong>{events.length}</strong>
        </div>

        <div>
          <span>FILTER</span>
          <strong>{filter}</strong>
        </div>
      </div>

      {/* EVENT LIST */}

      {events.length > 0 ? (
        <div className="cura-anomaly-event-list">
          {events.map((event) => (
            <AnomalyEventCard
              key={event._id}
              event={event}
              expanded={
                expandedId === String(event._id)
              }
              onToggle={() =>
                toggleReport(String(event._id))
              }
            />
          ))}
        </div>
      ) : !error ? (
        <div className="cura-anomaly-empty">
          <div className="cura-anomaly-empty-icon">
            <span>✦</span>
          </div>

          <strong>No anomalies detected</strong>

          <p>
            CURA is monitoring your sensor readings.
            Detected anomalies and their AI diagnostic
            reports will appear here automatically.
          </p>

          <span className="cura-anomaly-monitoring">
            <i />
            CONTINUOUS MONITORING
          </span>
        </div>
      ) : null}

      {/* FOOTER */}

      <div className="cura-anomaly-footer">
        <span>
          {lastUpdated
            ? `Last updated ${lastUpdated.toLocaleTimeString()}`
            : "Waiting for data"}
        </span>

        <span>
          Auto-refresh · 30 seconds
        </span>
      </div>
    </div>
  );
}