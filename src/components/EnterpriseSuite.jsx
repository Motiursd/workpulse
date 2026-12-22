import { useEffect, useState } from 'react';

export default function EnterpriseSuite({ projectId = 1 }) {
  const baseUrl = `/api/v1/projects/${projectId}/enterprise`;

  const [workspacesData, setWorkspacesData] = useState({ activeWorkspaceId: 1, workspaces: [] });
  const [organization, setOrganization] = useState(null);
  const [branding, setBranding] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [billing, setBilling] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // 44. Workspace form
  const [workspaceName, setWorkspaceName] = useState('');

  // 45. Org profile form
  const [orgName, setOrgName] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptLead, setDeptLead] = useState('');

  // 46. Branding form
  const [brandName, setBrandName] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#0f172a');
  const [theme, setTheme] = useState('light');

  // 47. Invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');

  // 48. Billing form
  const [planInput, setPlanInput] = useState('enterprise');
  const [cycleInput, setCycleInput] = useState('monthly');

  // 49. Import JSON input
  const [importJson, setImportJson] = useState(
    '[{"type":"project","name":"Mobile App v2"}]'
  );

  // 50. Audit log form
  const [auditActor, setAuditActor] = useState('Motiur');
  const [auditAction, setAuditAction] = useState('settings.updated');
  const [auditTarget, setAuditTarget] = useState('Workspace Policy');

  async function parseJsonSafe(res) {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  async function loadEnterpriseData() {
    setLoading(true);
    setError('');

    try {
      const [wsRes, orgRes, brandRes, invRes, billRes, auditRes] = await Promise.all([
        fetch(`${baseUrl}/workspaces`),
        fetch(`${baseUrl}/organization`),
        fetch(`${baseUrl}/branding`),
        fetch(`${baseUrl}/invitations`),
        fetch(`${baseUrl}/billing`),
        fetch(`${baseUrl}/audit-logs`),
      ]);

      const [wsData, orgData, brandData, invData, billData, auditData] = await Promise.all([
        parseJsonSafe(wsRes),
        parseJsonSafe(orgRes),
        parseJsonSafe(brandRes),
        parseJsonSafe(invRes),
        parseJsonSafe(billRes),
        parseJsonSafe(auditRes),
      ]);

      setWorkspacesData(wsData);
      setOrganization(orgData.organization);
      setOrgName(orgData.organization?.name || '');

      setBranding(brandData.branding);
      setBrandName(brandData.branding?.brandName || '');
      setPrimaryColor(brandData.branding?.primaryColor || '#0f172a');
      setTheme(brandData.branding?.theme || 'light');

      setInvitations(invData.invitations || []);
      setBilling(billData);
      setPlanInput(billData.plan || 'enterprise');
      setCycleInput(billData.billingCycle || 'monthly');

      setAuditLogs(auditData.logs || []);
    } catch (err) {
      setError(err?.message || 'Failed to load enterprise data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEnterpriseData();
  }, [projectId]);

  async function handleCreateWorkspace(e) {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    try {
      const res = await fetch(`${baseUrl}/workspaces`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: workspaceName }),
      });
      await parseJsonSafe(res);
      setWorkspaceName('');
      setStatusMessage('Workspace created.');
      await loadEnterpriseData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSwitchWorkspace(id) {
    setError('');
    setStatusMessage('');
    try {
      const res = await fetch(`${baseUrl}/workspaces/${id}/switch`, { method: 'POST' });
      await parseJsonSafe(res);
      setStatusMessage(`Switched active workspace to #${id}.`);
      await loadEnterpriseData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUpdateOrg(e) {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    try {
      const res = await fetch(`${baseUrl}/organization`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: orgName }),
      });
      await parseJsonSafe(res);
      setStatusMessage('Organization profile updated.');
      await loadEnterpriseData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddDepartment(e) {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    try {
      const res = await fetch(`${baseUrl}/organization/departments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: deptName, lead: deptLead || 'Unassigned' }),
      });
      await parseJsonSafe(res);
      setDeptName('');
      setDeptLead('');
      setStatusMessage('Department added.');
      await loadEnterpriseData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveBranding(e) {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    try {
      const res = await fetch(`${baseUrl}/branding`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brandName, primaryColor, theme }),
      });
      await parseJsonSafe(res);
      setStatusMessage('Workspace branding saved.');
      await loadEnterpriseData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSendInvite(e) {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    try {
      const res = await fetch(`${baseUrl}/invitations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      await parseJsonSafe(res);
      setInviteEmail('');
      setStatusMessage('Invitation sent.');
      await loadEnterpriseData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleInviteAction(id, action) {
    setError('');
    setStatusMessage('');
    try {
      const res = await fetch(`${baseUrl}/invitations/${id}/${action}`, { method: 'POST' });
      await parseJsonSafe(res);
      setStatusMessage(`Invitation #${id} ${action}ed.`);
      await loadEnterpriseData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUpdateBilling(e) {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    try {
      const res = await fetch(`${baseUrl}/billing/plan`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planInput, billingCycle: cycleInput }),
      });
      await parseJsonSafe(res);
      setStatusMessage('Subscription plan updated.');
      await loadEnterpriseData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleImportData(e) {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    try {
      const records = JSON.parse(importJson);
      const res = await fetch(`${baseUrl}/data/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records }),
      });
      const data = await parseJsonSafe(res);
      setStatusMessage(`Imported ${data.importedCount} records.`);
    } catch (err) {
      setError(err?.message || 'Invalid JSON input');
    }
  }

  async function handleCreateAuditLog(e) {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    try {
      const res = await fetch(`${baseUrl}/audit-logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actor: auditActor,
          action: auditAction,
          target: auditTarget,
        }),
      });
      await parseJsonSafe(res);
      setStatusMessage('Audit event recorded.');
      await loadEnterpriseData();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return <div className="p-4 text-sm">Loading Enterprise Suite...</div>;
  }

  return (
    <div className="space-y-6 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold">Enterprise Suite</h2>
          <p className="text-xs opacity-75">Project #{projectId} · Features 44–50</p>
        </div>
        <button
          type="button"
          onClick={loadEnterpriseData}
          className="rounded border px-3 py-1.5 text-sm"
        >
          Refresh
        </button>
      </div>

      {error && <div className="rounded border border-red-400 p-2 text-sm text-red-600">{error}</div>}
      {statusMessage && (
        <div className="rounded border border-green-400 p-2 text-sm text-green-700">
          {statusMessage}
        </div>
      )}

      {/* 44. Multi-Workspace Support */}
      <section className="rounded border p-4">
        <h3 className="mb-2 font-medium">
          44. Multi-Workspace Support (Active: #{workspacesData.activeWorkspaceId})
        </h3>
        <form onSubmit={handleCreateWorkspace} className="mb-3 flex flex-wrap gap-2 text-sm">
          <input
            value={workspaceName}
            onChange={(e) => setWorkspaceName(e.target.value)}
            placeholder="New workspace name"
            className="rounded border px-2 py-1"
            required
          />
          <button type="submit" className="rounded border px-3 py-1">
            Create Workspace
          </button>
        </form>
        <div className="flex flex-wrap gap-2 text-sm">
          {(workspacesData.workspaces || []).map((ws) => (
            <button
              key={ws.id}
              type="button"
              onClick={() => handleSwitchWorkspace(ws.id)}
              className={`rounded border px-3 py-1 ${
                workspacesData.activeWorkspaceId === ws.id ? 'font-semibold' : 'opacity-80'
              }`}
            >
              {ws.name} ({ws.plan})
            </button>
          ))}
        </div>
      </section>

      {/* 45. Organization Management */}
      <section className="rounded border p-4">
        <h3 className="mb-2 font-medium">45. Organization Management</h3>
        <form onSubmit={handleUpdateOrg} className="mb-3 flex flex-wrap gap-2 text-sm">
          <input
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            className="rounded border px-2 py-1"
            required
          />
          <button type="submit" className="rounded border px-3 py-1">
            Save Org Name
          </button>
        </form>
        <form onSubmit={handleAddDepartment} className="mb-3 flex flex-wrap gap-2 text-sm">
          <input
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
            placeholder="Department name"
            className="rounded border px-2 py-1"
            required
          />
          <input
            value={deptLead}
            onChange={(e) => setDeptLead(e.target.value)}
            placeholder="Lead name"
            className="rounded border px-2 py-1"
          />
          <button type="submit" className="rounded border px-3 py-1">
            Add Department
          </button>
        </form>
        <div className="text-sm">
          Departments:{' '}
          {(organization?.departments || []).map((d) => `${d.name} (${d.lead})`).join(', ') || 'None'}
        </div>
      </section>

      {/* 46. Custom Workspace Branding */}
      <section className="rounded border p-4">
        <h3 className="mb-2 font-medium">46. Custom Workspace Branding</h3>
        <form onSubmit={handleSaveBranding} className="flex flex-wrap items-center gap-2 text-sm">
          <input
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            placeholder="Brand name"
            className="rounded border px-2 py-1"
            required
          />
          <input
            type="color"
            value={primaryColor}
            onChange={(e) => setPrimaryColor(e.target.value)}
            className="h-8 w-12 rounded border"
          />
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            className="rounded border px-2 py-1"
          >
            <option value="light">light</option>
            <option value="dark">dark</option>
            <option value="system">system</option>
          </select>
          <button type="submit" className="rounded border px-3 py-1">
            Save Branding
          </button>
        </form>
        {branding && (
          <p className="mt-2 text-xs opacity-75">
            Current: {branding.brandName} · {branding.primaryColor} · {branding.theme}
          </p>
        )}
      </section>

      {/* 47. Workspace Invitation System */}
      <section className="rounded border p-4">
        <h3 className="mb-2 font-medium">47. Workspace Invitation System</h3>
        <form onSubmit={handleSendInvite} className="mb-3 flex flex-wrap gap-2 text-sm">
          <input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="teammate@company.com"
            className="rounded border px-2 py-1"
            required
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value)}
            className="rounded border px-2 py-1"
          >
            <option value="member">member</option>
            <option value="admin">admin</option>
            <option value="viewer">viewer</option>
          </select>
          <button type="submit" className="rounded border px-3 py-1">
            Send Invite
          </button>
        </form>
        <div className="space-y-1 text-sm">
          {invitations.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-1">
              <span>
                {inv.email} ({inv.role}) — <em>{inv.status}</em>
              </span>
              <div className="flex gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => handleInviteAction(inv.id, 'accept')}
                  className="rounded border px-2 py-0.5"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => handleInviteAction(inv.id, 'revoke')}
                  className="rounded border px-2 py-0.5"
                >
                  Revoke
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 48. Subscription & Billing Management */}
      <section className="rounded border p-4">
        <h3 className="mb-2 font-medium">48. Subscription & Billing Management</h3>
        <p className="mb-2 text-sm">
          Plan: <strong>{billing?.plan}</strong> ({billing?.billingCycle}) · Seats:{' '}
          {billing?.seatsUsed}/{billing?.seatLimit} · ${billing?.monthlyPriceUsd}/mo
        </p>
        <form onSubmit={handleUpdateBilling} className="flex flex-wrap gap-2 text-sm">
          <select
            value={planInput}
            onChange={(e) => setPlanInput(e.target.value)}
            className="rounded border px-2 py-1"
          >
            <option value="free">free</option>
            <option value="pro">pro</option>
            <option value="enterprise">enterprise</option>
          </select>
          <select
            value={cycleInput}
            onChange={(e) => setCycleInput(e.target.value)}
            className="rounded border px-2 py-1"
          >
            <option value="monthly">monthly</option>
            <option value="yearly">yearly</option>
          </select>
          <button type="submit" className="rounded border px-3 py-1">
            Update Plan
          </button>
        </form>
      </section>

      {/* 49. Data Export & Import */}
      <section className="rounded border p-4">
        <h3 className="mb-2 font-medium">49. Data Export & Import</h3>
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          <a
            href={`${baseUrl}/data/export?format=json`}
            target="_blank"
            rel="noreferrer"
            className="rounded border px-3 py-1"
          >
            Export JSON
          </a>
          <a
            href={`${baseUrl}/data/export?format=csv`}
            className="rounded border px-3 py-1"
          >
            Export CSV
          </a>
        </div>
        <form onSubmit={handleImportData} className="space-y-2 text-sm">
          <textarea
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            rows={3}
            className="w-full rounded border p-2 font-mono text-xs"
          />
          <button type="submit" className="rounded border px-3 py-1">
            Import Records
          </button>
        </form>
      </section>

      {/* 50. Organization-Level Audit Logs */}
      <section className="rounded border p-4">
        <h3 className="mb-2 font-medium">50. Organization-Level Audit Logs</h3>
        <form onSubmit={handleCreateAuditLog} className="mb-3 flex flex-wrap gap-2 text-sm">
          <input
            value={auditActor}
            onChange={(e) => setAuditActor(e.target.value)}
            className="rounded border px-2 py-1"
            required
          />
          <input
            value={auditAction}
            onChange={(e) => setAuditAction(e.target.value)}
            className="rounded border px-2 py-1"
            required
          />
          <input
            value={auditTarget}
            onChange={(e) => setAuditTarget(e.target.value)}
            className="rounded border px-2 py-1"
            required
          />
          <button type="submit" className="rounded border px-3 py-1">
            Record Event
          </button>
        </form>
        <div className="space-y-1 text-sm">
          {auditLogs.map((log) => (
            <div key={log.id} className="border-b py-1">
              <strong>{log.actor}</strong> · {log.action} · {log.target}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
