"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import DashboardWorkspace from "./DashboardWorkspace";

/* =========================================================
   CONFIGURATION
========================================================= */

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const LEGACY_STORAGE_KEY = "cura-dashboard-layout-v1";

/* =========================================================
   DEFAULT WIDGETS
========================================================= */

const DEFAULT_WIDGETS = [
  {
    id: "default-live-telemetry",
    type: "live-telemetry",
    title: "Live Telemetry",
    description: "Latest readings from connected sensors",
    size: "small",
  },
  {
    id: "default-sensor-deviation",
    type: "sensor-deviation",
    title: "Sensor Deviation",
    description: "Sensor threshold deviation",
    size: "small",
  },
  {
    id: "default-device-health",
    type: "device-health",
    title: "Device Health",
    description: "Connected device health",
    size: "small",
  },
  {
    id: "default-device-connectivity",
    type: "device-connectivity",
    title: "Device Connectivity",
    description: "Connected fleet overview",
    size: "small",
  },
  {
    id: "default-sensor-activity",
    type: "sensor-activity",
    title: "Sensor Activity",
    description: "Latest device events",
    size: "medium",
  },
  {
    id: "default-sensor-performance",
    type: "sensor-performance",
    title: "Sensor Performance",
    description: "Latest sensor readings",
    size: "full",
  },
];

/* =========================================================
   API HELPER
========================================================= */

async function dashboardRequest(path, options = {}) {
  const response = await fetch(
    `${API_URL}${path}`,
    {
      credentials: "include",
      cache: "no-store",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    }
  );

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.message || "Dashboard request failed."
    );
  }

  return result;
}

/* =========================================================
   LEGACY LAYOUT MIGRATION
========================================================= */

function getLegacyLayout() {
  if (typeof window === "undefined") {
    return DEFAULT_WIDGETS.map((widget) => ({
      ...widget,
    }));
  }

  try {
    const saved = localStorage.getItem(
      LEGACY_STORAGE_KEY
    );

    if (!saved) {
      return DEFAULT_WIDGETS.map((widget) => ({
        ...widget,
      }));
    }

    const parsed = JSON.parse(saved);

    const valid =
      Array.isArray(parsed) &&
      parsed.every(
        (widget) =>
          widget &&
          typeof widget.id === "string" &&
          typeof widget.type === "string"
      );

    return valid
      ? parsed
      : DEFAULT_WIDGETS.map((widget) => ({
          ...widget,
        }));
  } catch (error) {
    console.warn(
      "[CURA] Legacy dashboard migration failed:",
      error
    );

    return DEFAULT_WIDGETS.map((widget) => ({
      ...widget,
    }));
  }
}

/* =========================================================
   DEFAULT WIDGET MIGRATION
========================================================= */

function addMissingDefaultWidgets(savedWidgets) {
  const currentWidgets = Array.isArray(savedWidgets)
    ? savedWidgets
    : [];

  const existingIds = new Set(
    currentWidgets
      .map((widget) => widget?.id)
      .filter(Boolean)
  );

  const existingTypes = new Set(
    currentWidgets
      .map((widget) => widget?.type)
      .filter(Boolean)
  );

  const missingWidgets = DEFAULT_WIDGETS
    .filter(
      (widget) =>
        !existingIds.has(widget.id) &&
        !existingTypes.has(widget.type)
    )
    .map((widget) => ({
      ...widget,
    }));

  return {
    widgets: [
      ...currentWidgets,
      ...missingWidgets,
    ],
    changed: missingWidgets.length > 0,
  };
}

/* =========================================================
   DASHBOARD WORKSPACE MANAGER
========================================================= */

export default function DashboardWorkspaceManager() {
  const [dashboards, setDashboards] = useState([]);

  const [activeDashboard, setActiveDashboard] = useState(null);

  const [widgets, setWidgets] = useState([]);

  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);

  const [saveStatus, setSaveStatus] = useState("saved");

  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null);

  const widgetsRef = useRef([]);

  const saveTimerRef = useRef(null);

  const skipNextSaveRef = useRef(false);

  const readyRef = useRef(false);

  /* =====================================================
     INITIAL DASHBOARD LOAD
  ===================================================== */

  useEffect(() => {
    let active = true;

    async function loadDashboards() {
      try {
        const result = await dashboardRequest(
          "/api/dashboards"
        );

        let savedDashboards = Array.isArray(result.data)
          ? result.data
          : [];

        // Create initial dashboard if the account is new.

        if (savedDashboards.length === 0) {
          const initialWidgets = getLegacyLayout();

          const created = await dashboardRequest(
            "/api/dashboards",
            {
              method: "POST",
              body: JSON.stringify({
                name: "My Dashboard",
                widgets: initialWidgets,
              }),
            }
          );

          savedDashboards = [created.data];
        }

        if (!active) return;

        let selected =
          savedDashboards.find(
            (dashboard) => dashboard.isDefault
          ) || savedDashboards[0];

        /*
          Existing dashboards may have been created
          before the latest standard widgets were added.

          Add only missing standard widgets.
          Existing customized widgets remain untouched.
        */

        const migration = addMissingDefaultWidgets(
          selected.widgets
        );

        let migrationSaved = true;
        let migrationError = "";

        let selectedDashboard = {
          ...selected,
          widgets: migration.widgets,
        };

        if (migration.changed) {
          try {
            const updated = await dashboardRequest(
              `/api/dashboards/${selected._id}`,
              {
                method: "PUT",
                body: JSON.stringify({
                  widgets: migration.widgets,
                }),
              }
            );

            selectedDashboard =
              updated.data || selectedDashboard;
          } catch (error) {
            migrationSaved = false;
            migrationError = error.message;

            console.error(
              "[CURA] Default widget migration failed:",
              error
            );
          }

          savedDashboards = savedDashboards.map(
            (dashboard) =>
              dashboard._id === selected._id
                ? selectedDashboard
                : dashboard
          );
        }

        if (!active) return;

        const initialLayout = Array.isArray(
          selectedDashboard.widgets
        )
          ? selectedDashboard.widgets
          : [];

        widgetsRef.current = initialLayout;

        /*
          Skip the normal autosave when the migration
          was already saved successfully.

          If the migration request failed, allow the
          autosave effect to retry saving the new layout.
        */

        skipNextSaveRef.current =
          !migration.changed || migrationSaved;

        readyRef.current = true;

        setDashboards(savedDashboards);

        setActiveDashboard(selectedDashboard);

        setWidgets(initialLayout);

        setSaveStatus(
          migration.changed && !migrationSaved
            ? "saving"
            : "saved"
        );

        if (migrationError) {
          setNotice(
            "New standard widgets were added. Dashboard is retrying the save."
          );
        }

        setLoading(false);
      } catch (error) {
        if (!active) return;

        console.error(
          "[CURA] Dashboard loading failed:",
          error
        );

        setNotice(error.message);

        setLoading(false);
      }
    }

    loadDashboards();

    return () => {
      active = false;

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  /* =====================================================
     RECEIVE WIDGET UPDATES
  ===================================================== */

  const handleWidgetsChange = useCallback(
    (nextWidgets) => {
      widgetsRef.current = nextWidgets;

      setWidgets(nextWidgets);
    },
    []
  );

  /* =====================================================
     AUTO SAVE
  ===================================================== */

  useEffect(() => {
    if (
      !readyRef.current ||
      !activeDashboard?._id
    ) {
      return;
    }

    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    setSaveStatus("saving");

    const dashboardId = activeDashboard._id;

    const snapshot = widgets;

    saveTimerRef.current = setTimeout(
      async () => {
        try {
          await dashboardRequest(
            `/api/dashboards/${dashboardId}`,
            {
              method: "PUT",
              body: JSON.stringify({
                widgets: snapshot,
              }),
            }
          );

          setSaveStatus("saved");

          setDashboards((current) =>
            current.map((dashboard) =>
              dashboard._id === dashboardId
                ? {
                    ...dashboard,
                    widgets: snapshot,
                    updatedAt: new Date().toISOString(),
                  }
                : dashboard
            )
          );
        } catch (error) {
          console.error(
            "[CURA] Dashboard save failed:",
            error
          );

          setSaveStatus("error");

          setNotice(error.message);
        }
      },
      700
    );

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [widgets, activeDashboard?._id]);

  /* =====================================================
     PERSIST CURRENT DASHBOARD
  ===================================================== */

  async function persistCurrentDashboard() {
    if (!activeDashboard?._id) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    await dashboardRequest(
      `/api/dashboards/${activeDashboard._id}`,
      {
        method: "PUT",
        body: JSON.stringify({
          widgets: widgetsRef.current,
        }),
      }
    );

    setSaveStatus("saved");
  }

  /* =====================================================
     SWITCH DASHBOARD
  ===================================================== */

  async function handleSwitchDashboard(dashboardId) {
    if (
      !dashboardId ||
      dashboardId === activeDashboard?._id ||
      working
    ) {
      return;
    }

    const target = dashboards.find(
      (dashboard) => dashboard._id === dashboardId
    );

    if (!target) return;

    setWorking(true);
    setNotice("");

    try {
      // Save outgoing dashboard before switching.

      await persistCurrentDashboard();

      // Mark selected dashboard as default.

      await dashboardRequest(
        `/api/dashboards/${dashboardId}/default`,
        {
          method: "PATCH",
        }
      );

      const updatedDashboards = dashboards.map(
        (dashboard) => ({
          ...dashboard,
          isDefault: dashboard._id === dashboardId,
        })
      );

      const nextWidgets = Array.isArray(target.widgets)
        ? target.widgets
        : [];

      widgetsRef.current = nextWidgets;

      skipNextSaveRef.current = true;

      setDashboards(updatedDashboards);

      setActiveDashboard({
        ...target,
        isDefault: true,
      });

      setWidgets(nextWidgets);

      setSaveStatus("saved");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setWorking(false);
    }
  }

  /* =====================================================
     CREATE DASHBOARD DIALOG
  ===================================================== */

  function openCreateDialog() {
    setDialog({
      mode: "create",
      name: "",
    });
  }

  /* =====================================================
     RENAME DASHBOARD DIALOG
  ===================================================== */

  function openRenameDialog() {
    if (!activeDashboard) return;

    setDialog({
      mode: "rename",
      name: activeDashboard.name,
    });
  }

  /* =====================================================
     SUBMIT DASHBOARD DIALOG
  ===================================================== */

  async function submitDashboardDialog(event) {
    event.preventDefault();

    if (working || !dialog) return;

    const name = dialog.name.trim();

    if (!name || name.length > 60) {
      setNotice(
        "Dashboard name must contain 1–60 characters."
      );
      return;
    }

    setWorking(true);
    setNotice("");

    try {
      if (dialog.mode === "create") {
        // Save old dashboard first.

        await persistCurrentDashboard();

        // Create a separate empty dashboard.

        const result = await dashboardRequest(
          "/api/dashboards",
          {
            method: "POST",
            body: JSON.stringify({
              name,
              widgets: [],
            }),
          }
        );

        const created = result.data;

        // Make the new dashboard active.

        await dashboardRequest(
          `/api/dashboards/${created._id}/default`,
          {
            method: "PATCH",
          }
        );

        const updatedDashboards = [
          ...dashboards.map((dashboard) => ({
            ...dashboard,
            isDefault: false,
          })),
          {
            ...created,
            isDefault: true,
          },
        ];

        widgetsRef.current = [];

        skipNextSaveRef.current = true;

        setDashboards(updatedDashboards);

        setActiveDashboard({
          ...created,
          isDefault: true,
        });

        setWidgets([]);

        setSaveStatus("saved");
      }

      if (dialog.mode === "rename") {
        const result = await dashboardRequest(
          `/api/dashboards/${activeDashboard._id}`,
          {
            method: "PUT",
            body: JSON.stringify({
              name,
            }),
          }
        );

        const updated = result.data;

        setActiveDashboard(updated);

        setDashboards((current) =>
          current.map((dashboard) =>
            dashboard._id === updated._id
              ? updated
              : dashboard
          )
        );
      }

      setDialog(null);
    } catch (error) {
      setNotice(error.message);
    } finally {
      setWorking(false);
    }
  }

  /* =====================================================
     DELETE DASHBOARD
  ===================================================== */

  async function handleDeleteDashboard() {
    if (
      !activeDashboard ||
      dashboards.length <= 1 ||
      working
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Delete "${activeDashboard.name}"? This cannot be undone.`
    );

    if (!confirmed) return;

    setWorking(true);
    setNotice("");

    try {
      await persistCurrentDashboard();

      await dashboardRequest(
        `/api/dashboards/${activeDashboard._id}`,
        {
          method: "DELETE",
        }
      );

      const result = await dashboardRequest(
        "/api/dashboards"
      );

      const remaining = result.data || [];

      let selected =
        remaining.find(
          (dashboard) => dashboard.isDefault
        ) || remaining[0];

      if (selected && !selected.isDefault) {
        const defaultResult = await dashboardRequest(
          `/api/dashboards/${selected._id}/default`,
          {
            method: "PATCH",
          }
        );

        selected = defaultResult.data;
      }

      const nextWidgets = selected?.widgets || [];

      widgetsRef.current = nextWidgets;

      skipNextSaveRef.current = true;

      setDashboards(
        remaining.map((dashboard) => ({
          ...dashboard,
          isDefault: dashboard._id === selected?._id,
        }))
      );

      setActiveDashboard(selected || null);

      setWidgets(nextWidgets);

      setSaveStatus("saved");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setWorking(false);
    }
  }

  /* =====================================================
     LOADING SCREEN
  ===================================================== */

  if (loading) {
    return (
      <section className="cura-dashboard-manager-loading">
        <span className="cura-manager-loader" />

        <p>Loading your dashboards...</p>
      </section>
    );
  }

  /* =====================================================
     ERROR SCREEN
  ===================================================== */

  if (!activeDashboard) {
    return (
      <section className="cura-dashboard-manager-loading">
        <p>
          {notice || "Unable to load dashboards."}
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </section>
    );
  }

  /* =====================================================
     RENDER
========================================================= */

  return (
    <section className="cura-dashboard-manager">

      {/* DASHBOARD MANAGER BAR */}

      <div className="cura-dashboard-manager-bar">

        <div className="cura-dashboard-manager-info">
          <span className="cura-manager-eyebrow">
            YOUR WORKSPACES
          </span>

          <select
            value={activeDashboard._id}
            onChange={(event) =>
              handleSwitchDashboard(event.target.value)
            }
            disabled={working}
            aria-label="Select dashboard"
          >
            {dashboards.map((dashboard) => (
              <option
                value={dashboard._id}
                key={dashboard._id}
              >
                {dashboard.name}
                {dashboard.isDefault ? " · Default" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="cura-dashboard-manager-actions">

          {/* SAVE STATUS */}

          <span
            className={`cura-manager-save-state is-${saveStatus}`}
          >
            <i />

            {saveStatus === "saving"
              ? "Saving..."
              : saveStatus === "error"
                ? "Save failed"
                : "All changes saved"}
          </span>

          {/* CREATE */}

          <button
            type="button"
            onClick={openCreateDialog}
            disabled={working}
            className="cura-manager-create"
          >
            + New Dashboard
          </button>

          {/* RENAME */}

          <button
            type="button"
            onClick={openRenameDialog}
            disabled={working}
            className="cura-manager-secondary"
          >
            Rename
          </button>

          {/* DELETE */}

          <button
            type="button"
            onClick={handleDeleteDashboard}
            disabled={
              working ||
              dashboards.length <= 1
            }
            className="cura-manager-delete"
            title={
              dashboards.length <= 1
                ? "Keep at least one dashboard"
                : "Delete dashboard"
            }
          >
            Delete
          </button>
        </div>
      </div>

      {/* NOTIFICATION */}

      {notice && (
        <div
          className="cura-manager-notice"
          role="alert"
        >
          {notice}

          <button
            type="button"
            onClick={() => setNotice("")}
          >
            ×
          </button>
        </div>
      )}

      {/* DASHBOARD WORKSPACE */}

      <DashboardWorkspace
        key={activeDashboard._id}
        initialWidgets={widgets}
        onWidgetsChange={handleWidgetsChange}
        saveStatus={saveStatus}
      />

      {/* CREATE / RENAME MODAL */}

      {dialog && (
        <div
          className="cura-config-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setDialog(null);
            }
          }}
        >
          <form
            className="cura-config-modal cura-dashboard-name-modal"
            onSubmit={submitDashboardDialog}
          >
            <header className="cura-config-header">
              <div>
                <span>WORKSPACE MANAGEMENT</span>

                <h2>
                  {dialog.mode === "create"
                    ? "Create Dashboard"
                    : "Rename Dashboard"}
                </h2>

                <p>
                  Each dashboard keeps its own widgets and settings.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setDialog(null)}
                aria-label="Close dialog"
              >
                ×
              </button>
            </header>

            <div className="cura-config-body">
              <label>
                Dashboard name

                <input
                  autoFocus
                  type="text"
                  maxLength={60}
                  value={dialog.name}
                  onChange={(event) =>
                    setDialog((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. Production Monitoring"
                  required
                />
              </label>
            </div>

            <footer className="cura-config-footer">
              <button
                type="button"
                className="cura-config-cancel"
                onClick={() => setDialog(null)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="cura-config-save"
                disabled={
                  working ||
                  !dialog.name.trim()
                }
              >
                {working
                  ? "Please wait..."
                  : dialog.mode === "create"
                    ? "Create Dashboard"
                    : "Save Name"}
              </button>
            </footer>
          </form>
        </div>
      )}
    </section>
  );
}