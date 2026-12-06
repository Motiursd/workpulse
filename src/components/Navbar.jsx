 import React from 'react';
 import { useState } from 'react';
import AIAssistantModal from './AIAssistantModal';
import "../styles/navbar.css";

function Navbar() {
  const [aiOpen, setAiOpen] = useState(false);

  return (
    <>
      <header className="navbar">
        <h2>WorkPulse</h2>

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
      </header>

      <AIAssistantModal
        isOpen={aiOpen}
        onClose={() => setAiOpen(false)}
        projectTitle="WorkPulse"
      />
    </>
  );
}

export default Navbar;