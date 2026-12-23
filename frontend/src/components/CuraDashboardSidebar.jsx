"use client";

import { useEffect, useRef, useState } from "react";

const workspaceOptions = [
  { value: "plant-alpha", label: "Plant Alpha — North" },
  { value: "warehouse-b", label: "Warehouse B — Logistics" },
  { value: "greenhouse", label: "Greenhouse Hub — East" },
];

const mainNavigation = [
  { label: "Overview", icon: "dashboard" },
  { label: "Devices", icon: "router" },
  { label: "Live Monitoring", icon: "monitoring" },
  { label: "Analytics", icon: "analytics" },
  { label: "Alerts", icon: "notifications", count: 7 },
  { label: "Automations", icon: "bolt" },
  { label: "Integrations", icon: "hub" },
];

const settingsNavigation = [
  { label: "Team & Access", icon: "users" },
  { label: "Settings", icon: "settings" },
];

function RailIcon({ name, size = 19 }) {
  const icons = {
    dashboard: (
      <>
        <rect x="3" y="3" width="11" height="11" rx="2" />
        <rect x="18" y="3" width="11" height="7" rx="2" />
        <rect x="18" y="14" width="11" height="15" rx="2" />
        <rect x="3" y="18" width="11" height="11" rx="2" />
      </>
    ),
    router: (
      <>
        <rect x="4" y="10" width="24" height="13" rx="3" />
        <path d="M10 10V6m12 4V6M9 17h.01M15 17h.01M21 17h.01" />
      </>
    ),
    monitoring: <path d="M3 16h6l3-9 5 18 4-9h8" />,
    analytics: (
      <>
        <path d="M4 26V4m0 22h25" />
        <path d="m8 19 6-6 5 3 8-10" />
      </>
    ),
    notifications: (
      <>
        <path d="M25 12a9 9 0 0 0-18 0c0 9-3 9-3 11h24c0-2-3-2-3-11Z" />
        <path d="M13 27h6" />
      </>
    ),
    bolt: <path d="m18 2-13 17h9l-1 11 14-18h-9V2Z" />,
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
    users: (
      <>
        <circle cx="12" cy="10" r="4" />
        <path d="M4 27v-3a8 8 0 0 1 16 0v3H4Z" />
        <path d="M21 6a4 4 0 0 1 0 8m3 4a7 7 0 0 1 4 6v3h-5" />
      </>
    ),
    settings: (
      <>
        <circle cx="16" cy="16" r="4" />
        <path
          d="m19 3 .8 3.1 2.8 1.2 2.9-1 2.2 3.8-2.2 2.2v3l2.2 2.2-2.2 3.8-2.9-1-2.8 1.2L19 25h-6l-.8-3.2-2.8-1.2-2.9 1L4.3 18l2.2-2.2v-3L4.3 10l2.2-3.8 2.9 1 2.8-1.2L13 3h6Z"
          transform="translate(0 2) scale(.9)"
        />
      </>
    ),
    more: (
      <>
        <circle cx="6" cy="16" r="1.5" />
        <circle cx="16" cy="16" r="1.5" />
        <circle cx="26" cy="16" r="1.5" />
      </>
    ),
    close: <path d="m7 7 18 18M25 7 7 25" />,
    chevron: <path d="m7 11 9 9 9-9" />,
    logout: (
      <>
        <path d="M13 5H5v22h8" />
        <path d="M10 16h17m-6-6 6 6-6 6" />
      </>
    ),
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

function CuraRailLogo() {
  return (
    <svg
      className="cura-rail-logo"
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
  );
}

export default function CuraDashboardSidebar({
  activeNav,
  onNavigate,
  onLogout,
  onClose,
  isSigningOut = false,
  isMobileOpen = false,
}) {
  const [openPanel, setOpenPanel] = useState("");
  const [selectedWorkspace, setSelectedWorkspace] =
    useState("plant-alpha");

  const sidebarRef = useRef(null);

  const isSettingsActive = settingsNavigation.some(
    (item) => item.label === activeNav
  );

  useEffect(() => {
    if (!openPanel && !isMobileOpen) return;

    function handlePointerDown(event) {
      if (
        sidebarRef.current &&
        !sidebarRef.current.contains(event.target)
      ) {
        setOpenPanel("");
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpenPanel("");
      }
    }

    document.addEventListener(
      "pointerdown",
      handlePointerDown
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handlePointerDown
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [openPanel, isMobileOpen]);

  function togglePanel(panel) {
    setOpenPanel((current) =>
      current === panel ? "" : panel
    );
  }

  function navigateTo(label) {
    setOpenPanel("");
    onNavigate(label);
  }

  function closeMobileSidebar() {
    setOpenPanel("");

    if (onClose) {
      onClose();
    }
  }

  return (
    <aside
      ref={sidebarRef}
      className={`cura-sidebar-rail ${
        isMobileOpen ? "is-mobile-open" : ""
      }`}
      aria-label="CURA dashboard sidebar"
    >
      <div className="cura-sidebar-track">

        {/* BRAND */}
        <a
          href="/dashboard"
          className="cura-sidebar-brand"
          aria-label="CURA Cloud Dashboard"
          title="CURA Cloud"
        >
          <CuraRailLogo />
        </a>

        {/* WORKSPACE */}
        <button
          type="button"
          className={`cura-sidebar-item ${
            openPanel === "workspace" ? "is-active" : ""
          }`}
          onClick={() => togglePanel("workspace")}
          aria-expanded={openPanel === "workspace"}
          title="Workspace"
        >
          <span className="cura-sidebar-item-icon">
            <RailIcon name="router" />
          </span>

          <span className="cura-sidebar-item-label">
            Workspace
          </span>

          <span className="cura-sidebar-workspace-dot" />
        </button>

        <div className="cura-sidebar-divider" />

        {/* MAIN NAVIGATION */}
        <nav
          className="cura-sidebar-navigation"
          aria-label="Main navigation"
        >
          {mainNavigation.map((item) => (
            <button
              type="button"
              key={item.label}
              className={`cura-sidebar-item ${
                activeNav === item.label ? "is-active" : ""
              }`}
              onClick={() => navigateTo(item.label)}
              aria-current={
                activeNav === item.label ? "page" : undefined
              }
              title={item.label}
            >
              <span className="cura-sidebar-item-icon">
                <RailIcon name={item.icon} />
              </span>

              <span className="cura-sidebar-item-label">
                {item.label}
              </span>

              {item.count && (
                <span className="cura-sidebar-count">
                  {item.count}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* BOTTOM */}
        <div className="cura-sidebar-bottom">
          <div className="cura-sidebar-demo-status">
            <i />
            <span>DEMO</span>
          </div>

          <button
            type="button"
            className={`cura-sidebar-item ${
              openPanel === "more" || isSettingsActive
                ? "is-active"
                : ""
            }`}
            onClick={() => togglePanel("more")}
            aria-expanded={openPanel === "more"}
            title="More"
          >
            <span className="cura-sidebar-item-icon">
              <RailIcon name="more" size={21} />
            </span>

            <span className="cura-sidebar-item-label">
              More
            </span>
          </button>
        </div>
      </div>

      {/* MOBILE CLOSE */}
      <button
        type="button"
        className="cura-sidebar-mobile-close"
        onClick={closeMobileSidebar}
        aria-label="Close sidebar"
      >
        <RailIcon name="close" size={17} />
      </button>

      {/* WORKSPACE FLYOUT */}
      {openPanel === "workspace" && (
        <div className="cura-sidebar-flyout cura-sidebar-workspace-flyout">
          <div className="cura-sidebar-flyout-header">
            <div>
              <span className="cura-sidebar-flyout-eyebrow">
                WORKSPACE
              </span>

              <strong>Select an environment</strong>
            </div>

            <button
              type="button"
              onClick={() => setOpenPanel("")}
              aria-label="Close workspace menu"
            >
              <RailIcon name="close" size={16} />
            </button>
          </div>

          <div className="cura-sidebar-current-workspace">
            <span className="cura-sidebar-workspace-symbol">
              <RailIcon name="router" size={19} />
            </span>

            <div>
              <span>ACTIVE WORKSPACE</span>

              <strong>
                {
                  workspaceOptions.find(
                    (workspace) =>
                      workspace.value === selectedWorkspace
                  )?.label
                }
              </strong>
            </div>
          </div>

          <label className="cura-sidebar-workspace-field">
            <span>SWITCH WORKSPACE</span>

            <select
              value={selectedWorkspace}
              onChange={(event) =>
                setSelectedWorkspace(event.target.value)
              }
            >
              {workspaceOptions.map((workspace) => (
                <option
                  key={workspace.value}
                  value={workspace.value}
                >
                  {workspace.label}
                </option>
              ))}
            </select>

            <RailIcon name="chevron" size={14} />
          </label>

          <div className="cura-sidebar-environment">
            <i />
            <span>Demo environment</span>
            <small>PREVIEW</small>
          </div>
        </div>
      )}

      {/* MORE FLYOUT */}
      {openPanel === "more" && (
        <div className="cura-sidebar-flyout cura-sidebar-more-flyout">
          <div className="cura-sidebar-flyout-header">
            <div>
              <span className="cura-sidebar-flyout-eyebrow">
                CURA CLOUD
              </span>

              <strong>Workspace settings</strong>
            </div>

            <button
              type="button"
              onClick={() => setOpenPanel("")}
              aria-label="Close settings menu"
            >
              <RailIcon name="close" size={16} />
            </button>
          </div>

          <div className="cura-sidebar-flyout-menu">
            {settingsNavigation.map((item) => (
              <button
                type="button"
                key={item.label}
                className={
                  activeNav === item.label ? "is-active" : ""
                }
                onClick={() => navigateTo(item.label)}
              >
                <RailIcon name={item.icon} size={17} />
                <span>{item.label}</span>
                <RailIcon name="chevron" size={13} />
              </button>
            ))}
          </div>

          <div className="cura-sidebar-flyout-divider" />

          <button
            type="button"
            className="cura-sidebar-logout"
            onClick={onLogout}
            disabled={isSigningOut}
          >
            <RailIcon name="logout" size={17} />

            <span>
              {isSigningOut ? "Signing out..." : "Sign out"}
            </span>
          </button>

          <div className="cura-sidebar-version">
            CURA CLOUD <span>·</span> v2.4.1
          </div>
        </div>
      )}
    </aside>
  );
}