
"use client";

import { useEffect, useState } from "react";

/* =========================================================
   NAVIGATION
========================================================= */

const navigationGroups = [
  {
    heading: "PLATFORM",
    items: [
      {
        label: "Overview",
        icon: "layout-dashboard",
        description: "Custom dashboard workspace",
      },
      {
        label: "Device Management",
        icon: "cpu",
        description: "Register and manage devices",
        adminOnly: true,
      },
      {
        label: "AI Anomaly Detection",
        icon: "brain-circuit",
        description: "Intelligent sensor monitoring",
      },
      {
        label: "OTA Updates",
        icon: "cloud-upload",
        description: "Firmware and device updates",
      },
      {
        label: "API Key Management",
        icon: "key-round",
        description: "Manage API credentials",
      },
    ],
  },
];

const settingsItems = [
  {
    label: "Team & Access",
    icon: "users-round",
    description: "Manage workspace members",
  },
  {
    label: "Settings",
    icon: "settings-2",
    description: "Workspace preferences",
  },
];

/* =========================================================
   CONSISTENT LUCIDE-STYLE SVG ICONS
========================================================= */

function SidebarIcon({ name, size = 20 }) {
  const icons = {
    "layout-dashboard": (
      <>
        <rect x="3" y="3" width="8" height="8" rx="1.5" />
        <rect x="13" y="3" width="8" height="5" rx="1.5" />
        <rect x="13" y="10" width="8" height="11" rx="1.5" />
        <rect x="3" y="13" width="8" height="8" rx="1.5" />
      </>
    ),

    cpu: (
      <>
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
      </>
    ),

    "brain-circuit": (
      <>
        <path d="M12 4.5a3.5 3.5 0 0 0-6.8 1.2A3.5 3.5 0 0 0 4 12a3.5 3.5 0 0 0 2 6.3A3.5 3.5 0 0 0 12 20" />
        <path d="M12 4.5a3.5 3.5 0 0 1 6.8 1.2A3.5 3.5 0 0 1 20 12a3.5 3.5 0 0 1-2 6.3A3.5 3.5 0 0 1 12 20" />
        <path d="M12 4v16" />
        <path d="M7.5 9h2l1.5 2 1.5-2h3.5" />
        <path d="M8 15h2l2 2 2-2h2" />
        <circle cx="8" cy="9" r="1" />
        <circle cx="16" cy="15" r="1" />
      </>
    ),

    "cloud-upload": (
      <>
        <path d="M20 16.2A5 5 0 0 0 18 6.4a7 7 0 0 0-13.2 2A5 5 0 0 0 6 18h3" />
        <path d="M12 22V12" />
        <path d="m8 16 4-4 4 4" />
      </>
    ),

    "key-round": (
      <>
        <circle cx="8" cy="15" r="5" />
        <path d="m11.5 11.5 9-9" />
        <path d="m17 6 3 3" />
        <path d="m14 9 3 3" />
        <circle cx="8" cy="15" r="1" />
      </>
    ),

    "users-round": (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.9" />
        <path d="M16 3.1a4 4 0 0 1 0 7.8" />
      </>
    ),

    "settings-2": (
      <>
        <path d="M20 7h-9" />
        <path d="M14 17H5" />
        <circle cx="17" cy="17" r="3" />
        <circle cx="8" cy="7" r="3" />
      </>
    ),

    "panel-left-close": (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M9 3v18" />
        <path d="m16 9-3 3 3 3" />
      </>
    ),

    "panel-left-open": (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M9 3v18" />
        <path d="m13 9 3 3-3 3" />
      </>
    ),

    "log-out": (
      <>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <path d="M16 17l5-5-5-5" />
        <path d="M21 12H9" />
      </>
    ),

    "chevron-right": (
      <path d="m9 18 6-6-6-6" />
    ),

    "layers-3": (
      <>
        <path d="m12 2 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5" />
        <path d="m3 17 9 5 9-5" />
      </>
    ),

    x: (
      <path d="m18 6-12 12M6 6l12 12" />
    ),
  };

  return (
    <svg
      className="cura-nav-icon-svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name] || <circle cx="12" cy="12" r="8" />}
    </svg>
  );
}

/* =========================================================
   CURA BRAND
========================================================= */

function CuraBrand() {
  return (
    <div className="cura-nav-brand">
      <div className="cura-nav-logo">
        <svg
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
      </div>

      <div className="cura-nav-brand-copy">
        <strong>CURA</strong>
        <span>CLOUD PLATFORM</span>
      </div>
    </div>
  );
}

/* =========================================================
   NAVIGATION ITEM
========================================================= */

function NavigationItem({
  item,
  active,
  expanded,
  onClick,
}) {
  return (
    <button
      type="button"
      className={`cura-nav-item ${
        active ? "is-active" : ""
      }`}
      onClick={onClick}
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
    >
      <span className="cura-nav-item-icon">
        <SidebarIcon name={item.icon} size={20} />
      </span>

      <span className="cura-nav-item-copy">
        <strong>{item.label}</strong>
        <small>{item.description}</small>
      </span>

      {!expanded && (
        <span className="cura-nav-tooltip">
          {item.label}
        </span>
      )}

      {active && (
        <span className="cura-nav-active-marker" />
      )}
    </button>
  );
}

/* =========================================================
   SIDEBAR COMPONENT
========================================================= */

export default function CuraDashboardSidebar({
  activeNav = "Overview",
  onNavigate = () => {},
  onLogout = () => {},
  onClose = () => {},
  isSigningOut = false,
  isMobileOpen = false,
  userRole = "user",
  userEmail = "",
}) {
  const [isPinned, setIsPinned] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const isAdmin = userRole === "admin";

  const accountName = userEmail
    ? userEmail.split("@")[0]
    : "CURA User";

  const avatarLabel = userEmail
    ? userEmail.charAt(0).toUpperCase()
    : "CU";

  const accountRole = isAdmin
    ? "Administrator"
    : "Consumer";

  useEffect(() => {
    try {
      setIsPinned(
        window.localStorage.getItem(
          "cura-sidebar-pinned-v1"
        ) === "true"
      );
    } catch {
      // Use collapsed default.
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "cura-sidebar-pinned-v1",
        String(isPinned)
      );
    } catch {
      // Ignore storage errors.
    }
  }, [isPinned]);

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape" && isMobileOpen) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [isMobileOpen, onClose]);

  const isExpanded =
    isPinned ||
    isHovered ||
    isFocused ||
    isMobileOpen;

  function handleNavigation(label) {
    onNavigate(label);

    if (isMobileOpen) {
      onClose();
    }
  }

  function togglePinned() {
    setIsPinned((current) => !current);
    setIsFocused(false);
  }

  return (
    <aside
      className={`cura-nav-sidebar ${
        isExpanded ? "is-expanded" : "is-collapsed"
      } ${isPinned ? "is-pinned" : ""} ${
        isMobileOpen ? "is-mobile-open" : ""
      }`}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") {
          setIsHovered(true);
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") {
          setIsHovered(false);
        }
      }}
      onFocusCapture={() => setIsFocused(true)}
      onBlurCapture={(event) => {
        if (
          !event.currentTarget.contains(
            event.relatedTarget
          )
        ) {
          setIsFocused(false);
        }
      }}
    >
      {/* BRAND */}

      <div className="cura-nav-header">
        <a
          href="/dashboard"
          className="cura-nav-brand-link"
          aria-label="CURA Overview"
          onClick={(event) => {
            event.preventDefault();
            handleNavigation("Overview");
          }}
        >
          <CuraBrand />
        </a>

        <button
          type="button"
          className="cura-nav-pin-button"
          onClick={togglePinned}
          aria-label={
            isPinned
              ? "Collapse sidebar"
              : "Pin expanded sidebar"
          }
          aria-pressed={isPinned}
          title={
            isPinned
              ? "Collapse sidebar"
              : "Pin sidebar"
          }
        >
          <SidebarIcon
            name={
              isPinned
                ? "panel-left-close"
                : "panel-left-open"
            }
            size={18}
          />
        </button>

        <button
          type="button"
          className="cura-nav-mobile-close"
          onClick={onClose}
          aria-label="Close sidebar"
        >
          <SidebarIcon name="x" size={18} />
        </button>
      </div>

      {/* WORKSPACE */}

      <div className="cura-nav-workspace">
        <span className="cura-nav-workspace-icon">
          <SidebarIcon name="layers-3" size={19} />
          <i />
        </span>

        <div className="cura-nav-workspace-copy">
          <strong>Plant Alpha</strong>
          <small>North Workspace</small>
        </div>

        <span className="cura-nav-workspace-arrow">
          <SidebarIcon name="chevron-right" size={15} />
        </span>

        {!isExpanded && (
          <span className="cura-nav-tooltip">
            Plant Alpha · North Workspace
          </span>
        )}
      </div>

      {/* NAVIGATION */}

      <nav
        className="cura-nav-navigation"
        aria-label="CURA platform navigation"
      >
        {navigationGroups.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.adminOnly || isAdmin
          );

          return (
            <div
              className="cura-nav-group"
              key={group.heading}
            >
              <div className="cura-nav-group-label">
                {group.heading}
              </div>

              {visibleItems.map((item) => (
                <NavigationItem
                  key={item.label}
                  item={item}
                  active={activeNav === item.label}
                  expanded={isExpanded}
                  onClick={() =>
                    handleNavigation(item.label)
                  }
                />
              ))}
            </div>
          );
        })}

        <div className="cura-nav-divider" />

        <div className="cura-nav-group">
          <div className="cura-nav-group-label">
            WORKSPACE
          </div>

          {settingsItems.map((item) => (
            <NavigationItem
              key={item.label}
              item={item}
              active={activeNav === item.label}
              expanded={isExpanded}
              onClick={() =>
                handleNavigation(item.label)
              }
            />
          ))}
        </div>
      </nav>

      {/* FOOTER */}

      <div className="cura-nav-footer">
        <div className="cura-nav-account">
          <div className="cura-nav-avatar">
            {avatarLabel}
          </div>

          <div className="cura-nav-account-copy">
            <strong title={userEmail || accountName}>
              {accountName}
            </strong>

            <small>{accountRole}</small>
          </div>
        </div>

        <button
          type="button"
          className="cura-nav-logout"
          onClick={onLogout}
          disabled={isSigningOut}
          aria-label="Sign out"
        >
          <span className="cura-nav-item-icon">
            <SidebarIcon name="log-out" size={19} />
          </span>

          <span className="cura-nav-logout-copy">
            {isSigningOut ? "Signing out..." : "Sign out"}
          </span>

          {!isExpanded && (
            <span className="cura-nav-tooltip">
              Sign out
            </span>
          )}
        </button>

        <div className="cura-nav-version">
          CURA CLOUD <span>·</span> v2.4.1
        </div>
      </div>
    </aside>
  );
}
