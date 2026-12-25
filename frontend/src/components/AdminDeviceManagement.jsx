
"use client";

import { useEffect, useState } from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const INITIAL_FORM = {
  deviceId: "",
  name: "",
  ownerEmail: "",
  hardwareRevision: "",
  applicationVersion: "1.0.0",
  runtimeVersion: "",
};

function Icon({ name, size = 18 }) {
  const icons = {
    cpu: (
      <>
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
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
    close: <path d="m18 6-12 12M6 6l12 12" />,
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
  if (device.owner && typeof device.owner === "object") {
    return device.owner.email || "Unknown account";
  }

  return "Unknown account";
}

export default function AdminDeviceManagement() {
  const [devices, setDevices] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [form, setForm] = useState(INITIAL_FORM);
  const [isRegistering, setIsRegistering] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [updatingDeviceId, setUpdatingDeviceId] = useState(null);
  const [notice, setNotice] = useState(null);

  // --------------------------------------------------
  // LOAD DEVICES
  // --------------------------------------------------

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
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to load registered devices."
        );
      }

      setDevices(
        Array.isArray(result.data) ? result.data : []
      );
    } catch (error) {
      setLoadError(
        error.message || "Unable to connect to CURA."
      );
    } finally {
      setIsLoading(false);
    }
  }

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
          }
        );

        const result = await response
          .json()
          .catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            result.message || "Unable to load registered devices."
          );
        }

        if (!cancelled) {
          setDevices(
            Array.isArray(result.data) ? result.data : []
          );
          setLoadError("");
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error.message || "Unable to connect to CURA."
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

  // --------------------------------------------------
  // FORM HANDLING
  // --------------------------------------------------

  function updateForm(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openRegistrationForm() {
    setForm(INITIAL_FORM);
    setNotice(null);
    setShowForm(true);
  }

  function closeRegistrationForm() {
    if (isRegistering) return;
    setShowForm(false);
  }

  // --------------------------------------------------
  // REGISTER DEVICE
  // --------------------------------------------------

  async function handleRegister(event) {
    event.preventDefault();
    setNotice(null);

    const payload = {
      deviceId: form.deviceId.trim(),
      name: form.name.trim(),
      ownerEmail: form.ownerEmail.trim().toLowerCase(),
      hardwareRevision: form.hardwareRevision.trim(),
      applicationVersion: form.applicationVersion.trim(),
      runtimeVersion: form.runtimeVersion.trim(),
      deviceFamily: "esp8266-micropython",
      otaCapabilities: ["application"],
    };

    if (
      !payload.deviceId ||
      !payload.name ||
      !payload.ownerEmail
    ) {
      setNotice({
        type: "error",
        message: "Device ID, name and owner email are required.",
      });
      return;
    }

    setIsRegistering(true);

    try {
      const response = await fetch(
        `${API_URL}/api/admin/devices`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to register device."
        );
      }

      if (result.data) {
        setDevices((current) => [
          result.data,
          ...current.filter(
            (item) => item.deviceId !== result.data.deviceId
          ),
        ]);
      }

      setForm(INITIAL_FORM);
      setShowForm(false);

      setNotice({
        type: "success",
        message: "Device registered and assigned successfully.",
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: error.message || "Device registration failed.",
      });
    } finally {
      setIsRegistering(false);
    }
  }

  // --------------------------------------------------
  // REASSIGN DEVICE OWNER
  // --------------------------------------------------

  async function reassignDevice(device) {
    const currentOwner = getOwnerEmail(device);

    const newOwner = window.prompt(
      `Enter the new CURA account email for ${device.deviceId}:`,
      currentOwner
    );

    if (newOwner === null) return;

    const ownerEmail = newOwner.trim().toLowerCase();

    if (!ownerEmail || ownerEmail === currentOwner.toLowerCase()) {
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
          body: JSON.stringify({ ownerEmail }),
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to reassign device."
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
        message: "Device ownership updated successfully.",
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: error.message || "Unable to reassign device.",
      });
    } finally {
      setUpdatingDeviceId(null);
    }
  }

  // --------------------------------------------------
  // CHANGE DEVICE STATUS
  // --------------------------------------------------

  async function toggleDeviceStatus(device) {
    const nextStatus =
      device.status === "disabled" ? "active" : "disabled";

    const confirmed = window.confirm(
      nextStatus === "disabled"
        ? `Disable ${device.name}? The consumer will no longer be able to start OTA deployments for it.`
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
          body: JSON.stringify({ status: nextStatus }),
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to update device status."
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
        message: `Device ${nextStatus === "active" ? "reactivated" : "disabled"}.`,
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: error.message || "Unable to update device status.",
      });
    } finally {
      setUpdatingDeviceId(null);
    }
  }

  // --------------------------------------------------
  // STATISTICS
  // --------------------------------------------------

  const onlineCount = devices.filter(
    (device) => device.isOnline
  ).length;

  const offlineCount = devices.length - onlineCount;

  const disabledCount = devices.filter(
    (device) => device.status === "disabled"
  ).length;

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <section className="cura-admin-devices">

      {/* HEADER */}

      <header className="cura-admin-devices-header">
        <div>
          <div className="cura-admin-devices-eyebrow">
            <span />
            ADMINISTRATION / DEVICE REGISTRY
          </div>

          <h1>Device Management</h1>

          <p>
            Register hardware, assign devices to CURA
            accounts and manage device availability.
          </p>
        </div>

        <button
          type="button"
          className="cura-admin-devices-primary"
          onClick={openRegistrationForm}
        >
          <Icon name="plus" size={17} />
          Register device
        </button>
      </header>

      {/* STATISTICS */}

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

      {/* FEEDBACK */}

      {notice && (
        <div
          className={`cura-admin-devices-notice is-${notice.type}`}
          role="status"
        >
          <Icon
            name={notice.type === "success" ? "check" : "alert"}
            size={17}
          />

          <span>{notice.message}</span>

          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
          >
            <Icon name="close" size={15} />
          </button>
        </div>
      )}

      {/* REGISTRATION FORM */}

      {showForm && (
        <div className="cura-admin-device-form-card">

          <div className="cura-admin-device-form-header">
            <div>
              <span>NEW HARDWARE</span>
              <h2>Register a device</h2>
              <p>
                Assign an ESP8266 to an existing CURA user.
              </p>
            </div>

            <button
              type="button"
              onClick={closeRegistrationForm}
              disabled={isRegistering}
              aria-label="Close registration form"
            >
              <Icon name="close" size={18} />
            </button>
          </div>

          <form
            className="cura-admin-device-form"
            onSubmit={handleRegister}
          >
            <div className="cura-admin-device-form-grid">

              <label>
                Device ID *
                <input
                  type="text"
                  value={form.deviceId}
                  onChange={(event) =>
                    updateForm("deviceId", event.target.value)
                  }
                  placeholder="esp8266-001"
                  maxLength={64}
                  pattern="[a-zA-Z0-9_-]+"
                  required
                />
              </label>

              <label>
                Display name *
                <input
                  type="text"
                  value={form.name}
                  onChange={(event) =>
                    updateForm("name", event.target.value)
                  }
                  placeholder="Living Room Sensor"
                  maxLength={80}
                  required
                />
              </label>

              <label className="is-full">
                Consumer account email *
                <input
                  type="email"
                  value={form.ownerEmail}
                  onChange={(event) =>
                    updateForm("ownerEmail", event.target.value)
                  }
                  placeholder="customer@example.com"
                  maxLength={254}
                  required
                />
                <small>
                  The email must belong to an existing CURA account.
                </small>
              </label>

              <label>
                Hardware revision
                <input
                  type="text"
                  value={form.hardwareRevision}
                  onChange={(event) =>
                    updateForm(
                      "hardwareRevision",
                      event.target.value
                    )
                  }
                  placeholder="ESP-12E"
                  maxLength={64}
                />
              </label>

              <label>
                Installed app version
                <input
                  type="text"
                  value={form.applicationVersion}
                  onChange={(event) =>
                    updateForm(
                      "applicationVersion",
                      event.target.value
                    )
                  }
                  placeholder="1.0.0"
                  pattern="\d+\.\d+\.\d+([-+][0-9A-Za-z.-]+)?"
                  title="Use semantic versioning, e.g. 1.0.0"
                  maxLength={32}
                />
              </label>

              <label className="is-full">
                MicroPython runtime version
                <input
                  type="text"
                  value={form.runtimeVersion}
                  onChange={(event) =>
                    updateForm("runtimeVersion", event.target.value)
                  }
                  placeholder="e.g. 1.24.1"
                  maxLength={64}
                />
              </label>

            </div>

            <div className="cura-admin-device-form-info">
              <Icon name="alert" size={15} />
              <span>
                This creates the CURA device record and assigns
                ownership. It does not provision new MQTT credentials
                or physically configure the ESP8266.
              </span>
            </div>

            <div className="cura-admin-device-form-actions">
              <button
                type="button"
                className="cura-admin-device-cancel"
                onClick={closeRegistrationForm}
                disabled={isRegistering}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="cura-admin-device-submit"
                disabled={isRegistering}
              >
                <Icon name="plus" size={16} />
                {isRegistering
                  ? "Registering..."
                  : "Register device"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DEVICE LIST */}

      <div className="cura-admin-device-list-card">

        <div className="cura-admin-device-list-header">
          <div>
            <span>HARDWARE INVENTORY</span>
            <h2>Registered devices</h2>
            <p>
              Devices currently assigned to CURA accounts.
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

        {isLoading ? (
          <div className="cura-admin-device-state">
            <div className="cura-admin-device-spinner" />
            Loading registered devices...
          </div>
        ) : loadError ? (
          <div className="cura-admin-device-state is-error">
            <Icon name="alert" size={24} />
            <strong>Unable to load devices</strong>
            <p>{loadError}</p>

            <button type="button" onClick={loadDevices}>
              Try again
            </button>
          </div>
        ) : devices.length === 0 ? (
          <div className="cura-admin-device-empty">
            <div>
              <Icon name="cpu" size={26} />
            </div>

            <h3>No registered devices</h3>

            <p>
              Register your first ESP8266 and assign it
              to a consumer account.
            </p>

            <button
              type="button"
              className="cura-admin-devices-primary"
              onClick={openRegistrationForm}
            >
              <Icon name="plus" size={16} />
              Register first device
            </button>
          </div>
        ) : (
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

                      <td>
                        <span className="cura-admin-device-owner">
                          <Icon name="user" size={14} />
                          {getOwnerEmail(device)}
                        </span>
                      </td>

                      <td>
                        <code>
                          {device.applicationVersion || "Unknown"}
                        </code>
                      </td>

                      <td>
                        <span
                          className={`cura-admin-device-connection ${
                            device.isOnline ? "is-online" : "is-offline"
                          }`}
                        >
                          <i />
                          {device.isOnline ? "Online" : "Offline"}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`cura-admin-device-status is-${device.status}`}
                        >
                          {device.status}
                        </span>
                      </td>

                      <td>
                        <span className="cura-admin-device-date">
                          {formatDate(device.lastSeenAt)}
                        </span>
                      </td>

                      <td>
                        <div className="cura-admin-device-actions">
                          <button
                            type="button"
                            onClick={() => reassignDevice(device)}
                            disabled={busy}
                            title="Reassign owner"
                            aria-label={`Reassign ${device.name}`}
                          >
                            <Icon name="edit" size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleDeviceStatus(device)}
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

      <div className="cura-admin-device-footer">
        <Icon name="wifi" size={15} />
        Connection status is based on CURA's live telemetry
        service. A registered device may remain offline until
        it connects and sends telemetry.
      </div>

    </section>
  );
}
