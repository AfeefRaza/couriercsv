import { useState, useRef, useCallback } from "react";

// const TARGET_STATUSES = [
//   "Parcel in Transit to Destination",
//   "Parcel Received at Destination",
//   "Out for Delivery",
// ];

function parseCSV(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return { headers: [], rows: [] };

  const parseLine = (line) => {
    const result = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseLine(lines[0]);
  const rows = lines.slice(1).map((l) => parseLine(l));
  return { headers, rows };
}

function getBusinessDaysAgo(days) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let count = 0;
  const d = new Date(today);
  while (count < days) {
    d.setDate(d.getDate() - 1);
    if (d.getDay() !== 0) {
      count++;
    }
  }
  return d;
}

function filterOrders(headers, rows) {
  const trackIdx = headers.findIndex((h) =>
    h.toLowerCase().includes("tracking")
  );
  const statusIdx = headers.findIndex((h) =>
    h.toLowerCase().includes("status")
  );
  const updateIdx = headers.findIndex((h) =>
    h.toLowerCase().includes("update date")
  );

  if (trackIdx === -1 || statusIdx === -1 || updateIdx === -1) {
    return { error: "Could not find required columns (Tracking No, Status, Update Date).", results: [] };
  }

  const twoDaysCutoff = getBusinessDaysAgo(2);
  const oneDayCutoff = getBusinessDaysAgo(1);

  const results = [];
  for (const row of rows) {
    const status = (row[statusIdx] || "").trim();
    const trackingNo = (row[trackIdx] || "").trim();
    const rawDate = (row[updateIdx] || "").trim();
    if (!trackingNo || !rawDate) continue;

    const updateDate = new Date(rawDate);
    if (isNaN(updateDate.getTime())) continue;
    updateDate.setHours(0, 0, 0, 0);

    if (
      (status === "Parcel in Transit to Destination" ||
        status === "Parcel Received at Destination") &&
      updateDate <= twoDaysCutoff
    ) {
      results.push({ trackingNo, updateDate: rawDate.split(" ")[0], status });
    } else if (status === "Out for Delivery" && updateDate <= oneDayCutoff) {
      results.push({ trackingNo, updateDate: rawDate.split(" ")[0], status });
    }
  }
  return { error: null, results };
}

const STATUS_COLORS = {
  "Parcel in Transit to Destination": { bg: "#FFF3E0", text: "#E65100", border: "#FFB74D" },
  "Parcel Received at Destination": { bg: "#E8F5E9", text: "#1B5E20", border: "#66BB6A" },
  "Out for Delivery": { bg: "#E3F2FD", text: "#0D47A1", border: "#42A5F5" },
};

export default function CourierDataAnalyzer() {
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [fileName, setFileName] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [totalRows, setTotalRows] = useState(0);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef(null);
  const tableRef = useRef(null);

  const processFile = useCallback((file) => {
    if (!file) return;
    setFileName(file.name);
    setError(null);
    setResults(null);
    setCopied(false);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const { headers, rows } = parseCSV(e.target.result);
        setTotalRows(rows.length);
        const { error: err, results: res } = filterOrders(headers, rows);
        if (err) {
          setError(err);
        } else {
          setResults(res);
        }
      } catch {
        setError("Failed to parse the CSV file.");
      }
    };
    reader.readAsText(file);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && file.name.endsWith(".csv")) processFile(file);
    else setError("Please upload a .csv file.");
  }, [processFile]);

  const copyTable = () => {
    if (!results || results.length === 0) return;
    const header = "Tracking No\tUpdate Date\tStatus";
    const body = results.map((r) => `${r.trackingNo}\t${r.updateDate}\t${r.status}`).join("\n");
    navigator.clipboard.writeText(header + "\n" + body).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(145deg, #0a0e1a 0%, #111827 50%, #0f172a 100%)",
      fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
      color: "#e2e8f0",
      padding: "32px 16px",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet" />

      <div style={{ maxWidth: 960, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 12,
            background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.25)",
            borderRadius: 100, padding: "8px 20px", marginBottom: 16,
            fontFamily: "'Space Mono', monospace", fontSize: 12, letterSpacing: 2,
            textTransform: "uppercase", color: "#818cf8",
          }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#818cf8", boxShadow: "0 0 12px #818cf8" }} />
            Courier Data Analyzer
          </div>
          <h1 style={{
            fontFamily: "'DM Sans', sans-serif", fontSize: 36, fontWeight: 700,
            margin: 0, background: "linear-gradient(135deg, #e2e8f0, #94a3b8)",
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
          }}>
            Delayed Shipment Tracker
          </h1>
          <p style={{ color: "#64748b", fontSize: 14, marginTop: 8, maxWidth: 520, margin: "8px auto 0" }}>
            Upload your CSV to identify orders with delayed statuses based on business-day rules.
          </p>
        </div>

        {/* Upload Area */}
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileRef.current?.click()}
          style={{
            border: `2px dashed ${isDragging ? "#818cf8" : "rgba(100,116,139,0.35)"}`,
            borderRadius: 16, padding: "48px 24px", textAlign: "center",
            cursor: "pointer", transition: "all 0.25s ease",
            background: isDragging ? "rgba(99,102,241,0.06)" : "rgba(30,41,59,0.5)",
            marginBottom: 32,
          }}
        >
          <input ref={fileRef} type="file" accept=".csv" style={{ display: "none" }}
            onChange={(e) => processFile(e.target.files[0])} />
          <div style={{ fontSize: 40, marginBottom: 12 }}>📦</div>
          <p style={{ fontWeight: 600, fontSize: 16, margin: 0, color: "#cbd5e1" }}>
            {fileName ? fileName : "Drop your CSV file here or click to browse"}
          </p>
          <p style={{ fontSize: 13, color: "#64748b", marginTop: 6 }}>
            Requires columns: Tracking No, Update Date, Status
          </p>
        </div>

        {/* Rules Summary */}
        <div style={{
          display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 12, marginBottom: 32,
        }}>
          {[
            { label: "In Transit / Received", rule: "≥ 2 business days old", color: "#f59e0b" },
            { label: "Out for Delivery", rule: "≥ 1 business day old", color: "#3b82f6" },
          ].map((r) => (
            <div key={r.label} style={{
              background: "rgba(30,41,59,0.6)", borderRadius: 12, padding: "16px 20px",
              borderLeft: `3px solid ${r.color}`,
            }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: "#cbd5e1" }}>{r.label}</div>
              <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>Flagged if update date is {r.rule} (excl. Sundays)</div>
            </div>
          ))}
        </div>

        {/* Error */}
        {error && (
          <div style={{
            background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)",
            borderRadius: 12, padding: "16px 20px", color: "#fca5a5", marginBottom: 24, fontSize: 14,
          }}>
            ⚠️ {error}
          </div>
        )}

        {/* Results */}
        {results && (
          <div>
            <div style={{
              display: "flex", justifyContent: "space-between", alignItems: "center",
              marginBottom: 16, flexWrap: "wrap", gap: 12,
            }}>
              <div>
                <span style={{
                  fontFamily: "'Space Mono', monospace", fontSize: 28, fontWeight: 700,
                  color: results.length > 0 ? "#f87171" : "#4ade80",
                }}>
                  {results.length}
                </span>
                <span style={{ color: "#94a3b8", fontSize: 14, marginLeft: 8 }}>
                  delayed order{results.length !== 1 ? "s" : ""} found out of {totalRows} total
                </span>
              </div>
              {results.length > 0 && (
                <button onClick={copyTable} style={{
                  background: copied ? "rgba(74,222,128,0.15)" : "rgba(99,102,241,0.15)",
                  border: `1px solid ${copied ? "rgba(74,222,128,0.4)" : "rgba(99,102,241,0.4)"}`,
                  color: copied ? "#4ade80" : "#a5b4fc", borderRadius: 10, padding: "10px 20px",
                  cursor: "pointer", fontWeight: 600, fontSize: 13, transition: "all 0.2s",
                  fontFamily: "'DM Sans', sans-serif",
                }}>
                  {copied ? "✓ Copied!" : "Copy All to Clipboard"}
                </button>
              )}
            </div>

            {results.length > 0 && (
              <div ref={tableRef} style={{
                background: "rgba(15,23,42,0.7)", borderRadius: 16,
                border: "1px solid rgba(100,116,139,0.2)", overflow: "hidden",
              }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid rgba(100,116,139,0.25)" }}>
                      {["#", "Tracking No", "Update Date", "Status"].map((h) => (
                        <th key={h} style={{
                          padding: "14px 16px", textAlign: "left", fontWeight: 600,
                          color: "#94a3b8", fontSize: 12, textTransform: "uppercase",
                          letterSpacing: 1, fontFamily: "'Space Mono', monospace",
                        }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((r, i) => {
                      const sc = STATUS_COLORS[r.status] || { bg: "#f5f5f5", text: "#333", border: "#ccc" };
                      return (
                        <tr key={i} style={{
                          borderBottom: i < results.length - 1 ? "1px solid rgba(100,116,139,0.12)" : "none",
                          transition: "background 0.15s",
                        }}
                          onMouseEnter={(e) => e.currentTarget.style.background = "rgba(99,102,241,0.04)"}
                          onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                        >
                          <td style={{ padding: "12px 16px", color: "#475569", fontFamily: "'Space Mono', monospace", fontSize: 12 }}>
                            {i + 1}
                          </td>
                          <td style={{ padding: "12px 16px", fontWeight: 600, color: "#e2e8f0", fontFamily: "'Space Mono', monospace", fontSize: 13 }}>
                            {r.trackingNo}
                          </td>
                          <td style={{ padding: "12px 16px", color: "#cbd5e1" }}>
                            {r.updateDate}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <span style={{
                              display: "inline-block", padding: "4px 12px", borderRadius: 8,
                              fontSize: 12, fontWeight: 600,
                              background: sc.bg, color: sc.text, border: `1px solid ${sc.border}`,
                            }}>
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {results.length === 0 && (
              <div style={{
                textAlign: "center", padding: "48px 24px",
                background: "rgba(30,41,59,0.5)", borderRadius: 16,
              }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
                <p style={{ color: "#4ade80", fontWeight: 600, fontSize: 16 }}>All clear!</p>
                <p style={{ color: "#64748b", fontSize: 13 }}>No delayed orders found in the uploaded data.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
