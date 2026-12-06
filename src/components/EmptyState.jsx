import React from 'react';

export default function EmptyState({
  title = 'Nothing here yet',
  description = 'Get started by creating your first item.',
  actionLabel,
  onAction,
}) {
  return (
    <div
      style={{
        textAlign: 'center',
        padding: '40px 24px',
        border: '1px dashed #cbd5e1',
        borderRadius: '12px',
        backgroundColor: 'rgba(148, 163, 184, 0.06)',
      }}
    >
      <h3 style={{ margin: '0 0 8px', fontSize: '18px' }}>{title}</h3>
      <p style={{ margin: '0 0 18px', fontSize: '14px', opacity: 0.8 }}>{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            border: 'none',
            backgroundColor: '#2563eb',
            color: '#ffffff',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
