import React, { useState } from 'react';
import { aiAPI } from '../services/api';

const PROMPT_TEMPLATES = [
  {
    label: 'Break task into subtasks',
    prompt: 'Create actionable subtasks for building a full-stack project dashboard with role-based access.',
  },
  {
    label: 'Sprint progress summary',
    prompt: 'Summarize current sprint progress across frontend UI, API planning, and security tasks.',
  },
  {
    label: 'Risk & blocker check',
    prompt: 'Identify potential integration bottlenecks between React frontend, Express API, and database.',
  },
];

function buildSmartFallback(promptText) {
  const clean = promptText.trim();
  return [
    `1. Clarify scope & acceptance criteria for: "${clean}"`,
    '2. Break implementation into small frontend, API, and validation steps',
    '3. Verify edge cases, error handling, and responsive UI states',
    '4. Test on dev branch and update task status in ClickUp',
  ].join('\n');
}

export default function AIAssistantModal({ isOpen, onClose, projectTitle = 'WorkPulse' }) {
  const [prompt, setPrompt] = useState(PROMPT_TEMPLATES[0].prompt);
  const [responseText, setResponseText] = useState('');
  const [loading, setLoading] = useState(false);
  const [modeBadge, setModeBadge] = useState('Ready');

  if (!isOpen) return null;

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    setLoading(true);
    setResponseText('');

    const apiResult = await aiAPI.suggestSubtasks({
      projectTitle,
      prompt: prompt.trim(),
    });

    if (apiResult.success && apiResult.data?.output) {
      setResponseText(apiResult.data.output);
      setModeBadge('Live API');
    } else {
      setResponseText(buildSmartFallback(prompt));
      setModeBadge('Smart Assistant (Offline Fallback)');
    }

    setLoading(false);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '16px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '580px',
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          padding: '20px',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '18px' }}>
              WorkPulse AI Assistant — {projectTitle}
            </h3>
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              Status: {modeBadge}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              border: 'none',
              background: '#f1f5f9',
              borderRadius: '6px',
              padding: '6px 10px',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            Close
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          {PROMPT_TEMPLATES.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setPrompt(item.prompt)}
              style={{
                fontSize: '12px',
                padding: '6px 10px',
                borderRadius: '999px',
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
                cursor: 'pointer',
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleGenerate}>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask AI to break down tasks, summarize progress, or spot risks..."
            style={{
              width: '100%',
              padding: '10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontFamily: 'inherit',
              marginBottom: '12px',
              boxSizing: 'border-box',
            }}
          />

          <button
            type="submit"
            disabled={loading}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#2563eb',
              color: '#ffffff',
              fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? 'Generating...' : 'Generate Suggestions'}
          </button>
        </form>

        {responseText && (
          <div
            style={{
              marginTop: '16px',
              padding: '12px',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              whiteSpace: 'pre-line',
              fontSize: '14px',
              lineHeight: 1.5,
            }}
          >
            {responseText}
          </div>
        )}
      </div>
    </div>
  );
}