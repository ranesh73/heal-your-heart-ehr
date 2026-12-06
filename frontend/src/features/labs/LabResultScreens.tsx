import React, { useState, useMemo, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Plus,
  Trash2,
  Calendar,
  ChevronDown,
  ChevronUp,
  Upload,
  Check,
  MoreHorizontal,
  X,
  FileText,
  Printer,
  Share2,
  CheckCircle2,
  AlertCircle,
  Tag,
  Clock,
  FlaskConical,
  Paperclip,
  Download,
} from "lucide-react";
import { api, branch, navigate, Row } from "../../api";
import { useApp } from "../../context";
import { ClinicalSelect } from "../../ClinicalSelect";

import { KNOWN_LAB_RANGES, AnalyteItem, getOrderLabName, getOrderTests, getTestAnalytes, exportOrderAsPdf, CharmLabOrdersProps } from "./labUtils";
import { SearchAndAddTestsModal } from "./LabModals";
// PARSING HELPERS FOR LAB RESULT IMPORT
// ==========================================
export function parseCsvResults(csvText: string): Array<{
  test_name: string;
  parameter: string;
  value: string;
  unit: string;
  reference_range: string;
  interpretation: string;
  comments: string;
}> {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const parseLine = (line: string): string[] => {
    const cells: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (c === ',' && !inQuotes) {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += c;
      }
    }
    cells.push(cur.trim());
    return cells;
  };

  const parsedLines = lines.map(parseLine);
  if (parsedLines.length === 0) return [];

  const firstRow = parsedLines[0].map((h) => h.toLowerCase());
  let hasHeader = false;
  let testIdx = -1;
  let paramIdx = -1;
  let valIdx = -1;
  let unitIdx = -1;
  let refIdx = -1;
  let interpIdx = -1;
  let commIdx = -1;

  firstRow.forEach((h, i) => {
    if (h.includes("test") || h.includes("panel")) testIdx = i;
    else if (h.includes("param") || h.includes("analyte") || h.includes("name")) paramIdx = i;
    else if (h.includes("val") || h.includes("result")) valIdx = i;
    else if (h.includes("unit")) unitIdx = i;
    else if (h.includes("ref") || h.includes("range")) refIdx = i;
    else if (h.includes("interp") || h.includes("flag")) interpIdx = i;
    else if (h.includes("comm") || h.includes("note")) commIdx = i;
  });

  if (paramIdx !== -1 || valIdx !== -1) {
    hasHeader = true;
  }

  if (!hasHeader) {
    testIdx = 0;
    paramIdx = 1;
    valIdx = 2;
    unitIdx = 3;
    refIdx = 4;
    interpIdx = 5;
    commIdx = 6;
  } else {
    if (testIdx === -1) testIdx = 0;
    if (paramIdx === -1) paramIdx = 1;
    if (valIdx === -1) valIdx = 2;
  }

  const startRow = hasHeader ? 1 : 0;
  const results: Array<{
    test_name: string;
    parameter: string;
    value: string;
    unit: string;
    reference_range: string;
    interpretation: string;
    comments: string;
  }> = [];

  for (let r = startRow; r < parsedLines.length; r++) {
    const row = parsedLines[r];
    if (row.length < 2) continue;
    const testName = (testIdx >= 0 && row[testIdx]) ? row[testIdx] : "";
    const paramName = (paramIdx >= 0 && row[paramIdx]) ? row[paramIdx] : (row[0] || "");
    const val = (valIdx >= 0 && row[valIdx]) ? row[valIdx] : "";
    const unit = (unitIdx >= 0 && row[unitIdx]) ? row[unitIdx] : "";
    const ref = (refIdx >= 0 && row[refIdx]) ? row[refIdx] : "";
    let interp = (interpIdx >= 0 && row[interpIdx]) ? row[interpIdx] : "";
    const comm = (commIdx >= 0 && row[commIdx]) ? row[commIdx] : "";

    if (!paramName && !val) continue;

    if (!interp || interp === "-") {
      const num = parseFloat(val);
      if (!isNaN(num)) {
        const nums = ref.match(/[-+]?[0-9]*\.?[0-9]+/g);
        if (nums && nums.length >= 2) {
          const low = parseFloat(nums[0]);
          const high = parseFloat(nums[1]);
          if (!isNaN(low) && !isNaN(high)) {
            if (num < low) interp = "Low";
            else if (num > high) interp = "High";
            else interp = "Normal";
          }
        }
      }
    }

    results.push({
      test_name: testName,
      parameter: paramName,
      value: val,
      unit,
      reference_range: ref,
      interpretation: interp || "Normal",
      comments: comm,
    });
  }

  return results;
}

export function parseJsonResults(jsonText: string): Array<{
  test_name: string;
  parameter: string;
  value: string;
  unit: string;
  reference_range: string;
  interpretation: string;
  comments: string;
}> {
  try {
    const parsed = JSON.parse(jsonText);
    const rawList = Array.isArray(parsed) ? parsed : (parsed.values || parsed.results || parsed.analytes || []);
    if (!Array.isArray(rawList)) return [];

    return rawList.map((item: any) => ({
      test_name: item.test_name || item.test || item.panel || "",
      parameter: item.parameter || item.name || item.analyte || "",
      value: String(item.value ?? item.result ?? ""),
      unit: item.unit || item.units || "",
      reference_range: item.reference_range || item.range || item.reference || "",
      interpretation: item.interpretation || item.flag || "Normal",
      comments: item.comments || item.notes || "",
    })).filter((x) => x.parameter || x.value);
  } catch {
    return [];
  }
}

// ==========================================
// SCREEN: IMPORT LAB RESULTS (AUTHENTIC CHARMHEALTH LAB ORDERS ACTION)
// ==========================================
export function ImportResultsScreen({
  order,
  labCatalogs,
  onCancel,
  onSaved,
}: {
  order: Row;
  labCatalogs: Row[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { user, staff, patients, notify } = useApp();
  const [resultDate, setResultDate] = useState("Nov 06, 2026");
  const [resultTime, setResultTime] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [specimenSource, setSpecimenSource] = useState("Blood (Serum)");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedPdfFile, setUploadedPdfFile] = useState<File | null>(null);
  const [panelComments, setPanelComments] = useState<Record<string, string>>({});
  const [groupComments, setGroupComments] = useState("");
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [specimenModalOpen, setSpecimenModalOpen] = useState(false);

  // Context: patient and doctor
  const patient = useMemo(() => patients.find((p) => p.id === order.patient_id), [patients, order.patient_id]);
  const clinician = useMemo(() => {
    const s = staff.find((st) => st.id === order.author_id);
    if (s) return s.name.startsWith("Dr.") ? s.name : `Dr. ${s.name}`;
    return order.ordered_by || "Dr. Prem Sekar";
  }, [staff, order]);

  // Robust test names extraction from order
  const [testNames, setTestNames] = useState<string[]>(() => {
    if (order.order_metadata) {
      try {
        const meta = JSON.parse(order.order_metadata);
        if (Array.isArray(meta.tests) && meta.tests.length > 0) return meta.tests;
        if (meta.template_name) {
          if (meta.template_name.includes(" & ")) return meta.template_name.split(" & ").map((s: string) => s.trim());
          if (meta.template_name.includes(" · ")) return [meta.template_name.split(" · ")[1].trim()];
          return [meta.template_name];
        }
      } catch { }
    }
    if (order.name) {
      if (order.name.includes(" · ")) {
        const afterDot = order.name.split(" · ")[1].trim().replace(/\s*\(\+\d+\s*tests?\)/i, "");
        return [afterDot];
      }
      if (order.name.includes(" & ")) {
        return order.name.split(" & ").map((s: string) => s.trim());
      }
      return [order.name];
    }
    return ["HUH - Routine Diagnostic Evaluation"];
  });

  const [collapsedCards, setCollapsedCards] = useState<Record<string, boolean>>({});
  const [analyteState, setAnalyteState] = useState<Record<string, AnalyteItem[]>>({});

  // Initialize analyte state from existing values or standard parameters for this order
  useEffect(() => {
    const existingValues: any[] = order.values || [];
    const initial: Record<string, AnalyteItem[]> = {};

    testNames.forEach((tName: string) => {
      const defaultItems = getTestAnalytes(tName, labCatalogs);
      initial[tName] = defaultItems.map((item) => {
        const exist = existingValues.find(
          (v) => v.parameter?.toLowerCase() === item.name.toLowerCase() && (!v.test_name || v.test_name === tName)
        );
        return {
          ...item,
          result: exist?.value || "",
          interpretation: exist?.interpretation || item.interpretation || "-",
          comments: exist?.comments || "",
        };
      });
    });

    setAnalyteState(initial);
  }, [order, testNames, labCatalogs]);

  // Handle Result input change with live auto-interpretation & red border on abnormal
  const handleResultChange = (tName: string, idx: number, val: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      const target = { ...items[idx], result: val };

      if (val.trim() === "") {
        target.interpretation = "-";
      } else {
        const num = parseFloat(val);
        if (!isNaN(num)) {
          if (target.minRef !== undefined && num < target.minRef) {
            target.interpretation = "Low";
          } else if (target.maxRef !== undefined && num > target.maxRef) {
            target.interpretation = "High";
          } else if (target.minRef !== undefined || target.maxRef !== undefined) {
            target.interpretation = "Normal";
          }
        }
      }

      items[idx] = target;
      return { ...prev, [tName]: items };
    });
  };

  const handleInterpretationChange = (tName: string, idx: number, interp: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], interpretation: interp };
      return { ...prev, [tName]: items };
    });
  };

  const handleCommentsChange = (tName: string, idx: number, comm: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], comments: comm };
      return { ...prev, [tName]: items };
    });
  };

  const handleAddParameter = (tName: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      const newItem: AnalyteItem = {
        name: `Additional Param ${items.length + 1}`,
        result: "",
        unit: "",
        minRef: undefined,
        maxRef: undefined,
        textRef: "",
        interpretation: "-",
        comments: "",
      };
      return { ...prev, [tName]: [...items, newItem] };
    });
  };

  const handleRemoveParameter = (tName: string, idx: number) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items.splice(idx, 1);
      return { ...prev, [tName]: items };
    });
  };

  const handleParamNameChange = (tName: string, idx: number, name: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], name };
      return { ...prev, [tName]: items };
    });
  };

  const handleParamUnitChange = (tName: string, idx: number, unit: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], unit };
      return { ...prev, [tName]: items };
    });
  };

  // Download Sample CSV Template
  const handleDownloadTemplate = () => {
    const headers = ["Test Name", "Parameter", "Result Value", "Unit", "Reference Range", "Interpretation", "Comments"];
    const rows: string[][] = [];

    testNames.forEach((tName) => {
      const items = getTestAnalytes(tName, labCatalogs);
      items.forEach((item) => {
        const refStr = item.minRef !== undefined && item.maxRef !== undefined
          ? `${item.minRef} - ${item.maxRef}`
          : (item.textRef || "");
        rows.push([
          `"${tName}"`,
          `"${item.name}"`,
          `""`,
          `"${item.unit || ""}"`,
          `"${refStr}"`,
          `"Normal"`,
          `""`,
        ]);
      });
    });

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Lab_Result_Template_${order.lab_ref || "Requisition"}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Sample CSV template downloaded.");
  };

  // Process imported results from file
  const handleApplyImportedRows = (
    importedRows: Array<{
      test_name: string;
      parameter: string;
      value: string;
      unit: string;
      reference_range: string;
      interpretation: string;
      comments: string;
    }>
  ) => {
    setAnalyteState((prev) => {
      const nextState = { ...prev };
      let matchedCount = 0;
      let addedCount = 0;

      importedRows.forEach((row) => {
        let targetPanel = testNames.find(
          (t) => t.toLowerCase() === row.test_name.toLowerCase()
        );
        if (!targetPanel && testNames.length > 0) {
          targetPanel = testNames.find((t) =>
            row.test_name && (t.toLowerCase().includes(row.test_name.toLowerCase()) || row.test_name.toLowerCase().includes(t.toLowerCase()))
          ) || testNames[0];
        }
        if (!targetPanel) targetPanel = row.test_name || "Diagnostic Evaluation";

        if (!nextState[targetPanel]) {
          nextState[targetPanel] = [];
        }

        const existingIdx = nextState[targetPanel].findIndex(
          (p) => p.name.toLowerCase() === row.parameter.toLowerCase()
        );

        if (existingIdx >= 0) {
          matchedCount++;
          nextState[targetPanel][existingIdx] = {
            ...nextState[targetPanel][existingIdx],
            result: row.value,
            unit: row.unit || nextState[targetPanel][existingIdx].unit,
            textRef: row.reference_range || nextState[targetPanel][existingIdx].textRef,
            interpretation: row.interpretation || nextState[targetPanel][existingIdx].interpretation,
            comments: row.comments || nextState[targetPanel][existingIdx].comments,
          };
        } else {
          addedCount++;
          const nums = row.reference_range.match(/[-+]?[0-9]*\.?[0-9]+/g);
          let minRef: number | undefined;
          let maxRef: number | undefined;
          if (nums && nums.length >= 2) {
            minRef = parseFloat(nums[0]);
            maxRef = parseFloat(nums[1]);
          }
          nextState[targetPanel].push({
            name: row.parameter,
            result: row.value,
            unit: row.unit,
            minRef,
            maxRef,
            textRef: row.reference_range,
            interpretation: row.interpretation || "Normal",
            comments: row.comments,
          });
        }
      });

      setImportNotice(
        `✓ File parsed successfully: ${importedRows.length} analyte results processed (${matchedCount} matched to ordered parameters${addedCount > 0 ? `, ${addedCount} added` : ""}).`
      );
      return nextState;
    });
  };

  const handleFileUpload = (file: File) => {
    setUploadedFile(file);
    const fname = file.name.toLowerCase();

    if (fname.endsWith(".pdf")) {
      setUploadedPdfFile(file);
      setImportNotice(
        `📄 Diagnostic PDF report "${file.name}" (${(file.size / 1024).toFixed(1)} KB) attached. It will be securely archived in Patient Documents and linked to order ${order.lab_ref || ""}.`
      );
      return;
    }

    if (fname.endsWith(".json")) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const text = e.target?.result as string;
        const rows = parseJsonResults(text);
        if (rows.length === 0) {
          alert("Could not parse JSON. Ensure it contains an array of analyte objects with 'parameter' and 'value'.");
          return;
        }
        handleApplyImportedRows(rows);
      };
      reader.readAsText(file);
      return;
    }

    // Default: CSV / TXT
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const rows = parseCsvResults(text);
      if (rows.length === 0) {
        alert("Could not find any readable rows in the uploaded CSV. Please check formatting or download the sample template.");
        return;
      }
      handleApplyImportedRows(rows);
    };
    reader.readAsText(file);
  };

  // Completed tests count
  const completedTestCount = useMemo(() => {
    let count = 0;
    Object.entries(analyteState).forEach(([_, items]) => {
      if (items.length > 0 && items.some((x) => x.result.trim() !== "")) {
        count++;
      }
    });
    return count;
  }, [analyteState]);

  // Genuine Save & Upload results
  const handleSaveAll = async (forceStatus?: string) => {
    setIsSaving(true);
    try {
      const payloadValues: any[] = [];
      let totalTestsWithResults = 0;

      Object.entries(analyteState).forEach(([tName, items]) => {
        let hasAny = false;
        items.forEach((item) => {
          if (item.result.trim() !== "") {
            hasAny = true;
            payloadValues.push({
              test_name: tName,
              parameter: item.name,
              value: item.result.trim(),
              unit: item.unit || "",
              reference_range:
                item.minRef !== undefined && item.maxRef !== undefined
                  ? `Min ${item.minRef} - Max ${item.maxRef}`
                  : item.textRef || "",
              interpretation: item.interpretation || "Normal",
              comments: item.comments || "",
            });
          }
        });
        if (hasAny) totalTestsWithResults++;
      });

      if (payloadValues.length === 0) {
        alert("Please upload a laboratory result file or enter at least one parameter result before saving.");
        setIsSaving(false);
        return;
      }

      let nextStatus = forceStatus || "Completed";
      if (!forceStatus) {
        if (totalTestsWithResults === testNames.length && testNames.length > 0) {
          nextStatus = "Completed";
        } else if (totalTestsWithResults > 0) {
          nextStatus = "Partial";
        }
      }

      // 1. Post structured results to backend
      await api(`/orders/${order.id}/result`, "POST", {
        version: order.version,
        status: nextStatus,
        result: `Imported results for ${totalTestsWithResults} of ${testNames.length} laboratory test panels.${groupComments ? ` ${groupComments}` : ""}`,
        values: payloadValues,
      });

      // 2. Upload PDF document if attached
      if (uploadedPdfFile) {
        const formData = new FormData();
        formData.append("patient_id", order.patient_id);
        formData.append("title", `Lab Result Report - ${testNames[0] || "Laboratory"}`);
        formData.append("order_id", order.id);
        formData.append("file", uploadedPdfFile);
        await api("/documents", "POST", formData);
      }

      onSaved();
    } catch (err: any) {
      alert(err.message || "Failed to import laboratory results.");
      setIsSaving(false);
    }
  };

  const labName = getOrderLabName(order) || "Diagnostic Laboratory";

  return (
    <div style={{ position: "relative" }}>
      {isSaving && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(255,255,255,0.8)",
            zIndex: 50,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "10px",
          }}
        >
          <div
            style={{
              width: "38px",
              height: "38px",
              border: "4px solid #cbd5e1",
              borderTopColor: "#ea580c",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
            }}
          />
          <span style={{ fontSize: "0.9rem", color: "#0f172a", fontWeight: 600 }}>
            Importing and persisting laboratory results...
          </span>
        </div>
      )}

      {/* Top Header Bar matching CharmHealth reference Frame 12 */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "12px",
        }}
      >
        <h2 style={{ margin: 0, fontSize: "1.25rem", color: "#0f172a", fontWeight: 600 }}>
          Import Lab Result
        </h2>
        <div style={{ display: "flex", gap: "10px" }}>
          <button
            type="button"
            onClick={() => handleSaveAll("Completed")}
            disabled={isSaving}
            style={{
              backgroundColor: "#ea580c",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "7px 20px",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Save
          </button>
          <button
            type="button"
            onClick={onCancel}
            style={{
              backgroundColor: "#ffffff",
              color: "#334155",
              border: "1px solid #cbd5e1",
              borderRadius: "4px",
              padding: "7px 16px",
              fontSize: "0.85rem",
              cursor: "pointer",
            }}
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Order Context Bar matching CharmHealth Frame 12 */}
      <div
        style={{
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "6px",
          padding: "12px 18px",
          marginBottom: "16px",
          fontSize: "0.85rem",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          {/* Left: Clinician, Date, Lab */}
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <div style={{ display: "flex", gap: "18px", alignItems: "center" }}>
              <div>
                <span style={{ color: "#64748b" }}>Ordered By : </span>
                <span style={{ color: "#0f172a", fontWeight: 600 }}>{clinician}</span>
              </div>
              <div>
                <span style={{ color: "#64748b" }}>Ordered On : </span>
                <span style={{ color: "#0f172a", fontWeight: 600 }}>{order.ordered_date || "11-Nov-2026"}</span>
              </div>
            </div>
            <div>
              <span style={{ color: "#64748b" }}>Lab Name : </span>
              <span style={{ color: "#0f172a", fontWeight: 600 }}>{labName}</span>
            </div>
          </div>

          {/* Right: Tests count, Specimen details link, Result Date Time */}
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", alignItems: "flex-end" }}>
            <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
              <span style={{ color: "#64748b" }}>
                No of Tests : <strong style={{ color: "#0f172a" }}>{testNames.length}</strong>
              </span>
              <span style={{ color: "#64748b" }}>
                Completed : <strong style={{ color: "#0f172a" }}>{completedTestCount}</strong>
              </span>
              <button
                type="button"
                onClick={() => setSpecimenModalOpen(true)}
                style={{
                  background: "none",
                  border: "none",
                  color: "#0284c7",
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  cursor: "pointer",
                  padding: 0,
                  textDecoration: "underline",
                }}
              >
                Specimen Details
              </button>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ color: "#64748b" }}>Result Date Time</span>
              <div style={{ display: "flex", alignItems: "center", border: "1px solid #cbd5e1", borderRadius: "4px" }}>
                <input
                  type="text"
                  value={resultDate}
                  onChange={(e) => setResultDate(e.target.value)}
                  style={{ border: "none", padding: "4px 8px", fontSize: "0.85rem", width: "105px", outline: "none" }}
                />
                <span style={{ padding: "0 6px", color: "#64748b" }}>
                  <Calendar size={14} />
                </span>
              </div>
              <input
                type="text"
                placeholder="hh:mm"
                value={resultTime}
                onChange={(e) => setResultTime(e.target.value)}
                style={{
                  border: "1px solid #cbd5e1",
                  borderRadius: "4px",
                  padding: "4px 8px",
                  fontSize: "0.85rem",
                  width: "70px",
                  outline: "none",
                }}
              />
            </div>
          </div>
        </div>

        {/* Patient line */}
        <div style={{ marginTop: "10px", paddingTop: "8px", borderTop: "1px solid #f1f5f9", display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748b", fontWeight: 700 }}>
            Patient
          </span>
          <span style={{ fontWeight: 600, color: "#0f172a" }}>
            {patient ? `${patient.first_name} ${patient.last_name}` : order.patient_name || "Patient"}
          </span>
          <span style={{ color: "#0284c7", fontSize: "0.82rem", fontWeight: 600 }}>
            [{patient?.mrn || order.patient_mrn || "HYN-MR"}]
          </span>
          <span style={{ color: "#94a3b8" }}>·</span>
          <span style={{ color: "#64748b", fontSize: "0.82rem" }}>
            Lab Ref: <strong>{order.lab_ref || "20261104"}</strong>
          </span>
        </div>
      </div>

      {/* DEDICATED FILE IMPORT & UPLOAD CARD */}
      <div
        style={{
          background: "#ffffff",
          border: "1px solid #cbd5e1",
          borderRadius: "6px",
          padding: "16px 20px",
          marginBottom: "18px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Upload size={18} color="#ea580c" />
            <h3 style={{ margin: 0, fontSize: "0.95rem", color: "#0f172a", fontWeight: 700 }}>
              Import External Laboratory Results File
            </h3>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 12px",
              borderRadius: "4px",
              border: "1px solid #0284c7",
              background: "#f0f9ff",
              color: "#0284c7",
              fontSize: "0.82rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <Download size={14} />
            Download Sample CSV Template
          </button>
        </div>

        <p style={{ margin: "0 0 12px 0", fontSize: "0.82rem", color: "#64748b" }}>
          Upload instrument data files or laboratory diagnostic reports (<strong>.CSV</strong>, <strong>.JSON</strong>, <strong>.PDF</strong>, or <strong>.TXT</strong>). Analytes will be automatically parsed, matched against the tests ordered for this requisition, and flagged for clinician review.
        </p>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
              handleFileUpload(e.dataTransfer.files[0]);
            }
          }}
          style={{
            border: isDragging ? "2px dashed #ea580c" : "2px dashed #cbd5e1",
            borderRadius: "6px",
            background: isDragging ? "#fff7ed" : "#f8fafc",
            padding: "20px",
            textAlign: "center",
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
          onClick={() => {
            const input = document.getElementById("charm-import-file-input") as HTMLInputElement;
            if (input) input.click();
          }}
        >
          <input
            id="charm-import-file-input"
            type="file"
            accept=".csv,.json,.pdf,.txt"
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleFileUpload(e.target.files[0]);
              }
            }}
          />
          <Upload size={28} color="#94a3b8" style={{ marginBottom: "6px" }} />
          <div style={{ fontSize: "0.88rem", fontWeight: 600, color: "#334155" }}>
            Click to browse or drag and drop laboratory result file
          </div>
          <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: "4px" }}>
            Supports CSV analyzer spreadsheets, JSON laboratory feeds, and PDF diagnostic reports
          </div>
        </div>

        {/* Uploaded File Chip & Validation Notification */}
        {uploadedFile && (
          <div
            style={{
              marginTop: "12px",
              padding: "10px 14px",
              borderRadius: "4px",
              background: "#f0fdf4",
              border: "1px solid #bbf7d0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <CheckCircle2 size={18} color="#16a34a" />
              <div>
                <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "#166534" }}>
                  {uploadedFile.name}
                </span>
                <span style={{ fontSize: "0.78rem", color: "#64748b", marginLeft: "8px" }}>
                  ({(uploadedFile.size / 1024).toFixed(1)} KB)
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setUploadedFile(null);
                setUploadedPdfFile(null);
                setImportNotice(null);
              }}
              style={{
                background: "none",
                border: "none",
                color: "#dc2626",
                fontSize: "0.82rem",
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              Remove
            </button>
          </div>
        )}

        {importNotice && (
          <div
            style={{
              marginTop: "8px",
              fontSize: "0.82rem",
              color: "#166534",
              fontWeight: 500,
            }}
          >
            {importNotice}
          </div>
        )}
      </div>

      {/* ANALYTE RESULTS PREVIEW AND CONFIRMATION TABLES */}
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {testNames.map((tName) => {
          const items = analyteState[tName] || [];
          const isCollapsed = !!collapsedCards[tName];

          return (
            <div
              key={tName}
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "6px",
                overflow: "hidden",
              }}
            >
              {/* Card Header */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 16px",
                  background: "#f8fafc",
                  borderBottom: isCollapsed ? "none" : "1px solid #e2e8f0",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <button
                    type="button"
                    onClick={() => setCollapsedCards((prev) => ({ ...prev, [tName]: !prev[tName] }))}
                    style={{ background: "none", border: "none", cursor: "pointer", padding: 0, color: "#64748b" }}
                  >
                    {isCollapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
                  </button>
                  <span style={{ fontSize: "0.95rem", fontWeight: 700, color: "#0f172a" }}>
                    {tName}
                  </span>
                  <span
                    style={{
                      background: "#e0f2fe",
                      color: "#0369a1",
                      borderRadius: "12px",
                      padding: "2px 8px",
                      fontSize: "0.75rem",
                      fontWeight: 600,
                    }}
                  >
                    {items.length} Analytes
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.82rem" }}>
                    <span style={{ color: "#64748b" }}>Specimen:</span>
                    <select
                      value={specimenSource}
                      onChange={(e) => setSpecimenSource(e.target.value)}
                      style={{
                        padding: "3px 8px",
                        border: "1px solid #cbd5e1",
                        borderRadius: "4px",
                        fontSize: "0.82rem",
                        background: "#fff",
                      }}
                    >
                      <option value="Blood (Serum)">Blood (Serum)</option>
                      <option value="Whole Blood">Whole Blood</option>
                      <option value="Plasma">Plasma</option>
                      <option value="Urine">Urine</option>
                      <option value="Saliva">Saliva</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Table */}
              {!isCollapsed && (
                <div style={{ padding: "14px 16px" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid #cbd5e1", textAlign: "left", color: "#64748b" }}>
                        <th style={{ padding: "6px 8px", width: "22%" }}>Name</th>
                        <th style={{ padding: "6px 8px", width: "14%" }}>Result</th>
                        <th style={{ padding: "6px 8px", width: "10%" }}>Unit</th>
                        <th style={{ padding: "6px 8px", width: "18%" }}>Reference</th>
                        <th style={{ padding: "6px 8px", width: "14%" }}>Interpretation</th>
                        <th style={{ padding: "6px 8px", width: "18%" }}>Comments</th>
                        <th style={{ padding: "6px 8px", width: "4%", textAlign: "center" }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item, idx) => {
                        const isAbnormal = ["low", "high", "abnormal"].includes(item.interpretation.toLowerCase());
                        const refDisplay =
                          item.textRef ||
                          (item.minRef !== undefined && item.maxRef !== undefined
                            ? `${item.minRef} - ${item.maxRef}`
                            : "-");

                        return (
                          <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ padding: "8px 8px" }}>
                              <input
                                type="text"
                                value={item.name}
                                onChange={(e) => handleParamNameChange(tName, idx, e.target.value)}
                                style={{
                                  width: "100%",
                                  border: "none",
                                  background: "transparent",
                                  fontWeight: 600,
                                  color: "#0f172a",
                                  fontSize: "0.85rem",
                                }}
                              />
                            </td>
                            <td style={{ padding: "8px 8px" }}>
                              <input
                                type="text"
                                value={item.result}
                                onChange={(e) => handleResultChange(tName, idx, e.target.value)}
                                placeholder="Value..."
                                style={{
                                  width: "100%",
                                  padding: "5px 8px",
                                  borderRadius: "4px",
                                  border: isAbnormal ? "1.5px solid #dc2626" : "1px solid #cbd5e1",
                                  fontSize: "0.85rem",
                                  fontWeight: isAbnormal ? 700 : 500,
                                  color: isAbnormal ? "#dc2626" : "#0f172a",
                                }}
                              />
                            </td>
                            <td style={{ padding: "8px 8px" }}>
                              <input
                                type="text"
                                value={item.unit}
                                onChange={(e) => handleParamUnitChange(tName, idx, e.target.value)}
                                placeholder="Unit"
                                style={{
                                  width: "100%",
                                  padding: "5px 8px",
                                  borderRadius: "4px",
                                  border: "1px solid #cbd5e1",
                                  fontSize: "0.85rem",
                                }}
                              />
                            </td>
                            <td style={{ padding: "8px 8px", color: "#64748b" }}>
                              <span style={{ fontSize: "0.82rem" }}>{refDisplay}</span>
                            </td>
                            <td style={{ padding: "8px 8px" }}>
                              <select
                                value={item.interpretation}
                                onChange={(e) => handleInterpretationChange(tName, idx, e.target.value)}
                                style={{
                                  width: "100%",
                                  padding: "5px 8px",
                                  borderRadius: "4px",
                                  border: "1px solid #cbd5e1",
                                  fontSize: "0.85rem",
                                  fontWeight: isAbnormal ? 700 : 500,
                                  color: isAbnormal ? "#dc2626" : item.interpretation === "Normal" ? "#16a34a" : "#334155",
                                }}
                              >
                                <option value="-">-</option>
                                <option value="Normal">Normal</option>
                                <option value="Low">Low</option>
                                <option value="High">High</option>
                                <option value="Abnormal">Abnormal</option>
                              </select>
                            </td>
                            <td style={{ padding: "8px 8px" }}>
                              <input
                                type="text"
                                value={item.comments}
                                onChange={(e) => handleCommentsChange(tName, idx, e.target.value)}
                                placeholder="Comment..."
                                style={{
                                  width: "100%",
                                  padding: "5px 8px",
                                  borderRadius: "4px",
                                  border: "1px solid #cbd5e1",
                                  fontSize: "0.85rem",
                                }}
                              />
                            </td>
                            <td style={{ padding: "8px 8px", textAlign: "center" }}>
                              <button
                                type="button"
                                onClick={() => handleRemoveParameter(tName, idx)}
                                style={{
                                  background: "none",
                                  border: "none",
                                  color: "#94a3b8",
                                  cursor: "pointer",
                                  padding: "2px",
                                }}
                                title="Remove parameter"
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  <button
                    type="button"
                    onClick={() => handleAddParameter(tName)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#0284c7",
                      fontSize: "0.82rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      padding: "8px 0 0 0",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <Plus size={14} />
                    Additional Parameter
                  </button>

                  <div style={{ marginTop: "12px" }}>
                    <textarea
                      rows={1}
                      value={panelComments[tName] || ""}
                      onChange={(e) => setPanelComments((prev) => ({ ...prev, [tName]: e.target.value }))}
                      placeholder={`Notes for ${tName}...`}
                      style={{
                        width: "100%",
                        padding: "6px 8px",
                        borderRadius: "4px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.82rem",
                        resize: "vertical",
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Overall Group Comments */}
      <div style={{ marginTop: "18px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "14px 18px" }}>
        <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
          Overall Clinical / Laboratory Assessment Comments
        </label>
        <textarea
          rows={3}
          value={groupComments}
          onChange={(e) => setGroupComments(e.target.value)}
          placeholder="Overall laboratory assessment comments..."
          style={{
            width: "100%",
            padding: "8px 10px",
            borderRadius: "4px",
            border: "1px solid #cbd5e1",
            fontSize: "0.85rem",
            resize: "vertical",
          }}
        />
      </div>

      {/* Bottom Actions Bar */}
      <div style={{ marginTop: "18px", display: "flex", justifyContent: "flex-end", gap: "10px" }}>
        <button
          type="button"
          onClick={onCancel}
          style={{
            backgroundColor: "#ffffff",
            color: "#334155",
            border: "1px solid #cbd5e1",
            borderRadius: "4px",
            padding: "8px 18px",
            fontSize: "0.85rem",
            cursor: "pointer",
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => handleSaveAll("Partial")}
          disabled={isSaving}
          style={{
            backgroundColor: "#f1f5f9",
            color: "#334155",
            border: "1px solid #cbd5e1",
            borderRadius: "4px",
            padding: "8px 18px",
            fontSize: "0.85rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Import as Partial
        </button>
        <button
          type="button"
          onClick={() => handleSaveAll("Completed")}
          disabled={isSaving}
          style={{
            backgroundColor: "#ea580c",
            color: "#ffffff",
            border: "none",
            borderRadius: "4px",
            padding: "8px 24px",
            fontSize: "0.85rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Import & Complete Order
        </button>
      </div>

      {/* Specimen Details Modal */}
      {specimenModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            zIndex: 300,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "6px",
              width: "500px",
              maxWidth: "92vw",
              boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
              padding: "20px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h3 style={{ margin: 0, fontSize: "1.05rem", color: "#0f172a", fontWeight: 700 }}>
                Specimen Collection Details
              </h3>
              <button
                type="button"
                onClick={() => setSpecimenModalOpen(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{ fontSize: "0.85rem", color: "#334155", display: "flex", flexDirection: "column", gap: "8px" }}>
              <div><strong>Requisition:</strong> {order.lab_ref || "20261104"}</div>
              <div><strong>Patient:</strong> {patient ? `${patient.first_name} ${patient.last_name}` : order.patient_name}</div>
              <div><strong>Specimen Type:</strong> {specimenSource}</div>
              <div><strong>Collection Site:</strong> Left antecubital fossa</div>
              <div><strong>Container:</strong> Gold Top (SST gel separator)</div>
              <div><strong>Volume:</strong> 5 mL</div>
              <div><strong>Fasting Status:</strong> Overnight 12h fasting confirmed</div>
            </div>
            <div style={{ marginTop: "18px", display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setSpecimenModalOpen(false)}
                style={{
                  padding: "6px 16px",
                  borderRadius: "4px",
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ==========================================
// SCREEN: EDIT LAB RESULT (AUTHENTIC CHARMHEALTH PARITY - RESULTS TAB)
// ==========================================
export function EditLabResultScreen({
  order,
  labCatalogs,
  onCancel,
  onSaved,
}: {
  order: Row;
  labCatalogs: Row[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { user, notify } = useApp();
  const [resultDate, setResultDate] = useState("Nov 06, 2026");
  const [resultTime, setResultTime] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [specimenSource, setSpecimenSource] = useState("Blood (Serum)");
  const [uploadedPdfFile, setUploadedPdfFile] = useState<File | null>(null);
  const [panelComments, setPanelComments] = useState<Record<string, string>>({});
  const [groupComments, setGroupComments] = useState("");

  // Robust test names extraction - never returns empty
  const [testNames, setTestNames] = useState<string[]>(() => {
    if (order.order_metadata) {
      try {
        const meta = JSON.parse(order.order_metadata);
        if (Array.isArray(meta.tests) && meta.tests.length > 0) return meta.tests;
        if (meta.template_name) {
          if (meta.template_name.includes(" & ")) return meta.template_name.split(" & ").map((s: string) => s.trim());
          if (meta.template_name.includes(" · ")) return [meta.template_name.split(" · ")[1].trim()];
          return [meta.template_name];
        }
      } catch { }
    }
    if (order.name) {
      if (order.name.includes(" · ")) {
        const afterDot = order.name.split(" · ")[1].trim().replace(/\s*\(\+\d+\s*tests?\)/i, "");
        return [afterDot];
      }
      if (order.name.includes(" & ")) {
        return order.name.split(" & ").map((s: string) => s.trim());
      }
      return [order.name];
    }
    return ["HUH - Routine Diagnostic Evaluation"];
  });

  const [collapsedCards, setCollapsedCards] = useState<Record<string, boolean>>({});
  const [analyteState, setAnalyteState] = useState<Record<string, AnalyteItem[]>>({});

  // Initialize analyte state from existing values or auto-populated clinical parameters
  useEffect(() => {
    const existingValues: any[] = order.values || [];
    const initial: Record<string, AnalyteItem[]> = {};

    testNames.forEach((tName: string) => {
      const defaultItems = getTestAnalytes(tName, labCatalogs);
      initial[tName] = defaultItems.map((item) => {
        const exist = existingValues.find(
          (v) => v.parameter?.toLowerCase() === item.name.toLowerCase() && (!v.test_name || v.test_name === tName)
        );
        return {
          ...item,
          result: exist?.value || "",
          interpretation: exist?.interpretation || item.interpretation || "-",
          comments: exist?.comments || "",
        };
      });
    });

    setAnalyteState(initial);
  }, [order, testNames, labCatalogs]);

  // Handle Result input change with live auto-interpretation & red border on abnormal
  const handleResultChange = (tName: string, idx: number, val: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      const target = { ...items[idx], result: val };

      if (val.trim() === "") {
        target.interpretation = "-";
      } else {
        const num = parseFloat(val);
        if (!isNaN(num)) {
          if (target.minRef !== undefined && num < target.minRef) {
            target.interpretation = "Low";
          } else if (target.maxRef !== undefined && num > target.maxRef) {
            target.interpretation = "High";
          } else if (target.minRef !== undefined || target.maxRef !== undefined) {
            target.interpretation = "Normal";
          }
        }
      }

      items[idx] = target;
      return { ...prev, [tName]: items };
    });
  };

  const handleInterpretationChange = (tName: string, idx: number, interp: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], interpretation: interp };
      return { ...prev, [tName]: items };
    });
  };

  const handleCommentsChange = (tName: string, idx: number, comm: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], comments: comm };
      return { ...prev, [tName]: items };
    });
  };

  // Add custom parameter row (+ Additional Parameter)
  const handleAddParameter = (tName: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      const newItem: AnalyteItem = {
        name: `Additional Param ${items.length + 1}`,
        result: "",
        unit: "",
        minRef: undefined,
        maxRef: undefined,
        textRef: "",
        interpretation: "-",
        comments: "",
      };
      return { ...prev, [tName]: [...items, newItem] };
    });
  };

  const handleParamNameChange = (tName: string, idx: number, name: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], name };
      return { ...prev, [tName]: items };
    });
  };

  const handleParamUnitChange = (tName: string, idx: number, unit: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], unit };
      return { ...prev, [tName]: items };
    });
  };

  // Remove panel from order
  const handleRemoveTest = (tName: string) => {
    if (testNames.length <= 1) {
      alert("At least one test panel is required.");
      return;
    }
    setTestNames((prev) => prev.filter((t) => t !== tName));
  };

  // Calculate completed tests count
  const completedTestCount = useMemo(() => {
    let count = 0;
    Object.entries(analyteState).forEach(([_, items]) => {
      if (items.length > 0 && items.every((x) => x.result.trim() !== "")) {
        count++;
      }
    });
    return count;
  }, [analyteState]);

  // Genuine Save & Upload results
  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      const payloadValues: any[] = [];
      let totalTestsWithResults = 0;

      Object.entries(analyteState).forEach(([tName, items]) => {
        let hasAny = false;
        items.forEach((item) => {
          if (item.result.trim() !== "") {
            hasAny = true;
            payloadValues.push({
              test_name: tName,
              parameter: item.name,
              value: item.result.trim(),
              unit: item.unit || "",
              reference_range:
                item.minRef !== undefined && item.maxRef !== undefined
                  ? `Min ${item.minRef} - Max ${item.maxRef}`
                  : item.textRef || "",
              interpretation: item.interpretation,
              comments: item.comments || "",
            });
          }
        });
        if (hasAny) totalTestsWithResults++;
      });

      let nextStatus = "Pending";
      if (totalTestsWithResults === testNames.length && testNames.length > 0) {
        nextStatus = "Completed";
      } else if (totalTestsWithResults > 0) {
        nextStatus = "Partial";
      }

      // 1. Post structured results to backend
      await api(`/orders/${order.id}/result`, "POST", {
        version: order.version,
        status: nextStatus,
        result: `Entered results for ${totalTestsWithResults} of ${testNames.length} laboratory test panels.${groupComments ? ` ${groupComments}` : ""}`,
        values: payloadValues,
      });

      // 2. Upload PDF document if selected
      if (uploadedPdfFile) {
        const formData = new FormData();
        formData.append("patient_id", order.patient_id);
        formData.append("title", `Lab Result Report - ${testNames[0] || "Laboratory"}`);
        formData.append("order_id", order.id);
        formData.append("file", uploadedPdfFile);
        await api("/documents", "POST", formData);
      }

      onSaved();
    } catch (err: any) {
      alert(err.message || "Failed to save results.");
      setIsSaving(false);
    }
  };

  return (
    <div style={{ position: "relative" }}>
      {isSaving && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(255,255,255,0.75)",
            zIndex: 50,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "10px",
          }}
        >
          <div
            style={{
              width: "36px",
              height: "36px",
              border: "4px solid #cbd5e1",
              borderTopColor: "#ea580c",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
            }}
          />
          <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500 }}>Saving laboratory results...</span>
        </div>
      )}

      {/* Top Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "14px",
        }}
      >
        <h2 style={{ margin: 0, fontSize: "1.25rem", color: "#0f172a", fontWeight: 600 }}>Edit Lab Result</h2>
        <div style={{ display: "flex", gap: "10px" }}>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={isSaving}
            style={{
              backgroundColor: "#ea580c",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "7px 18px",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Update
          </button>
          <button
            type="button"
            onClick={onCancel}
            style={{
              backgroundColor: "#ffffff",
              color: "#334155",
              border: "1px solid #cbd5e1",
              borderRadius: "4px",
              padding: "7px 14px",
              fontSize: "0.85rem",
              cursor: "pointer",
            }}
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Top Fields Grid (matching CharmHealth Frame 14) */}
      <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "16px 20px", marginBottom: "16px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", rowGap: "14px", columnGap: "16px", alignItems: "center", fontSize: "0.88rem" }}>
          <div style={{ color: "#475569", fontWeight: 500, textAlign: "right" }}>Lab Name</div>
          <div>
            <strong style={{ color: "#0f172a" }}>
              {order.name.includes(" · ") ? order.name.split(" · ")[0] : "HUH Lab Tests"}
            </strong>
          </div>

          <div style={{ color: "#475569", fontWeight: 500, textAlign: "right" }}>
            Tests <span style={{ color: "#dc2626" }}>*</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
            {testNames.map((t) => (
              <span
                key={t}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "#f1f5f9",
                  border: "1px solid #cbd5e1",
                  borderRadius: "4px",
                  padding: "4px 10px",
                  fontSize: "0.82rem",
                  color: "#334155",
                }}
              >
                {t}
                <button
                  type="button"
                  onClick={() => handleRemoveTest(t)}
                  style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", padding: 0 }}
                  title="Remove test"
                >
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>

          <div style={{ color: "#475569", fontWeight: 500, textAlign: "right" }}>Import PDF</div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "5px 12px",
                borderRadius: "4px",
                border: "1px solid #cbd5e1",
                background: "#f8fafc",
                fontSize: "0.82rem",
                color: "#334155",
                cursor: "pointer",
              }}
            >
              Choose File
              <input
                type="file"
                accept=".pdf,image/*"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setUploadedPdfFile(file);
                    notify(`Selected laboratory document "${file.name}"`);
                  }
                }}
              />
            </label>
            <span style={{ fontSize: "0.82rem", color: uploadedPdfFile ? "#16a34a" : "#64748b", fontWeight: uploadedPdfFile ? 600 : 400 }}>
              {uploadedPdfFile ? `${uploadedPdfFile.name} (Attached ✓)` : "No files selected"}
            </span>
          </div>

          <div style={{ color: "#475569", fontWeight: 500, textAlign: "right" }}>Specimen Source</div>
          <div>
            <input
              type="text"
              value={specimenSource}
              onChange={(e) => setSpecimenSource(e.target.value)}
              placeholder="Enter Specimen Source"
              style={{ width: "320px", padding: "5px 10px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.85rem" }}
            />
          </div>
        </div>

        {/* Metadata Strip */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #f1f5f9", marginTop: "16px", paddingTop: "12px", fontSize: "0.83rem" }}>
          <div style={{ display: "flex", gap: "20px" }}>
            <div><span style={{ color: "#64748b" }}>Ordered By:</span> <strong style={{ color: "#1e293b" }}>{order.ordered_by || user.name}</strong></div>
            <div><span style={{ color: "#64748b" }}>Ordered On:</span> <strong style={{ color: "#1e293b" }}>{order.ordered_date || "Today"}</strong></div>
          </div>
          <div style={{ display: "flex", gap: "20px", alignItems: "center" }}>
            <div><span style={{ color: "#64748b" }}>No of Tests:</span> <strong style={{ color: "#1e293b" }}>{testNames.length}</strong></div>
            <div><span style={{ color: "#64748b" }}>Completed:</span> <strong style={{ color: "#1e293b" }}>{completedTestCount}</strong></div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ color: "#64748b" }}>Result Date:</span>
              <input
                type="text"
                value={resultDate}
                onChange={(e) => setResultDate(e.target.value)}
                style={{ width: "95px", padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "3px", fontSize: "0.8rem" }}
              />
              <input
                type="text"
                placeholder="hh:mm"
                value={resultTime}
                onChange={(e) => setResultTime(e.target.value)}
                style={{ width: "55px", padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "3px", fontSize: "0.8rem" }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* COLLAPSIBLE TEST CARDS (Matching CharmHealth Frame 14, 20, 24) */}
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {testNames.map((tName: string) => {
          const isCollapsed = !!collapsedCards[tName];
          const items = analyteState[tName] || [];
          const isTestComplete = items.length > 0 && items.every((x) => x.result.trim() !== "");

          return (
            <div
              key={tName}
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: "4px",
                overflow: "hidden",
                background: "#ffffff",
              }}
            >
              {/* Card Header */}
              <div
                style={{
                  background: "#f8fafc",
                  padding: "10px 14px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottom: isCollapsed ? "none" : "1px solid #e2e8f0",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <strong style={{ fontSize: "0.95rem", color: "#0f172a" }}>{tName}</strong>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                  <span
                    style={{
                      fontSize: "0.8rem",
                      fontWeight: 600,
                      color: isTestComplete ? "#16a34a" : "#ea580c",
                    }}
                  >
                    [ {isTestComplete ? "Completed" : "Pending"} ]
                  </span>
                  <button
                    type="button"
                    onClick={() => setCollapsedCards((prev) => ({ ...prev, [tName]: !prev[tName] }))}
                    style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer", padding: 0 }}
                  >
                    {isCollapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
                  </button>
                </div>
              </div>

              {/* Card Subheader & Table */}
              {!isCollapsed && (
                <div style={{ padding: "14px" }}>
                  {/* Analyte Parameter Table */}
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                    <thead>
                      <tr style={{ textAlign: "left", color: "#64748b", borderBottom: "1px solid #f1f5f9" }}>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "22%" }}>Name</th>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "14%" }}>Result</th>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "10%" }}>Unit</th>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "22%" }}>Reference</th>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "16%" }}>Interpretation</th>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "16%" }}>Comments</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((analyte, idx) => {
                        const isAbnormal = ["Low", "High", "Abnormal"].includes(analyte.interpretation);

                        return (
                          <tr key={idx} style={{ borderBottom: "1px solid #f8fafc" }}>
                            {/* Name */}
                            <td style={{ padding: "8px 8px", color: "#1e293b", fontWeight: 500 }}>
                              <input
                                type="text"
                                value={analyte.name}
                                onChange={(e) => handleParamNameChange(tName, idx, e.target.value)}
                                style={{ width: "100%", padding: "4px 6px", border: "none", background: "transparent", fontWeight: 600, color: "#0f172a", outline: "none" }}
                              />
                            </td>

                            {/* Result Input (turns RED BORDER on Low/High) */}
                            <td style={{ padding: "8px 8px" }}>
                              <input
                                type="text"
                                value={analyte.result}
                                onChange={(e) => handleResultChange(tName, idx, e.target.value)}
                                style={{
                                  width: "100%",
                                  padding: "5px 8px",
                                  borderRadius: "4px",
                                  border: isAbnormal ? "1.5px solid #dc2626" : "1px solid #cbd5e1",
                                  backgroundColor: isAbnormal ? "#fff5f5" : "#ffffff",
                                  color: isAbnormal ? "#dc2626" : "#0f172a",
                                  fontWeight: isAbnormal ? 700 : 400,
                                  fontSize: "0.85rem",
                                  outline: "none",
                                }}
                              />
                            </td>

                            {/* Unit */}
                            <td style={{ padding: "8px 8px", color: "#64748b" }}>
                              <input
                                type="text"
                                value={analyte.unit}
                                onChange={(e) => handleParamUnitChange(tName, idx, e.target.value)}
                                style={{ width: "100%", padding: "3px 4px", border: "none", background: "transparent", color: "#64748b", outline: "none", fontSize: "0.82rem" }}
                              />
                            </td>

                            {/* Reference: Min/Max or Text with Range/Custom link */}
                            <td style={{ padding: "8px 8px" }}>
                              {analyte.minRef !== undefined || analyte.maxRef !== undefined ? (
                                <div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: "3px" }}>
                                      <span style={{ fontSize: "0.75rem", color: "#64748b" }}>Min</span>
                                      <input
                                        type="text"
                                        readOnly
                                        value={analyte.minRef ?? ""}
                                        style={{
                                          width: "48px",
                                          padding: "3px 4px",
                                          border: "1px solid #e2e8f0",
                                          borderRadius: "3px",
                                          fontSize: "0.8rem",
                                          background: "#f8fafc",
                                          color: "#334155",
                                        }}
                                      />
                                    </div>
                                    <div style={{ display: "flex", alignItems: "center", gap: "3px" }}>
                                      <span style={{ fontSize: "0.75rem", color: "#64748b" }}>Max</span>
                                      <input
                                        type="text"
                                        readOnly
                                        value={analyte.maxRef ?? ""}
                                        style={{
                                          width: "52px",
                                          padding: "3px 4px",
                                          border: "1px solid #e2e8f0",
                                          borderRadius: "3px",
                                          fontSize: "0.8rem",
                                          background: "#f8fafc",
                                          color: "#334155",
                                        }}
                                      />
                                    </div>
                                  </div>
                                  <div style={{ fontSize: "0.72rem", color: "#0284c7", marginTop: "2px", cursor: "pointer" }}>Custom</div>
                                </div>
                              ) : (
                                <div>
                                  <textarea
                                    readOnly
                                    rows={1}
                                    value={analyte.textRef || ""}
                                    style={{
                                      width: "100%",
                                      padding: "3px 6px",
                                      border: "1px solid #e2e8f0",
                                      borderRadius: "3px",
                                      fontSize: "0.78rem",
                                      background: "#f8fafc",
                                      color: "#334155",
                                      resize: "none",
                                    }}
                                  />
                                  <div style={{ fontSize: "0.72rem", color: "#0284c7", marginTop: "2px", cursor: "pointer" }}>Range</div>
                                </div>
                              )}
                            </td>

                            {/* Param Interpretation Dropdown (turns RED BORDER on Low/High!) */}
                            <td style={{ padding: "8px 8px" }}>
                              <select
                                value={analyte.interpretation}
                                onChange={(e) => handleInterpretationChange(tName, idx, e.target.value)}
                                style={{
                                  width: "100%",
                                  padding: "5px 6px",
                                  borderRadius: "4px",
                                  border: isAbnormal ? "1.5px solid #dc2626" : "1px solid #cbd5e1",
                                  backgroundColor: isAbnormal ? "#fff5f5" : "#ffffff",
                                  color: isAbnormal ? "#dc2626" : "#0f172a",
                                  fontWeight: isAbnormal ? 700 : 400,
                                  fontSize: "0.82rem",
                                  outline: "none",
                                }}
                              >
                                <option value="-">-</option>
                                <option value="Normal">Normal</option>
                                <option value="Low">Low</option>
                                <option value="High">High</option>
                                <option value="Abnormal">Abnormal</option>
                              </select>
                            </td>

                            {/* Comments */}
                            <td style={{ padding: "8px 8px" }}>
                              <input
                                type="text"
                                value={analyte.comments}
                                onChange={(e) => handleCommentsChange(tName, idx, e.target.value)}
                                placeholder=""
                                style={{
                                  width: "100%",
                                  padding: "4px 6px",
                                  borderRadius: "4px",
                                  border: "1px solid #cbd5e1",
                                  fontSize: "0.8rem",
                                }}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {/* + Additional Parameter */}
                  <div style={{ marginTop: "10px" }}>
                    <button
                      type="button"
                      onClick={() => handleAddParameter(tName)}
                      style={{
                        background: "none",
                        border: "none",
                        color: "#0284c7",
                        fontSize: "0.82rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      + Additional Parameter
                    </button>
                  </div>

                  {/* Panel Comments */}
                  <div style={{ marginTop: "12px" }}>
                    <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, color: "#64748b", marginBottom: "4px" }}>
                      Comments
                    </label>
                    <textarea
                      rows={2}
                      value={panelComments[tName] || ""}
                      onChange={(e) => setPanelComments({ ...panelComments, [tName]: e.target.value })}
                      placeholder="Notes specific to this test panel..."
                      style={{
                        width: "100%",
                        padding: "6px 8px",
                        borderRadius: "4px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.82rem",
                        resize: "vertical",
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Group Comments */}
      <div style={{ marginTop: "20px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "4px", padding: "16px" }}>
        <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
          Group Comments
        </label>
        <textarea
          rows={3}
          value={groupComments}
          onChange={(e) => setGroupComments(e.target.value)}
          placeholder="Overall laboratory assessment comments..."
          style={{
            width: "100%",
            padding: "8px 10px",
            borderRadius: "4px",
            border: "1px solid #cbd5e1",
            fontSize: "0.85rem",
            resize: "vertical",
          }}
        />
      </div>
    </div>
  );
}

// ==========================================
// SCREEN: ADD LAB RESULT (AUTHENTIC CHARMHEALTH FRAME 42 / 50 PARITY)
// ==========================================
export function AddLabResultScreen({
  patientId,
  labCatalogs,
  onCancel,
  onSaved,
}: {
  patientId?: string;
  labCatalogs: Row[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { user, staff, patients, notify } = useApp();
  const [selectedPatientId, setSelectedPatientId] = useState<string>(patientId || patients[0]?.id || "");
  const [reviewerId, setReviewerId] = useState<string>(user.id);
  const [dateTime, setDateTime] = useState<string>("Nov 16, 2026");
  const [timeVal, setTimeVal] = useState<string>("");
  const [selectedLabName, setSelectedLabName] = useState<string>("HUH Lab Tests");
  const [selectedTests, setSelectedTests] = useState<string[]>(["HUH-Iron Profile Test", "HUH - Complete Hemogram"]);
  const [specimenSource, setSpecimenSource] = useState<string>("Blood (Serum)");
  const [uploadedPdfFile, setUploadedPdfFile] = useState<File | null>(null);
  const [selectedTag, setSelectedTag] = useState<string>("Routine");
  const [testSearchInput, setTestSearchInput] = useState<string>("");
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [panelComments, setPanelComments] = useState<Record<string, string>>({});
  const [groupComments, setGroupComments] = useState<string>("");
  const [collapsedCards, setCollapsedCards] = useState<Record<string, boolean>>({});

  // 17+ Lab categories (matching CharmHealth Frame 42 & 46)
  const labCategories = useMemo(() => [
    "--Select--",
    "BioChemistry",
    "Clinical Pathology",
    "Endocrinology",
    "Haematology",
    "HUH Blood Group",
    "HUH Lab Tests",
    "HUH-Cardio Diabetic",
    "HUH-CD-Cardiac Risk Markers",
    "HUH-CD-Diabetic",
    "HUH-CD-Diabetic Routine",
    "HUH-CD-Electrolyte",
    "HUH-CD-Free Thyroid Function",
    "HUH-CD-Gout Marker",
    "HUH-CD-Haematolgy",
    "HUH-CD-Iron Deficiency Profile",
    "HUH-CD-Lipid Profile",
    "HUH-CD-Liver Function Test",
    "HUH-CD-Mineral Screen",
    "HUH-CD-Pancreas Profile",
    "HUH-CD-Renal Function Test",
    "HUH-CD-Renal Microvascular Function Test",
    "HUH-CD-Urine Routine",
  ], []);

  // Analyte parameters state
  const [analyteState, setAnalyteState] = useState<Record<string, AnalyteItem[]>>({});

  // Initialize analytes whenever selectedTests changes
  useEffect(() => {
    setAnalyteState((prev) => {
      const next: Record<string, AnalyteItem[]> = {};
      selectedTests.forEach((tName) => {
        if (prev[tName]) {
          next[tName] = prev[tName];
        } else {
          next[tName] = getTestAnalytes(tName, labCatalogs);
        }
      });
      return next;
    });
  }, [selectedTests, labCatalogs]);

  const handleRemoveTest = (tName: string) => {
    setSelectedTests((prev) => prev.filter((t) => t !== tName));
  };

  const handleAddTest = (tName: string) => {
    const clean = tName.trim();
    if (!clean || selectedTests.includes(clean)) return;
    setSelectedTests((prev) => [...prev, clean]);
    setTestSearchInput("");
  };

  // Result change & auto-interpretation
  const handleResultChange = (tName: string, idx: number, val: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      const target = { ...items[idx], result: val };

      if (val.trim() === "") {
        target.interpretation = "-";
      } else {
        const num = parseFloat(val);
        if (!isNaN(num)) {
          if (target.minRef !== undefined && num < target.minRef) {
            target.interpretation = "Low";
          } else if (target.maxRef !== undefined && num > target.maxRef) {
            target.interpretation = "High";
          } else if (target.minRef !== undefined || target.maxRef !== undefined) {
            target.interpretation = "Normal";
          }
        }
      }

      items[idx] = target;
      return { ...prev, [tName]: items };
    });
  };

  const handleInterpretationChange = (tName: string, idx: number, interp: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], interpretation: interp };
      return { ...prev, [tName]: items };
    });
  };

  const handleCommentsChange = (tName: string, idx: number, comm: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], comments: comm };
      return { ...prev, [tName]: items };
    });
  };

  const handleAddParameter = (tName: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      const newItem: AnalyteItem = {
        name: `Additional Param ${items.length + 1}`,
        result: "",
        unit: "",
        minRef: undefined,
        maxRef: undefined,
        textRef: "",
        interpretation: "-",
        comments: "",
      };
      return { ...prev, [tName]: [...items, newItem] };
    });
  };

  const handleParamNameChange = (tName: string, idx: number, name: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], name };
      return { ...prev, [tName]: items };
    });
  };

  const handleParamUnitChange = (tName: string, idx: number, unit: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      items[idx] = { ...items[idx], unit };
      return { ...prev, [tName]: items };
    });
  };

  // Submit Brand New Lab Result
  const handleSaveResult = async () => {
    const effPid = patientId || selectedPatientId;
    if (!effPid) {
      alert("Please select a patient.");
      return;
    }
    if (selectedTests.length === 0) {
      alert("Please select at least one test panel.");
      return;
    }

    setIsSaving(true);
    try {
      const primaryLab = selectedLabName && selectedLabName !== "--Select--" ? selectedLabName : "HUH Lab Tests";
      const title = `${primaryLab} · ${selectedTests[0]}${selectedTests.length > 1 ? ` (+${selectedTests.length - 1} tests)` : ""}`;

      // 1. Create order
      const newOrder = await api<Row>("/records/orders", "POST", {
        patient_id: effPid,
        kind: "Lab",
        name: title,
        ordered_date: dateTime,
        status: "Completed",
        notes_lab_patient: "",
        notes_intra_office: groupComments,
        instructions: `Specimen Source: ${specimenSource} · Tag: ${selectedTag}`,
        order_metadata: JSON.stringify({
          primary_lab: primaryLab,
          tests: selectedTests,
          specimen: { source: specimenSource, date: dateTime, time: timeVal },
          tag: selectedTag,
        }),
      });

      // 2. Format analytes payload
      const payloadValues: any[] = [];
      Object.entries(analyteState).forEach(([tName, items]) => {
        items.forEach((item) => {
          if (item.result.trim() !== "") {
            payloadValues.push({
              test_name: tName,
              parameter: item.name,
              value: item.result.trim(),
              unit: item.unit || "",
              reference_range:
                item.minRef !== undefined && item.maxRef !== undefined
                  ? `Min ${item.minRef} - Max ${item.maxRef}`
                  : item.textRef || "",
              interpretation: item.interpretation,
              comments: item.comments || "",
            });
          }
        });
      });

      // 3. Post structured results to backend
      if (newOrder?.id && payloadValues.length > 0) {
        await api(`/orders/${newOrder.id}/result`, "POST", {
          version: newOrder.version || 1,
          status: "Completed",
          result: `Entered results for ${selectedTests.length} laboratory test panels.${groupComments ? ` ${groupComments}` : ""}`,
          values: payloadValues,
        });
      }

      // 4. Upload PDF document if attached
      if (newOrder?.id && uploadedPdfFile) {
        const formData = new FormData();
        formData.append("patient_id", effPid);
        formData.append("title", `Lab Result Report - ${selectedTests[0] || "Laboratory"}`);
        formData.append("order_id", newOrder.id);
        formData.append("file", uploadedPdfFile);
        await api("/documents", "POST", formData);
      }

      onSaved();
    } catch (err: any) {
      alert(err.message || "Failed to create lab result.");
      setIsSaving(false);
    }
  };

  return (
    <div style={{ position: "relative" }}>
      {isSaving && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(255,255,255,0.75)",
            zIndex: 50,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "10px",
          }}
        >
          <div
            style={{
              width: "36px",
              height: "36px",
              border: "4px solid #cbd5e1",
              borderTopColor: "#ea580c",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
            }}
          />
          <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500 }}>Saving laboratory result...</span>
        </div>
      )}

      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "16px",
        }}
      >
        <h2 style={{ margin: 0, fontSize: "1.25rem", color: "#0f172a", fontWeight: 600 }}>Add Lab Result</h2>
        <div style={{ display: "flex", gap: "10px" }}>
          <button
            type="button"
            onClick={handleSaveResult}
            disabled={isSaving}
            style={{
              backgroundColor: "#ea580c",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "7px 20px",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Add
          </button>
          <button
            type="button"
            onClick={onCancel}
            style={{
              backgroundColor: "#ffffff",
              color: "#334155",
              border: "1px solid #cbd5e1",
              borderRadius: "4px",
              padding: "7px 14px",
              fontSize: "0.85rem",
              cursor: "pointer",
            }}
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Top Form Grid (Matching Frame 42 / 50) */}
      <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "20px 24px", marginBottom: "20px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", rowGap: "16px", columnGap: "16px", alignItems: "center", fontSize: "0.88rem" }}>
          {/* Patient */}
          <div style={{ color: "#475569", fontWeight: 500, textAlign: "right" }}>
            Patient <span style={{ color: "#dc2626" }}>*</span>
          </div>
          <div style={{ display: "flex", gap: "20px", alignItems: "center" }}>
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              style={{ padding: "6px 10px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "0.85rem", width: "320px" }}
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.first_name} {p.last_name} ({p.mrn})
                </option>
              ))}
            </select>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ color: "#475569", fontWeight: 500 }}>Reviewer <span style={{ color: "#dc2626" }}>*</span></span>
              <select
                value={reviewerId}
                onChange={(e) => setReviewerId(e.target.value)}
                style={{ padding: "6px 10px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "0.85rem", width: "220px" }}
              >
                {staff
                  .filter((s) => ["doctor", "assistant"].includes(s.role))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Date Time */}
          <div style={{ color: "#475569", fontWeight: 500, textAlign: "right" }}>Date Time</div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ display: "flex", alignItems: "center", border: "1px solid #cbd5e1", borderRadius: "4px", background: "#fff" }}>
              <input
                type="text"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                style={{ border: "none", padding: "6px 8px", fontSize: "0.85rem", width: "110px", outline: "none" }}
              />
              <span style={{ padding: "0 6px", color: "#64748b" }}>
                <Calendar size={15} />
              </span>
            </div>
            <input
              type="text"
              placeholder="hh:mm"
              value={timeVal}
              onChange={(e) => setTimeVal(e.target.value)}
              style={{ width: "65px", padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.85rem" }}
            />
          </div>

          {/* Lab Name */}
          <div style={{ color: "#475569", fontWeight: 500, textAlign: "right" }}>
            Lab Name <span style={{ color: "#dc2626" }}>*</span>
          </div>
          <div>
            <select
              value={selectedLabName}
              onChange={(e) => setSelectedLabName(e.target.value)}
              style={{ width: "320px", padding: "6px 10px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "0.85rem" }}
            >
              {labCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Tests */}
          <div style={{ color: "#475569", fontWeight: 500, textAlign: "right" }}>
            Tests <span style={{ color: "#dc2626" }}>*</span>
          </div>
          <div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center", border: "1px solid #cbd5e1", borderRadius: "4px", padding: "6px 10px", minHeight: "42px" }}>
              {selectedTests.map((t) => (
                <span
                  key={t}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "#f1f5f9",
                    border: "1px solid #cbd5e1",
                    borderRadius: "4px",
                    padding: "3px 8px",
                    fontSize: "0.82rem",
                    color: "#334155",
                  }}
                >
                  {t}
                  <button
                    type="button"
                    onClick={() => handleRemoveTest(t)}
                    style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", padding: 0 }}
                  >
                    <X size={13} />
                  </button>
                </span>
              ))}

              <input
                type="text"
                placeholder={selectedTests.length === 0 ? "Enter test name..." : "Add another test..."}
                value={testSearchInput}
                onChange={(e) => setTestSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddTest(testSearchInput);
                  }
                }}
                style={{ border: "none", outline: "none", fontSize: "0.85rem", minWidth: "140px", flex: 1 }}
              />
            </div>
            {/* Quick Suggestions */}
            <div style={{ display: "flex", gap: "8px", marginTop: "6px", flexWrap: "wrap", fontSize: "0.75rem", color: "#64748b" }}>
              <span>Quick add:</span>
              {["HUH-Iron Profile Test", "HUH - Complete Hemogram", "HUH - Lipid Profile", "HUH - Renal Function", "HUH - Electrolytes"].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleAddTest(q)}
                  style={{ background: "none", border: "none", color: "#0284c7", cursor: "pointer", padding: 0, textDecoration: "underline" }}
                >
                  + {q}
                </button>
              ))}
            </div>
          </div>

          {/* Specimen Source */}
          <div style={{ color: "#475569", fontWeight: 500, textAlign: "right" }}>Specimen Source</div>
          <div>
            <input
              type="text"
              value={specimenSource}
              onChange={(e) => setSpecimenSource(e.target.value)}
              placeholder="Enter Specimen Source"
              style={{ width: "320px", padding: "6px 10px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.85rem" }}
            />
          </div>

          {/* Import PDF & Tags */}
          <div style={{ color: "#475569", fontWeight: 500, textAlign: "right" }}>Import PDF</div>
          <div style={{ display: "flex", alignItems: "center", gap: "24px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "5px 12px",
                  borderRadius: "4px",
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  fontSize: "0.82rem",
                  color: "#334155",
                  cursor: "pointer",
                }}
              >
                Choose File
                <input
                  type="file"
                  accept=".pdf,image/*"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setUploadedPdfFile(file);
                      notify(`Selected laboratory document "${file.name}"`);
                    }
                  }}
                />
              </label>
              <span style={{ fontSize: "0.82rem", color: uploadedPdfFile ? "#16a34a" : "#64748b", fontWeight: uploadedPdfFile ? 600 : 400 }}>
                {uploadedPdfFile ? `${uploadedPdfFile.name} (Attached ✓)` : "No file selected"}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ color: "#475569", fontWeight: 500 }}>Tags</span>
              <select
                value={selectedTag}
                onChange={(e) => setSelectedTag(e.target.value)}
                style={{ padding: "5px 10px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "0.85rem", width: "160px" }}
              >
                <option value="Routine">Routine</option>
                <option value="Stat">Stat</option>
                <option value="Fasting">Fasting</option>
                <option value="Pre-op">Pre-op</option>
                <option value="Post-op">Post-op</option>
                <option value="Follow-up">Follow-up</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* COLLAPSIBLE ANALYTE PANELS */}
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {selectedTests.map((tName: string) => {
          const isCollapsed = !!collapsedCards[tName];
          const items = analyteState[tName] || [];
          const isTestComplete = items.length > 0 && items.every((x) => x.result.trim() !== "");

          return (
            <div
              key={tName}
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: "4px",
                overflow: "hidden",
                background: "#ffffff",
              }}
            >
              {/* Card Header */}
              <div
                style={{
                  background: "#f8fafc",
                  padding: "10px 14px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottom: isCollapsed ? "none" : "1px solid #e2e8f0",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <strong style={{ fontSize: "0.95rem", color: "#0f172a" }}>{tName}</strong>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                  <span
                    style={{
                      fontSize: "0.8rem",
                      fontWeight: 600,
                      color: isTestComplete ? "#16a34a" : "#ea580c",
                    }}
                  >
                    [ {isTestComplete ? "Completed" : "Pending"} ]
                  </span>
                  <button
                    type="button"
                    onClick={() => setCollapsedCards((prev) => ({ ...prev, [tName]: !prev[tName] }))}
                    style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer", padding: 0 }}
                  >
                    {isCollapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
                  </button>
                </div>
              </div>

              {/* Card Table */}
              {!isCollapsed && (
                <div style={{ padding: "14px" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                    <thead>
                      <tr style={{ textAlign: "left", color: "#64748b", borderBottom: "1px solid #f1f5f9" }}>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "22%" }}>Name</th>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "14%" }}>Result</th>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "10%" }}>Unit</th>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "22%" }}>Reference</th>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "16%" }}>Interpretation</th>
                        <th style={{ padding: "6px 8px", fontWeight: 600, width: "16%" }}>Comments</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((analyte, idx) => {
                        const isAbnormal = ["Low", "High", "Abnormal"].includes(analyte.interpretation);

                        return (
                          <tr key={idx} style={{ borderBottom: "1px solid #f8fafc" }}>
                            {/* Name */}
                            <td style={{ padding: "8px 8px", color: "#1e293b", fontWeight: 500 }}>
                              <input
                                type="text"
                                value={analyte.name}
                                onChange={(e) => handleParamNameChange(tName, idx, e.target.value)}
                                style={{ width: "100%", padding: "4px 6px", border: "none", background: "transparent", fontWeight: 600, color: "#0f172a", outline: "none" }}
                              />
                            </td>

                            {/* Result Input (turns RED BORDER on Low/High) */}
                            <td style={{ padding: "8px 8px" }}>
                              <input
                                type="text"
                                value={analyte.result}
                                onChange={(e) => handleResultChange(tName, idx, e.target.value)}
                                style={{
                                  width: "100%",
                                  padding: "5px 8px",
                                  borderRadius: "4px",
                                  border: isAbnormal ? "1.5px solid #dc2626" : "1px solid #cbd5e1",
                                  backgroundColor: isAbnormal ? "#fff5f5" : "#ffffff",
                                  color: isAbnormal ? "#dc2626" : "#0f172a",
                                  fontWeight: isAbnormal ? 700 : 400,
                                  fontSize: "0.85rem",
                                  outline: "none",
                                }}
                              />
                            </td>

                            {/* Unit */}
                            <td style={{ padding: "8px 8px", color: "#64748b" }}>
                              <input
                                type="text"
                                value={analyte.unit}
                                onChange={(e) => handleParamUnitChange(tName, idx, e.target.value)}
                                style={{ width: "100%", padding: "3px 4px", border: "none", background: "transparent", color: "#64748b", outline: "none", fontSize: "0.82rem" }}
                              />
                            </td>

                            {/* Reference */}
                            <td style={{ padding: "8px 8px" }}>
                              {analyte.minRef !== undefined || analyte.maxRef !== undefined ? (
                                <div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: "3px" }}>
                                      <span style={{ fontSize: "0.75rem", color: "#64748b" }}>Min</span>
                                      <input
                                        type="text"
                                        readOnly
                                        value={analyte.minRef ?? ""}
                                        style={{
                                          width: "48px",
                                          padding: "3px 4px",
                                          border: "1px solid #e2e8f0",
                                          borderRadius: "3px",
                                          fontSize: "0.8rem",
                                          background: "#f8fafc",
                                          color: "#334155",
                                        }}
                                      />
                                    </div>
                                    <div style={{ display: "flex", alignItems: "center", gap: "3px" }}>
                                      <span style={{ fontSize: "0.75rem", color: "#64748b" }}>Max</span>
                                      <input
                                        type="text"
                                        readOnly
                                        value={analyte.maxRef ?? ""}
                                        style={{
                                          width: "52px",
                                          padding: "3px 4px",
                                          border: "1px solid #e2e8f0",
                                          borderRadius: "3px",
                                          fontSize: "0.8rem",
                                          background: "#f8fafc",
                                          color: "#334155",
                                        }}
                                      />
                                    </div>
                                  </div>
                                  <div style={{ fontSize: "0.72rem", color: "#0284c7", marginTop: "2px", cursor: "pointer" }}>Custom</div>
                                </div>
                              ) : (
                                <div>
                                  <textarea
                                    readOnly
                                    rows={1}
                                    value={analyte.textRef || ""}
                                    style={{
                                      width: "100%",
                                      padding: "3px 6px",
                                      border: "1px solid #e2e8f0",
                                      borderRadius: "3px",
                                      fontSize: "0.78rem",
                                      background: "#f8fafc",
                                      color: "#334155",
                                      resize: "none",
                                    }}
                                  />
                                  <div style={{ fontSize: "0.72rem", color: "#0284c7", marginTop: "2px", cursor: "pointer" }}>Range</div>
                                </div>
                              )}
                            </td>

                            {/* Interpretation */}
                            <td style={{ padding: "8px 8px" }}>
                              <select
                                value={analyte.interpretation}
                                onChange={(e) => handleInterpretationChange(tName, idx, e.target.value)}
                                style={{
                                  width: "100%",
                                  padding: "5px 6px",
                                  borderRadius: "4px",
                                  border: isAbnormal ? "1.5px solid #dc2626" : "1px solid #cbd5e1",
                                  backgroundColor: isAbnormal ? "#fff5f5" : "#ffffff",
                                  color: isAbnormal ? "#dc2626" : "#0f172a",
                                  fontWeight: isAbnormal ? 700 : 400,
                                  fontSize: "0.82rem",
                                  outline: "none",
                                }}
                              >
                                <option value="-">-</option>
                                <option value="Normal">Normal</option>
                                <option value="Low">Low</option>
                                <option value="High">High</option>
                                <option value="Abnormal">Abnormal</option>
                              </select>
                            </td>

                            {/* Comments */}
                            <td style={{ padding: "8px 8px" }}>
                              <input
                                type="text"
                                value={analyte.comments}
                                onChange={(e) => handleCommentsChange(tName, idx, e.target.value)}
                                placeholder=""
                                style={{
                                  width: "100%",
                                  padding: "4px 6px",
                                  borderRadius: "4px",
                                  border: "1px solid #cbd5e1",
                                  fontSize: "0.8rem",
                                }}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {/* + Additional Parameter */}
                  <div style={{ marginTop: "10px" }}>
                    <button
                      type="button"
                      onClick={() => handleAddParameter(tName)}
                      style={{
                        background: "none",
                        border: "none",
                        color: "#0284c7",
                        fontSize: "0.82rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      + Additional Parameter
                    </button>
                  </div>

                  {/* Panel Comments */}
                  <div style={{ marginTop: "12px" }}>
                    <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, color: "#64748b", marginBottom: "4px" }}>
                      Comments
                    </label>
                    <textarea
                      rows={2}
                      value={panelComments[tName] || ""}
                      onChange={(e) => setPanelComments({ ...panelComments, [tName]: e.target.value })}
                      placeholder="Notes specific to this test panel..."
                      style={{
                        width: "100%",
                        padding: "6px 8px",
                        borderRadius: "4px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.82rem",
                        resize: "vertical",
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Group Comments */}
      <div style={{ marginTop: "20px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "4px", padding: "16px" }}>
        <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
          Group Comments
        </label>
        <textarea
          rows={3}
          value={groupComments}
          onChange={(e) => setGroupComments(e.target.value)}
          placeholder="Overall laboratory assessment comments..."
          style={{
            width: "100%",
            padding: "8px 10px",
            borderRadius: "4px",
            border: "1px solid #cbd5e1",
            fontSize: "0.85rem",
            resize: "vertical",
          }}
        />
      </div>
    </div>
  );
}


// ==========================================
