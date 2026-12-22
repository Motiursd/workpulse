import React, { useMemo, useState } from "react";
import "../styles/dashboard.css";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import ConfirmDialog from "../components/ConfirmDialog";

const ADMIN_EMAIL = "motiur0883@gmail.com";

function checkIsAdmin(user) {
  const role = String(user?.role || "").trim().toLowerCase();
  const email = String(user?.email || "").trim().toLowerCase();
  return role === "admin" || email === ADMIN_EMAIL;
}

const emptyMemberForm = {
  name: "",
  email: "",
  role: "Frontend Developer",
  department: "Engineering",
  status: "Active",
};

const Team = () => {
  const auth = useAuth();
  const isAdmin = checkIsAdmin(auth?.user);

  const {
    teamMembers,
    workspaceSettings,
    addTeamMember,
    toggleTeamMemberStatus,
    removeTeamMember,
  } = useApp();
  const { showToast } = useToast();

  const members = useMemo(
    () => (Array.isArray(teamMembers) ? teamMembers : []),
    [teamMembers]
  );
  const compactCards = Boolean(workspaceSettings?.compactCards);

  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState(null);
  const [pendingRemoveMember, setPendingRemoveMember] = useState(null);
  const [formData, setFormData] = useState(emptyMemberForm);

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedName = formData.name.trim();
    const trimmedEmail = formData.email.trim().toLowerCase();
    if (!trimmedName || !trimmedEmail) return;

    const payload = {
      name: trimmedName,
      email: trimmedEmail,
      role: formData.role.trim() || "Member",
      department: formData.department.trim() || "General",
      status: formData.status === "On Leave" ? "On Leave" : "Active",
      activeTasks: 0,
    };

    setSubmitting(true);
    try {
      if (typeof addTeamMember === "function") {
        await addTeamMember(payload);
      }
      setFormData(emptyMemberForm);
      setShowForm(false);
      showToast(`${payload.name} added to team.`, "info");
    } catch (err) {
      const msg =
        err?.status === 409
          ? "Email already belongs to a team member."
          : err?.message || "Failed to add team member.";
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (member) => {
    if (!member || busyMemberId === member.id) return;
    const nextStatus = member.status === "Active" ? "On Leave" : "Active";

    setBusyMemberId(member.id);
    try {
      if (typeof toggleTeamMemberStatus === "function") {
        await toggleTeamMemberStatus(member.id, nextStatus);
      }
      showToast(`${member.name || "Member"} is now ${nextStatus}.`, "info");
    } catch (err) {
      showToast(err?.message || "Failed to update status.", "error");
    } finally {
      setBusyMemberId(null);
    }
  };

  const requestRemoveMember = (member) => {
    if (!isAdmin) {
      showToast("Only Admin can remove team members.", "error");
      return;
    }
    if (!member) return;
    setPendingRemoveMember(member);
  };

  const handleConfirmRemoveMember = async () => {
    if (!isAdmin) {
      showToast("Only Admin can remove team members.", "error");
      setPendingRemoveMember(null);
      return;
    }
    if (!pendingRemoveMember || submitting) return;

    const target = pendingRemoveMember;
    setSubmitting(true);
    try {
      if (typeof removeTeamMember === "function") {
        await removeTeamMember(target.id);
      }
      setPendingRemoveMember(null);
      showToast(`${target.name || "Member"} removed from team.`, "info");
    } catch (err) {
      showToast(err?.message || "Failed to remove member.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetFilters = () => {
    setSearchTerm("");
    setRoleFilter("All");
    setStatusFilter("All");
  };

  const roles = useMemo(() => {
    const uniqueRoles = new Set(members.map((m) => m.role).filter(Boolean));
    return ["All", ...uniqueRoles];
  }, [members]);

  const hasActiveFilters =
    Boolean(searchTerm.trim()) || roleFilter !== "All" || statusFilter !== "All";

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return members.filter((member) => {
      if (!member) return false;
      const matchesSearch =
        !q ||
        (member.name || "").toLowerCase().includes(q) ||
        (member.email || "").toLowerCase().includes(q) ||
        (member.department || "").toLowerCase().includes(q) ||
        (member.role || "").toLowerCase().includes(q);

      const matchesRole = roleFilter === "All" || member.role === roleFilter;
      const matchesStatus =
        statusFilter === "All" || member.status === statusFilter;

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [members, searchTerm, roleFilter, statusFilter]);

  const activeCount = members.filter((m) => m.status === "Active").length;
  const onLeaveCount = members.filter((m) => m.status === "On Leave").length;

  return (
    <div className="dashboard-container">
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
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? "Saving..." : "Save Member"}
              </button>
            </div>
          </form>
        </div>
      )}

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

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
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

            {hasActiveFilters && (
              <button
                type="button"
                className="btn-secondary"
                onClick={handleResetFilters}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div
          className="project-list"
          style={{ gap: compactCards ? "8px" : "12px" }}
        >
          {filteredMembers.length === 0 ? (
            <p className="dashboard-subtitle">No team members match the selected filters.</p>
          ) : (
            filteredMembers.map((member) => {
              const displayName = member.name || "Unnamed Member";
              const displayRole = member.role || "Member";
              const displayDept = member.department || "General";
              const displayEmail = member.email || "";
              const taskCount = Number(member.activeTasks ?? 0);
              const isActive = member.status === "Active";
              const isBusy = busyMemberId === member.id;

              return (
                <div
                  key={member.id}
                  className="project-item"
                  style={compactCards ? { padding: "10px 14px" } : undefined}
                >
                  <div className="project-info">
                    <h4>{displayName}</h4>
                    <p>
                      {displayRole} • <strong>{displayDept}</strong>
                      {displayEmail ? ` • ${displayEmail}` : ""} • Active Tasks:{" "}
                      <strong>{Number.isNaN(taskCount) ? 0 : taskCount}</strong>
                    </p>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                    <span
                      className={`status-badge ${
                        isActive ? "status-completed" : "status-progress"
                      }`}
                    >
                      {isActive ? "Active" : "On Leave"}
                    </span>

                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={isBusy}
                      onClick={() => handleToggleStatus(member)}
                    >
                      {isBusy ? "Updating..." : "Toggle Status"}
                    </button>

                    {isAdmin && (
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={submitting || isBusy}
                        onClick={() => requestRemoveMember(member)}
                        style={{ color: "#dc2626", borderColor: "#fecaca" }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {isAdmin && (
        <ConfirmDialog
          isOpen={Boolean(pendingRemoveMember)}
          title="Remove Team Member"
          message={`Remove "${
            pendingRemoveMember?.name || "this member"
          }" from the team? This action cannot be undone.`}
          confirmLabel={submitting ? "Removing..." : "Remove"}
          cancelLabel="Cancel"
          danger={true}
          onConfirm={handleConfirmRemoveMember}
          onCancel={() => !submitting && setPendingRemoveMember(null)}
        />
      )}
    </div>
  );
};

export default Team;
