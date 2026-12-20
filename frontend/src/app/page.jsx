"use client";

import { useState } from "react";

const capabilities = [
  {
    icon: "router",
    title: "Unified Fleet Discovery",
    description:
      "Auto-register ESP32 nodes, DHT11 sensors, and industrial PLC gateways with instant online, warning, and offline visibility.",
    tone: "orange",
  },
  {
    icon: "monitoring",
    title: "Live Sensor Telemetry",
    description:
      "Stream temperature, humidity, and voltage readings with sub-second refresh, pause/resume controls, and historical drill-downs.",
    tone: "blue",
  },
  {
    icon: "notifications_active",
    title: "Threshold & Heartbeat Alerts",
    description:
      "Detect thermal spikes and dropped heartbeats immediately with severity-coded triage queues and one-click acknowledgement.",
    tone: "yellow",
  },
  {
    icon: "bolt",
    title: "Edge Automation Rules",
    description:
      "Build trigger-action workflows that dispatch webhooks, alert operators, or actuate cooling relays when limits are crossed.",
    tone: "green",
    id: "automations",
  },
  {
    icon: "hub",
    title: "Cloud & Webhook Integrations",
    description:
      "Sync telemetry to AWS IoT Core, Grafana, Slack, and custom REST endpoints with zero custom middleware.",
    tone: "neutral",
  },
  {
    icon: "shield_person",
    title: "Workspace Governance",
    description:
      "Organise multi-site workspaces and manage Admin, Operator, Technician, and Viewer access across teams.",
    tone: "neutral",
  },
];

const integrations = [
  "ESP32",
  "DHT11 / DHT22",
  "MQTT v5",
  "Modbus TCP",
  "AWS IoT Core",
  "Grafana",
  "Slack Webhooks",
  "REST API",
];


function CuraLogo({ footer = false }) {
  return (
    <span className={`cura-brand ${footer ? "cura-brand-footer" : ""}`}>
      <svg
        className="cura-brand-symbol"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M49 13 A26 26 0 1 0 49 51"
          stroke="currentColor"
          strokeWidth="5.5"
          strokeLinecap="butt"
        />
        <path
          d="M43 19 A19 19 0 1 0 43 45"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="butt"
        />
        <path
          d="M34 17 A16 16 0 0 1 34 47"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="butt"
        />
        <circle cx="32" cy="32" r="5" fill="#FF4F00" />
      </svg>

      <span className="cura-brand-copy">
        <span className="cura-brand-wordmark">
          CUR<span className="cura-brand-a">A</span>
        </span>
        <span className="cura-brand-tagline">
          IoT CLOUD PLATFORM
        </span>
      </span>
    </span>
  );
}



function Icon({ name, className = "" }) {
  const shapes = {
    arrow_forward: (
      <path d="M4 12h16m-6-6 6 6-6 6" />
    ),
    login: (
      <>
        <path d="M13 5h6v14h-6" />
        <path d="M3 12h13m-5-5 5 5-5 5" />
      </>
    ),
    router: (
      <>
        <rect x="4" y="10" width="24" height="13" rx="3" />
        <path d="M10 10V6m12 4V6M9 17h.01M14 17h.01M19 17h.01M24 17h.01" />
      </>
    ),
    monitoring: (
      <path d="M3 17h6l3-9 5 16 4-9h8" />
    ),
    notifications_active: (
      <>
        <path d="M25 12a9 9 0 0 0-18 0c0 9-3 9-3 11h24c0-2-3-2-3-11Z" />
        <path d="M13 27h6M16 5V3" />
      </>
    ),
    bolt: (
      <path d="M18 2 5 18h9l-1 12 14-18h-9l0-10Z" />
    ),
    hub: (
      <>
        <circle cx="16" cy="16" r="4" />
        <circle cx="6" cy="6" r="3" />
        <circle cx="26" cy="6" r="3" />
        <circle cx="6" cy="26" r="3" />
        <circle cx="26" cy="26" r="3" />
        <path d="m8 8 5 5m11-5-5 5M8 24l5-5m11 5-5-5" />
      </>
    ),
    shield_person: (
      <>
        <path d="M16 3 27 7v8c0 7-5 11-11 14C10 26 5 22 5 15V7l11-4Z" />
        <circle cx="16" cy="12" r="3" />
        <path d="M10.5 21a5.5 5.5 0 0 1 11 0" />
      </>
    ),
    check_circle: (
      <>
        <circle cx="16" cy="16" r="12" />
        <path d="m10 16 4 4 8-9" />
      </>
    ),
    thermostat: (
      <>
        <path d="M13 19V7a3 3 0 0 1 6 0v12a7 7 0 1 1-6 0Z" />
        <path d="M16 14v10" />
      </>
    ),
    memory: (
      <>
        <rect x="7" y="7" width="18" height="18" rx="3" />
        <path d="M11 3v4m5-4v4m5-4v4M11 25v4m5-4v4m5-4v4M3 11h4m-4 5h4m-4 5h4m18-10h4m-4 5h4m-4 5h4" />
      </>
    ),
  };

  return (
    <svg
      className={`cura-inline-icon ${className}`}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {shapes[name] || <circle cx="16" cy="16" r="10" />}
    </svg>
  );
}


function TelemetryChart() {
  return (
    <svg
      viewBox="0 0 480 120"
      className="hero-chart"
      role="img"
      aria-label="Illustrative telemetry throughput chart"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient
          id="heroChartGrad"
          x1="0"
          y1="0"
          x2="0"
          y2="1"
        >
          <stop offset="0%" stopColor="#FF4F00" stopOpacity="0.30" />
          <stop offset="100%" stopColor="#FF4F00" stopOpacity="0" />
        </linearGradient>
      </defs>

      <line
        x1="0"
        y1="30"
        x2="480"
        y2="30"
        stroke="#22232A"
        strokeDasharray="4 4"
      />
      <line
        x1="0"
        y1="65"
        x2="480"
        y2="65"
        stroke="#22232A"
        strokeDasharray="4 4"
      />
      <line
        x1="0"
        y1="100"
        x2="480"
        y2="100"
        stroke="#22232A"
        strokeDasharray="4 4"
      />

      <path
        d="M0,90 C40,86 70,58 110,64 C150,70 190,42 230,48 C270,54 310,28 350,36 C390,44 430,20 480,26 L480,120 L0,120 Z"
        fill="url(#heroChartGrad)"
      />

      <path
        d="M0,90 C40,86 70,58 110,64 C150,70 190,42 230,48 C270,54 310,28 350,36 C390,44 430,20 480,26"
        fill="none"
        stroke="#FF4F00"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      <circle cx="480" cy="26" r="4" fill="#FF6A29" />
    </svg>
  );
}

function DashboardPreview() {
  return (
    <div className="homepage-dashboard-preview">
      <div className="preview-topbar">
        <div className="preview-window-controls">
          <span className="preview-control red" />
          <span className="preview-control yellow" />
          <span className="preview-control green" />
          <span className="preview-title">
            Plant Alpha — North • Overview
          </span>
        </div>

        <span className="preview-live">
          <i />
          Live Stream
        </span>
      </div>

      <div className="preview-content">
        <div className="preview-kpi-grid">
          <div className="preview-kpi">
            <span>Connected Nodes</span>
            <div>
              <strong>128</strong>
              <small>116 online</small>
            </div>
          </div>

          <div className="preview-kpi">
            <span>Mean Temp</span>
            <div>
              <strong>24.6 °C</strong>
              <small>54.2% RH</small>
            </div>
          </div>

          <div className="preview-kpi">
            <span>Active Alerts</span>
            <div>
              <strong className="preview-alert-number">7</strong>
              <small className="preview-warning">2 critical</small>
            </div>
          </div>
        </div>

        <div className="preview-chart-card">
          <div className="preview-chart-heading">
            <span>Ingest Throughput (msg/s)</span>
            <small>Last 24h</small>
          </div>
          <TelemetryChart />
        </div>

        <div className="preview-device-list">
          <div className="preview-device-row">
            <div className="preview-device-info">
              <Icon name="thermostat" className="device-icon orange" />
              <div>
                <strong>DHT11 Temperature Sensor</strong>
                <small>esp8266-001</small>
              </div>
            </div>
            <span className="device-status">24.6 °C • Online</span>
          </div>

          <div className="preview-device-row">
            <div className="preview-device-info">
              <Icon name="memory" className="device-icon blue" />
              <div>
                <strong>ESP32 Environmental Monitor</strong>
                <small>CURA-ESP-018</small>
              </div>
            </div>
            <span className="device-status">54.2% RH • Online</span>
          </div>
        </div>
      </div>

      <div className="preview-disclaimer">
        <span><i /> Illustrative dashboard preview</span>
        <span>Sample data</span>
      </div>
    </div>
  );
}

function TelemetryCode() {
  const payload = `{
  "device_id": "esp8266-001",
  "sensor": "DHT11",
  "temperature_c": 21,
  "humidity_percent": 53,
  "uptime_ms": 1043427
}`;

  return (
    <div className="telemetry-code-card">
      <div className="telemetry-code-top">
        <span>
          <i /> topic: cura/devices/+/telemetry
        </span>
        <span className="code-response">MQTT PAYLOAD</span>
      </div>

      <pre>
        <code>{payload}</code>
      </pre>
    </div>
  );
}

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <main className="cura-homepage">
      {/* Public Navigation */}
      <header className="homepage-header">
        <div className="homepage-nav-container">
          <a
            href="/"
            className="homepage-brand"
            aria-label="CURA Homepage"
          >
            <CuraLogo />
          </a>

          <button
            type="button"
            className={`homepage-menu-toggle ${menuOpen ? "active" : ""}`}
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((previous) => !previous)}
          >
            <span />
            <span />
            <span />
          </button>

          <nav
            className={`homepage-nav-links ${menuOpen ? "open" : ""}`}
            aria-label="Primary Site Navigation"
          >
            <a href="#platform" onClick={closeMenu}>Platform</a>
            <a href="#telemetry" onClick={closeMenu}>Telemetry</a>
            <a href="#automations" onClick={closeMenu}>Automations</a>
            <a href="#integrations" onClick={closeMenu}>Integrations</a>
          </nav>

          <div className="homepage-nav-actions">
            <a href="/login" className="homepage-signin">
              Sign In
            </a>

            <a href="/login" className="homepage-button homepage-button-primary homepage-button-small">
              Launch Console
              <Icon name="arrow_forward" />
            </a>
          </div>
        </div>
      </header>

      <div className="homepage-main">
        {/* Hero */}
        <section className="homepage-hero">
          <div className="homepage-container homepage-hero-grid">
            <div className="homepage-hero-copy">
              <span className="homepage-eyebrow">
                <i />
                CURA Cloud Platform v2.4
              </span>

              <h1>
                One Platform.
                <br />
                <span>Every Connection.</span>
              </h1>

              <p className="homepage-hero-description">
                Connect, monitor, and manage your industrial IoT devices
                through a secure, intelligent cloud interface. Inspect live
                sensor telemetry, respond to threshold alerts, and automate
                edge workflows in real time.
              </p>

              <div className="homepage-hero-actions">
                <a
                  href="/login"
                  className="homepage-button homepage-button-primary"
                >
                  Open Live Console
                  <Icon name="arrow_forward" />
                </a>

                <a
                  href="/login"
                  className="homepage-button homepage-button-secondary"
                >
                  <Icon name="login" />
                  Sign In to Workspace
                </a>
              </div>

              <div className="homepage-metrics">
                <div>
                  <strong>99.94%</strong>
                  <span>Cloud Uptime SLA</span>
                </div>
                <div>
                  <strong>&lt; 42ms</strong>
                  <span>Telemetry Latency</span>
                </div>
                <div>
                  <strong>TLS 1.3</strong>
                  <span>Encrypted MQTT</span>
                </div>
              </div>
            </div>

            <div className="homepage-hero-visual">
              <DashboardPreview />
            </div>
          </div>
        </section>

        {/* Core Capabilities */}
        <section className="homepage-capabilities" id="platform">
          <div className="homepage-container">
            <div className="homepage-section-heading">
              <div>
                <span className="homepage-section-kicker">
                  Operational Architecture
                </span>
                <h2>Built for industrial clarity at scale</h2>
                <p>
                  Everything operators, hardware technicians, and IoT
                  developers need to monitor distributed hardware without
                  dashboard clutter.
                </p>
              </div>

              <a href="#telemetry" className="homepage-section-link">
                Explore Device Fleet
                <Icon name="arrow_forward" />
              </a>
            </div>

            <div className="homepage-capability-grid">
              {capabilities.map((item) => (
                <article
                  className="homepage-capability-card"
                  id={item.id}
                  key={item.title}
                >
                  <div className={`capability-icon ${item.tone}`}>
                    <Icon name={item.icon} />
                  </div>

                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Telemetry & Protocol */}
        <section className="homepage-telemetry" id="telemetry">
          <div className="homepage-container homepage-telemetry-grid">
            <div className="homepage-telemetry-copy">
              <span className="homepage-section-kicker">
                Developer-Ready Ingestion
              </span>

              <h2>Deterministic telemetry from edge to cloud</h2>

              <p>
                Every connected sensor publishes structured JSON payloads
                over MQTT or HTTPS. CURA validates incoming messages and
                makes device signals easier to understand.
              </p>

              <div className="homepage-telemetry-points">
                <div>
                  <Icon name="check_circle" />
                  <span>Native MQTT and REST ingestion endpoints</span>
                </div>
                <div>
                  <Icon name="check_circle" />
                  <span>Automatic unit normalisation</span>
                </div>
                <div>
                  <Icon name="check_circle" />
                  <span>Device-level message validation</span>
                </div>
              </div>
            </div>

            <TelemetryCode />
          </div>
        </section>

        {/* Supported Integrations */}
        <section
          className="homepage-integrations"
          id="integrations"
        >
          <div className="homepage-container">
            <span className="homepage-integrations-label">
              Supported Hardware &amp; Cloud Ecosystem
            </span>

            <div className="homepage-integration-list">
              {integrations.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="homepage-cta-section">
          <div className="homepage-container">
            <div className="homepage-cta">
              <div className="homepage-cta-copy">
                <span className="homepage-section-kicker">
                  YOUR DEVICES. ONE WORKSPACE.
                </span>

                <h2>Ready to unify your connected fleet?</h2>

                <p>
                  Jump straight into the CURA operations console or sign in
                  to your organisation workspace.
                </p>
              </div>

              <div className="homepage-cta-actions">
                <a
                  href="/login"
                  className="homepage-button homepage-button-secondary"
                >
                  Sign In
                </a>

                <a
                  href="/login"
                  className="homepage-button homepage-button-primary"
                >
                  Launch Console
                  <Icon name="arrow_forward" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="homepage-footer">
        <div className="homepage-container homepage-footer-inner">
          <a href="/" className="homepage-footer-brand">
            <CuraLogo footer />
            <span>One Platform. Every Connection.</span>
          </a>

          <nav
            className="homepage-footer-links"
            aria-label="Footer Navigation"
          >
            <a href="#platform">Overview</a>
            <a href="#platform">Devices</a>
            <a href="#telemetry">Live Monitoring</a>
            <a href="#automations">Alerts</a>
            <a href="#integrations">Settings</a>
          </nav>

          <span className="homepage-copyright">
            © 2026 CURA Cloud
          </span>
        </div>
      </footer>
    </main>
  );
}
