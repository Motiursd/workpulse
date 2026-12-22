import React from "react";
import { exportDataToJson, exportRowsToCsv } from "../services/exportUtils";

export default function ExportButtons({
  rows = [],
  columns = null,
  baseFilename = "workpulse-export",
  disabled = false,
}) {
  const isEmpty = !Array.isArray(rows) || rows.length === 0;

  return (
    <div style={{ display: "inline-flex", gap: 8, flexWrap: "wrap" }}>
      <button
        type="button"
        className="btn-secondary"
        disabled={disabled || isEmpty}
        onClick={() => exportRowsToCsv(rows, `${baseFilename}.csv`, columns)}
      >
        Export CSV
      </button>
      <button
        type="button"
        className="btn-secondary"
        disabled={disabled || isEmpty}
        onClick={() => exportDataToJson(rows, `${baseFilename}.json`)}
      >
        Export JSON
      </button>
    </div>
  );
}
