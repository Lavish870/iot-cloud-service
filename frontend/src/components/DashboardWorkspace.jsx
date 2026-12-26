"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import AddWidgetPanel from "./AddWidgetPanel";
import { DashboardWidget } from "./DashboardWidget";
import WidgetSettingsModal from "./WidgetSettingsModal";

/* =========================================================
   CONFIGURATION
========================================================= */

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const DRAG_THRESHOLD = 10;

/* =========================================================
   DEFAULT DASHBOARD
========================================================= */

export const defaultWidgets = [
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
   NORMALIZE WIDGETS
========================================================= */

function normalizeWidgets(value) {
  if (!Array.isArray(value)) return [];

  const normalized = value.filter(
    (widget) =>
      widget &&
      typeof widget === "object" &&
      !Array.isArray(widget) &&
      typeof widget.id === "string" &&
      widget.id.length > 0 &&
      typeof widget.type === "string" &&
      widget.type.length > 0
  );

  return normalized.length === value.length
    ? value
    : normalized;
}

/* =========================================================
   CREATE WIDGET INSTANCE
========================================================= */

function createWidgetInstance(item) {
  const { id: libraryId, ...config } = item;

  return {
    ...config,
    id: `widget-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 9)}`,
    libraryId,
  };
}

/* =========================================================
   FLOATING DRAG PREVIEW
========================================================= */

function FloatingDragPreview({ dragPreview }) {
  if (!dragPreview) return null;

  return (
    <div
      className="cura-widget-drag-preview"
      style={{
        left: dragPreview.x,
        top: dragPreview.y,
      }}
      aria-hidden="true"
    >
      <div className="cura-widget-drag-preview-card">
        <span className="cura-widget-drag-preview-symbol">
          {dragPreview.symbol || "◈"}
        </span>

        <div>
          <strong>{dragPreview.title}</strong>

          <small>
            {dragPreview.source === "library"
              ? "ADDING WIDGET"
              : "MOVING WIDGET"}
          </small>
        </div>

        <span className="cura-widget-drag-preview-grip">
          ⠿
        </span>
      </div>
    </div>
  );
}

/* =========================================================
   DROP PLACEHOLDER
========================================================= */

function WidgetDropSlot({ item, index }) {
  return (
    <div
      className={`cura-widget-grid-item cura-widget-drop-slot is-${
        item?.size || "small"
      }`}
      data-cura-layout-item="cura-drop-slot"
      data-cura-drop-slot
      data-cura-drop-index={index}
      aria-label={`Drop ${item?.title || "widget"} here`}
    >
      <div className="cura-widget-drop-slot-inner">
        <span className="cura-widget-drop-slot-icon">
          +
        </span>

        <strong>Drop widget here</strong>

        <small>
          {item?.title || "Release to place"}
        </small>
      </div>
    </div>
  );
}

/* =========================================================
   DASHBOARD WORKSPACE
========================================================= */

export default function DashboardWorkspace({
  initialWidgets = defaultWidgets,
  onWidgetsChange,
  saveStatus = "saved",
}) {
  const [widgets, setWidgets] = useState(() =>
    normalizeWidgets(initialWidgets)
  );

  const [readings, setReadings] = useState([]);

  const [apiStatus, setApiStatus] = useState("connecting");
  const [lastUpdated, setLastUpdated] = useState(null);

  // -------------------------------------------------------
  // SENSOR SOURCE
  // -------------------------------------------------------

  const [userRole, setUserRole] = useState(null);

  /*
    AUTO:
    Prefer real sensor when available.
    Otherwise use demo readings.

    DEMO:
    Always use demo readings.

    REAL:
    Prefer physical sensor readings.
    Fall back to AUTO if hardware disconnects.
  */

  const [sensorSource, setSensorSource] = useState("auto");

  const [hasRealSensor, setHasRealSensor] = useState(false);

  // -------------------------------------------------------
  // DASHBOARD UI STATE
  // -------------------------------------------------------

  const [addPanelOpen, setAddPanelOpen] = useState(false);

  const [dragPreview, setDragPreview] = useState(null);
  const [dropIndex, setDropIndex] = useState(null);

  const [editingWidget, setEditingWidget] = useState(null);

  const gridRef = useRef(null);
  const dragRef = useRef(null);
  const widgetsRef = useRef(widgets);
  const dropIndexRef = useRef(null);

  const suppressLibraryClickRef = useRef(false);
  const skipWidgetNotificationRef = useRef(true);

  /* =====================================================
     SYNC EXTERNAL DASHBOARD LAYOUT
  ===================================================== */

  useEffect(() => {
    skipWidgetNotificationRef.current = true;
    setWidgets(normalizeWidgets(initialWidgets));
  }, [initialWidgets]);

  /* =====================================================
     KEEP LATEST WIDGETS IN REF
     NOTIFY DASHBOARD MANAGER
  ===================================================== */

  useEffect(() => {
    widgetsRef.current = widgets;

    if (skipWidgetNotificationRef.current) {
      skipWidgetNotificationRef.current = false;
      return;
    }

    onWidgetsChange?.(widgets);
  }, [widgets, onWidgetsChange]);

  /* =====================================================
     FLIP ANIMATION
  ===================================================== */

  const animateGridUpdate = useCallback((update) => {
    const grid = gridRef.current;
    const firstPositions = new Map();

    if (grid) {
      grid
        .querySelectorAll("[data-cura-layout-item]")
        .forEach((element) => {
          const id = element.getAttribute(
            "data-cura-layout-item"
          );

          if (id) {
            firstPositions.set(
              id,
              element.getBoundingClientRect()
            );
          }
        });
    }

    update();

    window.requestAnimationFrame(() => {
      const currentGrid = gridRef.current;
      if (!currentGrid) return;

      currentGrid
        .querySelectorAll("[data-cura-layout-item]")
        .forEach((element) => {
          const id = element.getAttribute(
            "data-cura-layout-item"
          );

          const first = firstPositions.get(id);
          if (!first) return;

          const last = element.getBoundingClientRect();

          const deltaX = first.left - last.left;
          const deltaY = first.top - last.top;

          if (
            Math.abs(deltaX) < 1 &&
            Math.abs(deltaY) < 1
          ) {
            return;
          }

          element.getAnimations().forEach((animation) => {
            animation.cancel();
          });

          element.animate(
            [
              {
                transform: `translate(${deltaX}px, ${deltaY}px)`,
              },
              {
                transform: "translate(0, 0)",
              },
            ],
            {
              duration: 360,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            }
          );
        });
    });
  }, []);

  /* =====================================================
     UPDATE DROP POSITION
  ===================================================== */

  const updateDropPosition = useCallback(
    (nextIndex) => {
      if (dropIndexRef.current === nextIndex) return;

      dropIndexRef.current = nextIndex;

      animateGridUpdate(() => {
        setDropIndex(nextIndex);
      });
    },
    [animateGridUpdate]
  );

  /* =====================================================
     FETCH AUTHENTICATED USER ROLE
  ===================================================== */

  useEffect(() => {
    let active = true;

    async function fetchUserRole() {
      try {
        const response = await fetch(
          `${API_URL}/api/auth/me`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        if (!active) return;

        if (response.status === 401) {
          setApiStatus("auth");
          return;
        }

        if (!response.ok) {
          throw new Error(
            "Unable to verify account permissions."
          );
        }

        const result = await response.json();

        if (!active) return;

        const role =
          result.user?.role === "admin"
            ? "admin"
            : "user";

        setUserRole(role);
      } catch (error) {
        if (!active) return;

        console.error(
          "[CURA] Role verification failed:",
          error.message
        );

        setApiStatus("offline");
      }
    }

    fetchUserRole();

    return () => {
      active = false;
    };
  }, []);

  /* =====================================================
     DETECT REAL SENSOR CONNECTION
  ===================================================== */

  function detectRealSensor(readings) {
    return readings.some((reading) => {
      if (!reading || typeof reading !== "object") {
        return false;
      }

      const source = String(
        reading.source || ""
      ).toLowerCase();

      /*
        Match the connection logic used by the widgets:
        a reading is considered connected unless explicitly
        marked false by the backend.
      */

      return (
        reading.is_connected !== false &&
        source !== "demo"
      );
    });
  }

  /* =====================================================
     FETCH SENSOR READINGS
     ADMIN: AUTO / DEMO / REAL
     USER: REAL SENSOR READINGS
  ===================================================== */

  useEffect(() => {
    if (!userRole) return;

    let active = true;

    async function fetchReadings() {
      try {
        // -----------------------------------------------
        // FETCH PHYSICAL SENSOR READINGS
        // -----------------------------------------------

        const realResponse = await fetch(
          `${API_URL}/api/readings`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        if (!active) return;

        if (realResponse.status === 401) {
          setApiStatus("auth");
          return;
        }

        if (!realResponse.ok) {
          throw new Error(
            `Telemetry request failed (${realResponse.status})`
          );
        }

        const realResult = await realResponse.json();

        const realReadings = Array.isArray(realResult.data)
          ? realResult.data
          : [];

        // -----------------------------------------------
        // NORMAL USER
        // -----------------------------------------------

        if (userRole !== "admin") {
          setReadings(realReadings);

          setApiStatus("online");
          setLastUpdated(new Date());

          return;
        }

        // -----------------------------------------------
        // ADMIN: DETECT PHYSICAL HARDWARE
        // -----------------------------------------------

        const realSensorConnected =
          detectRealSensor(realReadings);

        setHasRealSensor(realSensorConnected);

        // -----------------------------------------------
        // DETERMINE EFFECTIVE SOURCE
        // -----------------------------------------------

        let effectiveSource = "demo";

        if (sensorSource === "demo") {
          effectiveSource = "demo";
        } else if (
          sensorSource === "real" &&
          realSensorConnected
        ) {
          effectiveSource = "real";
        } else if (
          sensorSource === "auto" &&
          realSensorConnected
        ) {
          effectiveSource = "real";
        }

        /*
          If the Admin manually selected Real Sensor and
          the hardware disconnects, return to Auto mode.
          Auto mode will use Demo until the hardware returns.
        */

        if (
          sensorSource === "real" &&
          !realSensorConnected
        ) {
          setSensorSource("auto");
        }

        // -----------------------------------------------
        // REAL SENSOR SOURCE
        // -----------------------------------------------

        if (effectiveSource === "real") {
          setReadings(realReadings);

          setApiStatus("online");
          setLastUpdated(new Date());

          return;
        }

        // -----------------------------------------------
        // DEMO SENSOR SOURCE
        // -----------------------------------------------

        const demoResponse = await fetch(
          `${API_URL}/api/admin/demo/readings`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        if (!active) return;

        if (demoResponse.status === 401) {
          setApiStatus("auth");
          return;
        }

        if (demoResponse.status === 403) {
          throw new Error(
            "Admin permissions required for Demo Sensor."
          );
        }

        if (!demoResponse.ok) {
          throw new Error(
            `Demo sensor request failed (${demoResponse.status})`
          );
        }

        const demoResult = await demoResponse.json();

        if (!active) return;

        setReadings(
          Array.isArray(demoResult.data)
            ? demoResult.data
            : []
        );

        setApiStatus("online");
        setLastUpdated(new Date());
      } catch (error) {
        if (!active) return;

        console.warn(
          "[CURA] Telemetry request failed:",
          error.message
        );

        setApiStatus("offline");
      }
    }

    fetchReadings();

    const interval = window.setInterval(
      fetchReadings,
      5000
    );

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [userRole, sensorSource]);

  /* =====================================================
     HIDE SOURCE WIDGET DURING INTERNAL DRAG
  ===================================================== */

  const visibleWidgets = useMemo(() => {
    if (
      !dragPreview ||
      dragPreview.source !== "dashboard"
    ) {
      return widgets;
    }

    return widgets.filter(
      (widget) => widget.id !== dragPreview.widgetId
    );
  }, [widgets, dragPreview]);

  /* =====================================================
     ADD WIDGET
  ===================================================== */

  const addWidgetAt = useCallback(
    (item, targetIndex) => {
      const newWidget = createWidgetInstance(item);

      animateGridUpdate(() => {
        setWidgets((current) => {
          const next = [...current];

          const index = Math.max(
            0,
            Math.min(targetIndex, next.length)
          );

          next.splice(index, 0, newWidget);
          return next;
        });

        setAddPanelOpen(false);
        setDragPreview(null);

        dropIndexRef.current = null;
        setDropIndex(null);
      });
    },
    [animateGridUpdate]
  );

  /* =====================================================
     CLICK TO ADD
  ===================================================== */

  function handleLibraryClick(item) {
    if (suppressLibraryClickRef.current) {
      suppressLibraryClickRef.current = false;
      return;
    }

    addWidgetAt(
      item,
      widgetsRef.current.length
    );
  }

  /* =====================================================
     REMOVE WIDGET
  ===================================================== */

  const removeWidget = useCallback(
    (widgetId) => {
      animateGridUpdate(() => {
        setWidgets((current) =>
          current.filter(
            (widget) => widget.id !== widgetId
          )
        );
      });
    },
    [animateGridUpdate]
  );

  /* =====================================================
     WIDGET SETTINGS
  ===================================================== */

  function handleWidgetSettings(widget) {
    setEditingWidget(widget);
  }

  function handleSaveWidgetSettings(updatedWidget) {
    setWidgets((current) =>
      current.map((widget) =>
        widget.id === updatedWidget.id
          ? updatedWidget
          : widget
      )
    );

    setEditingWidget(null);
  }

  /* =====================================================
     EXISTING WIDGET REORDER
  ===================================================== */

  const reorderWidget = useCallback(
    (widgetId, targetIndex) => {
      animateGridUpdate(() => {
        setWidgets((current) => {
          const movingWidget = current.find(
            (widget) => widget.id === widgetId
          );

          if (!movingWidget) return current;

          const next = current.filter(
            (widget) => widget.id !== widgetId
          );

          const index = Math.max(
            0,
            Math.min(targetIndex, next.length)
          );

          next.splice(index, 0, movingWidget);
          return next;
        });
      });
    },
    [animateGridUpdate]
  );

  /* =====================================================
     START LIBRARY DRAG
  ===================================================== */

  function startLibraryDrag(event, item) {
    if (
      event.button !== 0 ||
      !event.isPrimary
    ) {
      return;
    }

    try {
      event.currentTarget.setPointerCapture(
        event.pointerId
      );
    } catch {
      // Global pointer listeners remain available.
    }

    dragRef.current = {
      source: "library",
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      item,
      title: item.title,
      symbol: item.symbol,
      size: item.size || "small",
      moved: false,
    };
  }

  /* =====================================================
     START EXISTING WIDGET DRAG
  ===================================================== */

  function startWidgetDrag(event, widget) {
    if (
      event.button !== 0 ||
      !event.isPrimary
    ) {
      return;
    }

    try {
      event.currentTarget.setPointerCapture(
        event.pointerId
      );
    } catch {
      // Global pointer listeners remain available.
    }

    dragRef.current = {
      source: "dashboard",
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      widgetId: widget.id,
      title: widget.title,
      symbol: widget.symbol || "◈",
      size: widget.size || "small",
      moved: false,
    };
  }

  /* =====================================================
     ACTIVATE DRAG
  ===================================================== */

  function activateDrag(drag, event) {
    drag.moved = true;

    const position = {
      x: Math.max(
        8,
        Math.min(
          event.clientX + 18,
          window.innerWidth - 210
        )
      ),
      y: Math.max(
        8,
        Math.min(
          event.clientY + 18,
          window.innerHeight - 80
        )
      ),
    };

    const initialDropIndex =
      drag.source === "dashboard"
        ? widgetsRef.current.findIndex(
            (widget) => widget.id === drag.widgetId
          )
        : null;

    dropIndexRef.current = initialDropIndex;

    animateGridUpdate(() => {
      setDragPreview({
        source: drag.source,
        widgetId: drag.widgetId,
        title: drag.title,
        symbol: drag.symbol,
        size: drag.size,
        ...position,
      });

      setDropIndex(initialDropIndex);

      if (drag.source === "library") {
        setAddPanelOpen(false);
      }
    });
  }

  /* =====================================================
     FIND DROP LOCATION
  ===================================================== */

  function findDropLocation(event) {
    const grid = gridRef.current;

    if (!grid) return null;

    const target = document.elementFromPoint(
      event.clientX,
      event.clientY
    );

    if (!target) return null;

    if (
      target.closest("[data-cura-widget-grid]") !== grid
    ) {
      return null;
    }

    const directSlot = target.closest(
      "[data-cura-drop-slot]"
    );

    if (directSlot) {
      const index = Number(
        directSlot.getAttribute("data-cura-drop-index")
      );

      return Number.isFinite(index) ? index : null;
    }

    const cards = Array.from(
      grid.querySelectorAll("[data-cura-widget-index]")
    );

    const remainingCount = widgetsRef.current.filter(
      (widget) =>
        !(
          dragRef.current?.source === "dashboard" &&
          widget.id === dragRef.current.widgetId
        )
    ).length;

    if (cards.length === 0) return 0;

    let nearestCard = null;
    let nearestDistance = Infinity;

    cards.forEach((card) => {
      const rect = card.getBoundingClientRect();

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const dx = event.clientX - centerX;
      const dy = event.clientY - centerY;

      const distance = dx * dx + dy * dy;

      if (distance < nearestDistance) {
        nearestDistance = distance;

        nearestCard = {
          card,
          dx,
          dy,
          rect,
        };
      }
    });

    if (!nearestCard) return remainingCount;

    const horizontalDistance =
      Math.abs(nearestCard.dx) /
      Math.max(nearestCard.rect.width, 1);

    const verticalDistance =
      Math.abs(nearestCard.dy) /
      Math.max(nearestCard.rect.height, 1);

    const horizontalIsCloser =
      horizontalDistance > verticalDistance;

    const insertAfter = horizontalIsCloser
      ? nearestCard.dx > 0
      : nearestCard.dy > 0;

    const index = Number(
      nearestCard.card.getAttribute(
        "data-cura-widget-index"
      )
    );

    return index + (insertAfter ? 1 : 0);
  }

  /* =====================================================
     END DRAG
  ===================================================== */

  function finishDrag(event, cancelled = false) {
    const drag = dragRef.current;

    if (
      !drag ||
      drag.pointerId !== event.pointerId
    ) {
      return;
    }

    dragRef.current = null;

    if (!drag.moved) return;

    if (drag.source === "library") {
      suppressLibraryClickRef.current = true;

      window.setTimeout(() => {
        suppressLibraryClickRef.current = false;
      }, 400);
    }

    const targetIndex = cancelled
      ? null
      : findDropLocation(event);

    if (targetIndex === null) {
      animateGridUpdate(() => {
        setDragPreview(null);

        dropIndexRef.current = null;
        setDropIndex(null);

        if (drag.source === "library") {
          setAddPanelOpen(true);
        }
      });

      return;
    }

    if (drag.source === "library") {
      const newWidget = createWidgetInstance(
        drag.item
      );

      animateGridUpdate(() => {
        setWidgets((current) => {
          const next = [...current];

          const index = Math.max(
            0,
            Math.min(targetIndex, next.length)
          );

          next.splice(index, 0, newWidget);
          return next;
        });

        setAddPanelOpen(false);
        setDragPreview(null);

        dropIndexRef.current = null;
        setDropIndex(null);
      });

      return;
    }

    animateGridUpdate(() => {
      setWidgets((current) => {
        const movingWidget = current.find(
          (widget) => widget.id === drag.widgetId
        );

        if (!movingWidget) return current;

        const next = current.filter(
          (widget) => widget.id !== drag.widgetId
        );

        const index = Math.max(
          0,
          Math.min(targetIndex, next.length)
        );

        next.splice(index, 0, movingWidget);
        return next;
      });

      setDragPreview(null);

      dropIndexRef.current = null;
      setDropIndex(null);
    });
  }

  /* =====================================================
     POINTER EVENT HANDLERS
  ===================================================== */

  useEffect(() => {
    function handlePointerMove(event) {
      const drag = dragRef.current;

      if (
        !drag ||
        drag.pointerId !== event.pointerId
      ) {
        return;
      }

      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;

      const distance = Math.sqrt(dx * dx + dy * dy);

      if (!drag.moved && distance < DRAG_THRESHOLD) {
        return;
      }

      if (event.cancelable) {
        event.preventDefault();
      }

      if (!drag.moved) {
        activateDrag(drag, event);
        return;
      }

      const previewX = Math.max(
        8,
        Math.min(
          event.clientX + 18,
          window.innerWidth - 210
        )
      );

      const previewY = Math.max(
        8,
        Math.min(
          event.clientY + 18,
          window.innerHeight - 80
        )
      );

      setDragPreview((current) =>
        current
          ? {
              ...current,
              x: previewX,
              y: previewY,
            }
          : current
      );

      updateDropPosition(
        findDropLocation(event)
      );
    }

    function handlePointerUp(event) {
      finishDrag(event, false);
    }

    function handlePointerCancel(event) {
      finishDrag(event, true);
    }

    window.addEventListener(
      "pointermove",
      handlePointerMove,
      { passive: false }
    );

    window.addEventListener(
      "pointerup",
      handlePointerUp
    );

    window.addEventListener(
      "pointercancel",
      handlePointerCancel
    );

    return () => {
      window.removeEventListener(
        "pointermove",
        handlePointerMove
      );

      window.removeEventListener(
        "pointerup",
        handlePointerUp
      );

      window.removeEventListener(
        "pointercancel",
        handlePointerCancel
      );
    };
  }, [animateGridUpdate, updateDropPosition]);

  /* =====================================================
     RESET LAYOUT
  ===================================================== */

  function resetLayout() {
    const confirmed = window.confirm(
      "Reset this dashboard to its default widget layout?"
    );

    if (!confirmed) return;

    const resetWidgets = defaultWidgets.map(
      (widget) => ({ ...widget })
    );

    animateGridUpdate(() => {
      setWidgets(resetWidgets);

      setDragPreview(null);

      dropIndexRef.current = null;
      setDropIndex(null);

      setAddPanelOpen(false);
      setEditingWidget(null);
    });
  }

  /* =====================================================
     SAVE STATUS
  ===================================================== */

  const saveDetails = useMemo(() => {
    if (saveStatus === "saving") {
      return {
        label: "Saving changes...",
        className: "is-saving",
      };
    }

    if (saveStatus === "error") {
      return {
        label: "Save failed",
        className: "is-error",
      };
    }

    return {
      label: "Saved to account",
      className: "is-saved",
    };
  }, [saveStatus]);

  /* =====================================================
     API STATUS
  ===================================================== */

  const statusDetails = useMemo(() => {
    if (apiStatus === "online") {
      return {
        label: "API Connected",
        className: "is-online",
      };
    }

    if (apiStatus === "auth") {
      return {
        label: "Session Expired",
        className: "is-error",
      };
    }

    if (apiStatus === "offline") {
      return {
        label: "API Unavailable",
        className: "is-error",
      };
    }

    return {
      label: "Connecting",
      className: "is-loading",
    };
  }, [apiStatus]);

  const updatedLabel = lastUpdated
    ? lastUpdated.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "Waiting for first sync";

  /* =====================================================
     RENDER
  ===================================================== */

  return (
    <section className="cura-dashboard-builder">

      {/* HEADER */}

      <header className="cura-builder-header">
        <div className="cura-builder-heading-copy">
          <div className="cura-builder-eyebrow">
            <span />
            WORKSPACE / CUSTOM DASHBOARD
          </div>

          <h1>Operations Workspace</h1>

          <p>
            Arrange your connected devices and sensor data
            in one place.
          </p>
        </div>

        <div className="cura-builder-header-actions">

          {/* ADMIN SENSOR SOURCE SELECTOR */}

          {userRole === "admin" && (
            <label className="cura-sensor-source-control">
              <span>Sensor Source</span>

              <select
                className="cura-sensor-source-select"
                value={sensorSource}
                onChange={(event) =>
                  setSensorSource(event.target.value)
                }
                aria-label="Select sensor source"
              >
                <option value="auto">
                  Automatic
                </option>

                <option value="demo">
                  Demo Sensor
                </option>

                {hasRealSensor && (
                  <option value="real">
                    Real Sensor
                  </option>
                )}
              </select>
            </label>
          )}

          {/* API STATUS */}

          <div
            className={`cura-api-indicator ${statusDetails.className}`}
          >
            <i />
            <span>{statusDetails.label}</span>
          </div>

          {/* ADD WIDGET */}

          <button
            type="button"
            className="cura-add-widget-button"
            onClick={() =>
              setAddPanelOpen((current) => !current)
            }
          >
            <span>+</span>
            Add Widget
          </button>
        </div>
      </header>

      {/* TOOLBAR */}

      <div className="cura-builder-toolbar">
        <div className="cura-builder-toolbar-left">
          <span className="cura-builder-widget-count">
            {widgets.length} widgets
          </span>

          <span className="cura-builder-sync">
            Last sync: {updatedLabel}
          </span>
        </div>

        <div className="cura-builder-toolbar-right">
          <span
            className={`cura-builder-save-status ${saveDetails.className}`}
          >
            <i />
            {saveDetails.label}
          </span>

          <button
            type="button"
            className="cura-reset-layout"
            onClick={resetLayout}
          >
            Reset layout
          </button>
        </div>
      </div>

      {/* DASHBOARD GRID */}

      <div
        ref={gridRef}
        className={`cura-dashboard-widget-grid ${
          dragPreview ? "is-dragging" : ""
        }`}
        data-cura-widget-grid
      >
        {visibleWidgets.map((widget, index) => (
          <Fragment key={widget.id}>

            {/* DROP PLACEHOLDER */}

            {dropIndex === index && dragPreview && (
              <WidgetDropSlot
                item={dragPreview}
                index={index}
              />
            )}

            {/* WIDGET CARD */}

            <div
              className={`cura-widget-grid-item is-${
                widget.size || "small"
              }`}
              data-cura-layout-item={widget.id}
            >
              <DashboardWidget
                widget={widget}
                readings={readings}
                index={index}
                isDropBefore={false}
                isDropAfter={false}
                onStartDrag={startWidgetDrag}
                onRemove={removeWidget}
                onSettings={handleWidgetSettings}
              />
            </div>
          </Fragment>
        ))}

        {/* END PLACEHOLDER */}

        {dropIndex === visibleWidgets.length &&
          dragPreview && (
            <WidgetDropSlot
              item={dragPreview}
              index={visibleWidgets.length}
            />
          )}

        {/* EMPTY DASHBOARD */}

        {visibleWidgets.length === 0 &&
          !dragPreview && (
            <div className="cura-dashboard-empty">
              <div className="cura-dashboard-empty-icon">
                +
              </div>

              <h2>Your dashboard is empty</h2>

              <p>
                Add widgets from the library or drag them
                directly into this workspace.
              </p>

              <button
                type="button"
                onClick={() => setAddPanelOpen(true)}
              >
                Browse widgets
              </button>
            </div>
          )}
      </div>

      {/* WIDGET LIBRARY */}

      <AddWidgetPanel
        open={addPanelOpen}
        readings={readings}
        onClose={() => setAddPanelOpen(false)}
        onAddWidget={handleLibraryClick}
        onStartDrag={startLibraryDrag}
      />

      {/* WIDGET SETTINGS MODAL */}

      {editingWidget && (
        <WidgetSettingsModal
          widget={editingWidget}
          readings={readings}
          onClose={() => setEditingWidget(null)}
          onSave={handleSaveWidgetSettings}
        />
      )}

      {/* FLOATING DRAG GHOST */}

      <FloatingDragPreview
        dragPreview={dragPreview}
      />
    </section>
  );
}