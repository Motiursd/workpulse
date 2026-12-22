import React, { useEffect, useMemo, useState } from "react";

function formatRelativeTime(timestamp) {
  if (!timestamp) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export default function ActivityDigestPanel({
  items: initialItems = null,
  onSelectItem,
}) {
  const [items, setItems] = useState(() => (Array.isArray(initialItems) ? initialItems : []));
  const [filter, setFilter] = useState("all"); // "all" | "mentions" | "unread"
  const [loading, setLoading] = useState(!Array.isArray(initialItems));

  useEffect(() => {
    if (Array.isArray(initialItems)) {
      setItems(initialItems);
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/activity/digest", { credentials: "include" });
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
        if (active) setItems(list);
      } catch {
        // keep empty state if endpoint is not wired yet
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialItems]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === "mentions") return Boolean(item.isMention || item.type === "mention");
      if (filter === "unread") return !item.read;
      return true;
    });
  }, [items, filter]);

  const markAllRead = async () => {
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
    try {
      await fetch("/api/activity/digest/read-all", {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // optimistic update already applied
    }
  };

  const handleOpen = (item) => {
    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, read: true } : row))
    );
    onSelectItem?.(item);
  };

  return (
    <div className="dashboard-card">
      <div
        className="card-header"
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}
      >
        <h3>Activity &amp; Mentions Digest</h3>
        <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
          {["all", "mentions", "unread"].map((tab) => (
            <button
              key={tab}
              type="button"
              className={filter === tab ? "btn-primary" : "btn-secondary"}
              onClick={() => setFilter(tab)}
              style={{ padding: "4px 10px", fontSize: 12, textTransform: "capitalize" }}
            >
              {tab}
            </button>
          ))}
          <button
            type="button"
            className="btn-secondary"
            onClick={markAllRead}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            Mark all read
          </button>
        </div>
      </div>

      {loading ? (
        <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>Loading digest...</p>
      ) : filteredItems.length === 0 ? (
        <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>
          No activity items match this filter.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {filteredItems.map((item) => (
            <button
              key={item.id ?? `${item.title}-${item.createdAt}`}
              type="button"
              onClick={() => handleOpen(item)}
              style={{
                textAlign: "left",
                width: "100%",
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid #e2e8f0",
                backgroundColor: item.read ? "#ffffff" : "#f8fafc",
                cursor: "pointer",
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: item.read ? 500 : 700, color: "#0f172a" }}>
                  {item.title || item.summary || "Workspace update"}
                </div>
                {item.actor && (
                  <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>
                    {item.actor}
                    {item.context ? ` · ${item.context}` : ""}
                  </div>
                )}
              </div>
              <span style={{ fontSize: 11, color: "#64748b", whiteSpace: "nowrap" }}>
                {formatRelativeTime(item.createdAt || item.timestamp)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
