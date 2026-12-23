"use client";

import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";

import DashboardWorkspace, {
    defaultWidgets,
} from "./DashboardWorkspace";

const API_URL = (
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:5000"
).replace(/\/+$/, "");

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

export default function DashboardWorkspaceManager() {
    const [dashboards, setDashboards] = useState([]);
    const [activeDashboard, setActiveDashboard] = useState(null);

    const [widgets, setWidgets] = useState([]);

    const [loading, setLoading] = useState(true);
    const [saveStatus, setSaveStatus] = useState("saved");
    const [notice, setNotice] = useState("");

    const [dialog, setDialog] = useState(null);
    const [working, setWorking] = useState(false);

    const [ready, setReady] = useState(false);

    const widgetsRef = useRef([]);
    const saveTimerRef = useRef(null);
    const skipNextSaveRef = useRef(false);

    /* =====================================================
       INITIAL LOAD
    ===================================================== */

    useEffect(() => {
        let active = true;

        async function loadDashboards() {
            try {
                const result = await dashboardRequest(
                    "/api/dashboards"
                );

                let savedDashboards = result.data || [];

                // Migrate previous local layout if the account
                // does not have any saved dashboards yet.
                if (savedDashboards.length === 0) {
                    let initialLayout = defaultWidgets;

                    try {
                        const legacy = localStorage.getItem(
                            "cura-dashboard-layout-v1"
                        );

                        if (legacy) {
                            const parsed = JSON.parse(legacy);

                            if (
                                Array.isArray(parsed) &&
                                parsed.every(
                                    (widget) =>
                                        widget &&
                                        typeof widget.id === "string" &&
                                        typeof widget.type === "string"
                                )
                            ) {
                                initialLayout = parsed;
                            }
                        }
                    } catch {
                        // Use default layout.
                    }

                    const created = await dashboardRequest(
                        "/api/dashboards",
                        {
                            method: "POST",
                            body: JSON.stringify({
                                name: "My Dashboard",
                                widgets: initialLayout,
                            }),
                        }
                    );

                    savedDashboards = [created.data];
                }

                if (!active) return;

                const selected =
                    savedDashboards.find(
                        (dashboard) => dashboard.isDefault
                    ) || savedDashboards[0];

                skipNextSaveRef.current = true;

                widgetsRef.current = selected.widgets || [];

                setDashboards(savedDashboards);
                setActiveDashboard(selected);
                setWidgets(selected.widgets || []);

                setReady(true);
                setLoading(false);
            } catch (error) {
                if (!active) return;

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
       UPDATE WIDGETS
    ===================================================== */

    const handleWidgetsChange = useCallback((nextWidgets) => {
        widgetsRef.current = nextWidgets;
        setWidgets(nextWidgets);
    }, []);

    /* =====================================================
       AUTO SAVE
    ===================================================== */

    useEffect(() => {
        if (!ready || !activeDashboard?._id) return;

        if (skipNextSaveRef.current) {
            skipNextSaveRef.current = false;
            return;
        }

        if (saveTimerRef.current) {
            clearTimeout(saveTimerRef.current);
        }

        setSaveStatus("saving");

        saveTimerRef.current = setTimeout(async () => {
            try {
                await dashboardRequest(
                    `/api/dashboards/${activeDashboard._id}`,
                    {
                        method: "PUT",
                        body: JSON.stringify({
                            widgets,
                        }),
                    }
                );

                setSaveStatus("saved");

                setDashboards((current) =>
                    current.map((dashboard) =>
                        dashboard._id === activeDashboard._id
                            ? {
                                ...dashboard,
                                widgets,
                                updatedAt: new Date().toISOString(),
                            }
                            : dashboard
                    )
                );
            } catch (error) {
                console.error("[CURA] Dashboard save failed:", error);
                setSaveStatus("error");
                setNotice(error.message);
            }
        }, 700);

        return () => {
            if (saveTimerRef.current) {
                clearTimeout(saveTimerRef.current);
            }
        };
    }, [widgets, activeDashboard?._id, ready]);

    /* =====================================================
       SAVE CURRENT DASHBOARD BEFORE SWITCHING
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
            await persistCurrentDashboard();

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

            skipNextSaveRef.current = true;

            widgetsRef.current = target.widgets || [];

            setDashboards(updatedDashboards);

            setActiveDashboard({
                ...target,
                isDefault: true,
            });

            setWidgets(target.widgets || []);
            setSaveStatus("saved");
        } catch (error) {
            setNotice(error.message);
        } finally {
            setWorking(false);
        }
    }

    /* =====================================================
       CREATE / RENAME DIALOG
    ===================================================== */

    function openCreateDialog() {
        setDialog({
            mode: "create",
            name: "",
        });
    }

    function openRenameDialog() {
        if (!activeDashboard) return;

        setDialog({
            mode: "rename",
            name: activeDashboard.name,
        });
    }

    async function submitDashboardDialog(event) {
        event.preventDefault();

        if (working) return;

        const name = dialog?.name?.trim();

        if (!name || name.length > 60) {
            setNotice("Dashboard name must be 1–60 characters.");
            return;
        }

        setWorking(true);
        setNotice("");

        try {
            if (dialog.mode === "create") {
                await persistCurrentDashboard();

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

                await dashboardRequest(
                    `/api/dashboards/${created._id}/default`,
                    {
                        method: "PATCH",
                    }
                );

                const updated = [
                    ...dashboards.map((dashboard) => ({
                        ...dashboard,
                        isDefault: false,
                    })),
                    {
                        ...created,
                        isDefault: true,
                    },
                ];

                skipNextSaveRef.current = true;

                widgetsRef.current = [];

                setDashboards(updated);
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

            const selected =
                remaining.find(
                    (dashboard) => dashboard.isDefault
                ) || remaining[0];

            if (selected && !selected.isDefault) {
                await dashboardRequest(
                    `/api/dashboards/${selected._id}/default`,
                    {
                        method: "PATCH",
                    }
                );

                selected.isDefault = true;
            }

            skipNextSaveRef.current = true;

            widgetsRef.current = selected?.widgets || [];

            setDashboards(remaining);
            setActiveDashboard(selected || null);
            setWidgets(selected?.widgets || []);
            setSaveStatus("saved");
        } catch (error) {
            setNotice(error.message);
        } finally {
            setWorking(false);
        }
    }

    /* =====================================================
       LOADING / ERROR
    ===================================================== */

    if (loading) {
        return (
            <section className="cura-dashboard-manager-loading">
                <span className="cura-manager-loader" />
                <p>Loading your dashboards...</p>
            </section>
        );
    }

    if (!activeDashboard) {
        return (
            <section className="cura-dashboard-manager-loading">
                <p>{notice || "Unable to load dashboards."}</p>
            </section>
        );
    }

    /* =====================================================
       RENDER
    ===================================================== */

    return (
        <section className="cura-dashboard-manager">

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

                    <button
                        type="button"
                        onClick={openCreateDialog}
                        disabled={working}
                        className="cura-manager-create"
                    >
                        + New Dashboard
                    </button>

                    <button
                        type="button"
                        onClick={openRenameDialog}
                        disabled={working}
                        className="cura-manager-secondary"
                    >
                        Rename
                    </button>

                    <button
                        type="button"
                        onClick={handleDeleteDashboard}
                        disabled={working || dashboards.length <= 1}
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

            {notice && (
                <div className="cura-manager-notice" role="alert">
                    {notice}

                    <button
                        type="button"
                        onClick={() => setNotice("")}
                    >
                        ×
                    </button>
                </div>
            )}

            <DashboardWorkspace
                key={activeDashboard._id}
                initialWidgets={widgets}
                onWidgetsChange={handleWidgetsChange}
                saveStatus={saveStatus}
            />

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
                                disabled={working || !dialog.name.trim()}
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