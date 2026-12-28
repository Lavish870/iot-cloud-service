"use client";

import { useEffect, useState } from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");


/* =========================================================
   ICONS
========================================================= */

function Icon({ name, size = 18 }) {
  const icons = {
    cpu: (
      <>
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
      </>
    ),

    refresh: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M5.6 9a7 7 0 0 1 11.8-2L20 12M18.4 15a7 7 0 0 1-11.8 2L4 12" />
      </>
    ),

    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M5 21a7 7 0 0 1 14 0" />
      </>
    ),

    check: <path d="m5 12 4 4L19 6" />,

    alert: (
      <>
        <path d="M12 3 2.5 20h19L12 3Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),

    wifi: (
      <>
        <path d="M5 12.55a11 11 0 0 1 14.08 0" />
        <path d="M1.42 9a16 16 0 0 1 21.16 0" />
        <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
        <path d="M12 20h.01" />
      </>
    ),

    edit: (
      <>
        <path d="m16 4 4 4" />
        <path d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16v4Z" />
      </>
    ),

    lock: (
      <>
        <rect x="4" y="10" width="16" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name] || <circle cx="12" cy="12" r="8" />}
    </svg>
  );
}


/* =========================================================
   HELPERS
========================================================= */

function formatDate(value) {
  if (!value) return "Never";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}


function getOwnerEmail(device) {
  if (
    device.owner &&
    typeof device.owner === "object"
  ) {
    return device.owner.email || "Unknown account";
  }

  return "Unknown account";
}


/* =========================================================
   ADMIN DEVICE MANAGEMENT
========================================================= */

export default function AdminDeviceManagement() {
  const [devices, setDevices] = useState([]);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [updatingDeviceId, setUpdatingDeviceId] =
    useState(null);

  const [notice, setNotice] = useState(null);


  /* =====================================================
     LOAD REGISTERED DEVICES
  ===================================================== */

  async function loadDevices() {
    setIsLoading(true);
    setLoadError("");

    try {
      const response = await fetch(
        `${API_URL}/api/admin/devices`,
        {
          credentials: "include",
          headers: {
            Accept: "application/json",
          },
          cache: "no-store",
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Unable to load registered devices."
        );
      }

      setDevices(
        Array.isArray(result.data)
          ? result.data
          : []
      );

    } catch (error) {
      setLoadError(
        error.message ||
        "Unable to connect to CURA."
      );

    } finally {
      setIsLoading(false);
    }
  }


  /* =====================================================
     INITIAL LOAD
  ===================================================== */

  useEffect(() => {
    let cancelled = false;

    async function initialLoad() {
      try {
        const response = await fetch(
          `${API_URL}/api/admin/devices`,
          {
            credentials: "include",
            headers: {
              Accept: "application/json",
            },
            cache: "no-store",
          }
        );

        const result = await response
          .json()
          .catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            result.message ||
            "Unable to load registered devices."
          );
        }

        if (!cancelled) {
          setDevices(
            Array.isArray(result.data)
              ? result.data
              : []
          );

          setLoadError("");
        }

      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error.message ||
            "Unable to connect to CURA."
          );
        }

      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    initialLoad();

    return () => {
      cancelled = true;
    };
  }, []);


  /* =====================================================
     REASSIGN DEVICE OWNER
  ===================================================== */

  async function reassignDevice(device) {
    const currentOwner = getOwnerEmail(device);

    const newOwner = window.prompt(
      `Enter the new CURA account email for ${device.deviceId}:`,
      currentOwner
    );

    if (newOwner === null) return;

    const ownerEmail = newOwner
      .trim()
      .toLowerCase();

    if (
      !ownerEmail ||
      ownerEmail === currentOwner.toLowerCase()
    ) {
      return;
    }

    setUpdatingDeviceId(device.deviceId);
    setNotice(null);

    try {
      const response = await fetch(
        `${API_URL}/api/admin/devices/${encodeURIComponent(
          device.deviceId
        )}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            ownerEmail,
          }),
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Unable to reassign device."
        );
      }

      setDevices((current) =>
        current.map((item) =>
          item.deviceId === device.deviceId
            ? result.data
            : item
        )
      );

      setNotice({
        type: "success",
        message:
          "Device ownership updated successfully.",
      });

    } catch (error) {
      setNotice({
        type: "error",
        message:
          error.message ||
          "Unable to reassign device.",
      });

    } finally {
      setUpdatingDeviceId(null);
    }
  }


  /* =====================================================
     ENABLE / DISABLE DEVICE
  ===================================================== */

  async function toggleDeviceStatus(device) {
    const nextStatus =
      device.status === "disabled"
        ? "active"
        : "disabled";

    const confirmed = window.confirm(
      nextStatus === "disabled"
        ? `Disable ${device.name}? The device will no longer be allowed to authenticate with CURA.`
        : `Reactivate ${device.name}?`
    );

    if (!confirmed) return;

    setUpdatingDeviceId(device.deviceId);
    setNotice(null);

    try {
      const response = await fetch(
        `${API_URL}/api/admin/devices/${encodeURIComponent(
          device.deviceId
        )}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            status: nextStatus,
          }),
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Unable to update device status."
        );
      }

      setDevices((current) =>
        current.map((item) =>
          item.deviceId === device.deviceId
            ? result.data
            : item
        )
      );

      setNotice({
        type: "success",
        message: `Device ${
          nextStatus === "active"
            ? "reactivated"
            : "disabled"
        } successfully.`,
      });

    } catch (error) {
      setNotice({
        type: "error",
        message:
          error.message ||
          "Unable to update device status.",
      });

    } finally {
      setUpdatingDeviceId(null);
    }
  }


  /* =====================================================
     STATISTICS
  ===================================================== */

  const onlineCount = devices.filter(
    (device) => device.isOnline
  ).length;

  const offlineCount =
    devices.length - onlineCount;

  const disabledCount = devices.filter(
    (device) => device.status === "disabled"
  ).length;


  /* =====================================================
     UI
  ===================================================== */

  return (
    <section className="cura-admin-devices">

      {/* =============================================
          HEADER
      ============================================= */}

      <header className="cura-admin-devices-header">

        <div>
          <div className="cura-admin-devices-eyebrow">
            <span />
            ADMINISTRATION / DEVICE REGISTRY
          </div>

          <h1>Device Management</h1>

          <p>
            Monitor registered hardware, check device
            connectivity and manage device ownership
            and availability.
          </p>
        </div>

        <div className="cura-admin-devices-primary">
          <Icon name="lock" size={16} />
          Automatic Provisioning
        </div>

      </header>


      {/* =============================================
          STATISTICS
      ============================================= */}

      <div className="cura-admin-devices-stats">

        <div className="cura-admin-device-stat">
          <span>Total devices</span>
          <strong>{devices.length}</strong>
        </div>

        <div className="cura-admin-device-stat">
          <span>Online</span>
          <strong>{onlineCount}</strong>
        </div>

        <div className="cura-admin-device-stat">
          <span>Offline</span>
          <strong>{offlineCount}</strong>
        </div>

        <div className="cura-admin-device-stat">
          <span>Disabled</span>
          <strong>{disabledCount}</strong>
        </div>

      </div>


      {/* =============================================
          NOTIFICATIONS
      ============================================= */}

      {notice && (
        <div
          className={`cura-admin-devices-notice is-${notice.type}`}
          role="status"
        >
          <Icon
            name={
              notice.type === "success"
                ? "check"
                : "alert"
            }
            size={17}
          />

          <span>{notice.message}</span>

          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
          >
            ×
          </button>
        </div>
      )}


      {/* =============================================
          DEVICE LIST
      ============================================= */}

      <div className="cura-admin-device-list-card">

        <div className="cura-admin-device-list-header">

          <div>
            <span>HARDWARE INVENTORY</span>

            <h2>Registered devices</h2>

            <p>
              Devices automatically registered after
              authenticating with valid CURA credentials.
            </p>
          </div>

          <button
            type="button"
            className="cura-admin-device-refresh"
            onClick={loadDevices}
            disabled={isLoading}
          >
            <Icon name="refresh" size={16} />
            Refresh
          </button>

        </div>


        {/* LOADING */}

        {isLoading ? (

          <div className="cura-admin-device-state">
            <div className="cura-admin-device-spinner" />
            Loading registered devices...
          </div>

        ) : loadError ? (

          /* ERROR */

          <div className="cura-admin-device-state is-error">

            <Icon name="alert" size={24} />

            <strong>Unable to load devices</strong>

            <p>{loadError}</p>

            <button
              type="button"
              onClick={loadDevices}
            >
              Try again
            </button>

          </div>

        ) : devices.length === 0 ? (

          /* EMPTY STATE */

          <div className="cura-admin-device-empty">

            <div>
              <Icon name="cpu" size={26} />
            </div>

            <h3>No devices connected yet</h3>

            <p>
              Devices will automatically appear here
              after a user generates a CURA API key,
              configures the hardware and establishes
              its first authenticated MQTT connection.
            </p>

          </div>

        ) : (

          /* DEVICE TABLE */

          <div className="cura-admin-device-table-wrap">

            <table className="cura-admin-device-table">

              <thead>
                <tr>
                  <th>DEVICE</th>
                  <th>OWNER</th>
                  <th>APP VERSION</th>
                  <th>CONNECTION</th>
                  <th>STATUS</th>
                  <th>LAST SEEN</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>


              <tbody>

                {devices.map((device) => {

                  const busy =
                    updatingDeviceId === device.deviceId;

                  return (
                    <tr key={device.deviceId}>

                      {/* DEVICE */}

                      <td>
                        <div className="cura-admin-device-name">

                          <span className="cura-admin-device-icon">
                            <Icon name="cpu" size={17} />
                          </span>

                          <div>
                            <strong>{device.name}</strong>
                            <small>{device.deviceId}</small>
                          </div>

                        </div>
                      </td>


                      {/* OWNER */}

                      <td>
                        <span className="cura-admin-device-owner">
                          <Icon name="user" size={14} />
                          {getOwnerEmail(device)}
                        </span>
                      </td>


                      {/* APPLICATION VERSION */}

                      <td>
                        <code>
                          {device.applicationVersion || "Unknown"}
                        </code>
                      </td>


                      {/* CONNECTION */}

                      <td>
                        <span
                          className={`cura-admin-device-connection ${
                            device.isOnline
                              ? "is-online"
                              : "is-offline"
                          }`}
                        >
                          <i />

                          {device.isOnline
                            ? "Online"
                            : "Offline"}
                        </span>
                      </td>


                      {/* STATUS */}

                      <td>
                        <span
                          className={`cura-admin-device-status is-${device.status}`}
                        >
                          {device.status}
                        </span>
                      </td>


                      {/* LAST SEEN */}

                      <td>
                        <span className="cura-admin-device-date">
                          {formatDate(device.lastSeenAt)}
                        </span>
                      </td>


                      {/* ACTIONS */}

                      <td>
                        <div className="cura-admin-device-actions">

                          <button
                            type="button"
                            onClick={() =>
                              reassignDevice(device)
                            }
                            disabled={busy}
                            title="Reassign owner"
                            aria-label={`Reassign ${device.name}`}
                          >
                            <Icon name="edit" size={15} />
                          </button>


                          <button
                            type="button"
                            onClick={() =>
                              toggleDeviceStatus(device)
                            }
                            disabled={busy}
                            title={
                              device.status === "disabled"
                                ? "Reactivate device"
                                : "Disable device"
                            }
                            aria-label={
                              device.status === "disabled"
                                ? `Reactivate ${device.name}`
                                : `Disable ${device.name}`
                            }
                          >
                            <Icon
                              name={
                                device.status === "disabled"
                                  ? "check"
                                  : "lock"
                              }
                              size={15}
                            />
                          </button>

                        </div>
                      </td>

                    </tr>
                  );
                })}

              </tbody>

            </table>

          </div>
        )}

      </div>


      {/* =============================================
          FOOTER INFORMATION
      ============================================= */}

      <div className="cura-admin-device-footer">

        <Icon name="wifi" size={15} />

        Device registration is initiated by a valid
        hardware API key. Connection status is based
        on CURA's live telemetry service.

      </div>

    </section>
  );
}