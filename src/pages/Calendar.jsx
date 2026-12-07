import React, { useEffect, useMemo, useState } from "react";

const EVENTS_STORAGE_KEY = "workpulse_calendar_events_v1";

const INITIAL_EVENTS = [
  {
    id: 1,
    title: "UI & Layout Architecture Review",
    project: "Website Development",
    date: "2026-12-08",
    type: "Milestone",
    owner: "Motiur Rahman",
  },
  {
    id: 2,
    title: "Sprint 2 Task & Status Workflow Demo",
    project: "WorkPulse Core Platform",
    date: "2026-12-10",
    type: "Sprint",
    owner: "Estiak Ahmed",
  },
  {
    id: 3,
    title: "Mobile Task Card Wireframe Sign-off",
    project: "Mobile App Design",
    date: "2026-12-14",
    type: "Deadline",
    owner: "Estiak Ahmed",
  },
  {
    id: 4,
    title: "Database Schema & API Sync Check",
    project: "Database Management",
    date: "2026-12-18",
    type: "Review",
    owner: "Motiur Rahman",
  },
];

function loadInitialEvents() {
  try {
    const raw = localStorage.getItem(EVENTS_STORAGE_KEY);
    if (!raw) return INITIAL_EVENTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_EVENTS;
  } catch {
    return INITIAL_EVENTS;
  }
}

function Calendar() {
  const [events, setEvents] = useState(loadInitialEvents);
  const [selectedType, setSelectedType] = useState("All");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState("");
  const [project, setProject] = useState("WorkPulse Core Platform");
  const [date, setDate] = useState("2026-12-20");
  const [type, setType] = useState("Milestone");
  const [owner, setOwner] = useState("Motiur Rahman");

  useEffect(() => {
    try {
      localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(events));
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  }, [events]);

  const filteredEvents = useMemo(() => {
    return events.filter((item) => {
      const matchesType = selectedType === "All" || item.type === selectedType;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.project.toLowerCase().includes(q) ||
        item.owner.toLowerCase().includes(q);
      return matchesType && matchesQuery;
    });
  }, [events, selectedType, search]);

  const handleAddEvent = (e) => {
    e.preventDefault();
    if (!title.trim()) return;

    const newItem = {
      id: Date.now(),
      title: title.trim(),
      project: project.trim() || "WorkPulse Core Platform",
      date,
      type,
      owner: owner.trim() || "Motiur Rahman",
    };

    setEvents((prev) => [newItem, ...prev]);
    setTitle("");
    setShowForm(false);
  };

  const handleDelete = (id) => {
    setEvents((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div style={{ padding: "28px", maxWidth: "1120px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "16px",
          flexWrap: "wrap",
          marginBottom: "24px",
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: "26px", color: "#0f172a" }}>
            Calendar
          </h1>
          <p style={{ margin: "6px 0 0", color: "#475569" }}>
            Track project milestones, sprint deadlines, and team schedule events.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          style={{
            backgroundColor: "#2563eb",
            color: "#ffffff",
            border: "none",
            borderRadius: "8px",
            padding: "10px 16px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {showForm ? "Close Form" : "+ Add Event"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleAddEvent}
          style={{
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            padding: "20px",
            marginBottom: "24px",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "14px",
          }}
        >
          <input
            type="text"
            placeholder="Event or milestone title..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            style={{
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          />

          <input
            type="text"
            placeholder="Project name"
            value={project}
            onChange={(e) => setProject(e.target.value)}
            style={{
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          />

          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            style={{
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          />

          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            style={{
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#ffffff",
            }}
          >
            <option value="Milestone">Milestone</option>
            <option value="Sprint">Sprint</option>
            <option value="Deadline">Deadline</option>
            <option value="Review">Review</option>
          </select>

          <input
            type="text"
            placeholder="Assignee / Owner"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            style={{
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          />

          <button
            type="submit"
            style={{
              backgroundColor: "#0f172a",
              color: "#ffffff",
              border: "none",
              borderRadius: "8px",
              padding: "10px 16px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Save Event
          </button>
        </form>
      )}

      <div
        style={{
          backgroundColor: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          padding: "20px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            marginBottom: "20px",
          }}
        >
          <input
            type="text"
            placeholder="Search event, project, or owner..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              padding: "9px 14px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              minWidth: "260px",
            }}
          />

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {["All", "Milestone", "Sprint", "Deadline", "Review"].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSelectedType(tab)}
                style={{
                  padding: "8px 14px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  backgroundColor: selectedType === tab ? "#2563eb" : "#ffffff",
                  color: selectedType === tab ? "#ffffff" : "#334155",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {filteredEvents.length === 0 ? (
            <p style={{ margin: 0, color: "#64748b", padding: "12px 0" }}>
              No scheduled items match your current filter.
            </p>
          ) : (
            filteredEvents.map((ev) => (
              <div
                key={ev.id}
                style={{
                  border: "1px solid #e2e8f0",
                  borderRadius: "10px",
                  padding: "16px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "16px",
                  flexWrap: "wrap",
                  backgroundColor: "#f8fafc",
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: "16px", color: "#0f172a" }}>
                    {ev.title}
                  </div>
                  <div style={{ marginTop: "4px", fontSize: "13px", color: "#475569" }}>
                    Project: <strong>{ev.project}</strong> • Owner:{" "}
                    <strong>{ev.owner}</strong> • Date: <strong>{ev.date}</strong>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span
                    style={{
                      padding: "5px 10px",
                      borderRadius: "999px",
                      fontSize: "12px",
                      fontWeight: 600,
                      backgroundColor: "#dbeafe",
                      color: "#1d4ed8",
                    }}
                  >
                    {ev.type}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleDelete(ev.id)}
                    style={{
                      padding: "7px 12px",
                      borderRadius: "8px",
                      border: "1px solid #fecaca",
                      backgroundColor: "#fff1f2",
                      color: "#be123c",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default Calendar;