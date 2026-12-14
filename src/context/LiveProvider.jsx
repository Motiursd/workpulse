import React, {
  useCallback,
  useEffect,
  useState
} from 'react';

import { useAuth } from './AuthContext';

import {
  apiRequest
} from '../services/apiClient';


export default function LiveProvider({
  context: Context,
  children
}) {
  const { user } = useAuth();

  const [rows, setRows] = useState(null);

  const [error, setError] = useState('');

  const [loading, setLoading] = useState(false);

  const id = user?.id;


  const refreshAll = useCallback(async () => {
    if (!id) return;

    setLoading(true);

    try {
      const [
        projects,
        tasks,
        teamMembers
      ] = await Promise.all(
        [
          '/projects',
          '/tasks',
          '/team'
        ].map(path => apiRequest(path))
      );

      setRows({
        id,
        projects,
        tasks,
        teamMembers
      });

      setError('');

    } catch (e) {
      setError(e.message);

    } finally {
      setLoading(false);
    }

  }, [id]);


  useEffect(() => {
    refreshAll();
  }, [refreshAll]);


  const data =
    id && rows?.id === id
      ? rows
      : {
          projects: [],
          tasks: [],
          teamMembers: []
        };


  async function save(path, method, body) {
    const result = await apiRequest(path, {
      method,
      body: JSON.stringify(body)
    });

    await refreshAll();

    return result;
  }


  const value = {
    ...data,

    loading,
    error,
    refreshAll,

    isAdmin: user?.role === 'admin',

    activityLogs: [],
    onlineUsers: [],
    onlineCount: 0,
    onlineMembersCount: 0,

    addProject: p =>
      save('/projects', 'POST', p),

    updateProject: (id, p) =>
      save('/projects/' + id, 'PATCH', p),

    deleteProject: id =>
      save('/projects/' + id, 'DELETE'),

    addTask: t =>
      save('/tasks', 'POST', t),

    changeTaskStatus: (id, status) =>
      save('/tasks/' + id, 'PATCH', {
        status
      }),

    deleteTask: id =>
      save('/tasks/' + id, 'DELETE'),

    addTeamMember: m =>
      save('/team', 'POST', m),

    removeTeamMember: id =>
      save('/team/' + id, 'DELETE'),

    toggleTeamMemberStatus: id => {
      const m = data.teamMembers.find(
        x => x.id === id
      );

      if (!m) {
        throw new Error('Member not found');
      }

      const status =
        m.status === 'Active'
          ? 'On Leave'
          : 'Active';

      return save('/team/' + id, 'PATCH', {
        status
      });
    }
  };


  return (
    <Context.Provider value={value}>
      {children}
    </Context.Provider>
  );
}