import { useEffect, useState } from 'react';

export default function SecuritySuite({ projectId = 1 }) {
  const baseUrl = `/api/v1/projects/${projectId}/security`;

  const [userId, setUserId] = useState('user-1');
  const [metrics, setMetrics] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [devices, setDevices] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [permissions, setPermissions] = useState({});
  const [backups, setBackups] = useState([]);
  const [recoveryJobs, setRecoveryJobs] = useState([]);
  const [events, setEvents] = useState([]);
  const [latestScan, setLatestScan] = useState(null);
  const [retentionPolicy, setRetentionPolicy] = useState(null);
  const [deletionRequests, setDeletionRequests] = useState([]);

  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaSetup, setTwoFaSetup] = useState(null);
  const [recoveryCodes, setRecoveryCodes] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  async function parseJsonSafe(res) {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  async function loadSecurityData() {
    setLoading(true);
    setError('');
    try {
      const [mRes, sRes, dRes, aRes, pRes, bRes, eRes, vRes, rRes] = await Promise.all([
        fetch(`${baseUrl}/metrics`),
        fetch(`${baseUrl}/sessions`),
        fetch(`${baseUrl}/devices`),
        fetch(`${baseUrl}/alerts`),
        fetch(`${baseUrl}/permissions/matrix`),
        fetch(`${baseUrl}/backups`),
        fetch(`${baseUrl}/events?limit=20`),
        fetch(`${baseUrl}/scans/latest`),
        fetch(`${baseUrl}/retention/policy`),
      ]);

      const [mData, sData, dData, aData, pData, bData, eData, vData, rData] = await Promise.all([
        parseJsonSafe(mRes),
        parseJsonSafe(sRes),
        parseJsonSafe(dRes),
        parseJsonSafe(aRes),
        parseJsonSafe(pRes),
        parseJsonSafe(bRes),
        parseJsonSafe(eRes),
        parseJsonSafe(vRes),
        parseJsonSafe(rRes),
      ]);

      setMetrics(mData);
      setSessions(sData.sessions || []);
      setDevices(dData.devices || []);
      setAlerts(aData.alerts || []);
      setPermissions(pData.roles || {});
      setBackups(bData.backups || []);
      setEvents(eData.events || []);
      setLatestScan(vData.scan || null);
      setRetentionPolicy(rData.policy || null);
    } catch (err) {
      setError(err?.message || 'Failed to load security suite');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSecurityData();
  }, [projectId]);

  async function handleSetup2FA() {
    setError('');
    try {
      const res = await fetch(`${baseUrl}/2fa/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const data = await parseJsonSafe(res);
      setTwoFaSetup(data);
      setStatusMessage('2FA secret generated. Enter a 6-digit code to verify.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleVerify2FA(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch(`${baseUrl}/2fa/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, code: twoFaCode }),
      });
      const data = await parseJsonSafe(res);
      if (Array.isArray(data.recoveryCodes)) setRecoveryCodes(data.recoveryCodes);
      setTwoFaCode('');
      setStatusMessage('2FA verified.');
      await loadSecurityData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRevokeSession(sessionId) {
    setError('');
    try {
      const res = await fetch(`${baseUrl}/sessions/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });
      await parseJsonSafe(res);
      setStatusMessage(`Session ${sessionId} revoked.`);
      await loadSecurityData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRunBackup() {
    setError('');
    try {
      const res = await fetch(`${baseUrl}/backups/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engine: 'postgresql', actor: userId }),
      });
      await parseJsonSafe(res);
      setStatusMessage('Database backup snapshot completed.');
      await loadSecurityData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDryRunRestore(backupId) {
    setError('');
    try {
      const res = await fetch(`${baseUrl}/recovery/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backupId, targetEnv: 'staging', dryRun: true, actor: userId }),
      });
      const data = await parseJsonSafe(res);
      setRecoveryJobs((prev) => [data.job, ...prev]);
      setStatusMessage(`Restore dry-run passed for ${backupId}.`);
      await loadSecurityData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRunScan() {
    setError('');
    try {
      const res = await fetch(`${baseUrl}/scans/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'workpulse-app', actor: userId }),
      });
      await parseJsonSafe(res);
      setStatusMessage('Vulnerability scan completed.');
      await loadSecurityData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRequestDeletion() {
    setError('');
    try {
      const res = await fetch(`${baseUrl}/account/deletion-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, reason: 'Compliance deletion test' }),
      });
      const data = await parseJsonSafe(res);
      setDeletionRequests((prev) => [data.request, ...prev]);
      setStatusMessage('Account deletion request scheduled.');
      await loadSecurityData();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="p-4 text-sm">Loading Security & Reliability Suite...</div>;

  return (
    <div className="space-y-6 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold">Security & Reliability Suite</h2>
          <p className="text-xs opacity-75">Project #{projectId} · Features 51–60</p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <input
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="rounded border px-2 py-1"
            aria-label="Target User ID"
          />
          <button type="button" onClick={loadSecurityData} className="rounded border px-3 py-1">
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="rounded border border-red-400 p-2 text-sm text-red-600">{error}</div>}
      {statusMessage && (
        <div className="rounded border border-green-400 p-2 text-sm text-green-700">{statusMessage}</div>
      )}

      {/* Telemetry summary */}
      {metrics && (
        <section className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <div className="rounded border p-3">Events: <strong>{metrics.totalEvents}</strong></div>
          <div className="rounded border p-3">Active Sessions: <strong>{metrics.activeSessions}</strong></div>
          <div className="rounded border p-3">Open Alerts: <strong>{metrics.unacknowledgedAlerts}</strong></div>
          <div className="rounded border p-3">Pending Deletions: <strong>{metrics.pendingDeletions}</strong></div>
        </section>
      )}

      {/* 51. 2FA */}
      <section className="rounded border p-4 text-sm">
        <h3 className="mb-2 font-medium">51. Two-Factor Authentication (2FA)</h3>
        <div className="mb-2 flex flex-wrap gap-2">
          <button type="button" onClick={handleSetup2FA} className="rounded border px-3 py-1">
            Setup TOTP
          </button>
          <form onSubmit={handleVerify2FA} className="flex gap-2">
            <input
              value={twoFaCode}
              onChange={(e) => setTwoFaCode(e.target.value)}
              placeholder="6-digit code"
              className="rounded border px-2 py-1"
              required
            />
            <button type="submit" className="rounded border px-3 py-1">Verify</button>
          </form>
        </div>
        {twoFaSetup && <p className="font-mono text-xs">Secret: {twoFaSetup.secret}</p>}
        {recoveryCodes.length > 0 && (
          <p className="mt-1 font-mono text-xs">Recovery Codes: {recoveryCodes.join(', ')}</p>
        )}
      </section>

      {/* 52–53. Sessions & Devices */}
      <section className="rounded border p-4 text-sm">
        <h3 className="mb-2 font-medium">52–53. Sessions & Devices</h3>
        <div className="mb-2 space-y-1">
          {sessions.map((s) => (
            <div key={s.id} className="flex items-center justify-between border-b py-1">
              <span>{s.id} · {s.userId} · {s.ip}</span>
              <button
                type="button"
                onClick={() => handleRevokeSession(s.id)}
                className="rounded border px-2 py-0.5 text-xs"
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
        <p className="text-xs opacity-75">
          Devices: {devices.map((d) => `${d.name} (${d.trusted ? 'trusted' : 'untrusted'})`).join(', ')}
        </p>
      </section>

      {/* 54–55. Alerts & RBAC */}
      <section className="rounded border p-4 text-sm">
        <h3 className="mb-2 font-medium">54–55. Alerts & Granular Permissions</h3>
        <p className="mb-1 text-xs">Alerts: {alerts.length} recorded</p>
        <p className="font-mono text-xs">
          Roles: {Object.keys(permissions).map((r) => `${r}(${permissions[r].length})`).join(', ')}
        </p>
      </section>

      {/* 56–57. Backups & Recovery */}
      <section className="rounded border p-4 text-sm">
        <h3 className="mb-2 font-medium">56–57. Automated Backups & Recovery</h3>
        <button type="button" onClick={handleRunBackup} className="mb-2 rounded border px-3 py-1">
          Run Backup Now
        </button>
        <div className="space-y-1">
          {backups.map((b) => (
            <div key={b.id} className="flex items-center justify-between border-b py-1">
              <span>{b.id} · {b.engine} · {b.sizeMb} MB</span>
              <button
                type="button"
                onClick={() => handleDryRunRestore(b.id)}
                className="rounded border px-2 py-0.5 text-xs"
              >
                Dry-Run Restore
              </button>
            </div>
          ))}
        </div>
        {recoveryJobs.length > 0 && (
          <p className="mt-2 text-xs">Latest Restore Job: {recoveryJobs[0].id} ({recoveryJobs[0].status})</p>
        )}
      </section>

      {/* 58–60. Monitoring, Vulnerability Scans & Retention */}
      <section className="rounded border p-4 text-sm">
        <h3 className="mb-2 font-medium">58–60. Monitoring, Vulnerability Scans & Retention</h3>
        <div className="mb-2 flex flex-wrap gap-2">
          <button type="button" onClick={handleRunScan} className="rounded border px-3 py-1">
            Run Vulnerability Scan
          </button>
          <button type="button" onClick={handleRequestDeletion} className="rounded border px-3 py-1">
            Request Account Deletion
          </button>
        </div>
        {latestScan && (
          <p className="mb-1 text-xs">
            Latest Scan: {latestScan.id} · Findings: {latestScan.summary?.total ?? 0}
          </p>
        )}
        {retentionPolicy && (
          <p className="mb-2 text-xs">
            Retention: audit {retentionPolicy.auditLogDays}d, grace {retentionPolicy.deletedAccountGraceDays}d
          </p>
        )}
        <div className="max-h-40 space-y-1 overflow-y-auto text-xs">
          {events.map((evt) => (
            <div key={evt.id} className="border-b py-0.5">
              [{evt.severity}] {evt.category}: {evt.message}
            </div>
          ))}
        </div>
        {deletionRequests.length > 0 && (
          <p className="mt-2 text-xs">Deletion Requests: {deletionRequests.length} active/logged</p>
        )}
      </section>
    </div>
  );
}
