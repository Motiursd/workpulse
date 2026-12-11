import React, { useEffect, useRef, useState } from "react";

const GOOGLE_CLIENT_ID = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
const GSI_SCRIPT_SRC = "https://accounts.google.com/gsi/client";

function loadGoogleIdentityScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve(window.google.accounts.id);
      return;
    }

    const existing = document.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => {
        if (window.google?.accounts?.id) resolve(window.google.accounts.id);
        else reject(new Error("Google Identity script failed to initialize."));
      });
      existing.addEventListener("error", () =>
        reject(new Error("Could not load Google Sign-In script."))
      );
      return;
    }

    const script = document.createElement("script");
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.id) resolve(window.google.accounts.id);
      else reject(new Error("Google Identity script failed to initialize."));
    };
    script.onerror = () =>
      reject(new Error("Could not load Google Sign-In script."));
    document.head.appendChild(script);
  });
}

export default function GoogleAuthButton({
  text = "continue_with",
  disabled = false,
  onCredential,
  onError,
}) {
  const buttonContainerRef = useRef(null);
  const callbackRef = useRef(onCredential);
  const errorRef = useRef(onError);
  const [ready, setReady] = useState(false);

  callbackRef.current = onCredential;
  errorRef.current = onError;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || disabled) return;

    let cancelled = false;

    loadGoogleIdentityScript()
      .then((googleId) => {
        if (cancelled || !buttonContainerRef.current) return;

        googleId.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => {
            if (cancelled) return;
            if (response?.credential) {
              callbackRef.current?.(response.credential);
            } else {
              errorRef.current?.("Google sign-in was cancelled or incomplete.");
            }
          },
        });

        buttonContainerRef.current.innerHTML = "";
        googleId.renderButton(buttonContainerRef.current, {
          theme: "outline",
          size: "large",
          text,
          shape: "rectangular",
          width: Math.min(buttonContainerRef.current.offsetWidth || 360, 380),
        });
        setReady(true);
      })
      .catch((err) => {
        if (!cancelled) {
          errorRef.current?.(err?.message || "Google Sign-In unavailable.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [disabled, text]);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <button
        type="button"
        disabled
        title="Set VITE_GOOGLE_CLIENT_ID in .env to enable Google Sign-In"
        style={{
          width: "100%",
          padding: "10px 14px",
          borderRadius: "8px",
          border: "1px solid #cbd5e1",
          backgroundColor: "#f8fafc",
          color: "#64748b",
          fontSize: "13px",
          fontWeight: 600,
          cursor: "not-allowed",
        }}
      >
        Continue with Google (Configure VITE_GOOGLE_CLIENT_ID)
      </button>
    );
  }

  return (
    <div style={{ width: "100%", minHeight: "42px" }}>
      <div
        ref={buttonContainerRef}
        style={{
          width: "100%",
          display: "flex",
          justifyContent: "center",
          opacity: disabled ? 0.6 : 1,
          pointerEvents: disabled ? "none" : "auto",
        }}
      />
      {!ready && (
        <div
          style={{
            width: "100%",
            padding: "10px 14px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            backgroundColor: "#ffffff",
            color: "#475569",
            fontSize: "13px",
            fontWeight: 600,
            textAlign: "center",
          }}
        >
          Loading Google Sign-In...
        </div>
      )}
    </div>
  );
}