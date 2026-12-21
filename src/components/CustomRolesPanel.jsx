import React, { useState } from 'react';

const DEFAULT_PERMISSIONS = [
  'team.view',
  'team.manage',
  'workload.edit',
  'capacity.edit',
  'skills.assign',
  'availability.edit',
  'performance.view',
  'roles.manage',
];

export default function CustomRolesPanel({
  roles = [],
  availablePermissions = DEFAULT_PERMISSIONS,
  onCreateRole,
  onUpdateRole,
  onAssignRole,
  onDeleteRole,
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState([
    'team.view',
    'workload.edit',
  ]);
  const [assignRoleId, setAssignRoleId] = useState('');
  const [assignUserId, setAssignUserId] = useState('');

  const permissionList =
    Array.isArray(availablePermissions) && availablePermissions.length > 0
      ? availablePermissions
      : DEFAULT_PERMISSIONS;

  const togglePermission = (perm) => {
    setSelectedPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim() || !onCreateRole) return;
    const created = await onCreateRole({
      name: name.trim(),
      description: description.trim(),
      permissions: selectedPermissions,
    });
    if (created?.id) setAssignRoleId(created.id);
    setName('');
    setDescription('');
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    const targetRoleId = assignRoleId || roles[0]?.id;
    if (!targetRoleId || !assignUserId.trim() || !onAssignRole) return;
    await onAssignRole(targetRoleId, assignUserId.trim());
    setAssignUserId('');
  };

  return (
    <div className="atm-roles-panel">
      <form className="atm-role-form" onSubmit={handleCreate}>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Role name (e.g. Tech Lead)"
        />
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description"
        />

        <div className="atm-permission-grid">
          {permissionList.map((perm) => (
            <label key={perm} className="atm-perm-checkbox">
              <input
                type="checkbox"
                checked={selectedPermissions.includes(perm)}
                onChange={() => togglePermission(perm)}
              />
              <span>{perm}</span>
            </label>
          ))}
        </div>

        <button type="submit">Create Role</button>
      </form>

      {roles.length > 0 && (
        <form className="atm-role-assign-form" onSubmit={handleAssign}>
          <select
            value={assignRoleId || roles[0]?.id || ''}
            onChange={(e) => setAssignRoleId(e.target.value)}
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={assignUserId}
            onChange={(e) => setAssignUserId(e.target.value)}
            placeholder="Member ID to assign"
          />
          <button type="submit">Assign Role</button>
        </form>
      )}

      <div className="atm-role-list">
        {roles.map((role) => {
          const id = role.id ?? role._id;
          const perms = Array.isArray(role.permissions) ? role.permissions : [];
          const users = Array.isArray(role.assignedUsers) ? role.assignedUsers : [];
          return (
            <div key={id} className="atm-role-card">
              <div className="atm-card-head">
                <strong>{role.name}</strong>
                <span>{role.roleKey ?? role.role_key}</span>
              </div>
              {role.description && <div className="atm-note">{role.description}</div>}
              <div className="atm-perm-pills">
                {perms.map((p) => (
                  <span key={p}>{p}</span>
                ))}
              </div>
              {users.length > 0 && (
                <div className="atm-meta">Members: {users.join(', ')}</div>
              )}
              <div className="atm-actions">
                {onUpdateRole && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRole(id, {
                        permissions: [...new Set([...perms, 'team.view'])],
                      })
                    }
                  >
                    Ensure View
                  </button>
                )}
                {onDeleteRole && (
                  <button type="button" onClick={() => onDeleteRole(id)}>
                    Delete
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
