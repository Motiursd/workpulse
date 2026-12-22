export function extractList(
  payload,
  keys = ["items", "rows", "projects", "tasks", "members"]
) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];

  if (Array.isArray(payload.data)) return payload.data;
  if (payload.data && typeof payload.data === "object") {
    for (const key of keys) {
      if (Array.isArray(payload.data[key])) return payload.data[key];
    }
  }
  for (const key of keys) {
    if (Array.isArray(payload[key])) return payload[key];
  }
  return [];
}

export function extractPagination(payload, fallbackTotal = 0) {
  const raw =
    (payload &&
      typeof payload === "object" &&
      (payload.pagination || payload.meta)) ||
    (payload?.data &&
      typeof payload.data === "object" &&
      (payload.data.pagination || payload.data.meta)) ||
    null;

  const page = Number(raw?.page) || 1;
  const limit = Number(raw?.limit ?? raw?.pageSize) || 20;
  const total = Number(raw?.total ?? raw?.totalCount) || fallbackTotal;
  const totalPages =
    Number(raw?.totalPages) ||
    Math.max(1, Math.ceil(total / Math.max(1, limit)));

  return { page, limit, total, totalPages };
}

export function extractEntity(
  payload,
  keys = ["project", "task", "member", "user"]
) {
  if (!payload || typeof payload !== "object") return null;
  if (
    payload.data &&
    typeof payload.data === "object" &&
    !Array.isArray(payload.data)
  ) {
    for (const key of keys) {
      if (payload.data[key] && typeof payload.data[key] === "object") {
        return payload.data[key];
      }
    }
    return payload.data;
  }
  for (const key of keys) {
    if (payload[key] && typeof payload[key] === "object") {
      return payload[key];
    }
  }
  return payload;
}
