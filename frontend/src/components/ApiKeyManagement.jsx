"use client";

import { useEffect, useState } from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const DEVICE_ID_PATTERN =
  /^[a-zA-Z0-9_-]{1,64}$/;

const INITIAL_FORM = {
  name: "",
  deviceId: "",
  expiresInDays: "30",
};

const MQTT_USERNAME = "cura_device";


/* =========================================================
   ICONS
========================================================= */

function Icon({ name, size = 18 }) {
  const icons = {
    key: (
      <>
        <circle cx="8" cy="15" r="5" />
        <path d="m11.5 11.5 9-9" />
        <path d="m17 6 3 3" />
        <path d="m14 9 3 3" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    copy: (
      <>
        <rect x="8" y="8" width="12" height="12" rx="2" />
        <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18" />
        <path d="M8 6V4h8v2" />
        <path d="m19 6-1 14H6L5 6" />
        <path d="M10 11v5M14 11v5" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 7v5h-5" />
        <path d="M4 17v-5h5" />
        <path d="M5.6 9a7 7 0 0 1 11.8-2L20 12" />
        <path d="M18.4 15a7 7 0 0 1-11.8 2L4 12" />
      </>
    ),
    shield: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    close: <path d="m18 6-12 12M6 6l12 12" />,
    check: <path d="m5 12 4 4L19 6" />,
    alert: (
      <>
        <path d="M12 3 2.5 20h19L12 3Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),
    lock: (
      <>
        <rect x="4" y="10" width="16" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
    cpu: (
      <>
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <rect x="9" y="9" width="6" height="6" rx="1" />
        <path d="M9 1v4M15 1v4M9 19v4M15 19v4M1 9h4M1 15h4M19 9h4M19 15h4" />
      </>
    ),
    wifi: (
      <>
        <path d="M5 12.55a11 11 0 0 1 14.08 0" />
        <path d="M1.42 9a16 16 0 0 1 21.16 0" />
        <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
        <circle cx="12" cy="20" r="1" />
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

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}


function getKeyStatus(key) {
  if (key.revokedAt) return "Revoked";

  if (
    key.expiresAt &&
    new Date(key.expiresAt).getTime() <= Date.now()
  ) {
    return "Expired";
  }

  return "Active";
}


function getMaskedKey(key) {
  return `${key.keyPrefix}_••••••••••••`;
}


function getScopeLabel(scope) {
  const labels = {
    "device:connect": "MQTT Connect",
    "read:readings": "Read",
    "control:devices": "Control",
  };

  return labels[scope] || scope;
}


/* =========================================================
   MAIN COMPONENT
========================================================= */

function ApiKeyManagement() {
  const [keys, setKeys] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [isCreateModalOpen, setIsCreateModalOpen] =
    useState(false);

  const [form, setForm] = useState(INITIAL_FORM);
  const [isCreating, setIsCreating] = useState(false);

  const [newSecret, setNewSecret] = useState(null);

  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [copiedDeviceId, setCopiedDeviceId] = useState(false);

  const [revokingKeyId, setRevokingKeyId] = useState(null);

  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");


  /* =====================================================
     LOAD API KEYS
  ===================================================== */

  async function loadKeys() {
    setIsLoading(true);
    setLoadError("");

    try {
      const response = await fetch(
        `${API_URL}/api/keys`,
        {
          method: "GET",
          credentials: "include",
          headers: {
            Accept: "application/json",
          },
          cache: "no-store",
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to load credentials."
        );
      }

      setKeys(
        Array.isArray(result.keys) ? result.keys : []
      );

    } catch (error) {
      setLoadError(
        error.message ||
        "Unable to connect to the CURA server."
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
          `${API_URL}/api/keys`,
          {
            credentials: "include",
            headers: {
              Accept: "application/json",
            },
            cache: "no-store",
          }
        );

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            result.message || "Unable to load credentials."
          );
        }

        if (!cancelled) {
          setKeys(
            Array.isArray(result.keys) ? result.keys : []
          );
          setLoadError("");
        }

      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error.message ||
            "Unable to connect to the CURA server."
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
     FORM HANDLING
  ===================================================== */

  function updateForm(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }


  function openCreateModal() {
    setForm(INITIAL_FORM);
    setActionError("");
    setActionMessage("");
    setIsCreateModalOpen(true);
  }


  function closeCreateModal() {
    if (isCreating) return;

    setIsCreateModalOpen(false);
    setActionError("");
  }


  /* =====================================================
     GENERATE DEVICE CREDENTIAL
  ===================================================== */

  async function handleCreateKey(event) {
    event.preventDefault();

    setActionError("");
    setActionMessage("");

    const name = form.name.trim();
    const deviceId = form.deviceId.trim();

    if (!name || name.length > 60) {
      setActionError(
        "Device name must contain 1–60 characters."
      );
      return;
    }

    if (!DEVICE_ID_PATTERN.test(deviceId)) {
      setActionError(
        "Invalid device ID. Use letters, numbers, underscores or hyphens."
      );
      return;
    }

    const expiresInDays =
      form.expiresInDays === "never"
        ? null
        : Number(form.expiresInDays);

    setIsCreating(true);

    try {
      const response = await fetch(
        `${API_URL}/api/keys`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            name,
            deviceId,
            scopes: ["device:connect"],
            expiresInDays,
          }),
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to generate device credentials."
        );
      }

      /*
       * The updated backend returns:
       *
       * result.provisioning
       * result.key
       * result.secret
       *
       * It no longer returns result.device because the
       * Device document is created only on first MQTT auth.
       */

      if (
        !result.secret ||
        !result.key ||
        !result.provisioning
      ) {
        throw new Error(
          "The server returned an incomplete provisioning response."
        );
      }

      setKeys((current) => [
        result.key,
        ...current.filter(
          (key) => key.keyId !== result.key.keyId
        ),
      ]);

      setNewSecret({
        value: result.secret,
        name: result.provisioning.name,
        deviceId: result.provisioning.deviceId,
        status: result.provisioning.status,
      });

      setCopiedKey(false);
      setCopiedConfig(false);
      setCopiedDeviceId(false);

      setIsCreateModalOpen(false);
      setForm(INITIAL_FORM);

      setActionMessage(
        "Credentials generated. Your device is awaiting its first MQTT connection."
      );

    } catch (error) {
      setActionError(
        error.message ||
        "Something went wrong while generating credentials."
      );

    } finally {
      setIsCreating(false);
    }
  }


  /* =====================================================
     CLIPBOARD
  ===================================================== */

  async function copyText(text, type) {
    try {
      await navigator.clipboard.writeText(text);

      if (type === "key") setCopiedKey(true);
      if (type === "config") setCopiedConfig(true);
      if (type === "deviceId") setCopiedDeviceId(true);

      setActionError("");

    } catch {
      setActionError(
        "Clipboard access failed. Please copy the text manually."
      );
    }
  }


  function copySecret() {
    if (!newSecret?.value) return;

    copyText(newSecret.value, "key");
  }


  function copyDeviceConfig() {
    if (!newSecret?.value) return;

    const config = [
      'MQTT_USERNAME = "cura_device"',
      `MQTT_PASSWORD = "${newSecret.value}"`,
    ].join("\n");

    copyText(config, "config");
  }


  function copyDeviceId() {
    if (!newSecret?.deviceId) return;

    copyText(
      `DEVICE_ID = "${newSecret.deviceId}"`,
      "deviceId"
    );
  }


  function dismissSecret() {
    setNewSecret(null);
    setCopiedKey(false);
    setCopiedConfig(false);
    setCopiedDeviceId(false);
  }


  /* =====================================================
     REVOKE CREDENTIAL
  ===================================================== */

  async function handleRevoke(key) {
    if (getKeyStatus(key) !== "Active") return;

    const confirmed = window.confirm(
      `Revoke credentials for "${key.name}"?\n\nNew MQTT connections using this key will be rejected. An already connected device may remain connected until it reconnects.`
    );

    if (!confirmed) return;

    setRevokingKeyId(key.keyId);
    setActionError("");
    setActionMessage("");

    try {
      const response = await fetch(
        `${API_URL}/api/keys/${encodeURIComponent(key.keyId)}`,
        {
          method: "DELETE",
          credentials: "include",
          headers: {
            Accept: "application/json",
          },
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to revoke credentials."
        );
      }

      setKeys((current) =>
        current.map((item) =>
          item.keyId === key.keyId ? result.key : item
        )
      );

      setActionMessage(
        `"${key.name}" credentials revoked successfully.`
      );

    } catch (error) {
      setActionError(
        error.message || "Unable to revoke credentials."
      );

    } finally {
      setRevokingKeyId(null);
    }
  }


  /* =====================================================
     STATISTICS
  ===================================================== */

  const activeCount = keys.filter(
    (key) => getKeyStatus(key) === "Active"
  ).length;

  const revokedCount = keys.filter(
    (key) => getKeyStatus(key) === "Revoked"
  ).length;

  const expiredCount = keys.filter(
    (key) => getKeyStatus(key) === "Expired"
  ).length;

  const provisioningIds = new Set(
    keys
      .map((key) => key.deviceId)
      .filter(Boolean)
  ).size;


  /* =====================================================
     UI
  ===================================================== */

  return (
    <section className="cura-api-keys">

      {/* HEADER */}

      <div className="cura-api-header">
        <div>
          <div className="cura-api-eyebrow">
            <span className="cura-api-eyebrow-dot" />
            CURA DEVICE PROVISIONING
          </div>

          <h1>Device Provisioning</h1>

          <p>
            Generate device-specific credentials and
            securely connect your IoT hardware to the
            CURA cloud platform.
          </p>
        </div>

        <button
          type="button"
          className="cura-api-primary-button"
          onClick={openCreateModal}
        >
          <Icon name="plus" size={17} />
          Generate Device Key
        </button>
      </div>


      {/* STATISTICS */}

      <div className="cura-api-stats">

        <div className="cura-api-stat-card">
          <div className="cura-api-stat-icon">
            <Icon name="key" size={19} />
          </div>
          <div>
            <span>Total Credentials</span>
            <strong>{keys.length}</strong>
          </div>
        </div>

        <div className="cura-api-stat-card">
          <div className="cura-api-stat-icon">
            <Icon name="cpu" size={19} />
          </div>
          <div>
            <span>Provisioning IDs</span>
            <strong>{provisioningIds}</strong>
          </div>
        </div>

        <div className="cura-api-stat-card">
          <div className="cura-api-stat-icon is-active">
            <Icon name="shield" size={19} />
          </div>
          <div>
            <span>Active Credentials</span>
            <strong>{activeCount}</strong>
          </div>
        </div>

        <div className="cura-api-stat-card">
          <div className="cura-api-stat-icon is-revoked">
            <Icon name="lock" size={19} />
          </div>
          <div>
            <span>Revoked / Expired</span>
            <strong>{revokedCount + expiredCount}</strong>
          </div>
        </div>

      </div>


      {/* NEW DEVICE CREDENTIALS */}

      {newSecret && (
        <div className="cura-api-secret-panel">

          <div className="cura-api-secret-heading">

            <div className="cura-api-secret-icon">
              <Icon name="check" size={20} />
            </div>

            <div>
              <strong>Device credentials generated</strong>
              <p>
                {newSecret.name} is awaiting its first
                authenticated MQTT connection.
              </p>
            </div>

            <button
              type="button"
              className="cura-api-secret-close"
              onClick={dismissSecret}
              aria-label="Dismiss credentials"
            >
              <Icon name="close" size={18} />
            </button>

          </div>


          {/* SECRET */}

          <div className="cura-api-form-group">
            <label>Generated CURA API Key</label>

            <div className="cura-api-secret-field">
              <code>{newSecret.value}</code>

              <button
                type="button"
                className="cura-api-copy-button"
                onClick={copySecret}
              >
                <Icon
                  name={copiedKey ? "check" : "copy"}
                  size={16}
                />
                {copiedKey ? "Copied" : "Copy key"}
              </button>
            </div>

            <small>
              This secret is shown only once. Save it
              securely before dismissing this panel.
            </small>
          </div>


          {/* DEVICE ID */}

          <div
            className="cura-api-form-group"
            style={{ marginTop: "19px" }}
          >
            <label>Step 1 — Device ID</label>

            <div className="cura-api-secret-field">
              <code>
                DEVICE_ID = "{newSecret.deviceId}"
              </code>

              <button
                type="button"
                className="cura-api-copy-button"
                onClick={copyDeviceId}
              >
                <Icon
                  name={copiedDeviceId ? "check" : "copy"}
                  size={16}
                />
                {copiedDeviceId ? "Copied" : "Copy"}
              </button>
            </div>

            <small>
              This must exactly match DEVICE_ID in
              hardware/main.py.
            </small>
          </div>


          {/* MQTT CREDENTIALS */}

          <div
            className="cura-api-form-group"
            style={{ marginTop: "19px" }}
          >
            <label>Step 2 — MQTT Credentials</label>

            <div className="cura-api-secret-field">
              <code>
                {`MQTT_USERNAME = "${MQTT_USERNAME}"\nMQTT_PASSWORD = "${newSecret.value}"`}
              </code>

              <button
                type="button"
                className="cura-api-copy-button"
                onClick={copyDeviceConfig}
              >
                <Icon
                  name={copiedConfig ? "check" : "copy"}
                  size={16}
                />
                {copiedConfig ? "Copied" : "Copy config"}
              </button>
            </div>

            <small>
              Add these values to hardware/config.py.
              Preserve your existing Wi-Fi credentials,
              broker host and port.
            </small>
          </div>


          {/* MQTT TOPICS */}

          <div
            className="cura-api-security-note"
            style={{ marginTop: "20px" }}
          >
            <div className="cura-api-security-icon">
              <Icon name="wifi" size={19} />
            </div>

            <div>
              <strong>
                Step 3 — Connect hardware to CURA
              </strong>

              <p>
                Client ID:
                {" "}
                <code>
                  {"cura-" + newSecret.deviceId}
                </code>
              </p>

              <p style={{ marginTop: "7px" }}>
                Telemetry topic:
                {" "}
                <code>
                  {"cura/devices/" + newSecret.deviceId + "/telemetry"}
                </code>
              </p>

              <p style={{ marginTop: "7px" }}>
                On successful first authentication,
                CURA will automatically register this
                device under your account.
              </p>
            </div>
          </div>


          {/* SECURITY */}

          <div className="cura-api-secret-warning">
            <Icon name="alert" size={16} />
            <span>
              Never upload this secret to GitHub or expose
              it in frontend JavaScript. Anyone holding
              it can authenticate as this device.
            </span>
          </div>

          <button
            type="button"
            className="cura-api-secret-dismiss"
            onClick={dismissSecret}
          >
            I've saved my credentials
          </button>

        </div>
      )}


      {/* NOTIFICATIONS */}

      {(actionMessage || actionError) && (
        <div
          className={`cura-api-notice ${
            actionError ? "is-error" : "is-success"
          }`}
          role="status"
        >
          <Icon
            name={actionError ? "alert" : "check"}
            size={17}
          />

          <span>{actionError || actionMessage}</span>

          <button
            type="button"
            onClick={() => {
              setActionMessage("");
              setActionError("");
            }}
            aria-label="Dismiss message"
          >
            <Icon name="close" size={15} />
          </button>
        </div>
      )}


      {/* CREDENTIAL LIST */}

      <div className="cura-api-list-card">

        <div className="cura-api-list-header">

          <div>
            <h2>Device Credentials</h2>
            <p>
              Provisioning credentials associated with
              your CURA account.
            </p>
          </div>

          <button
            type="button"
            className="cura-api-refresh-button"
            onClick={loadKeys}
            disabled={isLoading}
          >
            <Icon name="refresh" size={17} />
            Refresh
          </button>

        </div>


        {isLoading ? (

          <div className="cura-api-state">
            <div className="cura-api-spinner" />
            <span>Loading device credentials...</span>
          </div>

        ) : loadError ? (

          <div className="cura-api-state is-error">
            <Icon name="alert" size={24} />

            <strong>Unable to load credentials</strong>
            <p>{loadError}</p>

            <button
              type="button"
              className="cura-api-secondary-button"
              onClick={loadKeys}
            >
              Try again
            </button>
          </div>

        ) : keys.length === 0 ? (

          <div className="cura-api-empty">

            <div className="cura-api-empty-icon">
              <Icon name="cpu" size={27} />
            </div>

            <h3>No device credentials yet</h3>

            <p>
              Generate a unique CURA API key for your
              ESP8266 hardware. Its device record will
              be created after successful MQTT
              authentication.
            </p>

            <button
              type="button"
              className="cura-api-primary-button"
              onClick={openCreateModal}
            >
              <Icon name="plus" size={17} />
              Generate your first key
            </button>

          </div>

        ) : (

          <div className="cura-api-table-wrap">

            <table className="cura-api-table">

              <thead>
                <tr>
                  <th>DEVICE</th>
                  <th>DEVICE ID</th>
                  <th>CREDENTIAL</th>
                  <th>PERMISSIONS</th>
                  <th>LAST USED</th>
                  <th>EXPIRES</th>
                  <th>KEY STATUS</th>
                  <th>ACTION</th>
                </tr>
              </thead>

              <tbody>

                {keys.map((key) => {
                  const status = getKeyStatus(key);

                  return (
                    <tr key={key.keyId}>

                      <td>
                        <div className="cura-api-key-name">
                          <strong>{key.name}</strong>
                          <small>
                            Created {formatDate(key.createdAt)}
                          </small>
                        </div>
                      </td>

                      <td>
                        <code className="cura-api-masked-key">
                          {key.deviceId || "Legacy key"}
                        </code>
                      </td>

                      <td>
                        <code className="cura-api-masked-key">
                          {getMaskedKey(key)}
                        </code>
                      </td>

                      <td>
                        <div className="cura-api-scopes">
                          {(key.scopes || []).map((scope) => (
                            <span key={scope}>
                              {getScopeLabel(scope)}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td>
                        <span className="cura-api-muted">
                          {formatDate(key.lastUsedAt)}
                        </span>
                      </td>

                      <td>
                        <span className="cura-api-muted">
                          {formatDate(key.expiresAt)}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`cura-api-status is-${status.toLowerCase()}`}
                        >
                          <i />
                          {status}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          className="cura-api-revoke-button"
                          onClick={() => handleRevoke(key)}
                          disabled={
                            status !== "Active" ||
                            revokingKeyId === key.keyId
                          }
                          title="Revoke device credential"
                        >
                          <Icon name="trash" size={16} />
                          {revokingKeyId === key.keyId
                            ? "Revoking..."
                            : "Revoke"}
                        </button>
                      </td>

                    </tr>
                  );
                })}

              </tbody>
            </table>

          </div>
        )}

      </div>


      {/* SECURITY INFORMATION */}

      <div className="cura-api-security-note">

        <div className="cura-api-security-icon">
          <Icon name="lock" size={19} />
        </div>

        <div>
          <strong>
            Device authentication and automatic registration
          </strong>

          <p>
            Generating a credential does not register
            the physical device. CURA creates its
            device record only after the hardware
            successfully authenticates with the MQTT
            broker for the first time.
          </p>
        </div>

      </div>


      {/* REGISTER DEVICE MODAL */}

      {isCreateModalOpen && (

        <div
          className="cura-api-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeCreateModal();
            }
          }}
        >

          <div
            className="cura-api-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cura-api-modal-title"
          >

            <div className="cura-api-modal-header">

              <div className="cura-api-modal-icon">
                <Icon name="cpu" size={21} />
              </div>

              <button
                type="button"
                onClick={closeCreateModal}
                className="cura-api-modal-close"
                disabled={isCreating}
                aria-label="Close dialog"
              >
                <Icon name="close" size={19} />
              </button>

            </div>

            <h2 id="cura-api-modal-title">
              Generate Device Credentials
            </h2>

            <p className="cura-api-modal-description">
              Create a unique authentication credential
              for your IoT hardware. The actual device
              will register after its first successful
              MQTT connection.
            </p>

            <form onSubmit={handleCreateKey}>

              <div className="cura-api-form-group">

                <label htmlFor="cura-device-name">
                  Device Name
                </label>

                <input
                  id="cura-device-name"
                  type="text"
                  placeholder="e.g. Living Room Sensor"
                  value={form.name}
                  onChange={(event) =>
                    updateForm("name", event.target.value)
                  }
                  maxLength={60}
                  required
                />

                <small>
                  A friendly name for your hardware.
                </small>

              </div>


              <div className="cura-api-form-group">

                <label htmlFor="cura-device-id">
                  Device ID
                </label>

                <input
                  id="cura-device-id"
                  type="text"
                  placeholder="esp8266-001"
                  value={form.deviceId}
                  onChange={(event) =>
                    updateForm("deviceId", event.target.value)
                  }
                  maxLength={64}
                  pattern="[A-Za-z0-9_-]{1,64}"
                  autoComplete="off"
                  spellCheck={false}
                  required
                />

                <small>
                  Must exactly match DEVICE_ID in
                  hardware/main.py.
                </small>

              </div>


              <div className="cura-api-form-group">

                <label>
                  Required Permission
                </label>

                <div className="cura-api-permission-option">

                  <label style={{ cursor: "default" }}>

                    <span
                      className="cura-api-checkbox-custom"
                      style={{
                        background: "var(--api-orange)",
                        borderColor: "var(--api-orange)",
                        color: "#fff",
                      }}
                    >
                      <Icon name="check" size={13} />
                    </span>

                    <span className="cura-api-permission-copy">
                      <strong>Device Connection</strong>
                      <small>
                        Allows hardware to authenticate
                        with the CURA MQTT broker.
                      </small>
                    </span>

                  </label>

                </div>

              </div>


              <div className="cura-api-form-group">

                <label htmlFor="cura-device-expiry">
                  Credential Expiration
                </label>

                <select
                  id="cura-device-expiry"
                  value={form.expiresInDays}
                  onChange={(event) =>
                    updateForm(
                      "expiresInDays",
                      event.target.value
                    )
                  }
                >
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                  <option value="180">180 days</option>
                  <option value="365">1 year</option>
                  <option value="never">Never expires</option>
                </select>

              </div>


              {actionError && (
                <div className="cura-api-form-error">
                  <Icon name="alert" size={15} />
                  {actionError}
                </div>
              )}


              <div className="cura-api-modal-actions">

                <button
                  type="button"
                  className="cura-api-secondary-button"
                  onClick={closeCreateModal}
                  disabled={isCreating}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="cura-api-primary-button"
                  disabled={isCreating}
                >
                  <Icon name="key" size={16} />

                  {isCreating
                    ? "Generating..."
                    : "Generate Device Key"}
                </button>

              </div>

            </form>

            <div className="cura-api-modal-footnote">
              <Icon name="lock" size={14} />
              Your secret will only be shown once.
            </div>

          </div>

        </div>
      )}

    </section>
  );
}

export default ApiKeyManagement;