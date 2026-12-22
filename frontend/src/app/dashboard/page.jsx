
"use client";

import { useMemo, useState } from "react";

const navigation = [
  {
    heading: "WORKSPACE",
    items: [
      { label: "Overview", icon: "dashboard" },
      { label: "Devices", icon: "router" },
      { label: "Live Monitoring", icon: "monitoring" },
      { label: "Analytics", icon: "analytics" },
      { label: "Alerts", icon: "notifications", count: 7 },
      { label: "Automations", icon: "bolt" },
      { label: "Integrations", icon: "hub" },
    ],
  },
  {
    heading: "WORKSPACE SETTINGS",
    items: [
      { label: "Team & Access", icon: "users" },
      { label: "Settings", icon: "settings" },
    ],
  },
];

const devices = [
  {
    name: "DHT11 Temperature Sensor",
    id: "esp8266-001",
    type: "Temperature & Humidity",
    location: "Plant Alpha • Bay A-12",
    status: "Online",
    lastSeen: "12s ago",
    temperature: "21°C",
    humidity: "53%",
  },
  {
    name: "ESP32 Environmental Monitor",
    id: "CURA-ESP-018",
    type: "Multi-Sensor Node",
    location: "Plant Alpha • Cleanroom 1",
    status: "Online",
    lastSeen: "28s ago",
    temperature: "24.6°C",
    humidity: "54.2%",
  },
  {
    name: "Warehouse Temperature Monitor",
    id: "CURA-WTM-109",
    type: "Thermal Probe",
    location: "Warehouse B • Cold Bay 2",
    status: "Warning",
    lastSeen: "2m ago",
    temperature: "38.2°C",
    humidity: "42%",
  },
  {
    name: "Industrial Sensor Unit",
    id: "CURA-IND-004",
    type: "PLC Gateway",
    location: "Plant Alpha • Line 04",
    status: "Offline",
    lastSeen: "14m ago",
    temperature: "—",
    humidity: "—",
  },
];

const alerts = [
  {
    severity: "Critical",
    title: "Temperature exceeded 38.0°C threshold",
    description: "Warehouse Temperature Monitor • Cold Bay 2",
    state: "Open",
    time: "2m ago",
  },
  {
    severity: "Warning",
    title: "Humidity dropped below 35.0% RH",
    description: "Greenhouse Humidity Sensor • Zone C",
    state: "Acknowledged",
    time: "11m ago",
  },
  {
    severity: "Critical",
    title: "Gateway heartbeat timeout (900s)",
    description: "Industrial Sensor Unit • Line 04",
    state: "Open",
    time: "14m ago",
  },
];

const healthItems = [
  { label: "MQTT Ingestion Broker", value: "99.98%", width: "99%", tone: "green" },
  { label: "Automation Rule Engine", value: "99.94%", width: "98%", tone: "green" },
  { label: "Time-Series Storage", value: "68.4% used", width: "68%", tone: "orange" },
];

function CuraLogo() {
  return (
    <div className="db-brand">
      <svg
        className="db-brand-symbol"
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

      <div className="db-brand-text">
        <strong>CURA</strong>
        <span>CLOUD</span>
      </div>
    </div>
  );
}

function Icon({ name, size = 18 }) {
  const icons = {
    dashboard: <><rect x="3" y="3" width="11" height="11" rx="2" /><rect x="18" y="3" width="11" height="7" rx="2" /><rect x="18" y="14" width="11" height="15" rx="2" /><rect x="3" y="18" width="11" height="11" rx="2" /></>,
    router: <><rect x="4" y="10" width="24" height="13" rx="3" /><path d="M10 10V6m12 4V6M9 17h.01M15 17h.01M21 17h.01" /></>,
    monitoring: <path d="M3 16h6l3-9 5 18 4-9h8" />,
    analytics: <><path d="M4 26V4m0 22h25" /><path d="m8 19 6-6 5 3 8-10" /></>,
    notifications: <><path d="M25 12a9 9 0 0 0-18 0c0 9-3 9-3 11h24c0-2-3-2-3-11Z" /><path d="M13 27h6" /></>,
    bolt: <path d="m18 2-13 17h9l-1 11 14-18h-9V2Z" />,
    hub: <><circle cx="16" cy="16" r="4" /><circle cx="6" cy="6" r="3" /><circle cx="26" cy="6" r="3" /><circle cx="6" cy="26" r="3" /><circle cx="26" cy="26" r="3" /><path d="m8 8 5 5m11-5-5 5M8 24l5-5m11 5-5-5" /></>,
    users: <><circle cx="12" cy="10" r="4" /><path d="M4 27v-3a8 8 0 0 1 16 0v3H4Z" /><path d="M21 6a4 4 0 0 1 0 8m3 4a7 7 0 0 1 4 6v3h-5" /></>,
    settings: <><circle cx="16" cy="16" r="4" /><path d="m19 3 .8 3.1 2.8 1.2 2.9-1 2.2 3.8-2.2 2.2v3l2.2 2.2-2.2 3.8-2.9-1-2.8 1.2L19 25h-6l-.8-3.2-2.8-1.2-2.9 1L4.3 18l2.2-2.2v-3L4.3 10l2.2-3.8 2.9 1 2.8-1.2L13 3h6Z" transform="translate(0 2) scale(.9)" /></>,
    search: <><circle cx="13.5" cy="13.5" r="8" /><path d="m20 20 7 7" /></>,
    cloud: <path d="M8 24a7 7 0 1 1 1-14 9 9 0 0 1 17 3 6 6 0 0 1-1 11H8Z" />,
    check: <><circle cx="16" cy="16" r="12" /><path d="m10 16 4 4 8-9" /></>,
    cloudOff: <><path d="M5 7 27 25M8 24h16a6 6 0 0 0 3-11M8 10a7 7 0 0 0-1 14" /></>,
    warning: <><path d="m16 4 13 23H3L16 4Z" /><path d="M16 12v7m0 4h.01" /></>,
    error: <><circle cx="16" cy="16" r="12" /><path d="M16 9v8m0 4h.01" /></>,
    download: <><path d="M16 3v17m-7-7 7 7 7-7" /><path d="M5 24v4h22v-4" /></>,
    menu: <><path d="M4 7h24M4 16h24M4 25h24" /></>,
    close: <path d="m7 7 18 18M25 7 7 25" />,
    chevron: <path d="m7 11 9 9 9-9" />,
    logout: <><path d="M13 5H5v22h8" /><path d="M10 16h17m-6-6 6 6-6 6" /></>,
    more: <><circle cx="6" cy="16" r="1" /><circle cx="16" cy="16" r="1" /><circle cx="26" cy="16" r="1" /></>,
    calendar: <><rect x="3" y="5" width="26" height="24" rx="3" /><path d="M9 3v5m14-5v5M3 12h26" /></>,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name] || <circle cx="16" cy="16" r="10" />}
    </svg>
  );
}

function StatusBadge({ status }) {
  return (
    <span className={`db-status db-status-${status.toLowerCase()}`}>
      <i />
      {status}
    </span>
  );
}

function ActivityChart() {
  return (
    <div className="db-activity-chart">
      <svg
        viewBox="0 0 760 220"
        preserveAspectRatio="none"
        role="img"
        aria-label="Illustrative device telemetry activity over time"
      >
        <defs>
          <linearGradient id="dbActivityGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF4F00" stopOpacity=".28" />
            <stop offset="100%" stopColor="#FF4F00" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[20, 65, 110, 155, 190].map((y) => (
          <line
            key={y}
            x1="48"
            y1={y}
            x2="740"
            y2={y}
            stroke="#2C2D35"
            strokeWidth="1"
          />
        ))}

        <g fill="#8B8B94" fontSize="11" fontFamily="Inter">
          <text x="40" y="24" textAnchor="end">4,000</text>
          <text x="40" y="69" textAnchor="end">3,000</text>
          <text x="40" y="114" textAnchor="end">2,000</text>
          <text x="40" y="159" textAnchor="end">1,000</text>
        </g>

        <path
          d="M48 142 L105 126 L162 134 L219 108 L276 94 L333 102 L390 72 L447 64 L504 78 L561 52 L618 60 L675 44 L740 54 L740 190 L48 190Z"
          fill="url(#dbActivityGrad)"
        />

        <path
          d="M48 142 L105 126 L162 134 L219 108 L276 94 L333 102 L390 72 L447 64 L504 78 L561 52 L618 60 L675 44 L740 54"
          fill="none"
          stroke="#FF4F00"
          strokeWidth="2.5"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />

        <path
          d="M48 162 L105 158 L162 160 L219 150 L276 144 L333 148 L390 138 L447 134 L504 140 L561 132 L618 136 L675 128 L740 132"
          fill="none"
          stroke="#43C88A"
          strokeWidth="1.8"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />

        <circle cx="561" cy="52" r="5" fill="#FF4F00" stroke="#F5F5F5" strokeWidth="2" />
        <rect x="498" y="12" width="126" height="28" rx="5" fill="#25262C" stroke="#2C2D35" />
        <text x="561" y="30" textAnchor="middle" fill="#F5F5F5" fontSize="11" fontFamily="monospace">
          3,280 msg/min
        </text>

        <g fill="#8B8B94" fontSize="11" fontFamily="Inter">
          <text x="48" y="210">00:00</text>
          <text x="190" y="210">04:00</text>
          <text x="333" y="210">08:00</text>
          <text x="476" y="210">12:00</text>
          <text x="618" y="210">16:00</text>
          <text x="740" y="210" textAnchor="end">20:00</text>
        </g>
      </svg>
    </div>
  );
}

function DistributionChart() {
  return (
    <div className="db-donut-wrap">
      <svg viewBox="0 0 168 168" className="db-donut">
        <circle cx="84" cy="84" r="64" fill="none" stroke="#25262C" strokeWidth="18" />
        <circle
          cx="84" cy="84" r="64"
          fill="none" stroke="#43C88A" strokeWidth="18"
          strokeDasharray="364 402"
          transform="rotate(-90 84 84)"
        />
        <circle
          cx="84" cy="84" r="64"
          fill="none" stroke="#F5B544" strokeWidth="18"
          strokeDasharray="13 402"
          strokeDashoffset="-364"
          transform="rotate(-90 84 84)"
        />
        <circle
          cx="84" cy="84" r="64"
          fill="none" stroke="#71717A" strokeWidth="18"
          strokeDasharray="25 402"
          strokeDashoffset="-377"
          transform="rotate(-90 84 84)"
        />
        <text x="84" y="80" textAnchor="middle" fill="#F5F5F5" fontSize="24" fontWeight="700" fontFamily="Manrope">
          90.6%
        </text>
        <text x="84" y="99" textAnchor="middle" fill="#A1A1AA" fontSize="11" fontFamily="Inter">
          Healthy Fleet
        </text>
      </svg>
    </div>
  );
}

function DashboardCard({ title, subtitle, action, children, className = "" }) {
  return (
    <section className={`db-card ${className}`}>
      <div className="db-card-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function DashboardOverview() {
  const [activeNav, setActiveNav] = useState("Overview");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [timeRange, setTimeRange] = useState("Last 24 Hours");
  const [chartRange, setChartRange] = useState("24 Hours");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [isSigningOut, setIsSigningOut] = useState(false);

  // REAL JWT LOGOUT
  async function handleLogout() {
    if (isSigningOut) return;

    setIsSigningOut(true);

    try {
      const API_URL = (
        process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
      ).replace(/\/+$/, "");

      const response = await fetch(API_URL + "/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to sign out. Please try again."
        );
      }

      window.location.replace("/login");
    } catch (error) {
      const message =
        error instanceof TypeError
          ? "Unable to reach the CURA server. Please try again."
          : error.message || "Sign out failed.";

      setNotice(message);
      setIsSigningOut(false);
    }
  }

  const filteredDevices = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return devices;

    return devices.filter((device) =>
      [
        device.name,
        device.id,
        device.type,
        device.location,
        device.status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [search]);

  function handleNavigation(label) {
    setActiveNav(label);
    setMobileSidebarOpen(false);

    if (label !== "Overview") {
      setNotice(`${label} screen will be built next.`);
      window.setTimeout(() => setNotice(""), 3000);
    } else {
      setNotice("");
    }
  }

  function exportSummary() {
    const rows = [
      ["Device Name", "Device ID", "Device Type", "Location", "Status", "Last Seen"],
      ...devices.map((device) => [
        device.name,
        device.id,
        device.type,
        device.location,
        device.status,
        device.lastSeen,
      ]),
    ];

    const csv = rows
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "cura-device-summary.csv";
    link.click();

    URL.revokeObjectURL(url);
    setNotice("Device summary exported.");
    window.setTimeout(() => setNotice(""), 3000);
  }

  return (
    <main className="cura-dashboard">
      {mobileSidebarOpen && (
        <button
          type="button"
          className="db-mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`db-sidebar ${mobileSidebarOpen ? "db-sidebar-open" : ""}`}>
        <div className="db-sidebar-main">
          <a href="/dashboard" className="db-logo-link">
            <CuraLogo />
          </a>

          <label className="db-workspace-select">
            <span className="db-sr-only">Select workspace</span>
            <select defaultValue="plant-alpha">
              <option value="plant-alpha">Plant Alpha — North</option>
              <option value="warehouse-b">Warehouse B — Logistics</option>
              <option value="greenhouse">Greenhouse Hub — East</option>
            </select>
            <Icon name="chevron" size={15} />
          </label>

          <nav className="db-navigation" aria-label="Dashboard navigation">
            {navigation.map((group) => (
              <div className="db-nav-group" key={group.heading}>
                <h2>{group.heading}</h2>

                {group.items.map((item) => (
                  <button
                    type="button"
                    key={item.label}
                    onClick={() => handleNavigation(item.label)}
                    className={`db-nav-item ${activeNav === item.label ? "active" : ""}`}
                  >
                    <span className="db-nav-item-label">
                      <Icon name={item.icon} size={17} />
                      <span>{item.label}</span>
                    </span>

                    {item.count && (
                      <span className="db-nav-count">{item.count}</span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </nav>
        </div>

        <div className="db-sidebar-footer">
          <span>v2.4.1 Cloud · Demo Mode</span>
          <button
            type="button"
            onClick={handleLogout}
            disabled={isSigningOut}
          >
            <Icon name="logout" size={15} />
            {isSigningOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </aside>

      {/* Main application */}
      <div className="db-main-column">
        {/* Topbar */}
        <header className="db-topbar">
          <div className="db-topbar-left">
            <button
              type="button"
              className="db-menu-button"
              aria-label="Open navigation"
              onClick={() => setMobileSidebarOpen(true)}
            >
              <Icon name="menu" size={19} />
            </button>

            <div className="db-breadcrumb">
              <span>CURA Cloud</span>
              <span className="db-breadcrumb-separator">/</span>
              <strong>Overview</strong>
            </div>
          </div>

          <div className="db-topbar-actions">
            <label className="db-search">
              <Icon name="search" size={16} />
              <input
                type="search"
                placeholder="Search devices, IDs, alerts..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>

            <span className="db-cloud-status">
              <Icon name="cloud" size={14} />
              Demo Mode
            </span>

            <div className="db-menu-container">
              <button
                type="button"
                className={`db-icon-button ${notificationOpen ? "selected" : ""}`}
                aria-label="Toggle notifications"
                onClick={() => {
                  setNotificationOpen(!notificationOpen);
                  setProfileOpen(false);
                }}
              >
                <Icon name="notifications" size={18} />
                <i />
              </button>

              {notificationOpen && (
                <div className="db-popover db-notification-menu">
                  <div className="db-popover-heading">
                    <strong>Active Alerts (7)</strong>
                    <button type="button" onClick={() => handleNavigation("Alerts")}>View all</button>
                  </div>
                  <div className="db-notification-item">
                    <strong>High Temperature Threshold</strong>
                    <span>Warehouse Temp Monitor • 2m ago</span>
                  </div>
                  <div className="db-notification-item">
                    <strong>Device Heartbeat Lost</strong>
                    <span>Industrial Sensor Unit 04 • 14m ago</span>
                  </div>
                </div>
              )}
            </div>

            <div className="db-menu-container">
              <button
                type="button"
                className="db-profile-button"
                aria-expanded={profileOpen}
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setNotificationOpen(false);
                }}
              >
                <span className="db-avatar">CU</span>
                <span className="db-profile-name">Workspace Owner</span>
                <Icon name="chevron" size={15} />
              </button>

              {profileOpen && (
                <div className="db-popover db-profile-menu">
                  <button type="button" onClick={() => handleNavigation("Settings")}>
                    <Icon name="settings" size={16} />
                    Account Settings
                  </button>
                  <button type="button" onClick={() => handleNavigation("Team & Access")}>
                    <Icon name="users" size={16} />
                    Workspace Members
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={isSigningOut}
                  >
                    <Icon name="logout" size={16} />
                    {isSigningOut ? "Signing out..." : "Sign Out"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Workspace content */}
        <div className="db-content">
          <div className="db-page-heading">
            <div>
              <div className="db-workspace-meta">
                <span className="db-workspace-id">WS-ALPHA-01</span>
                <span>One Platform. Every Connection.</span>
                <span className="db-demo-label">SAMPLE DATA</span>
              </div>

              <h1>Operations Overview</h1>
              <p>
                Real-time health, telemetry throughput, and incident status across your connected fleet.
              </p>
            </div>

            <div className="db-page-actions">
              <label className="db-sr-only" htmlFor="db-time-range">Time range</label>
              <select
                id="db-time-range"
                value={timeRange}
                onChange={(event) => setTimeRange(event.target.value)}
              >
                <option>Last 24 Hours</option>
                <option>Last 1 Hour</option>
                <option>Last 7 Days</option>
                <option>Last 30 Days</option>
              </select>

              <button
                type="button"
                className="db-export-button"
                onClick={exportSummary}
              >
                <Icon name="download" size={17} />
                Export Summary
              </button>
            </div>
          </div>

          {/* KPI cards */}
          <section className="db-kpi-grid" aria-label="Key Performance Indicators">
            <article className="db-kpi-card">
              <div className="db-kpi-top">
                <span>Total Devices</span>
                <Icon name="router" size={20} />
              </div>
              <div className="db-kpi-bottom">
                <strong>128</strong>
                <small className="positive">+4 this wk</small>
              </div>
            </article>

            <article className="db-kpi-card">
              <div className="db-kpi-top">
                <span>Online</span>
                <Icon name="check" size={20} className="green" />
              </div>
              <div className="db-kpi-bottom">
                <strong>116</strong>
                <small className="positive">90.6%</small>
              </div>
            </article>

            <article className="db-kpi-card">
              <div className="db-kpi-top">
                <span>Offline</span>
                <Icon name="cloudOff" size={20} />
              </div>
              <div className="db-kpi-bottom">
                <strong>8</strong>
                <small>6.3%</small>
              </div>
            </article>

            <article className="db-kpi-card">
              <div className="db-kpi-top">
                <span>Warning</span>
                <Icon name="warning" size={20} className="yellow" />
              </div>
              <div className="db-kpi-bottom">
                <strong>4</strong>
                <small className="warning-text">Threshold</small>
              </div>
            </article>

            <article className="db-kpi-card">
              <div className="db-kpi-top">
                <span>Active Alerts</span>
                <Icon name="notifications" size={20} className="red" />
              </div>
              <div className="db-kpi-bottom">
                <strong>7</strong>
                <small className="critical-text">2 Critical</small>
              </div>
            </article>
          </section>

          {/* Activity chart and distribution */}
          <section className="db-analytics-grid">
            <DashboardCard
              title="Device Activity & Telemetry Throughput"
              subtitle="Messages per minute across connected sensors (msg/min)"
              className="db-activity-card"
              action={
                <div className="db-chart-tabs" role="group" aria-label="Activity timeframe">
                  {["1 Hour", "24 Hours", "7 Days", "30 Days"].map((range) => (
                    <button
                      type="button"
                      key={range}
                      className={chartRange === range ? "active" : ""}
                      onClick={() => setChartRange(range)}
                    >
                      {range}
                    </button>
                  ))}
                </div>
              }
            >
              <ActivityChart />
              <div className="db-chart-legend">
                <span><i className="orange-line" /> Total Telemetry (msg/min)</span>
                <span><i className="green-line" /> Verified MQTT Payloads</span>
                <small>Peak: 3,420 msg/min at 18:15</small>
              </div>
            </DashboardCard>

            <DashboardCard
              title="Device Distribution"
              subtitle="Fleet connectivity breakdown (128 total)"
              className="db-distribution-card"
            >
              <DistributionChart />

              <div className="db-distribution-legend">
                <div>
                  <span><i className="green-dot" /> Online</span>
                  <strong>116 devices</strong>
                </div>
                <div>
                  <span><i className="yellow-dot" /> Warning</span>
                  <strong>4 devices</strong>
                </div>
                <div>
                  <span><i className="grey-dot" /> Offline</span>
                  <strong>8 devices</strong>
                </div>
              </div>
            </DashboardCard>
          </section>

          {/* Alerts and platform health */}
          <section className="db-incidents-grid">
            <DashboardCard
              title="Recent Alerts"
              subtitle="Latest incidents requiring operator review"
              className="db-alerts-card"
              action={
                <button
                  type="button"
                  className="db-card-action"
                  onClick={() => handleNavigation("Alerts")}
                >
                  View all alerts
                </button>
              }
            >
              <div className="db-alert-list">
                {alerts.map((alert) => (
                  <div className="db-alert-row" key={alert.title}>
                    <span className={`db-alert-severity ${alert.severity.toLowerCase()}`}>
                      <Icon name={alert.severity === "Critical" ? "error" : "warning"} size={13} />
                      {alert.severity}
                    </span>

                    <div className="db-alert-description">
                      <strong>{alert.title}</strong>
                      <span>{alert.description}</span>
                    </div>

                    <div className="db-alert-time">
                      <strong className={alert.severity === "Warning" ? "warning-text" : "critical-text"}>
                        {alert.state}
                      </strong>
                      <span>{alert.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            </DashboardCard>

            <DashboardCard
              title="Platform Health"
              subtitle="Cloud ingestion & rule engine status"
              className="db-health-card"
            >
              <div className="db-health-list">
                {healthItems.map((item) => (
                  <div className="db-health-item" key={item.label}>
                    <div>
                      <span>{item.label}</span>
                      <strong className={item.tone === "orange" ? "warning-text" : "positive"}>
                        {item.value}
                      </strong>
                    </div>

                    <div className="db-health-track">
                      <span className={item.tone} style={{ width: item.width }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="db-api-latency">
                <span>API Latency (p95)</span>
                <strong>24 ms</strong>
              </div>
            </DashboardCard>
          </section>

          {/* Device table */}
          <DashboardCard
            title="Device Activity"
            subtitle="Recently active sensors and edge gateways"
            className="db-devices-card"
            action={
              <button
                type="button"
                className="db-card-action"
                onClick={() => handleNavigation("Devices")}
              >
                Manage all 128 devices
              </button>
            }
          >
            <div className="db-table-wrap">
              <table className="db-device-table">
                <thead>
                  <tr>
                    <th>Device Name</th>
                    <th>Device ID</th>
                    <th>Device Type</th>
                    <th>Location</th>
                    <th>Status</th>
                    <th className="right">Last Seen</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredDevices.length > 0 ? (
                    filteredDevices.map((device) => (
                      <tr key={device.id}>
                        <td>
                          <strong className="db-device-name">{device.name}</strong>
                          {device.id === "esp8266-001" && (
                            <span className="db-real-device-label">YOUR ESP8266</span>
                          )}
                        </td>
                        <td className="db-mono">{device.id}</td>
                        <td>{device.type}</td>
                        <td>{device.location}</td>
                        <td><StatusBadge status={device.status} /></td>
                        <td className="right">{device.lastSeen}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" className="db-empty-row">
                        No devices match your search.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </DashboardCard>

          <div className="db-content-footer">
            <span>CURA Cloud Platform</span>
            <span>Dashboard preview · Sample workspace data</span>
          </div>
        </div>
      </div>

      {notice && (
        <div className="db-toast" role="status">
          {notice}
        </div>
      )}
    </main>
  );
}