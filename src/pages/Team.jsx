import React, { useState } from "react";
import "../styles/dashboard.css";

const initialMembers = [
  {
    id: 1,
    name: "Motiur Rahman",
    email: "motiur@workpulse.dev",
    role: "Frontend & Full-Stack Lead",
    department: "Engineering",
    status: "Active",
    activeTasks: 4,
  },
  {
    id: 2,
    name: "Estiak Ahmed",
    email: "estiak@workpulse.dev",
    role: "UI/UX & Frontend Developer",
    department: "Design & UI",
    status: "Active",
    activeTasks: 2,
  },
  {
    id: 3,
    name: "Nafis Chowdhury",
    email: "nafis@workpulse.dev",
    role: "QA & Documentation Specialist",
    department: "Quality & Ops",
    status: "On Leave",
    activeTasks: 1,
  },
];

const emptyMemberForm = {
  name: "",
  email: "",
  role: "Frontend Developer",
  department: "Engineering",
  status: "Active",
};

const Team = () => {
  const [members, setMembers] = useState(initialMembers);
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState(emptyMemberForm);

  const handleAddMember = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim()) return;

    const newMember = {
      id: Date.now(),
      name: formData.name.trim(),
      email: formData.email.trim(),
      role: formData.role,
      department: formData.department,
      status: formData.status,
      activeTasks: 0,
    };

    setMembers((prev) => [...prev, newMember]);
    setFormData(emptyMemberForm);
    setShowForm(false);
  };

  const handleToggleStatus = (id) => {
    setMembers((prev) =>
      prev.map((member) => {
        if (member.id !== id) return member;
        return {
          ...member,
          status: member.status === "Active" ? "On Leave" : "Active",
        };
      })
    );
  };

  const handleRemoveMember = (id) => {
    setMembers((prev) => prev.filter((member) => member.id !== id));
  };

  const roles = ["All", ...new Set(members.map((m) => m.role))];

  const filteredMembers = members.filter((member) => {
    const matchesSearch =
      member.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      member.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      member.department.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesRole = roleFilter === "All" || member.role === roleFilter;
    const matchesStatus =
      statusFilter === "All" || member.status === statusFilter;

    return matchesSearch && matchesRole && matchesStatus;
  });

  const activeCount = members.filter((m) => m.status === "Active").length;
  const onLeaveCount = members.filter((m) => m.status === "On Leave").length;

  return (
    <div className="dashboard-container">
      {/* Header */}
      <div className="dashboard-header">
        <div>
          <h1>Team</h1>
          <p className="dashboard-subtitle">
            Manage team members, roles, availability status, and active workload.
          </p>
        </div>
        <div className="dashboard-actions">
          <button
            type="button"
            className="btn-primary"
            onClick={() => setShowForm((prev) => !prev)}
          >
            {showForm ? "Close Form" : "+ Add Member"}
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Total Members</span>
          <h2 className="stat-value">{members.length}</h2>
          <span className="stat-meta">WorkPulse collaborative team</span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Active Members</span>
          <h2 className="stat-value">{activeCount}</h2>
          <span className="stat-meta">Currently working on tasks</span>
        </div>

        <div className="stat-card">
          <span className="stat-label">On Leave</span>
          <h2 className="stat-value">{onLeaveCount}</h2>
          <span className="stat-meta">Temporarily unavailable</span>
        </div>
      </div>

      {/* Add Member Form */}
      {showForm && (
        <div className="dashboard-card" style={{ marginBottom: "20px" }}>
          <div className="card-header">
            <h3>Add Team Member</h3>
          </div>

          <form
            onSubmit={handleAddMember}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: "14px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Full Name</label>
              <input
                type="text"
                required
                placeholder="e.g., Farhan Sadiq"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Email</label>
              <input
                type="email"
                required
                placeholder="e.g., farhan@workpulse.dev"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Role</label>
              <select
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              >
                <option value="Frontend Developer">Frontend Developer</option>
                <option value="Backend Developer">Backend Developer</option>
                <option value="UI/UX Designer">UI/UX Designer</option>
                <option value="QA Engineer">QA Engineer</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Department</label>
              <input
                type="text"
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              >
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
              </select>
            </div>

            <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" className="btn-primary">
                Save Member
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter & Team Directory */}
      <div className="dashboard-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "16px",
          }}
        >
          <input
            type="text"
            placeholder="Search member name, email, or department..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              padding: "9px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              minWidth: "250px",
            }}
          />

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            style={{
              padding: "9px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              background: "#ffffff",
            }}
          >
            {roles.map((role) => (
              <option key={role} value={role}>
                {role === "All" ? "All Roles" : role}
              </option>
            ))}
          </select>

          <div style={{ display: "flex", gap: "8px" }}>
            {["All", "Active", "On Leave"].map((status) => (
              <button
                key={status}
                type="button"
                className={statusFilter === status ? "btn-primary" : "btn-secondary"}
                onClick={() => setStatusFilter(status)}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="project-list">
          {filteredMembers.length === 0 ? (
            <p className="dashboard-subtitle">No team members match the selected filters.</p>
          ) : (
            filteredMembers.map((member) => (
              <div key={member.id} className="project-item">
                <div className="project-info">
                  <h4>{member.name}</h4>
                  <p>
                    {member.role} • <strong>{member.department}</strong> • {member.email} • Active
                    Tasks: <strong>{member.activeTasks}</strong>
                  </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <span
                    className={`status-badge ${
                      member.status === "Active" ? "status-completed" : "status-progress"
                    }`}
                  >
                    {member.status}
                  </span>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => handleToggleStatus(member.id)}
                  >
                    Toggle Status
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => handleRemoveMember(member.id)}
                    style={{ color: "#dc2626", borderColor: "#fecaca" }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default Team;