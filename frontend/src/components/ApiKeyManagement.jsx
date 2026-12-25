
"use client";

import { useEffect, useState } from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const INITIAL_FORM = {
  name: "",
  scopes: ["read:readings"],
  expiresInDays: "30",
};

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

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getKeyStatus(key) {
  if (key.revokedAt) {
    return "Revoked";
  }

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

function ApiKeyManagement() {
  const [keys, setKeys] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [isCreateModalOpen, setIsCreateModalOpen] =
    useState(false);

  const [form, setForm] = useState(INITIAL_FORM);
  const [isCreating, setIsCreating] = useState(false);

  const [newSecret, setNewSecret] = useState(null);
  const [copied, setCopied] = useState(false);

  const [revokingKeyId, setRevokingKeyId] =
    useState(null);

  const [actionMessage, setActionMessage] =
    useState("");
  const [actionError, setActionError] = useState("");

  // --------------------------------------------------
  // LOAD API KEYS
  // --------------------------------------------------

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
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Unable to load API keys."
        );
      }

      setKeys(
        Array.isArray(result.keys)
          ? result.keys
          : []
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
          }
        );

        const result = await response
          .json()
          .catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            result.message ||
            "Unable to load API keys."
          );
        }

        if (!cancelled) {
          setKeys(
            Array.isArray(result.keys)
              ? result.keys
              : []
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

  // --------------------------------------------------
  // FORM HANDLING
  // --------------------------------------------------

  function updateForm(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function toggleScope(scope) {
    setForm((current) => {
      const alreadySelected =
        current.scopes.includes(scope);

      return {
        ...current,
        scopes: alreadySelected
          ? current.scopes.filter(
              (item) => item !== scope
            )
          : [...current.scopes, scope],
      };
    });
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
  }

  // --------------------------------------------------
  // CREATE API KEY
  // --------------------------------------------------

  async function handleCreateKey(event) {
    event.preventDefault();

    setActionError("");
    setActionMessage("");

    const name = form.name.trim();

    if (!name) {
      setActionError("Please enter an API key name.");
      return;
    }

    if (form.scopes.length === 0) {
      setActionError(
        "Select at least one permission."
      );
      return;
    }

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
            scopes: form.scopes,
            expiresInDays:
              form.expiresInDays === "never"
                ? null
                : Number(form.expiresInDays),
          }),
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Unable to create API key."
        );
      }

      if (!result.secret || !result.key) {
        throw new Error(
          "The server did not return the new API key."
        );
      }

      setKeys((current) => [
        result.key,
        ...current.filter(
          (key) => key.keyId !== result.key.keyId
        ),
      ]);

      // The raw secret is kept only in component memory.
      setNewSecret({
        value: result.secret,
        name: result.key.name,
      });

      setCopied(false);
      setIsCreateModalOpen(false);
      setForm(INITIAL_FORM);
      setActionMessage(
        "API key created. Copy its secret now."
      );
    } catch (error) {
      setActionError(
        error.message ||
        "Something went wrong while creating the key."
      );
    } finally {
      setIsCreating(false);
    }
  }

  // --------------------------------------------------
  // COPY NEW SECRET
  // --------------------------------------------------

  async function copySecret() {
    if (!newSecret?.value) return;

    try {
      await navigator.clipboard.writeText(
        newSecret.value
      );

      setCopied(true);
      setActionError("");
    } catch {
      setActionError(
        "Clipboard access failed. Please select and copy the key manually."
      );
    }
  }

  function dismissSecret() {
    setNewSecret(null);
    setCopied(false);
  }

  // --------------------------------------------------
  // REVOKE API KEY
  // --------------------------------------------------

  async function handleRevoke(key) {
    const status = getKeyStatus(key);

    if (status !== "Active") return;

    const confirmed = window.confirm(
      `Revoke "${key.name}"? Applications using this key will lose access immediately.`
    );

    if (!confirmed) return;

    setRevokingKeyId(key.keyId);
    setActionError("");
    setActionMessage("");

    try {
      const response = await fetch(
        `${API_URL}/api/keys/${encodeURIComponent(
          key.keyId
        )}`,
        {
          method: "DELETE",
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
          result.message ||
          "Unable to revoke API key."
        );
      }

      setKeys((current) =>
        current.map((item) =>
          item.keyId === key.keyId
            ? result.key
            : item
        )
      );

      setActionMessage(
        `"${key.name}" has been revoked.`
      );
    } catch (error) {
      setActionError(
        error.message ||
        "Unable to revoke API key."
      );
    } finally {
      setRevokingKeyId(null);
    }
  }

  // --------------------------------------------------
  // STATISTICS
  // --------------------------------------------------

  const activeCount = keys.filter(
    (key) => getKeyStatus(key) === "Active"
  ).length;

  const revokedCount = keys.filter(
    (key) => getKeyStatus(key) === "Revoked"
  ).length;

  const expiredCount = keys.filter(
    (key) => getKeyStatus(key) === "Expired"
  ).length;

  // --------------------------------------------------
  // PAGE UI
  // --------------------------------------------------

  return (
    <section className="cura-api-keys">

      {/* PAGE HEADER */}

      <div className="cura-api-header">
        <div>
          <div className="cura-api-eyebrow">
            <span className="cura-api-eyebrow-dot" />
            DEVELOPER PLATFORM
          </div>

          <h1>API Key Management</h1>

          <p>
            Create and manage secure credentials for
            applications connecting to your CURA
            workspace.
          </p>
        </div>

        <button
          type="button"
          className="cura-api-primary-button"
          onClick={openCreateModal}
        >
          <Icon name="plus" size={17} />
          Generate API Key
        </button>
      </div>

      {/* STATUS CARDS */}

      <div className="cura-api-stats">

        <div className="cura-api-stat-card">
          <div className="cura-api-stat-icon">
            <Icon name="key" size={19} />
          </div>

          <div>
            <span>Total API Keys</span>
            <strong>{keys.length}</strong>
          </div>
        </div>

        <div className="cura-api-stat-card">
          <div className="cura-api-stat-icon is-active">
            <Icon name="shield" size={19} />
          </div>

          <div>
            <span>Active Keys</span>
            <strong>{activeCount}</strong>
          </div>
        </div>

        <div className="cura-api-stat-card">
          <div className="cura-api-stat-icon is-revoked">
            <Icon name="lock" size={19} />
          </div>

          <div>
            <span>Revoked Keys</span>
            <strong>{revokedCount}</strong>
          </div>
        </div>

        <div className="cura-api-stat-card">
          <div className="cura-api-stat-icon is-expired">
            <Icon name="clock" size={19} />
          </div>

          <div>
            <span>Expired Keys</span>
            <strong>{expiredCount}</strong>
          </div>
        </div>

      </div>

      {/* ONE-TIME SECRET DISPLAY */}

      {newSecret && (
        <div className="cura-api-secret-panel">

          <div className="cura-api-secret-heading">
            <div className="cura-api-secret-icon">
              <Icon name="shield" size={20} />
            </div>

            <div>
              <strong>API key generated successfully</strong>
              <p>
                Save this secret somewhere secure. It
                will not be displayed again.
              </p>
            </div>

            <button
              type="button"
              className="cura-api-secret-close"
              onClick={dismissSecret}
              aria-label="Dismiss secret"
            >
              <Icon name="close" size={18} />
            </button>
          </div>

          <div className="cura-api-secret-field">
            <code>{newSecret.value}</code>

            <button
              type="button"
              onClick={copySecret}
              className="cura-api-copy-button"
            >
              <Icon
                name={copied ? "check" : "copy"}
                size={16}
              />
              {copied ? "Copied" : "Copy key"}
            </button>
          </div>

          <div className="cura-api-secret-warning">
            <Icon name="alert" size={16} />
            <span>
              Anyone with this key may access the
              permissions assigned to it. Do not share
              it publicly or commit it to Git.
            </span>
          </div>

          <button
            type="button"
            className="cura-api-secret-dismiss"
            onClick={dismissSecret}
          >
            I've saved my key
          </button>

        </div>
      )}

      {/* NOTICES */}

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

      {/* API KEY TABLE */}

      <div className="cura-api-list-card">

        <div className="cura-api-list-header">
          <div>
            <h2>Your API Keys</h2>
            <p>
              Credentials belonging to your CURA
              account.
            </p>
          </div>

          <button
            type="button"
            className="cura-api-refresh-button"
            onClick={loadKeys}
            disabled={isLoading}
            aria-label="Refresh API keys"
          >
            <Icon name="refresh" size={17} />
            Refresh
          </button>
        </div>

        {isLoading ? (
          <div className="cura-api-state">
            <div className="cura-api-spinner" />
            <span>Loading your API keys...</span>
          </div>
        ) : loadError ? (
          <div className="cura-api-state is-error">
            <Icon name="alert" size={24} />
            <strong>Unable to load API keys</strong>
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
              <Icon name="key" size={27} />
            </div>

            <h3>No API keys yet</h3>

            <p>
              Generate your first API key to prepare
              an application for secure CURA API
              access.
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
                  <th>KEY NAME</th>
                  <th>API KEY</th>
                  <th>PERMISSIONS</th>
                  <th>LAST USED</th>
                  <th>EXPIRES</th>
                  <th>STATUS</th>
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
                          {getMaskedKey(key)}
                        </code>
                      </td>

                      <td>
                        <div className="cura-api-scopes">
                          {key.scopes.map((scope) => (
                            <span key={scope}>
                              {scope === "read:readings"
                                ? "Read"
                                : "Control"}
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
                          title={
                            status === "Active"
                              ? "Revoke API key"
                              : "This key is no longer active"
                          }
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
          <strong>Keep your API credentials secure</strong>

          <p>
            API keys should be stored on trusted
            servers, never in public repositories or
            browser-side code. Revoke any key that
            you suspect has been compromised.
          </p>
        </div>
      </div>

      {/* CREATE API KEY MODAL */}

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
                <Icon name="key" size={21} />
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
              Generate API Key
            </h2>

            <p className="cura-api-modal-description">
              Create a new credential for an application
              or integration.
            </p>

            <form onSubmit={handleCreateKey}>

              <div className="cura-api-form-group">
                <label htmlFor="cura-api-name">
                  Key name
                </label>

                <input
                  id="cura-api-name"
                  type="text"
                  placeholder="e.g. Production Backend"
                  value={form.name}
                  onChange={(event) =>
                    updateForm("name", event.target.value)
                  }
                  maxLength={60}
                  required
                />

                <small>
                  Use a name that helps identify where
                  this key is being used.
                </small>
              </div>

              <div className="cura-api-form-group">
                <label>Permissions</label>

                <div className="cura-api-permission-option">
                  <label>
                    <input
                      type="checkbox"
                      checked={form.scopes.includes(
                        "read:readings"
                      )}
                      onChange={() =>
                        toggleScope("read:readings")
                      }
                    />

                    <span className="cura-api-checkbox-custom">
                      <Icon name="check" size={13} />
                    </span>

                    <span className="cura-api-permission-copy">
                      <strong>Read sensor readings</strong>
                      <small>
                        Permission to retrieve sensor data.
                      </small>
                    </span>
                  </label>
                </div>

                <div className="cura-api-permission-option">
                  <label>
                    <input
                      type="checkbox"
                      checked={form.scopes.includes(
                        "control:devices"
                      )}
                      onChange={() =>
                        toggleScope("control:devices")
                      }
                    />

                    <span className="cura-api-checkbox-custom">
                      <Icon name="check" size={13} />
                    </span>

                    <span className="cura-api-permission-copy">
                      <strong>Control devices</strong>
                      <small>
                        Permission to send device commands.
                      </small>
                    </span>
                  </label>
                </div>
              </div>

              <div className="cura-api-form-group">
                <label htmlFor="cura-api-expiry">
                  Expiration
                </label>

                <select
                  id="cura-api-expiry"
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
                    : "Generate key"}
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
