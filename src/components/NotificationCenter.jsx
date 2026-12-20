import React, { useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";

export default function NotificationCenter() {
  const { activityLogs, onlineUsers, isAdmin } = useApp();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState([]);

  const items = useMemo(() => {
    const logs = Array.isArray(activityLogs) ? activityLogs : [];
    const mapped = logs.slice(0, 10).map((log, idx) => ({
      id: log?.id ?? `act-${idx}`,
      message: log?.message || "Workspace activity recorded",
      timestamp: log?.timestamp || new Date().toISOString(),
      role: "activity",
    }));

    if (isAdmin && Array.isArray(onlineUsers) && onlineUsers.length > 0) {
      mapped.unshift({
        id: "presence-summary",
        message: `${onlineUsers.length} user(s) currently active in workspace`,
        timestamp: new Date().toISOString(),
        role: "presence",
      });
    }

    return mapped;
  }, [activityLogs, onlineUsers, isAdmin]);

  const unreadCount = items.filter((item) => !readIds.includes(item.id)).length;

  const markAllRead = () => {
    setReadIds(items.map((item) => item.id));
  };

  const toggleItemRead = (id) => {
    setReadIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          position: "relative",
          padding: "6px 12px",
          borderRadius: "8px",
          border: "1px solid #cbd5e1",
          backgroundColor: "#ffffff",
          color: "#0f172a",
          fontWeight: 600,
          fontSize: "13px",
          cursor: "pointer",
        }}
      >
        Notifications
        {unreadCount > 0 && (
          <span
            style={{
              marginLeft: "6px",
              padding: "1px 6px",
              borderRadius: "999px",
              backgroundColor: "#dc2626",
              color: "#ffffff",
              fontSize: "11px",
              fontWeight: 700,
            }}
          >
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 8px)",
            width: "320px",
            maxHeight: "380px",
            overflowY: "auto",
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            boxShadow: "0 12px 28px rgba(15, 23, 42, 0.14)",
            zIndex: 60,
            padding: "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingBottom: "8px",
              borderBottom: "1px solid #e2e8f0",
              marginBottom: "8px",
            }}
          >
            <strong style={{ fontSize: "13px", color: "#0f172a" }}>
              Updates ({user?.name || "Workspace"})
            </strong>
            <button
              type="button"
              onClick={markAllRead}
              style={{
                border: "none",
                background: "transparent",
                color: "#2563eb",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Mark all read
            </button>
          </div>

          {items.length === 0 ? (
            <p style={{ fontSize: "12px", color: "#64748b", margin: 0 }}>
              No notifications yet.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {items.map((item) => {
                const isRead = readIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleItemRead(item.id)}
                    style={{
                      textAlign: "left",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid #e2e8f0",
                      backgroundColor: isRead ? "#ffffff" : "#eff6ff",
                      cursor: "pointer",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "12px",
                        fontWeight: isRead ? 500 : 700,
                        color: "#0f172a",
                      }}
                    >
                      {item.message}
                    </div>
                    <div
                      style={{
                        fontSize: "11px",
                        color: "#64748b",
                        marginTop: "3px",
                      }}
                    >
                      {new Date(item.timestamp).toLocaleTimeString()}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
