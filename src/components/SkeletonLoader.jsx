import React from 'react';

export default function SkeletonLoader({ count = 3, height = '96px' }) {
  const items = Array.from({ length: count }, (_, idx) => idx);

  return (
    <div style={{ display: 'grid', gap: '12px' }}>
      <style>{`
        @keyframes workpulsePulse {
          0% { opacity: 0.55; }
          50% { opacity: 1; }
          100% { opacity: 0.55; }
        }
      `}</style>
      {items.map((idx) => (
        <div
          key={idx}
          style={{
            height,
            borderRadius: '10px',
            backgroundColor: '#e5e7eb',
            animation: 'workpulsePulse 1.4s ease-in-out infinite',
          }}
        />
      ))}
    </div>
  );
}