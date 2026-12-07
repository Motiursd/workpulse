const PRIORITY_RANK = {
  high: 3,
  medium: 2,
  low: 1,
};

function normalizeStatus(status) {
  const s = String(status || '').toLowerCase().trim();
  if (s === 'to do' || s === 'todo' || s === 'pending') return 'todo';
  if (s === 'in progress' || s === 'in-progress' || s === 'doing') return 'in-progress';
  if (s === 'done' || s === 'completed') return 'done';
  return s;
}

export function filterAndSortTasks(
  tasks = [],
  { searchQuery = '', statusFilter = 'all', priorityFilter = 'all', sortBy = 'newest' } = {}
) {
  const query = searchQuery.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    const matchesSearch =
      !query ||
      String(task.title || '').toLowerCase().includes(query) ||
      String(task.assignee || '').toLowerCase().includes(query);

    const matchesStatus =
      statusFilter === 'all' || normalizeStatus(task.status) === statusFilter;

    const taskPriority = String(task.priority || 'medium').toLowerCase();
    const matchesPriority = priorityFilter === 'all' || taskPriority === priorityFilter;

    return matchesSearch && matchesStatus && matchesPriority;
  });

  const sorted = [...filtered];
  if (sortBy === 'priority') {
    sorted.sort(
      (a, b) =>
        (PRIORITY_RANK[String(b.priority || 'medium').toLowerCase()] || 0) -
        (PRIORITY_RANK[String(a.priority || 'medium').toLowerCase()] || 0)
    );
  } else if (sortBy === 'title') {
    sorted.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
  }

  return sorted;
}