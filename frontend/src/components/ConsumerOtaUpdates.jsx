
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const ACTIVE_STATUSES = [
  "queued",
  "notified",
  "downloading",
  "verifying",
  "installing",
  "rebooting",
];

function Icon({ name, size = 18 }) {
  const icons = {
    cpu: (
      <>
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12" />
        <path d="m7 10 5 5 5-5" />
        <path d="M5 20h14" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M5.6 9a7 7 0 0 1 11.8-2L20 12M18.4 15a7 7 0 0 1-11.8 2L4 12" />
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
    check: <path d="m5 12 4 4L19 6" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    alert: (
      <>
        <path d="M12 3 2.5 20h19L12 3Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),
    file: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h8" />
      </>
    ),
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    close: <path d="m18 6-12 12M6 6l12 12" />,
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
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "Unknown size";
  }

  return bytes < 1024
    ? `${bytes} B`
    : `${(bytes / 1024).toFixed(1)} KB`;
}

function getId(value) {
  if (!value) return "";
  return String(value._id || value.id || value);
}

function getDeploymentLabel(status) {
  const labels = {
    queued: "Queued",
    notified: "Connecting to device",
    downloading: "Downloading firmware",
    verifying: "Verifying firmware",
    installing: "Installing update",
    rebooting: "Restarting device",
    succeeded: "Update completed",
    failed: "Update failed",
    cancelled: "Cancelled",
  };

  return labels[status] || "Preparing update";
}

function getStatusClass(status) {
  if (status === "succeeded") return "success";
  if (status === "failed") return "failed";
  if (status === "cancelled") return "muted";
  if (ACTIVE_STATUSES.includes(status)) return "active";
  return "muted";
}

export default function ConsumerOtaUpdates() {
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");

  const [updates, setUpdates] = useState([]);
  const [deployments, setDeployments] = useState([]);

  const [isLoadingDevices, setIsLoadingDevices] = useState(true);
  const [isLoadingUpdates, setIsLoadingUpdates] = useState(false);
  const [isLoadingDeployments, setIsLoadingDeployments] =
    useState(true);

  const [loadError, setLoadError] = useState("");
  const [updatesError, setUpdatesError] = useState("");

  const [startingReleaseId, setStartingReleaseId] = useState(null);
  const [notice, setNotice] = useState(null);

  const selectedDevice = useMemo(
    () =>
      devices.find(
        (device) => device.deviceId === selectedDeviceId
      ) || null,
    [devices, selectedDeviceId]
  );

  const activeDeployment = useMemo(
    () =>
      deployments.find(
        (deployment) =>
          deployment.device?.deviceId === selectedDeviceId &&
          ACTIVE_STATUSES.includes(deployment.status)
      ) || null,
    [deployments, selectedDeviceId]
  );

  const loadDevices = useCallback(async () => {
    setIsLoadingDevices(true);
    setLoadError("");

    try {
      const response = await fetch(
        `${API_URL}/api/ota/devices`,
        {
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

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to load your devices."
        );
      }

      const nextDevices = Array.isArray(result.data)
        ? result.data
        : [];

      setDevices(nextDevices);

      setSelectedDeviceId((current) => {
        if (
          current &&
          nextDevices.some(
            (device) => device.deviceId === current
          )
        ) {
          return current;
        }

        return nextDevices[0]?.deviceId || "";
      });
    } catch (error) {
      setLoadError(
        error.message || "Unable to connect to CURA."
      );
    } finally {
      setIsLoadingDevices(false);
    }
  }, []);

  const loadDeployments = useCallback(async () => {
    setIsLoadingDeployments(true);

    try {
      const response = await fetch(
        `${API_URL}/api/ota/deployments`,
        {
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

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to load update history."
        );
      }

      setDeployments(
        Array.isArray(result.data) ? result.data : []
      );
    } catch (error) {
      setNotice({
        type: "error",
        message:
          error.message || "Unable to load update history.",
      });
    } finally {
      setIsLoadingDeployments(false);
    }
  }, []);

  // --------------------------------------------------
  // INITIAL LOAD
  // --------------------------------------------------

  useEffect(() => {
    loadDevices();
    loadDeployments();
  }, [loadDevices, loadDeployments]);

  // --------------------------------------------------
  // LOAD UPDATES FOR SELECTED DEVICE
  // --------------------------------------------------

  useEffect(() => {
    if (!selectedDeviceId) {
      setUpdates([]);
      setUpdatesError("");
      return;
    }

    let cancelled = false;

    async function fetchUpdates() {
      setIsLoadingUpdates(true);
      setUpdatesError("");

      try {
        const response = await fetch(
          `${API_URL}/api/ota/devices/${encodeURIComponent(
            selectedDeviceId
          )}/updates`,
          {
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

        if (!response.ok) {
          throw new Error(
            result.message || "Unable to check for updates."
          );
        }

        if (!cancelled) {
          setUpdates(
            Array.isArray(result.data) ? result.data : []
          );
        }
      } catch (error) {
        if (!cancelled) {
          setUpdates([]);
          setUpdatesError(
            error.message || "Unable to check for updates."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingUpdates(false);
        }
      }
    }

    fetchUpdates();

    return () => {
      cancelled = true;
    };
  }, [selectedDeviceId]);

  // --------------------------------------------------
  // REFRESH ACTIVE DEPLOYMENTS
  // --------------------------------------------------

  const hasActiveDeployments = deployments.some(
    (deployment) =>
      ACTIVE_STATUSES.includes(deployment.status)
  );

  useEffect(() => {
    if (!hasActiveDeployments) return undefined;

    const timer = window.setInterval(() => {
      loadDeployments();
    }, 3000);

    return () => window.clearInterval(timer);
  }, [hasActiveDeployments, loadDeployments]);

  // --------------------------------------------------
  // START UPDATE
  // --------------------------------------------------

  async function startUpdate(release) {
    if (!selectedDevice) return;

    if (!selectedDevice.isOnline) {
      setNotice({
        type: "error",
        message:
          "Your device is offline. Connect it before installing an update.",
      });
      return;
    }

    if (activeDeployment) {
      setNotice({
        type: "error",
        message:
          "An update is already in progress for this device.",
      });
      return;
    }

    const confirmed = window.confirm(
      `Install firmware ${release.version} on ${selectedDevice.name}?\n\nKeep the device powered during the update.`
    );

    if (!confirmed) return;

    setStartingReleaseId(release.id);
    setNotice(null);

    try {
      const response = await fetch(
        `${API_URL}/api/ota/deployments`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            deviceId: selectedDevice.deviceId,
            releaseId: release.id,
          }),
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to start firmware deployment."
        );
      }

      setNotice({
        type: "success",
        message:
          result.message || "Firmware deployment has been queued.",
      });

      await loadDeployments();
    } catch (error) {
      setNotice({
        type: "error",
        message:
          error.message || "Unable to start the update.",
      });
    } finally {
      setStartingReleaseId(null);
    }
  }

  // --------------------------------------------------
  // COUNTS
  // --------------------------------------------------

  const onlineCount = devices.filter(
    (device) => device.isOnline
  ).length;

  const availableCount = devices.reduce(
    (total, device) =>
      total + Number(device.availableUpdatesCount || 0),
    0
  );

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <section className="cura-consumer-ota">

      {/* HEADER */}

      <header className="cura-consumer-ota-header">
        <div>
          <div className="cura-consumer-ota-eyebrow">
            <span />
            DEVICE MANAGEMENT / OTA
          </div>

          <h1>OTA Updates</h1>

          <p>
            Keep your CURA devices up to date with the latest
            compatible firmware releases.
          </p>
        </div>

        <button
          type="button"
          className="cura-consumer-ota-refresh"
          onClick={() => {
            loadDevices();
            loadDeployments();
          }}
          disabled={isLoadingDevices || isLoadingDeployments}
        >
          <Icon name="refresh" size={16} />
          Refresh
        </button>
      </header>

      {/* SUMMARY */}

      <div className="cura-consumer-ota-stats">
        <div>
          <span>Registered devices</span>
          <strong>{devices.length}</strong>
        </div>

        <div>
          <span>Devices online</span>
          <strong>{onlineCount}</strong>
        </div>

        <div>
          <span>Available updates</span>
          <strong>{availableCount}</strong>
        </div>

        <div>
          <span>Update history</span>
          <strong>{deployments.length}</strong>
        </div>
      </div>

      {/* NOTICE */}

      {notice && (
        <div
          className={`cura-consumer-ota-notice is-${notice.type}`}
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

      {/* DEVICE CONTENT */}

      {isLoadingDevices ? (
        <div className="cura-consumer-ota-state">
          <div className="cura-consumer-ota-spinner" />
          Loading your devices...
        </div>
      ) : loadError ? (
        <div className="cura-consumer-ota-state is-error">
          <Icon name="alert" size={25} />
          <strong>Unable to load your devices</strong>
          <p>{loadError}</p>

          <button type="button" onClick={loadDevices}>
            Try again
          </button>
        </div>
      ) : devices.length === 0 ? (
        <div className="cura-consumer-ota-empty">
          <div className="cura-consumer-ota-empty-icon">
            <Icon name="cpu" size={28} />
          </div>

          <h2>No devices registered</h2>

          <p>
            There are currently no devices assigned to your CURA
            account. Contact your platform administrator to
            register and assign your hardware.
          </p>
        </div>
      ) : (
        <>
          {/* DEVICE SELECTOR */}

          <div className="cura-consumer-ota-device-card">
            <div className="cura-consumer-ota-device-heading">
              <div>
                <span>YOUR HARDWARE</span>
                <h2>Select a device</h2>
              </div>

              <span className="cura-consumer-ota-device-count">
                {devices.length} {devices.length === 1 ? "DEVICE" : "DEVICES"}
              </span>
            </div>

            <div className="cura-consumer-ota-device-grid">
              {devices.map((device) => (
                <button
                  type="button"
                  key={device.deviceId}
                  className={`cura-consumer-ota-device-option ${
                    selectedDeviceId === device.deviceId
                      ? "is-selected"
                      : ""
                  }`}
                  onClick={() =>
                    setSelectedDeviceId(device.deviceId)
                  }
                >
                  <span className="cura-consumer-ota-device-symbol">
                    <Icon name="cpu" size={21} />
                  </span>

                  <span className="cura-consumer-ota-device-copy">
                    <strong>{device.name}</strong>
                    <small>{device.deviceId}</small>
                    <small>
                      v{device.applicationVersion || "Unknown"}
                    </small>
                  </span>

                  <span
                    className={`cura-consumer-ota-online ${
                      device.isOnline ? "is-online" : "is-offline"
                    }`}
                  >
                    <i />
                    {device.isOnline ? "Online" : "Offline"}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* SELECTED DEVICE DETAILS */}

          {selectedDevice && (
            <div className="cura-consumer-ota-selected">

              <div className="cura-consumer-ota-selected-header">
                <div className="cura-consumer-ota-selected-title">
                  <div className="cura-consumer-ota-selected-icon">
                    <Icon name="cpu" size={23} />
                  </div>

                  <div>
                    <span>SELECTED DEVICE</span>
                    <h2>{selectedDevice.name}</h2>
                    <small>{selectedDevice.deviceId}</small>
                  </div>
                </div>

                <span
                  className={`cura-consumer-ota-online ${
                    selectedDevice.isOnline
                      ? "is-online"
                      : "is-offline"
                  }`}
                >
                  <i />
                  {selectedDevice.isOnline ? "Connected" : "Offline"}
                </span>
              </div>

              <div className="cura-consumer-ota-device-meta">
                <div>
                  <span>Installed version</span>
                  <strong>
                    {selectedDevice.applicationVersion
                      ? `v${selectedDevice.applicationVersion}`
                      : "Unknown"}
                  </strong>
                </div>

                <div>
                  <span>Hardware family</span>
                  <strong>ESP8266 MicroPython</strong>
                </div>

                <div>
                  <span>Last seen</span>
                  <strong>
                    {formatDate(selectedDevice.lastSeenAt)}
                  </strong>
                </div>
              </div>

              {/* ACTIVE DEPLOYMENT */}

              {activeDeployment && (
                <div className="cura-consumer-ota-progress">
                  <div className="cura-consumer-ota-progress-heading">
                    <div>
                      <span>UPDATE IN PROGRESS</span>
                      <h3>
                        {getDeploymentLabel(activeDeployment.status)}
                      </h3>
                    </div>

                    <strong>
                      {Math.min(
                        100,
                        Math.max(0, Number(activeDeployment.progress || 0))
                      )}%
                    </strong>
                  </div>

                  <div className="cura-consumer-ota-progress-track">
                    <span
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            0,
                            Number(activeDeployment.progress || 0)
                          )
                        )}%`,
                      }}
                    />
                  </div>

                  <p>
                    Keep your device powered and connected until
                    the update is complete.
                  </p>
                </div>
              )}

              {/* AVAILABLE RELEASES */}

              <div className="cura-consumer-ota-updates">
                <div className="cura-consumer-ota-updates-heading">
                  <div>
                    <span>FIRMWARE CHANNEL</span>
                    <h3>Available updates</h3>
                  </div>

                  <span className="cura-consumer-ota-update-count">
                    {updates.length} AVAILABLE
                  </span>
                </div>

                {isLoadingUpdates ? (
                  <div className="cura-consumer-ota-inline-state">
                    <div className="cura-consumer-ota-spinner" />
                    Checking compatible releases...
                  </div>
                ) : updatesError ? (
                  <div className="cura-consumer-ota-inline-error">
                    <Icon name="alert" size={16} />
                    {updatesError}
                  </div>
                ) : updates.length === 0 ? (
                  <div className="cura-consumer-ota-no-updates">
                    <div>
                      <Icon name="check" size={19} />
                    </div>

                    <strong>Your device is up to date</strong>

                    <p>
                      No newer compatible firmware releases are
                      currently available for this device.
                    </p>
                  </div>
                ) : (
                  <div className="cura-consumer-ota-release-list">
                    {updates.map((release) => (
                      <article
                        className="cura-consumer-ota-release"
                        key={release.id}
                      >
                        <div className="cura-consumer-ota-release-icon">
                          <Icon name="file" size={20} />
                        </div>

                        <div className="cura-consumer-ota-release-copy">
                          <div className="cura-consumer-ota-release-title">
                            <strong>{release.name}</strong>
                            <span>v{release.version}</span>
                          </div>

                          <p>
                            {release.releaseNotes ||
                              "Firmware improvements and maintenance release."}
                          </p>

                          <div className="cura-consumer-ota-release-meta">
                            <span>{release.artifactName}</span>
                            <span>{formatBytes(release.artifactSize)}</span>
                            <span>
                              Published {formatDate(release.publishedAt)}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="cura-consumer-ota-install"
                          onClick={() => startUpdate(release)}
                          disabled={
                            !selectedDevice.isOnline ||
                            !!activeDeployment ||
                            startingReleaseId === release.id
                          }
                          title={
                            !selectedDevice.isOnline
                              ? "Connect your device first"
                              : activeDeployment
                                ? "An update is already in progress"
                                : "Install this firmware"
                          }
                        >
                          <Icon name="download" size={16} />
                          {startingReleaseId === release.id
                            ? "Starting..."
                            : "Install update"}
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              {!selectedDevice.isOnline && (
                <div className="cura-consumer-ota-offline-note">
                  <Icon name="wifi" size={16} />
                  <span>
                    This device is currently offline. Firmware
                    installation will be available when it reconnects.
                  </span>
                </div>
              )}

            </div>
          )}
        </>
      )}

      {/* DEPLOYMENT HISTORY */}

      <div className="cura-consumer-ota-history">
        <div className="cura-consumer-ota-history-heading">
          <div>
            <span>ACTIVITY</span>
            <h2>Update history</h2>
            <p>
              Track firmware deployments across your registered
              devices.
            </p>
          </div>

          <button
            type="button"
            onClick={loadDeployments}
            disabled={isLoadingDeployments}
            aria-label="Refresh update history"
          >
            <Icon name="refresh" size={16} />
          </button>
        </div>

        {isLoadingDeployments ? (
          <div className="cura-consumer-ota-inline-state">
            <div className="cura-consumer-ota-spinner" />
            Loading update history...
          </div>
        ) : deployments.length === 0 ? (
          <div className="cura-consumer-ota-history-empty">
            <Icon name="clock" size={22} />
            <span>No firmware deployments yet.</span>
          </div>
        ) : (
          <div className="cura-consumer-ota-history-list">
            {deployments.map((deployment) => {
              const deviceName =
                deployment.device?.name ||
                deployment.device?.deviceId ||
                "Device";

              const releaseVersion =
                deployment.release?.version ||
                deployment.targetVersion ||
                "Unknown";

              const statusClass = getStatusClass(
                deployment.status
              );

              return (
                <article
                  className="cura-consumer-ota-history-item"
                  key={getId(deployment)}
                >
                  <div className="cura-consumer-ota-history-icon">
                    <Icon
                      name={
                        deployment.status === "succeeded"
                          ? "check"
                          : deployment.status === "failed"
                            ? "alert"
                            : "download"
                      }
                      size={17}
                    />
                  </div>

                  <div className="cura-consumer-ota-history-copy">
                    <strong>
                      {deviceName} · v{releaseVersion}
                    </strong>

                    <small>
                      {formatDate(deployment.createdAt)}
                    </small>

                    {deployment.errorMessage && (
                      <small className="is-error">
                        {deployment.errorMessage}
                      </small>
                    )}
                  </div>

                  <div
                    className={`cura-consumer-ota-history-status is-${statusClass}`}
                  >
                    <i />
                    {deployment.status || "Unknown"}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div className="cura-consumer-ota-footer">
        <Icon name="alert" size={15} />
        Firmware updates are available only for CURA-managed
        compatible hardware. Keep your device powered throughout
        the installation.
      </div>

    </section>
  );
}
