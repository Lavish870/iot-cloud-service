
"use client";

import { useEffect, useState } from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const INITIAL_FORM = {
  name: "",
  version: "",
  deviceFamily: "esp8266-micropython",
  releaseNotes: "",
};

function Icon({ name, size = 18 }) {
  const icons = {
    upload: (
      <>
        <path d="M12 16V4" />
        <path d="m7 9 5-5 5 5" />
        <path d="M20 16v4H4v-4" />
      </>
    ),
    file: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h8" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    archive: (
      <>
        <rect x="3" y="4" width="18" height="5" rx="1" />
        <path d="M5 9v11h14V9M9 13h6" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M5.6 9a7 7 0 0 1 11.8-2L20 12M18.4 15a7 7 0 0 1-11.8 2L4 12" />
      </>
    ),
    close: <path d="m18 6-12 12M6 6l12 12" />,
    alert: (
      <>
        <path d="M12 3 2.5 20h19L12 3Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),
    cpu: (
      <>
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    layers: (
      <>
        <path d="m12 2 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 17l9 5 9-5" />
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

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "Unknown size";
  }

  return bytes < 1024
    ? `${bytes} B`
    : `${(bytes / 1024).toFixed(1)} KB`;
}

function formatDate(value) {
  if (!value) return "Not published";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function AdminOtaManagement() {
  const [releases, setReleases] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [form, setForm] = useState(INITIAL_FORM);
  const [selectedFile, setSelectedFile] = useState(null);

  // Drag-and-drop state
  const [isDragging, setIsDragging] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [publishingId, setPublishingId] = useState(null);
  const [archivingId, setArchivingId] = useState(null);

  const [notice, setNotice] = useState(null);

  // --------------------------------------------------
  // RELEASE LIST
  // --------------------------------------------------

  async function loadReleases() {
    setIsLoading(true);
    setLoadError("");

    try {
      const response = await fetch(
        `${API_URL}/api/admin/firmware`,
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
          result.message || "Unable to load firmware releases."
        );
      }

      setReleases(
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
          `${API_URL}/api/admin/firmware`,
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
            result.message || "Unable to load firmware releases."
          );
        }

        if (!cancelled) {
          setReleases(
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
  // FORM
  // --------------------------------------------------

  function updateForm(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function selectFile(file) {
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (file.name !== "main.py") {
      setNotice({
        type: "error",
        message: "The firmware file must be named main.py.",
      });

      setSelectedFile(null);
      return;
    }

    if (file.size > 128 * 1024) {
      setNotice({
        type: "error",
        message: "Firmware file cannot exceed 128 KB.",
      });

      setSelectedFile(null);
      return;
    }

    if (file.size === 0) {
      setNotice({
        type: "error",
        message: "The selected firmware file is empty.",
      });

      setSelectedFile(null);
      return;
    }

    setNotice(null);
    setSelectedFile(file);
  }

  function clearSelectedFile() {
    setSelectedFile(null);
    setIsDragging(false);

    const fileInput = document.getElementById(
      "cura-ota-firmware-file"
    );

    if (fileInput) {
      fileInput.value = "";
    }
  }

  // --------------------------------------------------
  // DRAG AND DROP HANDLERS
  // --------------------------------------------------

  function handleDragEnter(event) {
    event.preventDefault();
    event.stopPropagation();

    if (isUploading) return;

    setIsDragging(true);
  }

  function handleDragOver(event) {
    event.preventDefault();
    event.stopPropagation();

    if (isUploading) {
      event.dataTransfer.dropEffect = "none";
      return;
    }

    event.dataTransfer.dropEffect = "copy";
    setIsDragging(true);
  }

  function handleDragLeave(event) {
    event.preventDefault();
    event.stopPropagation();

    if (
      !event.currentTarget.contains(event.relatedTarget)
    ) {
      setIsDragging(false);
    }
  }

  function handleFileDrop(event) {
    event.preventDefault();
    event.stopPropagation();

    setIsDragging(false);

    if (isUploading) return;

    const files = event.dataTransfer?.files;

    if (!files || files.length === 0) {
      return;
    }

    if (files.length > 1) {
      setNotice({
        type: "error",
        message: "Please drop only one firmware file at a time.",
      });
      return;
    }

    selectFile(files[0]);

    // Reset the native input so the same file can be
    // selected again after removing a previous selection.
    const fileInput = document.getElementById(
      "cura-ota-firmware-file"
    );

    if (fileInput) {
      fileInput.value = "";
    }
  }

  // --------------------------------------------------
  // UPLOAD RELEASE
  // --------------------------------------------------

  async function handleUpload(event) {
    event.preventDefault();

    setNotice(null);

    if (!selectedFile) {
      setNotice({
        type: "error",
        message: "Please select your main.py firmware file.",
      });
      return;
    }

    const formData = new FormData();

    formData.append("firmware", selectedFile);
    formData.append("name", form.name.trim());
    formData.append("version", form.version.trim());
    formData.append("deviceFamily", form.deviceFamily);
    formData.append("releaseNotes", form.releaseNotes.trim());

    setIsUploading(true);

    try {
      const response = await fetch(
        `${API_URL}/api/admin/firmware`,
        {
          method: "POST",
          credentials: "include",
          body: formData,
        }
      );

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Firmware upload failed."
        );
      }

      if (result.data) {
        setReleases((current) => [
          result.data,
          ...current.filter(
            (item) => item.id !== result.data.id
          ),
        ]);
      }

      setForm(INITIAL_FORM);
      clearSelectedFile();

      setNotice({
        type: "success",
        message:
          "Firmware uploaded successfully. It is saved as a draft.",
      });
    } catch (error) {
      setNotice({
        type: "error",
        message:
          error.message || "Unable to upload firmware.",
      });
    } finally {
      setIsUploading(false);
    }
  }

  // --------------------------------------------------
  // PUBLISH RELEASE
  // --------------------------------------------------

  async function publishRelease(release) {
    const confirmed = window.confirm(
      `Publish firmware ${release.version}? Consumers will be able to see this release when compatible devices are registered.`
    );

    if (!confirmed) return;

    setPublishingId(release.id);
    setNotice(null);

    try {
      const response = await fetch(
        `${API_URL}/api/admin/firmware/${release.id}/publish`,
        {
          method: "PATCH",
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
          result.message || "Unable to publish firmware."
        );
      }

      setReleases((current) =>
        current.map((item) =>
          item.id === release.id
            ? result.data
            : item
        )
      );

      setNotice({
        type: "success",
        message: `Firmware ${release.version} is now published.`,
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: error.message || "Publishing failed.",
      });
    } finally {
      setPublishingId(null);
    }
  }

  // --------------------------------------------------
  // ARCHIVE RELEASE
  // --------------------------------------------------

  async function archiveRelease(release) {
    const confirmed = window.confirm(
      `Archive firmware ${release.version}? It will no longer be offered as an available release.`
    );

    if (!confirmed) return;

    setArchivingId(release.id);
    setNotice(null);

    try {
      const response = await fetch(
        `${API_URL}/api/admin/firmware/${release.id}/archive`,
        {
          method: "PATCH",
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
          result.message || "Unable to archive firmware."
        );
      }

      setReleases((current) =>
        current.map((item) =>
          item.id === release.id
            ? result.data
            : item
        )
      );

      setNotice({
        type: "success",
        message: `Firmware ${release.version} archived.`,
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: error.message || "Archiving failed.",
      });
    } finally {
      setArchivingId(null);
    }
  }

  // --------------------------------------------------
  // STATISTICS
  // --------------------------------------------------

  const publishedCount = releases.filter(
    (release) => release.status === "published"
  ).length;

  const draftCount = releases.filter(
    (release) => release.status === "draft"
  ).length;

  const archivedCount = releases.filter(
    (release) => release.status === "archived"
  ).length;

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <section className="cura-ota-admin">

      {/* HEADER */}

      <header className="cura-ota-header">
        <div>
          <div className="cura-ota-eyebrow">
            <span />
            DEVICE MANAGEMENT / OTA
          </div>

          <h1>OTA Updates</h1>

          <p>
            Build, publish and manage firmware releases
            for your CURA-managed devices.
          </p>
        </div>

        <div className="cura-ota-header-badge">
          <Icon name="shield" size={15} />
          ADMIN CONTROL
        </div>
      </header>

      {/* STATISTICS */}

      <div className="cura-ota-stats">

        <div className="cura-ota-stat">
          <div className="cura-ota-stat-icon">
            <Icon name="layers" size={19} />
          </div>

          <div>
            <span>Total releases</span>
            <strong>{releases.length}</strong>
          </div>
        </div>

        <div className="cura-ota-stat">
          <div className="cura-ota-stat-icon is-published">
            <Icon name="check" size={19} />
          </div>

          <div>
            <span>Published</span>
            <strong>{publishedCount}</strong>
          </div>
        </div>

        <div className="cura-ota-stat">
          <div className="cura-ota-stat-icon is-draft">
            <Icon name="clock" size={19} />
          </div>

          <div>
            <span>Draft releases</span>
            <strong>{draftCount}</strong>
          </div>
        </div>

        <div className="cura-ota-stat">
          <div className="cura-ota-stat-icon is-archived">
            <Icon name="archive" size={19} />
          </div>

          <div>
            <span>Archived</span>
            <strong>{archivedCount}</strong>
          </div>
        </div>

      </div>

      {/* MAIN GRID */}

      <div className="cura-ota-admin-grid">

        {/* UPLOAD FORM */}

        <div className="cura-ota-upload-card">

          <div className="cura-ota-card-heading">
            <div>
              <span className="cura-ota-section-label">
                NEW RELEASE
              </span>

              <h2>Upload firmware</h2>

              <p>
                Create a new firmware version for a
                supported hardware platform.
              </p>
            </div>

            <div className="cura-ota-heading-icon">
              <Icon name="upload" size={21} />
            </div>
          </div>

          <form
            onSubmit={handleUpload}
            className="cura-ota-upload-form"
          >

            <div className="cura-ota-form-field">
              <label htmlFor="cura-ota-release-name">
                Release name
              </label>

              <input
                id="cura-ota-release-name"
                type="text"
                placeholder="e.g. CURA Sensor Firmware"
                value={form.name}
                onChange={(event) =>
                  updateForm("name", event.target.value)
                }
                maxLength={80}
                required
              />
            </div>

            <div className="cura-ota-form-row">
              <div className="cura-ota-form-field">
                <label htmlFor="cura-ota-version">
                  Version
                </label>

                <input
                  id="cura-ota-version"
                  type="text"
                  placeholder="1.0.0"
                  value={form.version}
                  onChange={(event) =>
                    updateForm("version", event.target.value)
                  }
                  pattern="\d+\.\d+\.\d+([-+][0-9A-Za-z.-]+)?"
                  title="Use semantic versioning, e.g. 1.0.0"
                  maxLength={32}
                  required
                />
              </div>

              <div className="cura-ota-form-field">
                <label htmlFor="cura-ota-device-family">
                  Device family
                </label>

                <select
                  id="cura-ota-device-family"
                  value={form.deviceFamily}
                  onChange={(event) =>
                    updateForm(
                      "deviceFamily",
                      event.target.value
                    )
                  }
                >
                  <option value="esp8266-micropython">
                    ESP8266 · MicroPython
                  </option>
                </select>
              </div>
            </div>

            {/* FIRMWARE FILE - DRAG AND DROP */}

            <div className="cura-ota-form-field">
              <label>Firmware application</label>

              <label
                htmlFor="cura-ota-firmware-file"
                className={`cura-ota-file-drop ${
                  selectedFile ? "has-file" : ""
                } ${isDragging ? "is-dragging" : ""} ${
                  isUploading ? "is-disabled" : ""
                }`}
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleFileDrop}
              >
                <input
                  id="cura-ota-firmware-file"
                  type="file"
                  accept=".py,text/x-python,text/plain"
                  disabled={isUploading}
                  onChange={(event) =>
                    selectFile(event.target.files?.[0])
                  }
                />

                <span className="cura-ota-file-icon">
                  <Icon
                    name={selectedFile ? "file" : "upload"}
                    size={23}
                  />
                </span>

                {selectedFile ? (
                  <>
                    <strong>{selectedFile.name}</strong>

                    <small>
                      {formatBytes(selectedFile.size)} · Ready to upload
                    </small>
                  </>
                ) : (
                  <>
                    <strong>
                      {isDragging
                        ? "Drop your firmware file here"
                        : "Drag & drop your main.py file"}
                    </strong>

                    <small>
                      Or click to browse · Only main.py · Maximum 128 KB
                    </small>
                  </>
                )}
              </label>

              {selectedFile && (
                <button
                  type="button"
                  className="cura-ota-remove-file"
                  onClick={clearSelectedFile}
                  disabled={isUploading}
                >
                  <Icon name="close" size={13} />
                  Remove selected file
                </button>
              )}
            </div>

            {/* RELEASE NOTES */}

            <div className="cura-ota-form-field">
              <label htmlFor="cura-ota-release-notes">
                Release notes
              </label>

              <textarea
                id="cura-ota-release-notes"
                rows={4}
                placeholder="Describe bug fixes, improvements and new features..."
                value={form.releaseNotes}
                onChange={(event) =>
                  updateForm(
                    "releaseNotes",
                    event.target.value
                  )
                }
                maxLength={2000}
              />

              <small>
                {form.releaseNotes.length}/2000 characters
              </small>
            </div>

            <div className="cura-ota-upload-info">
              <Icon name="alert" size={15} />

              <span>
                Uploaded firmware is saved as a draft.
                Publishing makes it visible to compatible
                registered devices. It does not automatically
                install the update.
              </span>
            </div>

            <button
              type="submit"
              className="cura-ota-upload-button"
              disabled={isUploading}
            >
              <Icon name="upload" size={17} />

              {isUploading
                ? "Uploading firmware..."
                : "Upload firmware release"}
            </button>

          </form>

        </div>

        {/* PLATFORM INFORMATION */}

        <aside className="cura-ota-platform-card">

          <div className="cura-ota-platform-top">
            <div className="cura-ota-platform-icon">
              <Icon name="cpu" size={25} />
            </div>

            <span className="cura-ota-platform-status">
              SUPPORTED TARGET
            </span>
          </div>

          <h3>ESP8266 MicroPython</h3>

          <p>
            Current application update target for
            CURA-managed ESP8266 devices.
          </p>

          <div className="cura-ota-platform-details">
            <div>
              <span>Update type</span>
              <strong>Application</strong>
            </div>

            <div>
              <span>Artifact</span>
              <strong>main.py</strong>
            </div>

            <div>
              <span>Maximum size</span>
              <strong>128 KB</strong>
            </div>

            <div>
              <span>Integrity</span>
              <strong>SHA-256</strong>
            </div>
          </div>

          <div className="cura-ota-platform-note">
            <Icon name="alert" size={15} />
            <span>
              Hardware runtime updates and other
              microcontroller families are not yet
              supported by this release system.
            </span>
          </div>

        </aside>

      </div>

      {/* FEEDBACK */}

      {notice && (
        <div
          className={`cura-ota-notice is-${notice.type}`}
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
            <Icon name="close" size={15} />
          </button>
        </div>
      )}

      {/* RELEASE HISTORY */}

      <div className="cura-ota-release-card">

        <div className="cura-ota-release-header">
          <div>
            <span className="cura-ota-section-label">
              FIRMWARE LIBRARY
            </span>

            <h2>Release history</h2>

            <p>
              All firmware versions uploaded to your
              CURA platform.
            </p>
          </div>

          <button
            type="button"
            className="cura-ota-refresh-button"
            onClick={loadReleases}
            disabled={isLoading}
          >
            <Icon name="refresh" size={16} />
            Refresh
          </button>
        </div>

        {isLoading ? (
          <div className="cura-ota-state">
            <div className="cura-ota-spinner" />
            Loading firmware releases...
          </div>
        ) : loadError ? (
          <div className="cura-ota-state is-error">
            <Icon name="alert" size={24} />
            <strong>Unable to load releases</strong>
            <p>{loadError}</p>

            <button
              type="button"
              onClick={loadReleases}
            >
              Try again
            </button>
          </div>
        ) : releases.length === 0 ? (
          <div className="cura-ota-empty">
            <div className="cura-ota-empty-icon">
              <Icon name="file" size={25} />
            </div>

            <h3>No firmware releases yet</h3>

            <p>
              Upload your first main.py release to
              start building the CURA firmware library.
            </p>
          </div>
        ) : (
          <div className="cura-ota-release-table-wrap">
            <table className="cura-ota-release-table">
              <thead>
                <tr>
                  <th>RELEASE</th>
                  <th>VERSION</th>
                  <th>PLATFORM</th>
                  <th>SIZE</th>
                  <th>CREATED</th>
                  <th>STATUS</th>
                  <th>ACTION</th>
                </tr>
              </thead>

              <tbody>
                {releases.map((release) => (
                  <tr key={release.id}>
                    <td>
                      <div className="cura-ota-release-name">
                        <strong>{release.name}</strong>
                        <small>{release.artifactName}</small>
                      </div>
                    </td>

                    <td>
                      <code>v{release.version}</code>
                    </td>

                    <td>
                      <span className="cura-ota-platform-label">
                        ESP8266
                      </span>
                    </td>

                    <td>
                      {formatBytes(release.artifactSize)}
                    </td>

                    <td>
                      {formatDate(release.createdAt)}
                    </td>

                    <td>
                      <span
                        className={`cura-ota-release-status is-${release.status}`}
                      >
                        <i />
                        {release.status}
                      </span>
                    </td>

                    <td>
                      <div className="cura-ota-release-actions">
                        {release.status === "draft" && (
                          <button
                            type="button"
                            className="cura-ota-publish-button"
                            onClick={() => publishRelease(release)}
                            disabled={
                              publishingId === release.id
                            }
                          >
                            {publishingId === release.id
                              ? "Publishing..."
                              : "Publish"}
                          </button>
                        )}

                        {release.status === "published" && (
                          <button
                            type="button"
                            className="cura-ota-archive-button"
                            onClick={() => archiveRelease(release)}
                            disabled={
                              archivingId === release.id
                            }
                          >
                            {archivingId === release.id
                              ? "Archiving..."
                              : "Archive"}
                          </button>
                        )}

                        {release.status === "archived" && (
                          <span className="cura-ota-no-action">
                            Archived
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      </div>

      <div className="cura-ota-footer-note">
        <Icon name="check" size={15} />
        Firmware uploads are stored in CURA GridFS and
        verified with SHA-256 checksums.
      </div>

    </section>
  );
}
