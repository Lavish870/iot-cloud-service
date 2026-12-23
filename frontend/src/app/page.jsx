
"use client";

import CuraNavigation from "../components/CuraNavigation";
import CuraDashboardSidebar from "../components/CuraDashboardSidebar";

const capabilities = [
  {
    icon: "dashboard",
    number: "01",
    title: "Custom Dashboards",
    description:
      "Build your own IoT workspace with flexible drag-and-drop widgets. Arrange device metrics, telemetry charts and controls exactly how you need them.",
  },
  {
    icon: "brain",
    number: "02",
    title: "AI Anomaly Detection",
    description:
      "Identify unusual device behaviour and unexpected telemetry patterns with intelligent anomaly detection.",
  },
  {
    icon: "cloud",
    number: "03",
    title: "OTA Updates",
    description:
      "Manage over-the-air firmware updates for connected devices through a centralised cloud workflow.",
  },
  {
    icon: "key",
    number: "04",
    title: "API Key Management",
    description:
      "Manage API credentials and control how external applications connect to your IoT infrastructure.",
  },
];

const integrations = [
  "ESP32",
  "ESP8266",
  "DHT11 / DHT22",
  "MQTT",
  "HTTP",
  "REST API",
  "JSON",
  "MongoDB",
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
        />
        <path
          d="M43 19 A19 19 0 1 0 43 45"
          stroke="currentColor"
          strokeWidth="5"
        />
        <path
          d="M34 17 A16 16 0 0 1 34 47"
          stroke="currentColor"
          strokeWidth="4.5"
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
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,

    dashboard: (
      <>
        <rect x="3" y="3" width="11" height="11" rx="2" />
        <rect x="18" y="3" width="11" height="7" rx="2" />
        <rect x="18" y="14" width="11" height="15" rx="2" />
        <rect x="3" y="18" width="11" height="11" rx="2" />
      </>
    ),

    brain: (
      <>
        <path d="M16 4a5 5 0 0 0-9-1 5 5 0 0 0-3 8 5 5 0 0 0 2 9 5 5 0 0 0 10 2" />
        <path d="M16 4a5 5 0 0 1 9-1 5 5 0 0 1 3 8 5 5 0 0 1-2 9 5 5 0 0 1-10 2" />
        <path d="M16 4v24M8 10l5 3m-6 5 7-1m8-7-5 3m6 5-7-1" />
      </>
    ),

    cloud: (
      <>
        <path d="M8 24a7 7 0 1 1 1-14 9 9 0 0 1 17 3 6 6 0 0 1-1 11H8Z" />
        <path d="M16 13v9m-4-4 4 4 4-4" />
      </>
    ),

    key: (
      <>
        <circle cx="11" cy="16" r="7" />
        <path d="m16 11 12-8m-4 3 3 3m-7-1 3 3" />
      </>
    ),

    check: (
      <>
        <circle cx="16" cy="16" r="12" />
        <path d="m10 16 4 4 8-9" />
      </>
    ),

    router: (
      <>
        <rect x="4" y="10" width="24" height="13" rx="3" />
        <path d="M10 10V6m12 4V6M9 17h.01M15 17h.01M21 17h.01" />
      </>
    ),

    monitoring: (
      <path d="M3 17h6l3-9 5 16 4-9h8" />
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
      {shapes[name] || shapes.check}
    </svg>
  );
}

function TelemetryChart() {
  return (
    <svg
      viewBox="0 0 480 120"
      className="hero-chart"
      role="img"
      aria-label="Illustrative telemetry chart"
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
          <stop offset="0%" stopColor="#FF4F00" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#FF4F00" stopOpacity="0" />
        </linearGradient>
      </defs>

      {[30, 65, 100].map((y) => (
        <line
          key={y}
          x1="0"
          y1={y}
          x2="480"
          y2={y}
          stroke="#22232A"
          strokeDasharray="4 4"
        />
      ))}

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
            CURA — Device Overview
          </span>
        </div>

        <span className="preview-live">
          <i />
          Demo Preview
        </span>
      </div>

      <div className="preview-content">
        <div className="preview-kpi-grid">
          <div className="preview-kpi">
            <span>Connected Devices</span>
            <div>
              <strong>128</strong>
              <small>Sample</small>
            </div>
          </div>

          <div className="preview-kpi">
            <span>Online Devices</span>
            <div>
              <strong>116</strong>
              <small>Sample</small>
            </div>
          </div>

          <div className="preview-kpi">
            <span>Active Alerts</span>
            <div>
              <strong className="preview-alert-number">07</strong>
              <small className="preview-warning">Sample</small>
            </div>
          </div>
        </div>

        <div className="preview-chart-card">
          <div className="preview-chart-heading">
            <span>Device Telemetry</span>
            <small>Illustrative data</small>
          </div>

          <TelemetryChart />
        </div>

        <div className="preview-device-list">
          <div className="preview-device-row">
            <div className="preview-device-info">
              <Icon name="thermostat" className="device-icon orange" />
              <div>
                <strong>Temperature Sensor</strong>
                <small>ESP8266-001</small>
              </div>
            </div>

            <span className="device-status">Online</span>
          </div>

          <div className="preview-device-row">
            <div className="preview-device-info">
              <Icon name="router" className="device-icon orange" />
              <div>
                <strong>Environmental Monitor</strong>
                <small>CURA-ESP-018</small>
              </div>
            </div>

            <span className="device-status">Online</span>
          </div>
        </div>
      </div>

      <div className="preview-disclaimer">
        <span><i /> Illustrative dashboard preview</span>
        <span>Not live data</span>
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
          <i />
          topic: cura/devices/+/telemetry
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
  return (
    <main className="cura-homepage">

      {/* Public Header */}

      <header className="homepage-header">
        <div className="homepage-nav-container">

          <a
            href="/"
            className="homepage-brand"
            aria-label="CURA Homepage"
          >
            <CuraLogo />
          </a>

          <CuraNavigation />

          <div className="homepage-nav-actions">
            <a href="/login" className="homepage-signin">
              Sign In
            </a>

            <a
              href="/login"
              className="homepage-button homepage-button-primary homepage-button-small"
            >
              Launch Console
              <Icon name="arrow" />
            </a>
          </div>

        </div>
      </header>

      <div className="homepage-main">

        {/* Hero */}

        <section className="homepage-hero" id="home">
          <div className="homepage-container homepage-hero-grid">

            <div className="homepage-hero-copy">
              <span className="homepage-eyebrow">
                <i />
                Connected Intelligence Platform
              </span>

              <h1>
                One Platform.
                <br />
                <span>Every Connection.</span>
              </h1>

              <p className="homepage-hero-description">
                Connect, monitor and manage your IoT ecosystem
                through a unified cloud platform. Bring device
                telemetry, intelligent insights and device
                management into one workspace.
              </p>

              <div className="homepage-hero-actions">
                <a
                  href="/login"
                  className="homepage-button homepage-button-primary"
                >
                  Launch CURA
                  <Icon name="arrow" />
                </a>

                <a
                  href="#platform"
                  className="homepage-button homepage-button-secondary"
                >
                  Explore Platform
                </a>
              </div>

              <div className="homepage-metrics">
                <div>
                  <strong>04</strong>
                  <span>Core capabilities</span>
                </div>

                <div>
                  <strong>MQTT</strong>
                  <span>Device messaging</span>
                </div>

                <div>
                  <strong>REST</strong>
                  <span>API integration</span>
                </div>
              </div>
            </div>

            <div className="homepage-hero-visual">
              <DashboardPreview />
            </div>

          </div>
        </section>

        {/* Platform Features */}

        <section
          className="homepage-capabilities"
          id="platform"
        >
          <div className="homepage-container">

            <div className="homepage-section-heading">
              <div>
                <span className="homepage-section-kicker">
                  The CURA Platform
                </span>

                <h2>
                  Everything your IoT ecosystem needs.
                </h2>

                <p>
                  From visualising device data to managing
                  connected hardware, CURA brings essential
                  IoT capabilities together.
                </p>
              </div>
            </div>

            <div className="homepage-capability-grid">
              {capabilities.map((item) => (
                <article
                  className="homepage-capability-card"
                  key={item.number}
                >
                  <div className="capability-icon neutral">
                    <Icon name={item.icon} />
                  </div>

                  <span className="homepage-feature-number">
                    {item.number}
                  </span>

                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              ))}
            </div>

          </div>
        </section>

        {/* Telemetry */}

        <section
          className="homepage-telemetry"
          id="telemetry"
        >
          <div className="homepage-container homepage-telemetry-grid">

            <div className="homepage-telemetry-copy">
              <span className="homepage-section-kicker">
                Developer Ready
              </span>

              <h2>
                From edge devices to cloud intelligence.
              </h2>

              <p>
                Devices publish structured telemetry through
                messaging protocols. CURA provides a centralised
                workspace to visualise and manage the incoming
                information.
              </p>

              <div className="homepage-telemetry-points">
                <div>
                  <Icon name="check" />
                  <span>Structured device telemetry</span>
                </div>

                <div>
                  <Icon name="check" />
                  <span>Centralised device monitoring</span>
                </div>

                <div>
                  <Icon name="check" />
                  <span>Developer-friendly API workflows</span>
                </div>
              </div>
            </div>

            <TelemetryCode />

          </div>
        </section>

        {/* Integrations */}

        <section
          className="homepage-integrations"
          id="integrations"
        >
          <div className="homepage-container">

            <span className="homepage-integrations-label">
              IoT Hardware &amp; Technology Ecosystem
            </span>

            <div className="homepage-integration-list">
              {integrations.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>

          </div>
        </section>

        {/* CTA */}

        <section
          className="homepage-cta-section"
          id="launch"
        >
          <div className="homepage-container">

            <div className="homepage-cta">
              <div className="homepage-cta-copy">
                <span className="homepage-section-kicker">
                  YOUR DEVICES. ONE WORKSPACE.
                </span>

                <h2>
                  Ready to connect your world?
                </h2>

                <p>
                  Enter your CURA workspace and bring your
                  connected devices under one platform.
                </p>
              </div>

              <div className="homepage-cta-actions">
                <a
                  href="/login"
                  className="homepage-button homepage-button-primary"
                >
                  Launch CURA
                  <Icon name="arrow" />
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
            <a href="#home">Home</a>
            <a href="#platform">Platform</a>
            <a href="#telemetry">Telemetry</a>
            <a href="#integrations">Integrations</a>
            <a href="/login">Sign In</a>
          </nav>

          <span className="homepage-copyright">
            © 2026 CURA Cloud
          </span>

        </div>
      </footer>

    </main>
  );
}
