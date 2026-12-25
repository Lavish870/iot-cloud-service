
"use client";

import { useEffect, useState } from "react";

import CuraDashboardSidebar from "../../components/CuraDashboardSidebar";
import DashboardWorkspaceManager from "../../components/DashboardWorkspaceManager";
import ApiKeyManagement from "../../components/ApiKeyManagement";
import AdminOtaManagement from "../../components/AdminOtaManagement";
import ConsumerOtaUpdates from "../../components/ConsumerOtaUpdates";
import AdminDeviceManagement from "../../components/AdminDeviceManagement";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

/* =========================================================
   TOPBAR ICONS
========================================================= */

function Icon({ name, size = 18 }) {
  const icons = {
    menu: <path d="M4 7h24M4 16h24M4 25h24" />,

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

    alert: (
      <>
        <path d="M12 3 2.5 20h19L12 3Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),

    refresh: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M5.6 9a7 7 0 0 1 11.8-2L20 12M18.4 15a7 7 0 0 1-11.8 2L4 12" />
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
   AUTHENTICATION STATE
========================================================= */

function DashboardAuthenticationLoading() {
  return (
    <main className="cura-dashboard-auth-state">
      <div className="cura-dashboard-auth-logo">
        CURA
        <span>.</span>
      </div>

      <div className="cura-dashboard-auth-spinner" />

      <p>Verifying your CURA account...</p>
    </main>
  );
}

function DashboardAuthenticationError({
  message,
  onRetry,
}) {
  return (
    <main className="cura-dashboard-auth-state">
      <div className="cura-dashboard-auth-error-icon">
        <Icon name="alert" size={25} />
      </div>

      <h2>Unable to verify your account</h2>

      <p>{message}</p>

      <button
        type="button"
        onClick={onRetry}
      >
        <Icon name="refresh" size={16} />
        Try again
      </button>
    </main>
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

  // Authenticated account comes from the backend.
  const [user, setUser] = useState(null);

  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  const [authRetry, setAuthRetry] = useState(0);

  /* =====================================================
     VERIFY AUTHENTICATED ACCOUNT AND ROLE
  ===================================================== */

  useEffect(() => {
    let active = true;

    async function verifyAccount() {
      setAuthLoading(true);
      setAuthError("");

      try {
        const response = await fetch(
          `${API_URL}/api/auth/me`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            headers: {
              Accept: "application/json",
            },
          }
        );

        const result = await response
          .json()
          .catch(() => ({}));

        if (!active) return;

        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }

        if (!response.ok || !result.user) {
          throw new Error(
            result.message ||
            "The server could not verify your account."
          );
        }

        if (
          !["admin", "user"].includes(result.user.role)
        ) {
          throw new Error(
            "Your account has an unsupported permission role."
          );
        }

        setUser({
          id: result.user.id,
          email: result.user.email,
          role: result.user.role,
        });
      } catch (error) {
        if (!active) return;

        setAuthError(
          error.message ||
          "Unable to communicate with the CURA server."
        );
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    }

    verifyAccount();

    return () => {
      active = false;
    };
  }, [authRetry]);

  /* =====================================================
     ROLE INFORMATION
  ===================================================== */

  const isAdmin = user?.role === "admin";

  const displayName =
    user?.email || "CURA Account";

  const avatarText = user?.email
    ? user.email.slice(0, 2).toUpperCase()
    : "CU";

  /* =====================================================
     LOGOUT
  ===================================================== */

  async function handleLogout() {
    if (isSigningOut) return;

    setIsSigningOut(true);

    try {
      const response = await fetch(
        `${API_URL}/api/auth/logout`,
        {
          method: "POST",
          credentials: "include",
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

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
    // Prevent a normal user from opening the admin
    // device management interface through the UI.
    if (
      label === "Device Management" &&
      !isAdmin
    ) {
      setNotice("This section is available to administrators only.");
      return;
    }

    setActiveNav(label);

    setMobileSidebarOpen(false);
    setNotificationOpen(false);
    setProfileOpen(false);
    setNotice("");
  }

  /* =====================================================
     NOTIFICATION VIEW
  ===================================================== */

  function handleNotificationNavigation(label) {
    setNotificationOpen(false);
    handleNavigation(label);
  }

  /* =====================================================
     PAGE CONTENT ROUTER
  ===================================================== */

  function renderPageContent() {
    switch (activeNav) {
      case "Overview":
        return <DashboardWorkspaceManager />;

      case "API Key Management":
        return <ApiKeyManagement />;

      case "OTA Updates":
        return isAdmin
          ? <AdminOtaManagement />
          : <ConsumerOtaUpdates />;

      case "Device Management":
        return isAdmin
          ? <AdminDeviceManagement />
          : (
            <DashboardAuthenticationError
              message="You do not have administrator permissions to access device management."
              onRetry={() => setActiveNav("Overview")}
            />
          );

      case "AI Anomaly Detection":
        return (
          <section className="cura-dashboard-coming-soon">
            <div>
              <span>INTELLIGENCE PLATFORM</span>
              <h2>AI Anomaly Detection</h2>
              <p>
                This module is being prepared for CURA's
                sensor intelligence and anomaly monitoring
                services.
              </p>
            </div>
          </section>
        );

      default:
        return (
          <DashboardWorkspaceManager />
        );
    }
  }

  /* =====================================================
     AUTHENTICATION GATE
  ===================================================== */

  if (authLoading) {
    return <DashboardAuthenticationLoading />;
  }

  if (!user) {
    return (
      <DashboardAuthenticationError
        message={
          authError ||
          "Your authenticated account could not be loaded."
        }
        onRetry={() =>
          setAuthRetry((current) => current + 1)
        }
      />
    );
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
        userRole={user.role}
        userEmail={user.email}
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

            {/* NOTIFICATIONS */}

            <div className="db-menu-container">

              <button
                type="button"
                className={`db-icon-button ${
                  notificationOpen ? "selected" : ""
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
                    <strong>Active Alerts</strong>

                    <button
                      type="button"
                      onClick={() =>
                        handleNotificationNavigation(
                          "AI Anomaly Detection"
                        )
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
                      Sensor alert
                    </span>
                  </div>

                  <div className="db-notification-item">
                    <strong>
                      Device Heartbeat Lost
                    </strong>

                    <span>
                      Device connectivity alert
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
                  {avatarText}
                </span>

                <span className="db-profile-name">
                  {displayName}
                </span>

                <Icon name="chevron" size={15} />
              </button>

              {profileOpen && (
                <div className="db-popover db-profile-menu">

                  <div className="cura-profile-account-info">
                    <strong>{displayName}</strong>
                    <span>
                      {isAdmin ? "Administrator" : "Consumer account"}
                    </span>
                  </div>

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

        {/* ROLE-BASED PAGE CONTENT */}

        {renderPageContent()}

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
