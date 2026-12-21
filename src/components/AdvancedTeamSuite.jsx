import React, { useCallback, useEffect, useMemo, useState } from 'react';
import WorkloadPanel from './WorkloadPanel.jsx';
import CapacityPlanningPanel from './CapacityPlanningPanel.jsx';
import SkillAssignmentPanel from './SkillAssignmentPanel.jsx';
import AvailabilityCalendarPanel from './AvailabilityCalendarPanel.jsx';
import PerformanceComparisonPanel from './PerformanceComparisonPanel.jsx';
import CustomRolesPanel from './CustomRolesPanel.jsx';

const TABS = [
  { id: 'workload', label: 'Workload' },
  { id: 'capacity', label: 'Capacity' },
  { id: 'skills', label: 'Skills & Assign' },
  { id: 'availability', label: 'Availability' },
  { id: 'performance', label: 'Performance' },
  { id: 'roles', label: 'Custom Roles' },
];

export default function AdvancedTeamSuite({
  apiBase = '/api/v1',
  token = '',
  workspaceId = 'default',
  projectId = null,
}) {
  const [activeTab, setActiveTab] = useState('workload');
  const [error, setError] = useState('');

  const [allocations, setAllocations] = useState([]);
  const [workloadSummary, setWorkloadSummary] = useState([]);
  const [plans, setPlans] = useState([]);
  const [skills, setSkills] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [availabilityEntries, setAvailabilityEntries] = useState([]);
  const [snapshots, setSnapshots] = useState([]);
  const [roles, setRoles] = useState([]);
  const [availablePermissions, setAvailablePermissions] = useState([]);

  const headers = useMemo(() => {
    const h = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = `Bearer ${token}`;
    return h;
  }, [token]);

  const querySuffix = useMemo(() => {
    const params = new URLSearchParams();
    if (workspaceId) params.set('workspaceId', workspaceId);
    if (projectId) params.set('projectId', projectId);
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  }, [workspaceId, projectId]);

  const requestJson = useCallback(
    async (path, options = {}) => {
      const res = await fetch(`${apiBase}${path}`, {
        ...options,
        headers: { ...headers, ...(options.headers || {}) },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      return json;
    },
    [apiBase, headers]
  );

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [
        workloadRes,
        capacityRes,
        skillsRes,
        assignmentsRes,
        availabilityRes,
        perfRes,
        rolesRes,
      ] = await Promise.all([
        requestJson(`/workload${querySuffix}`),
        requestJson(`/capacity${querySuffix}`),
        requestJson(`/skills/skills${querySuffix}`),
        requestJson(`/skills/assignments${querySuffix}`),
        requestJson(`/availability${querySuffix}`),
        requestJson(`/performance${querySuffix}`),
        requestJson(`/roles${querySuffix}`),
      ]);

      setAllocations(Array.isArray(workloadRes.data) ? workloadRes.data : []);
      setWorkloadSummary(Array.isArray(workloadRes.summary) ? workloadRes.summary : []);
      setPlans(Array.isArray(capacityRes.data) ? capacityRes.data : []);
      setSkills(Array.isArray(skillsRes.data) ? skillsRes.data : []);
      setAssignments(Array.isArray(assignmentsRes.data) ? assignmentsRes.data : []);
      setAvailabilityEntries(Array.isArray(availabilityRes.data) ? availabilityRes.data : []);
      setSnapshots(Array.isArray(perfRes.data) ? perfRes.data : []);
      setRoles(Array.isArray(rolesRes.data) ? rolesRes.data : []);
      if (Array.isArray(rolesRes.availablePermissions)) {
        setAvailablePermissions(rolesRes.availablePermissions);
      }
    } catch (err) {
      setError(err.message || 'Failed to load team management data.');
    }
  }, [requestJson, querySuffix]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAllocateWorkload = async (payload) => {
    const res = await requestJson('/workload', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId, projectId }),
    });
    if (res.data) {
      setAllocations((prev) => [...prev, res.data]);
      await loadAll();
    }
  };

  const handleUpdateAllocation = async (id, payload) => {
    const res = await requestJson(`/workload/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (res.data) {
      setAllocations((prev) => prev.map((a) => (a.id === id ? res.data : a)));
      await loadAll();
    }
  };

  const handleDeleteAllocation = async (id) => {
    await requestJson(`/workload/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setAllocations((prev) => prev.filter((a) => a.id !== id));
    await loadAll();
  };

  const handleCreatePlan = async (payload) => {
    const res = await requestJson('/capacity', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId, projectId }),
    });
    if (res.data) {
      setPlans((prev) => [res.data, ...prev]);
      return res.data;
    }
    return null;
  };

  const handleUpsertMember = async (planId, payload) => {
    const res = await requestJson(`/capacity/${encodeURIComponent(planId)}/members`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (res.data) {
      setPlans((prev) => prev.map((p) => (p.id === planId ? res.data : p)));
    }
  };

  const handleDeletePlan = async (planId) => {
    await requestJson(`/capacity/${encodeURIComponent(planId)}`, { method: 'DELETE' });
    setPlans((prev) => prev.filter((p) => p.id !== planId));
  };

  const handleUpsertSkill = async (payload) => {
    const res = await requestJson('/skills/skills', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId }),
    });
    if (res.data) {
      setSkills((prev) => {
        const idx = prev.findIndex(
          (s) => s.userId === res.data.userId && s.skillName === res.data.skillName
        );
        if (idx === -1) return [...prev, res.data];
        const next = [...prev];
        next[idx] = res.data;
        return next;
      });
    }
  };

  const handleAssignTask = async (payload) => {
    const res = await requestJson('/skills/assignments', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId, projectId }),
    });
    if (res.data) setAssignments((prev) => [res.data, ...prev]);
  };

  const handleDeleteAssignment = async (assignmentId) => {
    await requestJson(`/skills/assignments/${encodeURIComponent(assignmentId)}`, {
      method: 'DELETE',
    });
    setAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
  };

  const handleAddAvailability = async (payload) => {
    const res = await requestJson('/availability', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId }),
    });
    if (res.data) setAvailabilityEntries((prev) => [res.data, ...prev]);
  };

  const handleDeleteAvailability = async (entryId) => {
    await requestJson(`/availability/${encodeURIComponent(entryId)}`, {
      method: 'DELETE',
    });
    setAvailabilityEntries((prev) => prev.filter((e) => e.id !== entryId));
  };

  const handleRecordSnapshot = async (payload) => {
    const res = await requestJson('/performance', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId }),
    });
    if (res.data) {
      setSnapshots((prev) => [res.data, ...prev]);
      await loadAll();
    }
  };

  const handleDeleteSnapshot = async (snapshotId) => {
    await requestJson(`/performance/${encodeURIComponent(snapshotId)}`, {
      method: 'DELETE',
    });
    setSnapshots((prev) => prev.filter((s) => s.id !== snapshotId));
  };

  const handleCreateRole = async (payload) => {
    const res = await requestJson('/roles', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId }),
    });
    if (res.data) {
      setRoles((prev) => [res.data, ...prev]);
      return res.data;
    }
    return null;
  };

  const handleUpdateRole = async (roleId, payload) => {
    const res = await requestJson(`/roles/${encodeURIComponent(roleId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (res.data) {
      setRoles((prev) => prev.map((r) => (r.id === roleId ? res.data : r)));
    }
  };

  const handleAssignRole = async (roleId, userId) => {
    const res = await requestJson(`/roles/${encodeURIComponent(roleId)}/assignments`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
    if (res.data) {
      setRoles((prev) => prev.map((r) => (r.id === roleId ? res.data : r)));
    }
  };

  const handleDeleteRole = async (roleId) => {
    await requestJson(`/roles/${encodeURIComponent(roleId)}`, { method: 'DELETE' });
    setRoles((prev) => prev.filter((r) => r.id !== roleId));
  };

  return (
    <section className="atm-suite">
      <div className="atm-suite-tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'is-active' : ''}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
        <button type="button" onClick={loadAll}>
          Refresh
        </button>
      </div>

      {error && <div className="atm-suite-error">{error}</div>}

      <div className="atm-suite-body">
        {activeTab === 'workload' && (
          <WorkloadPanel
            allocations={allocations}
            summary={workloadSummary}
            onAllocateWorkload={handleAllocateWorkload}
            onUpdateAllocation={handleUpdateAllocation}
            onDeleteAllocation={handleDeleteAllocation}
          />
        )}
        {activeTab === 'capacity' && (
          <CapacityPlanningPanel
            plans={plans}
            onCreatePlan={handleCreatePlan}
            onUpsertMember={handleUpsertMember}
            onDeletePlan={handleDeletePlan}
          />
        )}
        {activeTab === 'skills' && (
          <SkillAssignmentPanel
            skills={skills}
            assignments={assignments}
            onUpsertSkill={handleUpsertSkill}
            onAssignTask={handleAssignTask}
            onDeleteAssignment={handleDeleteAssignment}
          />
        )}
        {activeTab === 'availability' && (
          <AvailabilityCalendarPanel
            entries={availabilityEntries}
            onAddAvailability={handleAddAvailability}
            onDeleteAvailability={handleDeleteAvailability}
          />
        )}
        {activeTab === 'performance' && (
          <PerformanceComparisonPanel
            snapshots={snapshots}
            onRecordSnapshot={handleRecordSnapshot}
            onDeleteSnapshot={handleDeleteSnapshot}
          />
        )}
        {activeTab === 'roles' && (
          <CustomRolesPanel
            roles={roles}
            availablePermissions={availablePermissions}
            onCreateRole={handleCreateRole}
            onUpdateRole={handleUpdateRole}
            onAssignRole={handleAssignRole}
            onDeleteRole={handleDeleteRole}
          />
        )}
      </div>
    </section>
  );
}
