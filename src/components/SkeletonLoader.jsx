import React from "react";

export default function SkeletonLoader({ rows = 3, height = "18px", className = "" }) {
  return (
    <div
      className={className}
      style={{ display: "flex", flexDirection: "column", gap: "10px", width: "100%" }}
    >
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          style={{
            height,
            width: index === rows - 1 && rows > 1 ? "75%" : "100%",
            borderRadius: "8px",
            backgroundColor: "#e2e8f0",
            animation: "pulse 1.5s ease-in-out infinite",
          }}
        />
      ))}
    </div>
  );
}