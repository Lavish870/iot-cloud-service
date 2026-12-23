"use client";

import { useState } from "react";

import CuraDashboardSidebar from "../../components/CuraDashboardSidebar";
import DashboardWorkspaceManager from "../../components/DashboardWorkspaceManager";

/* =========================================================
   TOPBAR ICONS
========================================================= */

function Icon({ name, size = 18 }) {
  const icons = {
    menu: <path d="M4 7h24M4 16h24M4 25h24" />,

    cloud: (
      <path d="M8 24a7 7 0 1 1 1-14 9 9 0 0 1 17 3 6 6 0 0 1-1 11H8Z" />
    ),

    notifications: (
      <>
        <path d="M25 12a9 9 0 0 0-18 0c0 9-3 9-3 11h24c0-2-3-2-3-11Z" />
        <path d="M13 27h6" />
      </>
    ),

    chevron: <path d="m7 11 9 9 9-9" />,

    settings: (
      <>
        <circle cx="16" cy="16" r="4" />
        <path d="m19 3 .8 3.1 2.8 1.2 2.9-1 2.2 3.8-2.2 2.2v3l2.2 2.2-2.2 3.8-2.9-1-2.8 1.2L19 25h-6l-.8-3.2-2.8-1.2-2.9 1L4.3 18l2.2-2.2v-3L4.3 10l2.2-3.8 2.9 1 2.8-1.2L13 3h6Z" />
      </>
    ),

    users: (
      <>
        <circle cx="12" cy="10" r="4" />
        <path d="M4 27v-3a8 8 0 0 1 16 0v3H4Z" />
        <path d="M21 6a4 4 0 0 1 0 8m3 4a7 7 0 0 1 4 6v3h-5" />
      </>
    ),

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

/* =========================================================
   DASHBOARD PAGE
========================================================= */

export default function DashboardOverview() {
  const [activeNav, setActiveNav] = useState("Overview");

  const [mobileSidebarOpen, setMobileSidebarOpen] =
    useState(false);

  const [notificationOpen, setNotificationOpen] =
    useState(false);

  const [profileOpen, setProfileOpen] = useState(false);

  const [notice, setNotice] = useState("");

  const [isSigningOut, setIsSigningOut] = useState(false);

  /* =====================================================
     LOGOUT
  ===================================================== */

  async function handleLogout() {
    if (isSigningOut) return;

    setIsSigningOut(true);

    try {
      const API_URL = (
        process.env.NEXT_PUBLIC_API_URL ||
        "http://localhost:5000"
      ).replace(/\/+$/, "");

      const response = await fetch(
        `${API_URL}/api/auth/logout`,
        {
          method: "POST",
          credentials: "include",
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Unable to sign out. Please try again."
        );
      }

      window.location.replace("/");
    } catch (error) {
      const message =
        error instanceof TypeError
          ? "Unable to reach the CURA server. Please try again."
          : error.message || "Sign out failed.";

      setNotice(message);
      setIsSigningOut(false);
    }
  }

  /* =====================================================
     NAVIGATION
  ===================================================== */

  function handleNavigation(label) {
    setActiveNav(label);

    setMobileSidebarOpen(false);
    setNotificationOpen(false);
    setProfileOpen(false);

    if (label !== "Overview") {
      setNotice(
        `${label} screen will be built next.`
      );

      window.setTimeout(() => {
        setNotice("");
      }, 3000);
    } else {
      setNotice("");
    }
  }

  /* =====================================================
     PAGE UI
  ===================================================== */

  return (
    <main className="cura-dashboard">

      {/* MOBILE SIDEBAR OVERLAY */}
      {mobileSidebarOpen && (
        <button
          type="button"
          className="db-mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <CuraDashboardSidebar
        activeNav={activeNav}
        onNavigate={handleNavigation}
        onLogout={handleLogout}
        onClose={() => setMobileSidebarOpen(false)}
        isSigningOut={isSigningOut}
        isMobileOpen={mobileSidebarOpen}
      />

      {/* MAIN COLUMN */}
      <div className="db-main-column">

        {/* TOPBAR */}
        <header className="db-topbar">

          <div className="db-topbar-left">
            <button
              type="button"
              className="db-menu-button"
              aria-label="Open navigation"
              onClick={() =>
                setMobileSidebarOpen(true)
              }
            >
              <Icon name="menu" size={19} />
            </button>

            <div className="db-breadcrumb">
              <span>CURA Cloud</span>

              <span className="db-breadcrumb-separator">
                /
              </span>

              <strong>{activeNav}</strong>
            </div>
          </div>

          <div className="db-topbar-actions">

            {/* CLOUD STATUS */}
            <span className="db-cloud-status">
              <Icon name="cloud" size={14} />
              Demo Mode
            </span>

            {/* NOTIFICATIONS */}
            <div className="db-menu-container">
              <button
                type="button"
                className={`db-icon-button ${notificationOpen ? "selected" : ""
                  }`}
                aria-label="Toggle notifications"
                aria-expanded={notificationOpen}
                onClick={() => {
                  setNotificationOpen(!notificationOpen);
                  setProfileOpen(false);
                }}
              >
                <Icon
                  name="notifications"
                  size={18}
                />

                <i />
              </button>

              {notificationOpen && (
                <div className="db-popover db-notification-menu">
                  <div className="db-popover-heading">
                    <strong>Active Alerts (7)</strong>

                    <button
                      type="button"
                      onClick={() =>
                        handleNavigation("Alerts")
                      }
                    >
                      View all
                    </button>
                  </div>

                  <div className="db-notification-item">
                    <strong>
                      High Temperature Threshold
                    </strong>

                    <span>
                      Warehouse Temp Monitor • 2m ago
                    </span>
                  </div>

                  <div className="db-notification-item">
                    <strong>
                      Device Heartbeat Lost
                    </strong>

                    <span>
                      Industrial Sensor Unit 04 • 14m ago
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* PROFILE */}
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
                <span className="db-avatar">
                  CU
                </span>

                <span className="db-profile-name">
                  Workspace Owner
                </span>

                <Icon name="chevron" size={15} />
              </button>

              {profileOpen && (
                <div className="db-popover db-profile-menu">
                  <button
                    type="button"
                    onClick={() =>
                      handleNavigation("Settings")
                    }
                  >
                    <Icon name="settings" size={16} />
                    Account Settings
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleNavigation("Team & Access")
                    }
                  >
                    <Icon name="users" size={16} />
                    Workspace Members
                  </button>

                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={isSigningOut}
                  >
                    <Icon name="logout" size={16} />

                    {isSigningOut
                      ? "Signing out..."
                      : "Sign Out"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* CUSTOMIZABLE DASHBOARD */}
        <DashboardWorkspaceManager />

      </div>

      {/* GLOBAL TOAST */}
      {notice && (
        <div className="db-toast" role="status">
          {notice}
        </div>
      )}
    </main>
  );
}