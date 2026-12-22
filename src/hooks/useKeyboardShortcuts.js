import { useEffect } from "react";

function isEditableTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  return Boolean(target.isContentEditable);
}

export function useKeyboardShortcuts(shortcuts = [], options = {}) {
  const { enabled = true } = options;

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event) => {
      if (isEditableTarget(event.target)) return;

      const key = String(event.key || "").toLowerCase();
      const mod = event.metaKey || event.ctrlKey;

      for (const item of shortcuts) {
        if (!item || typeof item.handler !== "function") continue;
        const expectedKey = String(item.key || "").toLowerCase();
        if (key !== expectedKey) continue;

        if (item.mod && !mod) continue;
        if (!item.mod && mod) continue;
        if (item.shift && !event.shiftKey) continue;
        if (item.alt && !event.altKey) continue;

        if (item.preventDefault !== false) {
          event.preventDefault();
        }
        item.handler(event);
        break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcuts, enabled]);
}
