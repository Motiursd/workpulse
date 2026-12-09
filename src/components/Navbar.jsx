
import React, { useState } from 'react';
import AIAssistantModal from './AIAssistantModal';
import AuthModal from './AuthModal';
import { useAuth } from '../context/AuthContext';
import '../styles/navbar.css';

function Navbar() {
  const [aiOpen, setAiOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const { user, logout } = useAuth();

  return (
    <>
      <header className="navbar">
        <h2>WorkPulse</h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            style={{
              padding: '6px 12px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#2563eb',
              color: '#ffffff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            AI Assistant
          </button>

          {user ? (
            <>
              <span style={{ fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>
                {user.name} ({user.role})
              </span>
              <button
                type="button"
                onClick={logout}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Logout
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #2563eb',
                backgroundColor: '#ffffff',
                color: '#2563eb',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Sign In
            </button>
          )}
        </div>
      </header>

      <AIAssistantModal
        isOpen={aiOpen}
        onClose={() => setAiOpen(false)}
        projectTitle="WorkPulse"
      />
      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
      />
    </>
  );
}

export default Navbar;