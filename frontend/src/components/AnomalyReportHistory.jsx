"use client";

import { useCallback, useEffect, useState } from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const PAGE_SIZE = 12;

/* =========================================================
   HELPERS
========================================================= */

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

function formatValue(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }

  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(value);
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
   FULL AI REPORT
========================================================= */

function ReportDetails({ report }) {
  return (
    <div className="cura-anomaly-expanded-report">
      <div className="cura-anomaly-ai-report">

        {/* HEADER */}

        <div className="cura-anomaly-ai-heading">
          <div>
            <span className="cura-anomaly-ai-eyebrow">
              ✦ CURA INTELLIGENCE
            </span>

            <h4>
              {report.title || "AI Diagnostic Report"}
            </h4>
          </div>

          <span className="cura-anomaly-ai-model">
            {report.model || "GEMINI"}
          </span>
        </div>

        {/* ANALYSIS */}

        <section className="cura-anomaly-report-section">
          <span className="cura-anomaly-section-label">
            ANALYSIS
          </span>

          <p>
            {report.summary || "No summary available."}
          </p>
        </section>

        {/* POSSIBLE CAUSES */}

        <section className="cura-anomaly-report-section">
          <span className="cura-anomaly-section-label">
            POSSIBLE CAUSES
          </span>

          {report.possibleCauses?.length > 0 ? (
            <div className="cura-anomaly-causes">
              {report.possibleCauses.map((item, index) => (
                <div
                  className="cura-anomaly-cause"
                  key={index}
                >
                  <div className="cura-anomaly-cause-heading">
                    <strong>{item.cause}</strong>

                    <span
                      className={`cura-anomaly-likelihood is-${
                        item.likelihood || "low"
                      }`}
                    >
                      {item.likelihood || "unknown"} likelihood
                    </span>
                  </div>

                  <p>{item.reasoning}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="cura-anomaly-muted">
              No possible causes were returned.
            </p>
          )}
        </section>

        {/* RECOMMENDED ACTIONS */}

        <section className="cura-anomaly-report-section">
          <span className="cura-anomaly-section-label">
            RECOMMENDED ACTIONS
          </span>

          {report.recommendedActions?.length > 0 ? (
            <div className="cura-anomaly-actions-list">
              {report.recommendedActions.map(
                (action, index) => (
                  <div
                    className="cura-anomaly-action"
                    key={index}
                  >
                    <span>{index + 1}</span>
                    <p>{action}</p>
                  </div>
                )
              )}
            </div>
          ) : (
            <p className="cura-anomaly-muted">
              No recommended actions available.
            </p>
          )}
        </section>

        {/* IMPACT */}

        <section className="cura-anomaly-report-section">
          <span className="cura-anomaly-section-label">
            POTENTIAL IMPACT
          </span>

          <p>
            {report.impact || "No impact assessment available."}
          </p>
        </section>

        {/* AI ASSESSMENT */}

        <div className="cura-anomaly-assessment">
          <div>
            <span>AI Confidence</span>

            <strong className={`is-${report.confidence || "low"}`}>
              {report.confidence || "Unknown"}
            </strong>
          </div>

          <div>
            <span>AI Severity Assessment</span>

            <strong
              className={getSeverityClass(
                report.severityAssessment
              )}
            >
              {report.severityAssessment || "Unknown"}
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

        {/* FOOTER */}

        <div className="cura-anomaly-report-footer">
          <span>
            Generated {formatTimestamp(report.generatedAt)}
          </span>

          <span>{report.model || "Gemini"}</span>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   REPORT HISTORY CARD
========================================================= */

function ReportHistoryCard({
  event,
  expanded,
  onToggle,
}) {
  const report = event.aiReport || {};

  return (
    <article
      className={`cura-anomaly-event ${getSeverityClass(
        event.severity
      )}`}
    >
      {/* HEADER */}

      <div className="cura-anomaly-event-top">
        <div className="cura-anomaly-event-title">
          <div className="cura-anomaly-event-icon">
            ✦
          </div>

          <div>
            <strong>
              {report.title ||
                event.metricLabel ||
                event.metricKey}
            </strong>

            <span>
              {event.deviceName || event.deviceId}
              {" · "}
              {event.sensorName || event.sensorId}
            </span>
          </div>
        </div>

        <SeverityBadge severity={event.severity} />
      </div>

      {/* TIMESTAMPS */}

      <div className="cura-report-history-timestamps">
        <div>
          <span>REPORT GENERATED</span>
          <strong>
            {formatTimestamp(report.generatedAt)}
          </strong>
        </div>

        <div>
          <span>FIRST DETECTED</span>
          <strong>
            {formatTimestamp(event.firstDetectedAt)}
          </strong>
        </div>

        <div>
          <span>LAST DETECTED</span>
          <strong>
            {formatTimestamp(event.lastDetectedAt)}
          </strong>
        </div>
      </div>

      {/* SENSOR VALUES */}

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

      {/* EVENT INFORMATION */}

      <div className="cura-anomaly-event-meta">
        <span>
          <i
            className={
              event.status === "active"
                ? "is-active"
                : "is-resolved"
            }
          />

          {event.status || "Unknown"}
        </span>

        <span>
          {event.occurrences || 1} occurrence(s)
        </span>

        <span>
          {event.metricLabel || event.metricKey}
        </span>
      </div>

      {/* SAVED REPORT */}

      <div className="cura-anomaly-report-preview">
        <div className="cura-anomaly-report-preview-copy">
          <span>✦</span>

          <div>
            <strong>Saved AI Diagnostic Report</strong>

            <span className="cura-anomaly-report-status is-generated">
              <i />
              Stored in CURA Cloud
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
        >
          {expanded ? "Hide report" : "View full report"}

          <span>{expanded ? "−" : "+"}</span>
        </button>
      </div>

      {/* EXPANDED REPORT */}

      {expanded && (
        <ReportDetails report={report} />
      )}
    </article>
  );
}

/* =========================================================
   AI REPORT HISTORY PAGE
========================================================= */

export default function AnomalyReportHistory() {
  const [reports, setReports] = useState([]);

  const [severity, setSeverity] = useState("all");

  const [page, setPage] = useState(1);

  const [total, setTotal] = useState(0);

  const [totalPages, setTotalPages] = useState(1);

  const [expandedId, setExpandedId] = useState(null);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  /* =======================================================
     FETCH SAVED REPORTS
  ======================================================= */

  const fetchReports = useCallback(
    async (manual = false) => {
      if (manual) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        setError("");

        const params = new URLSearchParams({
          status: "all",
          reportStatus: "generated",
          page: String(page),
          limit: String(PAGE_SIZE),
        });

        if (severity !== "all") {
          params.set("severity", severity);
        }

        const response = await fetch(
          `${API_URL}/api/anomalies?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        const result = await response.json().catch(
          () => ({})
        );

        if (response.status === 401) {
          throw new Error(
            "Your session has expired. Please sign in again."
          );
        }

        if (!response.ok || !result.success) {
          throw new Error(
            result.message ||
              "Unable to load saved AI reports."
          );
        }

        const data = Array.isArray(result.data)
          ? result.data
          : [];

        setReports(data);

        setTotal(
          result.pagination?.total ?? data.length
        );

        setTotalPages(
          Math.max(
            1,
            result.pagination?.totalPages || 1
          )
        );

        setExpandedId((current) =>
          data.some(
            (item) => String(item._id) === current
          )
            ? current
            : null
        );

      } catch (fetchError) {
        console.error(
          "[CURA] Report history request failed:",
          fetchError.message
        );

        setError(
          fetchError.message ||
            "Unable to load report history."
        );

      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, severity]
  );

  /* =======================================================
     INITIAL LOAD
  ======================================================= */

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  /* =======================================================
     FILTER
  ======================================================= */

  function changeSeverity(value) {
    setSeverity(value);
    setPage(1);
    setExpandedId(null);
  }

  /* =======================================================
     EXPAND / COLLAPSE
  ======================================================= */

  function toggleReport(id) {
    setExpandedId((current) =>
      current === id ? null : id
    );
  }

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section className="cura-report-history-page">

      {/* HEADER */}

      <header className="cura-report-history-header">
        <div>
          <span className="cura-report-history-eyebrow">
            CURA INTELLIGENCE
          </span>

          <h1>AI Report History</h1>

          <p>
            Access your previously generated anomaly reports
            and track when each anomaly was detected.
          </p>
        </div>

        <button
          type="button"
          className="cura-anomaly-refresh"
          onClick={() => fetchReports(true)}
          disabled={refreshing}
        >
          <span className={refreshing ? "is-spinning" : ""}>
            ↻
          </span>

          Refresh history
        </button>
      </header>

      {/* SUMMARY */}

      <div className="cura-anomaly-summary">
        <div>
          <span>REPORTS STORED</span>
          <strong>{total}</strong>
        </div>

        <div>
          <span>SHOWING</span>
          <strong>{reports.length}</strong>
        </div>

        <div>
          <span>PAGE</span>
          <strong>
            {page} / {totalPages}
          </strong>
        </div>
      </div>

      {/* FILTERS */}

      <div className="cura-anomaly-toolbar">
        <div className="cura-report-history-filters">
          {["all", "critical", "high", "warning"].map(
            (value) => (
              <button
                type="button"
                key={value}
                className={
                  severity === value ? "is-active" : ""
                }
                onClick={() => changeSeverity(value)}
                aria-pressed={severity === value}
              >
                {value === "all"
                  ? "All severity"
                  : value}
              </button>
            )
          )}
        </div>

        <span className="cura-report-history-note">
          Newest reports first
        </span>
      </div>

      {/* ERROR */}

      {error && (
        <div className="cura-anomaly-error">
          <span>!</span>

          <div>
            <strong>
              Unable to load report history
            </strong>

            <p>{error}</p>
          </div>

          <button
            type="button"
            onClick={() => fetchReports(true)}
          >
            Retry
          </button>
        </div>
      )}

      {/* LOADING */}

      {loading ? (
        <div className="cura-anomaly-loading">
          <span className="cura-anomaly-spinner" />

          <strong>Loading saved reports</strong>

          <p>
            Fetching your AI diagnostic history from CURA Cloud.
          </p>
        </div>
      ) : reports.length > 0 ? (
        <div className="cura-anomaly-event-list">
          {reports.map((event) => (
            <ReportHistoryCard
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
        <div className="cura-report-history-empty">
          <span>✦</span>

          <strong>No saved AI reports yet</strong>

          <p>
            When CURA detects an anomaly and Gemini
            generates its diagnostic report, it will
            automatically appear here with its timestamps.
          </p>
        </div>
      ) : null}

      {/* PAGINATION */}

      <footer className="cura-report-history-pagination">
        <span>
          {total === 0
            ? "No reports stored"
            : `Showing ${
                (page - 1) * PAGE_SIZE + 1
              }–${Math.min(
                page * PAGE_SIZE,
                total
              )} of ${total} reports`}
        </span>

        <div>
          <button
            type="button"
            onClick={() =>
              setPage((current) =>
                Math.max(1, current - 1)
              )
            }
            disabled={page <= 1 || loading}
          >
            Previous
          </button>

          <button
            type="button"
            onClick={() =>
              setPage((current) =>
                Math.min(totalPages, current + 1)
              )
            }
            disabled={page >= totalPages || loading}
          >
            Next
          </button>
        </div>
      </footer>
    </section>
  );
}