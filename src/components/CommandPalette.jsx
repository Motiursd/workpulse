import React, { useEffect, useMemo, useState } from 'react';

export function CommandPalette({ isOpen, onClose, actions = [] }) {
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setRemoteResults([]);
      setActiveIndex(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setRemoteResults([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        setRemoteResults(Array.isArray(data.results) ? data.results : []);
      } catch (err) {
        if (err.name !== 'AbortError') console.error(err);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedActions = actions
      .filter((a) => !q || a.label.toLowerCase().includes(q))
      .map((a) => ({ ...a, kind: 'action' }));

    const matchedRemote = remoteResults.map((r) => ({
      id: `remote-${r.type}-${r.id}`,
      label: r.title,
      subtitle: r.subtitle || r.type,
      kind: 'result',
      onSelect: r.onSelect,
      href: r.href,
    }));

    return [...matchedActions, ...matchedRemote];
  }, [actions, query, remoteResults]);

  if (!isOpen) return null;

  const triggerItem = (item) => {
    if (item?.onSelect) item.onSelect();
    onClose();
  };

  const onListKeyDown = (e) => {
    if (!items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      triggerItem(items[activeIndex]);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/50"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg bg-white p-3 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onListKeyDown}
      >
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          placeholder="Type a command or search workspace..."
          aria-label="Search commands and workspace"
          className="w-full rounded border px-3 py-2 text-sm focus:outline-none focus-visible:ring-2"
        />

        <ul role="listbox" className="mt-2 max-h-72 overflow-y-auto divide-y">
          {items.map((item, idx) => (
            <li
              key={item.id}
              role="option"
              aria-selected={idx === activeIndex}
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => triggerItem(item)}
              className={`flex cursor-pointer items-center justify-between px-3 py-2 text-sm ${
                idx === activeIndex ? 'bg-slate-100 font-medium' : ''
              }`}
            >
              <span>{item.label}</span>
              {item.subtitle && <span className="text-xs text-slate-500">{item.subtitle}</span>}
            </li>
          ))}
          {!items.length && (
            <li className="px-3 py-4 text-center text-sm text-slate-500">No matches found</li>
          )}
        </ul>
      </div>
    </div>
  );
}
