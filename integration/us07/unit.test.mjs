import { test, expect, jest } from '@jest/globals';

import {
  validateProjectForm,
  validateTaskForm,
} from '../../src/utils/validators.js';

import { filterAndSortTasks } from '../../src/utils/taskFilters.js';

import { hasPermission } from '../../src/utils/permissions.js';

import { date } from '../../server/management.js';

test('project title boundaries and sanitizing', () => {
  for (const n of [0, 2, 3, 100, 101]) {
    const title = 'A'.repeat(n);

    const result = validateProjectForm({
      title: ` ${title} `,
    });

    expect(result.isValid).toBe(n >= 3 && n <= 100);
    expect(result.sanitized.title).toBe(title);
  }

  const { errors } = validateProjectForm({
    title: 'App',
    dueDate: 'bad',
    description: 'x'.repeat(501),
  });

  expect(errors).toHaveProperty('dueDate');
  expect(errors).toHaveProperty('description');
});

test('task priority and assignee validation', () => {
  const task = validateTaskForm({
    title: ' UI ',
    priority: 'HIGH',
    assignee: ' Mina ',
  });

  expect(task.isValid).toBe(true);

  expect(task.sanitized).toMatchObject({
    title: 'UI',
    priority: 'high',
    assignee: 'Mina',
  });

  for (const title of ['', 'x', 'x'.repeat(121)]) {
    expect(validateTaskForm({ title }).errors).toHaveProperty('title');
  }

  const bad = validateTaskForm({
    title: 'API',
    priority: 'urgent',
    assignee: 'a'.repeat(81),
    description: 'x'.repeat(501),
  });

  expect(Object.keys(bad.errors).sort()).toEqual([
    'assignee',
    'description',
    'priority',
  ]);
});

test('filters recognize status aliases and keep source order intact', () => {
  const rows = [
    {
      title: 'UI',
      status: 'Pending',
      priority: 'Low',
    },
    {
      title: 'API',
      status: 'Doing',
      priority: 'High',
      assignee: 'Mina',
    },
    {
      title: 'QA',
      status: 'Completed',
      priority: 'Medium',
    },
  ];

  const titles = (options) =>
    filterAndSortTasks(rows, options).map((x) => x.title);

  expect(
    titles({
      searchQuery: ' MINA ',
      statusFilter: 'in-progress',
      priorityFilter: 'high',
    })
  ).toEqual(['API']);

  expect(
    titles({
      statusFilter: 'todo',
    })
  ).toEqual(['UI']);

  expect(
    titles({
      statusFilter: 'done',
    })
  ).toEqual(['QA']);

  expect(
    titles({
      sortBy: 'priority',
    })
  ).toEqual(['API', 'QA', 'UI']);

  expect(
    titles({
      sortBy: 'title',
    })
  ).toEqual(['API', 'QA', 'UI']);

  expect(rows.map((x) => x.title)).toEqual(['UI', 'API', 'QA']);
});

test('role permissions distinguish team administration from task editing', () => {
  expect(hasPermission('ADMIN', 'team:manage')).toBe(true);
  expect(hasPermission('member', 'team:manage')).toBe(false);
  expect(hasPermission('member', 'task:edit')).toBe(false);
  expect(hasPermission('guest', 'task:edit')).toBe(false);
  expect(hasPermission(null, 'task:edit')).toBe(false);
});

test('calendar dates reject invalid leap days and malformed inputs', () => {
  expect(date('2024-02-29')).toBe(true);

  for (const input of ['2025-02-29', '2026-13-01', '01/02/2026', null]) {
    expect(date(input)).toBe(false);
  }
});

test('server configuration normalizes a URL path to its origin', async () => {
  const original = { ...process.env };

  try {
    jest.unstable_mockModule('dotenv/config', () => ({}));

    process.env.PORT = '5200';
    process.env.CLIENT_URL = 'http://localhost:5173';

    await jest.isolateModulesAsync(async () => {
      const config = await import('../../server/config.js');
      expect(config.port).toBe(5200);
      expect(config.clientUrl).toBe('http://localhost:5173');
    });

    process.env.CLIENT_URL = 'http://localhost:5173/login';

    await jest.isolateModulesAsync(async () => {
      const config = await import('../../server/config.js');
      expect(config.clientUrl).toBe('http://localhost:5173');
    });
  } finally {
    for (const key of ['PORT', 'CLIENT_URL']) {
      if (original[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original[key];
      }
    }
  }
});

test('empty forms and optional fields have safe defaults', () => {
  expect(validateProjectForm().isValid).toBe(false);
  expect(validateTaskForm().isValid).toBe(false);

  expect(
    validateTaskForm({
      title: 'QA',
      priority: '',
    }).sanitized.priority
  ).toBe('medium');

  expect(filterAndSortTasks()).toEqual([]);

  const rows = [{ title: 'No owner' }, { status: 'Archived' }];

  expect(
    filterAndSortTasks(rows, {
      searchQuery: 'nobody',
    })
  ).toEqual([]);

  expect(
    filterAndSortTasks(rows, {
      statusFilter: 'archived',
    })
  ).toEqual([rows[1]]);

  expect(
    filterAndSortTasks(rows, {
      priorityFilter: 'medium',
    })
  ).toHaveLength(2);
});
