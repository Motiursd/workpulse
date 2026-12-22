import { useCallback, useMemo, useState } from "react";

export function useBulkSelection(items = [], getId = (item) => item?.id) {
  const [selectedIds, setSelectedIds] = useState(() => new Set());

  const toggle = useCallback((id) => {
    const key = String(id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const selectMany = useCallback(
    (ids) => {
      setSelectedIds(new Set((ids || []).map((id) => String(id))));
    },
    []
  );

  const toggleAllVisible = useCallback(() => {
    const visibleIds = (items || []).map((item) => String(getId(item)));
    setSelectedIds((prev) => {
      const allSelected =
        visibleIds.length > 0 && visibleIds.every((id) => prev.has(id));
      if (allSelected) return new Set();
      const next = new Set(prev);
      visibleIds.forEach((id) => next.add(id));
      return next;
    });
  }, [items, getId]);

  const clear = useCallback(() => setSelectedIds(new Set()), []);

  const selectedList = useMemo(
    () => Array.from(selectedIds),
    [selectedIds]
  );

  return {
    selectedIds,
    selectedList,
    selectedCount: selectedIds.size,
    isSelected: (id) => selectedIds.has(String(id)),
    toggle,
    selectMany,
    toggleAllVisible,
    clear,
  };
}
