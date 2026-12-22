function escapeCsvCell(value) {
  if (value === null || value === undefined) return "";
  let str = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportRowsToCsv(rows, filename = "workpulse-report.csv", columns = null) {
  const list = Array.isArray(rows) ? rows : [];
  const cols =
    Array.isArray(columns) && columns.length > 0
      ? columns
      : list.length > 0
      ? Object.keys(list[0]).map((key) => ({ key, label: key }))
      : [];

  const headerLine = cols.map((c) => escapeCsvCell(c.label ?? c.key)).join(",");
  const dataLines = list.map((row) =>
    cols.map((c) => escapeCsvCell(row?.[c.key])).join(",")
  );

  const csvContent = "\uFEFF" + [headerLine, ...dataLines].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, filename.endsWith(".csv") ? filename : `${filename}.csv`);
}

export function exportDataToJson(data, filename = "workpulse-report.json") {
  const payload = JSON.stringify(data ?? [], null, 2);
  const blob = new Blob([payload], { type: "application/json;charset=utf-8;" });
  triggerDownload(blob, filename.endsWith(".json") ? filename : `${filename}.json`);
}
