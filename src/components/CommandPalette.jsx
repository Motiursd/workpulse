import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../context/ThemeContext";

const NAV_COMMANDS = [
  { id: "nav-dashboard", label: "Go to Dashboard", meta: "Route · /", to: "/" },
  { id: "nav-projects", label: "Go to Projects", meta: "Route · /projects", to: "/projects" },
  { id: "nav-tasks", label: "Go to Tasks", meta: "Route · /tasks", to: "/tasks" },
  { id: "nav-team", label: "Go to Team", meta: "Route · /team", to: "/team" },
  { id: "nav-calendar", label: "Go to Calendar", meta: "Route · /calendar", to: "/calendar" },
  { id: "nav-settings", label: "Go to Settings", meta: "Route · /settings", to: "/settings" },
];

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [queryText, setQueryText] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [remoteResults, setRemoteResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const inputRef = useRef(null);
  const themeCtx = useTheme?.() || {};

  const toggleTheme = () => {
    if (typeof themeCtx.toggleTheme === "function") {
      themeCtx.toggleTheme();
    } else if (typeof themeCtx.setTheme === "function") {
      themeCtx.setTheme(themeCtx.theme === "dark" ? "light" : "dark");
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
    const t = setTimeout(() => inputRef.current?.focus(), 10);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = queryText.trim();
    if (trimmed.length < 2) {
      setRemoteResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&limit=6`,
          { signal: controller.signal, credentials: "include" }
        );
        if (!res.ok) {
          setRemoteResults([]);
          return;
        }
        const data = await res.json();
        const items = Array.isArray(data?.results) ? data.results : [];
        setRemoteResults(
          items.map((item) => ({
            id: `search-${item.type || "item"}-${item.id}`,
            label: item.title || item.label || "Untitled",
            meta: item.subtitle || item.type || "Search result",
            to: item.href || "/",
          }))
        );
      } catch (err) {
        if (err?.name !== "AbortError") {
          setRemoteResults([]);
        }
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, queryText]);

  const items = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const actionCommands = [
      {
        id: "action-theme",
        label: "Toggle Theme (Light / Dark)",
        meta: "Action",
        onSelect: toggleTheme,
      },
    ];

    const matchedNav = q
      ? NAV_COMMANDS.filter(
          (c) =>
            c.label.toLowerCase().includes(q) || c.meta.toLowerCase().includes(q)
        )
      : NAV_COMMANDS;

    const matchedActions = q
      ? actionCommands.filter((c) => c.label.toLowerCase().includes(q))
      : actionCommands;

    return [...matchedActions, ...matchedNav, ...remoteResults];
  }, [queryText, remoteResults, themeCtx?.theme]);

  useEffect(() => {
    setActiveIndex(0);
  }, [items.length, queryText]);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={() => setOpen(false)}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.55)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: "10vh",
        zIndex: 9999,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 560,
          backgroundColor: "#ffffff",
          color: "#0f172a",
          borderRadius: 12,
          border: "1px solid #e2e8f0",
          boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "12px 14px",
            borderBottom: "1px solid #e2e8f0",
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
              border: "1px solid #cbd5e1",
              color: "#475569",
            }}
          >
            ESC
          </kbd>
        </div>

        <div style={{ maxHeight: 340, overflowY: "auto", padding: 6 }}>
          {loading && (
            <div style={{ padding: "10px 12px", fontSize: 13, color: "#64748b" }}>
              Searching workspace...
            </div>
          )}

          {!loading && items.length === 0 && (
            <div style={{ padding: "16px 12px", fontSize: 13, color: "#64748b" }}>
              No matching commands or results.
            </div>
          )}

          {items.map((item, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => executeItem(item)}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  textAlign: "left",
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "none",
                  cursor: "pointer",
                  backgroundColor: active ? "#eff6ff" : "transparent",
                  color: active ? "#1d4ed8" : "#0f172a",
                }}
              >
                <span style={{ fontSize: 14, fontWeight: 500 }}>{item.label}</span>
                <span style={{ fontSize: 12, color: "#64748b" }}>{item.meta}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
