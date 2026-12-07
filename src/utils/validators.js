const VALID_PRIORITIES = new Set(['low', 'medium', 'high']);

export function validateProjectForm({ title, description = '', dueDate = '' } = {}) {
  const errors = {};
  const trimmedTitle = String(title || '').trim();

  if (!trimmedTitle) {
    errors.title = 'Project title is required.';
  } else if (trimmedTitle.length < 3) {
    errors.title = 'Project title must be at least 3 characters.';
  } else if (trimmedTitle.length > 100) {
    errors.title = 'Project title cannot exceed 100 characters.';
  }

  if (String(description || '').trim().length > 500) {
    errors.description = 'Description cannot exceed 500 characters.';
  }

  if (dueDate && Number.isNaN(Date.parse(dueDate))) {
    errors.dueDate = 'Please select a valid due date.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      title: trimmedTitle,
      description: String(description || '').trim(),
      dueDate: dueDate || '',
    },
  };
}

export function validateTaskForm({
  title,
  description = '',
  priority = 'medium',
  assignee = '',
} = {}) {
  const errors = {};
  const trimmedTitle = String(title || '').trim();

  if (!trimmedTitle) {
    errors.title = 'Task title is required.';
  } else if (trimmedTitle.length < 2) {
    errors.title = 'Task title must be at least 2 characters.';
  } else if (trimmedTitle.length > 120) {
    errors.title = 'Task title cannot exceed 120 characters.';
  }

  if (String(description || '').trim().length > 500) {
    errors.description = 'Description cannot exceed 500 characters.';
  }

  const normalizedPriority = String(priority || 'medium').toLowerCase();
  if (!VALID_PRIORITIES.has(normalizedPriority)) {
    errors.priority = 'Priority must be Low, Medium, or High.';
  }

  if (String(assignee || '').trim().length > 80) {
    errors.assignee = 'Assignee name is too long.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      title: trimmedTitle,
      description: String(description || '').trim(),
      priority: VALID_PRIORITIES.has(normalizedPriority) ? normalizedPriority : 'medium',
      assignee: String(assignee || '').trim(),
    },
  };
}