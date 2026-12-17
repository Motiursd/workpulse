import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
import { sendList } from '../listQuery.js';

export function listMembers(req, res) {
  return sendList(req, res, [...req.app.locals.team.values()], {
    message: 'Team fetched',
    search: ['name', 'email', 'role', 'department'],
    filters: ['status', 'role', 'department'],
    sort: ['name', 'email', 'role', 'department', 'status', 'activeTasks', 'updatedAt']
  });
}

export function getMember(req, res) {
  const member = req.app.locals.team.get(req.params.id);
  if (!member) return fail(res, 404, 'Team member not found');
  return ok(res, 'Team member fetched', member);
}

export function saveMember(req, res) {
  const { team } = req.app.locals;
  const { id } = req.params;
  const current = team.get(id);
  if (id && !current) return fail(res, 404, 'Team member not found');

  const email = (req.body.email ?? current.email).toLowerCase();
  for (const member of team.values()) {
    if (member.id !== id && member.email === email) {
      return fail(res, 409, 'Email already belongs to a team member');
    }
  }

  const member = {
    role: 'Member',
    department: 'General',
    status: 'Active',
    activeTasks: 0,
    ...current,
    ...req.body,
    email,
    id: id || randomUUID(),
    updatedAt: new Date().toISOString()
  };
  team.set(member.id, member);
  return id
    ? ok(res, 'Team member updated', member)
    : ok(res, 'Team member created', member, 201);
}

export function deleteMember(req, res) {
  const { id } = req.params;
  if (!req.app.locals.team.delete(id)) {
    return fail(res, 404, 'Team member not found');
  }
  return ok(res, 'Team member deleted', { id });
}
