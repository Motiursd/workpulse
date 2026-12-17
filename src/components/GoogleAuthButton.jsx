import React, { useEffect, useRef, useState } from "react";

const GOOGLE_CLIENT_ID = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
const GSI_SCRIPT_SRC = "https://accounts.google.com/gsi/client";

let scriptPromise = null;

function loadGoogleIdentityScript() {
  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google.accounts.id);
  }

  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise((resolve, reject) => {
    const settleSuccess = () => {
      if (window.google?.accounts?.id) {
        resolve(window.google.accounts.id);
      } else {
        scriptPromise = null;
        reject(new Error("Google Identity script failed to initialize."));
      }
    };

    const settleError = () => {
      scriptPromise = null;
      reject(new Error("Could not load Google Sign-In script."));
    };

    const existing = document.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    if (existing) {
      if (existing.dataset.loaded === "true") {
        settleSuccess();
        return;
      }
      existing.addEventListener("load", settleSuccess, { once: true });
      existing.addEventListener("error", settleError, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener(
      "load",
      () => {
        script.dataset.loaded = "true";
        settleSuccess();
      },
      { once: true }
    );
    script.addEventListener("error", settleError, { once: true });
    document.head.appendChild(script);
  });

  return scriptPromise;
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
    if (!GOOGLE_CLIENT_ID) {
      setReady(false);
      return undefined;
    }

    let cancelled = false;
    let resizeObserver = null;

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

        const renderButton = () => {
          if (!buttonContainerRef.current || cancelled) return;
          const containerWidth = buttonContainerRef.current.clientWidth || 360;
          const buttonWidth = Math.max(200, Math.min(containerWidth, 380));

          buttonContainerRef.current.innerHTML = "";
          googleId.renderButton(buttonContainerRef.current, {
            theme: "outline",
            size: "large",
            text,
            shape: "rectangular",
            width: buttonWidth,
          });
        };

        renderButton();
        setReady(true);

        if (typeof ResizeObserver !== "undefined") {
          let lastWidth = buttonContainerRef.current.clientWidth;
          resizeObserver = new ResizeObserver(() => {
            const currentWidth = buttonContainerRef.current?.clientWidth || 0;
            if (currentWidth > 0 && Math.abs(currentWidth - lastWidth) > 12) {
              lastWidth = currentWidth;
              renderButton();
            }
          });
          resizeObserver.observe(buttonContainerRef.current);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setReady(false);
          errorRef.current?.(err?.message || "Google Sign-In unavailable.");
        }
      });

    return () => {
      cancelled = true;
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
    };
  }, [text]);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <button
        type="button"
        disabled
        title="Set VITE_GOOGLE_CLIENT_ID in Environment / .env to enable Google Sign-In"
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
          display: ready ? "flex" : "none",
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
