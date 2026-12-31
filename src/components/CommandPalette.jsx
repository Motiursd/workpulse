import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../context/ThemeContext";
import { useApp } from "../context/AppContext";

const NAV_COMMANDS = [
  { id: "nav-dashboard", label: "Go to Dashboard", meta: "Route · /", to: "/" },
  { id: "nav-projects", label: "Go to Projects", meta: "Route · /projects", to: "/projects" },
  { id: "nav-tasks", label: "Go to Tasks", meta: "Route · /tasks", to: "/tasks" },
  { id: "nav-team", label: "Go to Team", meta: "Route · /team", to: "/team" },
  { id: "nav-calendar", label: "Go to Calendar", meta: "Route · /calendar", to: "/calendar" },
  { id: "nav-settings", label: "Go to Settings", meta: "Route · /settings", to: "/settings" },
];

function getWorkspaceId(appCtx) {
  return (
    appCtx?.activeWorkspaceId ||
    appCtx?.workspaceId ||
    appCtx?.currentWorkspace?.id ||
    (typeof window !== "undefined" ? window.localStorage.getItem("workpulse_workspace_id") : "") ||
    ""
  );
}

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [queryText, setQueryText] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [remoteResults, setRemoteResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const inputRef = useRef(null);
  const itemRefs = useRef([]);
  const requestSeqRef = useRef(0);

  const themeCtx = useTheme?.() || {};
  const appCtx = useApp?.() || {};
  const isDark = themeCtx?.theme === "dark";
  const workspaceId = getWorkspaceId(appCtx);

  const toggleTheme = () => {
    if (typeof themeCtx.toggleTheme === "function") {
      themeCtx.toggleTheme();
    } else if (typeof themeCtx.setTheme === "function") {
      themeCtx.setTheme(isDark ? "light" : "dark");
    }
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      if (isCmdOrCtrl && String(e.key).toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
        return;
      }
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) {
      setQueryText("");
      setRemoteResults([]);
      setActiveIndex(0);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => inputRef.current?.focus(), 10);

    return () => {
      clearTimeout(t);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const localFallbackResults = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (q.length < 2) return [];

    const projects = Array.isArray(appCtx?.projects) ? appCtx.projects : [];
    const tasks = Array.isArray(appCtx?.tasks) ? appCtx.tasks : [];
    const members = Array.isArray(appCtx?.teamMembers)
      ? appCtx.teamMembers
      : Array.isArray(appCtx?.members)
        ? appCtx.members
        : [];

    const projectHits = projects
      .filter((p) => String(p?.name || "").toLowerCase().includes(q))
      .slice(0, 3)
      .map((p) => ({
        id: `local-project-${p.id}`,
        label: p.name || "Untitled Project",
        meta: `Project · ${p.status || "Active"}`,
        to: `/projects`,
      }));

    const taskHits = tasks
      .filter((t) =>
        `${t?.title || ""} ${t?.project || ""}`.toLowerCase().includes(q)
      )
      .slice(0, 3)
      .map((t) => ({
        id: `local-task-${t.id}`,
        label: t.title || "Untitled Task",
        meta: `Task · ${t.status || "Todo"}`,
        to: `/tasks`,
      }));

    const memberHits = members
      .filter((m) =>
        `${m?.name || ""} ${m?.role || ""}`.toLowerCase().includes(q)
      )
      .slice(0, 2)
      .map((m) => ({
        id: `local-member-${m.id || m.email}`,
        label: m.name || m.email || "Team Member",
        meta: `Member · ${m.role || "Member"}`,
        to: `/team`,
      }));

    return [...projectHits, ...taskHits, ...memberHits];
  }, [queryText, appCtx?.projects, appCtx?.tasks, appCtx?.teamMembers, appCtx?.members]);

  useEffect(() => {
    if (!open) return;
    const trimmed = queryText.trim();
    if (trimmed.length < 2) {
      setRemoteResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const seq = ++requestSeqRef.current;
    setLoading(true);

    const timer = setTimeout(async () => {
      try {
        const headers = {};
        if (workspaceId) headers["x-workspace-id"] = String(workspaceId);

        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&limit=6`,
          {
            signal: controller.signal,
            credentials: "include",
            headers,
          }
        );

        if (!res.ok) {
          if (seq === requestSeqRef.current) setRemoteResults(localFallbackResults);
          return;
        }

        const data = await res.json();
        const rawItems = Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data?.data?.results)
            ? data.data.results
            : [];

        if (seq === requestSeqRef.current) {
          const mapped = rawItems.map((item) => ({
            id: `search-${item.type || "item"}-${item.id}`,
            label: item.title || item.label || "Untitled",
            meta: item.subtitle || item.type || "Search result",
            to: item.href || "/",
          }));
          setRemoteResults(mapped.length ? mapped : localFallbackResults);
        }
      } catch (err) {
        if (err?.name !== "AbortError" && seq === requestSeqRef.current) {
          setRemoteResults(localFallbackResults);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, queryText, workspaceId, localFallbackResults]);

  const items = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const actionCommands = [
      {
        id: "action-theme",
        label: `Switch to ${isDark ? "Light" : "Dark"} Theme`,
        meta: "Action",
        onSelect: toggleTheme,
      },
      {
        id: "action-new-project",
        label: "Create New Project",
        meta: "Action · /projects",
        to: "/projects?new=1",
      },
      {
        id: "action-new-task",
        label: "Create New Task",
        meta: "Action · /tasks",
        to: "/tasks?new=1",
      },
    ];

    const matchedActions = q
      ? actionCommands.filter(
          (c) => c.label.toLowerCase().includes(q) || c.meta.toLowerCase().includes(q)
        )
      : actionCommands;

    const matchedNav = q
      ? NAV_COMMANDS.filter(
          (c) => c.label.toLowerCase().includes(q) || c.meta.toLowerCase().includes(q)
        )
      : NAV_COMMANDS;

    return [...matchedActions, ...matchedNav, ...remoteResults];
  }, [queryText, remoteResults, isDark]);

  useEffect(() => {
    setActiveIndex(0);
  }, [items.length, queryText]);

  useEffect(() => {
    itemRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const executeItem = (item) => {
    if (!item) return;
    setOpen(false);
    if (typeof item.onSelect === "function") {
      item.onSelect();
      return;
    }
    if (item.to) {
      navigate(item.to);
    }
  };

  if (!open) return null;

  const paletteBg = isDark ? "#0f172a" : "#ffffff";
  const paletteFg = isDark ? "#f8fafc" : "#0f172a";
  const borderColor = isDark ? "#1e293b" : "#e2e8f0";
  const mutedFg = isDark ? "#94a3b8" : "#64748b";
  const activeBg = isDark ? "#1e3a8a" : "#eff6ff";
  const activeFg = isDark ? "#dbeafe" : "#1d4ed8";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={() => setOpen(false)}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(2, 6, 23, 0.6)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: "10vh",
        paddingInline: 16,
        zIndex: 9999,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 580,
          backgroundColor: paletteBg,
          color: paletteFg,
          borderRadius: 12,
          border: `1px solid ${borderColor}`,
          boxShadow: "0 20px 50px rgba(2, 6, 23, 0.35)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "12px 14px",
            borderBottom: `1px solid ${borderColor}`,
          }}
        >
          <input
            ref={inputRef}
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) =>
                  items.length ? (i - 1 + items.length) % items.length : 0
                );
              } else if (e.key === "Enter" && items[activeIndex]) {
                e.preventDefault();
                executeItem(items[activeIndex]);
              }
            }}
            placeholder="Type a command or search projects, tasks, team..."
            style={{
              flex: 1,
              border: "none",
              outline: "none",
              fontSize: 15,
              background: "transparent",
              color: "inherit",
            }}
          />
          <kbd
            style={{
              fontSize: 11,
              padding: "2px 6px",
              borderRadius: 6,
              border: `1px solid ${borderColor}`,
              color: mutedFg,
            }}
          >
            ESC
          </kbd>
        </div>

        <div style={{ maxHeight: 360, overflowY: "auto", padding: 6 }}>
          {loading && (
            <div style={{ padding: "10px 12px", fontSize: 13, color: mutedFg }}>
              Searching workspace...
            </div>
          )}

          {!loading && items.length === 0 && (
            <div style={{ padding: "16px 12px", fontSize: 13, color: mutedFg }}>
              No matching commands or results.
            </div>
          )}

          {items.map((item, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => executeItem(item)}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  textAlign: "left",
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "none",
                  cursor: "pointer",
                  backgroundColor: active ? activeBg : "transparent",
                  color: active ? activeFg : paletteFg,
                }}
              >
                <span style={{ fontSize: 14, fontWeight: 500 }}>{item.label}</span>
                <span style={{ fontSize: 12, color: active ? activeFg : mutedFg }}>
                  {item.meta}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
