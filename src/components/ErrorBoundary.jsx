import React from "react";
import { reportError } from "../services/errorTracker";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "Something went wrong while rendering.",
    };
  }

  componentDidCatch(error, info) {
    reportError(error, {
      source: "react.ErrorBoundary",
      componentStack: info?.componentStack || "",
    });
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: "" });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "60vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <div
            style={{
              maxWidth: 480,
              width: "100%",
              backgroundColor: "#ffffff",
              border: "1px solid #fecaca",
              borderRadius: 12,
              padding: 24,
              boxShadow: "0 10px 30px rgba(15, 23, 42, 0.08)",
            }}
          >
            <h2 style={{ margin: "0 0 8px", color: "#991b1b", fontSize: 18 }}>
              Something went wrong
            </h2>
            <p style={{ margin: "0 0 16px", color: "#475569", fontSize: 14 }}>
              {this.state.errorMessage}
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                className="btn-primary"
                onClick={this.handleReload}
              >
                Reload Page
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => this.setState({ hasError: false, errorMessage: "" })}
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
