"use client";

import { useState } from "react";

import AnomalyReportsWidget from "./AnomalyReportsWidget";
import AnomalyReportHistory from "./AnomalyReportHistory";

/* =========================================================
   AI ANOMALY DETECTION CENTER
========================================================= */

export default function AnomalyDetectionCenter() {
  const [activeTab, setActiveTab] = useState("monitoring");

  return (
    <main className="cura-anomaly-center">

      {/* PAGE HEADER */}

      <header className="cura-anomaly-center-header">
        <div>
          <span className="cura-anomaly-center-eyebrow">
            CURA INTELLIGENCE
          </span>

          <h1>AI Anomaly Detection</h1>

          <p>
            Monitor sensor anomalies and access your
            historical AI diagnostic reports.
          </p>
        </div>
      </header>

      {/* TABS */}

      <nav
        className="cura-anomaly-center-tabs"
        aria-label="Anomaly detection sections"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          id="cura-anomaly-tab-monitoring"
          aria-controls="cura-anomaly-panel-monitoring"
          aria-selected={activeTab === "monitoring"}
          className={
            activeTab === "monitoring" ? "is-active" : ""
          }
          onClick={() => setActiveTab("monitoring")}
        >
          <span className="cura-anomaly-tab-icon">
            ◉
          </span>

          <span>
            <strong>Live Monitoring</strong>
            <small>Current anomaly incidents</small>
          </span>
        </button>

        <button
          type="button"
          role="tab"
          id="cura-anomaly-tab-history"
          aria-controls="cura-anomaly-panel-history"
          aria-selected={activeTab === "history"}
          className={
            activeTab === "history" ? "is-active" : ""
          }
          onClick={() => setActiveTab("history")}
        >
          <span className="cura-anomaly-tab-icon">
            ◷
          </span>

          <span>
            <strong>Report History</strong>
            <small>Previously generated AI reports</small>
          </span>
        </button>
      </nav>

      {/* TAB CONTENT */}

      {activeTab === "monitoring" ? (
        <section
          role="tabpanel"
          id="cura-anomaly-panel-monitoring"
          aria-labelledby="cura-anomaly-tab-monitoring"
          className="cura-anomaly-center-panel"
        >
          <AnomalyReportsWidget />
        </section>
      ) : (
        <section
          role="tabpanel"
          id="cura-anomaly-panel-history"
          aria-labelledby="cura-anomaly-tab-history"
          className="cura-anomaly-center-panel"
        >
          <AnomalyReportHistory />
        </section>
      )}

    </main>
  );
}