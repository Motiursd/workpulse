import React, { useEffect, useState } from 'react';
import { generateAIAssistance, PROMPT_TEMPLATES } from '../services/aiService';
import { useToast } from '../context/ToastContext';
import SkeletonLoader from './SkeletonLoader';

export default function AIAssistantModal({
  isOpen = true,
  onClose,
  contextTitle = 'WorkPulse Sprint',
  onApplySuggestion,
}) {
  const { showToast } = useToast();
  const [prompt, setPrompt] = useState('');
  const [selectedMode, setSelectedMode] = useState('general');
  const [responseText, setResponseText] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSelectTemplate = (tpl) => {
    setPrompt(tpl.prompt);
    setSelectedMode(tpl.mode || 'general');
    setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const result = await generateAIAssistance({
        prompt,
        contextTitle,
        mode: selectedMode,
      });
      setResponseText(result.text);
      showToast(
        result.source === 'backend'
          ? 'AI suggestion generated'
          : 'Structured suggestion generated (fallback mode)',
        'info'
      );
    } catch (err) {
      const msg = err?.message || 'Could not generate AI assistance.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!responseText) return;
    try {
      await navigator.clipboard.writeText(responseText);
      showToast('Copied response to clipboard', 'success');
    } catch {
      showToast('Unable to copy automatically', 'error');
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9997,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI Assistant"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '640px',
          maxHeight: '88vh',
          overflowY: 'auto',
          padding: '22px',
          borderRadius: '14px',
          backgroundColor: 'var(--bg-surface, #ffffff)',
          color: 'var(--text-primary, #0f172a)',
          border: '1px solid var(--border-subtle, #e2e8f0)',
          boxShadow: '0 20px 44px rgba(0, 0, 0, 0.25)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '14px',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '18px' }}>AI Assistant</h2>
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-muted, #475569)' }}>
              Context: {contextTitle}
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Assistant"
              style={{
                border: '1px solid var(--border-subtle, #cbd5e1)',
                background: 'transparent',
                color: 'inherit',
                borderRadius: '8px',
                padding: '6px 10px',
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Structured Prompt Templates */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
          {PROMPT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              disabled={loading}
              onClick={() => handleSelectTemplate(tpl)}
              style={{
                padding: '6px 12px',
                borderRadius: '999px',
                border: '1px solid var(--border-subtle, #cbd5e1)',
                backgroundColor: 'rgba(37, 99, 235, 0.08)',
                color: 'inherit',
                fontSize: '12px',
                fontWeight: 500,
                cursor: loading ? 'not-allowed' : 'pointer',
              }}
            >
              + {tpl.label}
            </button>
          ))}
        </div>

        {/* Prompt Form */}
        <form onSubmit={handleSubmit}>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              if (selectedMode !== 'general') setSelectedMode('general');
            }}
            placeholder="Ask for task breakdowns, sprint summaries, or edge cases..."
            disabled={loading}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle, #cbd5e1)',
              backgroundColor: 'transparent',
              color: 'inherit',
              fontSize: '14px',
              resize: 'vertical',
            }}
          />

          {errorMsg && (
            <p style={{ color: '#dc2626', fontSize: '13px', margin: '8px 0 0' }}>{errorMsg}</p>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
            <button
              type="submit"
              disabled={loading}
              style={{
                padding: '9px 16px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#2563eb',
                color: '#ffffff',
                fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading ? 'Generating...' : 'Generate'}
            </button>
          </div>
        </form>

        {/* Loading Skeleton */}
        {loading && (
          <div style={{ marginTop: '16px' }}>
            <SkeletonLoader count={2} height="68px" />
          </div>
        )}

        {/* Response Output */}
        {!loading && responseText && (
          <div
            style={{
              marginTop: '16px',
              padding: '14px',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle, #e2e8f0)',
              backgroundColor: 'rgba(148, 163, 184, 0.08)',
            }}
          >
            <pre
              style={{
                margin: 0,
                whiteSpace: 'pre-wrap',
                fontFamily: 'inherit',
                fontSize: '13px',
                lineHeight: 1.5,
              }}
            >
              {responseText}
            </pre>

            <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
              <button
                type="button"
                onClick={handleCopy}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle, #cbd5e1)',
                  background: 'transparent',
                  color: 'inherit',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Copy Output
              </button>
              {typeof onApplySuggestion === 'function' && (
                <button
                  type="button"
                  onClick={() => onApplySuggestion(responseText)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#16a34a',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Use Suggestion
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
