
"use client";

import { useEffect, useState } from "react";

import CuraDashboardSidebar from "../../components/CuraDashboardSidebar";
import DashboardWorkspaceManager from "../../components/DashboardWorkspaceManager";
import ApiKeyManagement from "../../components/ApiKeyManagement";
import AdminDeviceManagement from "../../components/AdminDeviceManagement";
import AdminOtaManagement from "../../components/AdminOtaManagement";
import ConsumerOtaUpdates from "../../components/ConsumerOtaUpdates";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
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
   SIMPLE EMPTY / ACCESS STATES
========================================================= */

function DashboardMessage({ title, description }) {
  return (
    <section
      style={{
        minHeight: "360px",
        display: "grid",
        placeItems: "center",
        padding: "32px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "480px",
          padding: "32px",
          border: "1px solid rgba(255,255,255,0.09)",
          borderRadius: "20px",
          background: "rgba(255,255,255,0.025)",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: "46px",
            height: "46px",
            margin: "0 auto 18px",
            borderRadius: "14px",
            display: "grid",
            placeItems: "center",
            background: "rgba(255,79,0,0.12)",
            color: "#FF4F00",
            fontSize: "21px",
          }}
        >
          ✦
        </div>

        <h2
          style={{
            margin: "0 0 9px",
            color: "#F4F4F5",
            fontSize: "19px",
            fontWeight: 650,
          }}
        >
          {title}
        </h2>

        <p
          style={{
            margin: 0,
            color: "#92929B",
            fontSize: "13px",
            lineHeight: 1.7,
          }}
        >
          {description}
        </p>
      </div>
    </section>
  );
}

/* =========================================================
   DASHBOARD PAGE
========================================================= */

export default function DashboardOverview() {
  const [activeNav, setActiveNav] = useState("Overview");

  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [isSigningOut, setIsSigningOut] = useState(false);

  const userRole =
    currentUser?.role === "admin" ? "admin" : "user";

  const userEmail = currentUser?.email || "";

  const profileLabel = userEmail
    ? userEmail.split("@")[0]
    : "CURA User";

  const avatarLabel = userEmail
    ? userEmail.charAt(0).toUpperCase()
    : "CU";

  /* =====================================================
     LOAD AUTHENTICATED USER
  ===================================================== */

  useEffect(() => {
    let cancelled = false;

    async function loadCurrentUser() {
      try {
        setAuthLoading(true);
        setAuthError("");

        const response = await fetch(`${API_URL}/api/auth/me`, {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            result.message ||
              (response.status === 401
                ? "Your session has expired. Please sign in again."
                : "Unable to verify your account.")
          );
        }

        if (!result.user) {
          throw new Error("The server did not return your account details.");
        }

        if (!cancelled) {
          setCurrentUser(result.user);
        }
      } catch (error) {
        if (!cancelled) {
          setAuthError(
            error instanceof TypeError
              ? "Unable to reach the CURA server. Check that your backend is running."
              : error.message || "Unable to load your account."
          );
        }
      } finally {
        if (!cancelled) {
          setAuthLoading(false);
        }
      }
    }

    loadCurrentUser();

    return () => {
      cancelled = true;
    };
  }, []);

  /* =====================================================
     LOGOUT
  ===================================================== */

  async function handleLogout() {
    if (isSigningOut) return;

    setIsSigningOut(true);

    try {
      const response = await fetch(`${API_URL}/api/auth/logout`, {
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

  /* =====================================================
     NAVIGATION
  ===================================================== */

  function handleNavigation(label) {
    const adminOnlyItems = ["Device Management"];

    if (
      adminOnlyItems.includes(label) &&
      userRole !== "admin"
    ) {
      setNotice("You do not have permission to access this section.");
      return;
    }

    setActiveNav(label);
    setMobileSidebarOpen(false);
    setNotificationOpen(false);
    setProfileOpen(false);
    setNotice("");
  }

  /* =====================================================
     PAGE CONTENT
  ===================================================== */

  function renderActivePage() {
    if (authLoading) {
      return (
        <div
          style={{
            minHeight: "360px",
            display: "grid",
            placeItems: "center",
            color: "#A1A1AA",
            fontSize: "14px",
          }}
        >
          Verifying your CURA account...
        </div>
      );
    }

    if (authError) {
      return (
        <DashboardMessage
          title="Unable to load your account"
          description={authError}
        />
      );
    }

    switch (activeNav) {
      case "Overview":
        return <DashboardWorkspaceManager />;

      case "API Key Management":
        return <ApiKeyManagement />;

      case "OTA Updates":
        return userRole === "admin" ? (
          <AdminOtaManagement />
        ) : (
          <ConsumerOtaUpdates />
        );

      case "Device Management":
        return userRole === "admin" ? (
          <AdminDeviceManagement />
        ) : (
          <DashboardMessage
            title="Access restricted"
            description="Device Management is available to CURA administrators only."
          />
        );

      case "AI Anomaly Detection":
        return (
          <DashboardMessage
            title="AI Anomaly Detection"
            description="This section is not connected yet. The anomaly detection interface will be added here."
          />
        );

      case "Team & Access":
        return (
          <DashboardMessage
            title="Team & Access"
            description="Workspace member management is not available yet."
          />
        );

      case "Settings":
        return (
          <DashboardMessage
            title="Settings"
            description="Workspace preferences will be available here."
          />
        );

      default:
        return (
          <DashboardMessage
            title={activeNav}
            description="This section is not available yet."
          />
        );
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
        userRole={userRole}
        userEmail={userEmail}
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
              onClick={() => setMobileSidebarOpen(true)}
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
                  setNotificationOpen((current) => !current);
                  setProfileOpen(false);
                }}
              >
                <Icon name="notifications" size={18} />
              </button>

              {notificationOpen && (
                <div className="db-popover db-notification-menu">
                  <div className="db-popover-heading">
                    <strong>Notifications</strong>
                  </div>

                  <div className="db-notification-item">
                    <strong>No new notifications</strong>
                    <span>
                      Live notification delivery is not connected yet.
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
                  setProfileOpen((current) => !current);
                  setNotificationOpen(false);
                }}
              >
                <span className="db-avatar">{avatarLabel}</span>

                <span className="db-profile-name">
                  {authLoading ? "Loading..." : profileLabel}
                </span>

                <Icon name="chevron" size={15} />
              </button>

              {profileOpen && (
                <div className="db-popover db-profile-menu">
                  <div
                    style={{
                      padding: "10px 14px",
                      borderBottom: "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    <strong style={{ display: "block" }}>
                      {profileLabel}
                    </strong>

                    <small
                      style={{
                        display: "block",
                        marginTop: "4px",
                        color: "#92929B",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {userEmail || "Account"}
                    </small>

                    <small
                      style={{
                        display: "inline-block",
                        marginTop: "8px",
                        color: "#FF8655",
                        textTransform: "capitalize",
                      }}
                    >
                      {userRole}
                    </small>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleNavigation("Settings")}
                  >
                    <Icon name="settings" size={16} />
                    Account Settings
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavigation("Team & Access")}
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
                    {isSigningOut ? "Signing out..." : "Sign Out"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* ACTIVE PAGE */}

        {renderActivePage()}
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
