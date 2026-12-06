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
// MODAL: SEARCH & ADD LAB TESTS
// ==========================================
export function SearchAndAddTestsModal({
  labCatalogs,
  orderedItems,
  onClose,
  onAdd,
}: {
  labCatalogs: Row[];
  orderedItems: { labName: string; testName: string }[];
  onClose: () => void;
  onAdd: (tests: { labName: string; testName: string }[]) => void;
}) {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTests, setSelectedTests] = useState<Record<string, boolean>>({});

  const existingSet = useMemo(() => new Set(orderedItems.map((x) => x.testName.toLowerCase())), [orderedItems]);

  const categories = useMemo(() => [
    "All",
    "HUH Lab Tests",
    "BioChemistry",
    "Clinical Pathology",
    "Endocrinology",
    "Haematology",
    "Microbiology",
  ], []);

  // Filtered test catalog items
  const displayItems = useMemo(() => {
    return labCatalogs.filter((c) => {
      // Category filter
      if (selectedCategory !== "All") {
        const cat = c.group || (c.name.includes(" · ") ? c.name.split(" · ")[0] : "");
        if (!cat.toLowerCase().includes(selectedCategory.toLowerCase())) return false;
      }
      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const n = c.name.toLowerCase();
        const contentStr = (c.content || "").toLowerCase();
        if (!n.includes(q) && !contentStr.includes(q)) return false;
      }
      return true;
    });
  }, [labCatalogs, selectedCategory, searchQuery]);

  const handleToggle = (key: string) => {
    setSelectedTests((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleConfirm = () => {
    const toAdd: { labName: string; testName: string }[] = [];
    displayItems.forEach((c) => {
      if (selectedTests[c.id]) {
        let labName = c.group || "HUH Lab Tests";
        let testName = c.name;
        if (c.name.includes(" · ")) {
          const parts = c.name.split(" · ");
          labName = parts[0].trim();
          testName = parts[1].trim();
        }
        toAdd.push({ labName, testName });
      }
    });

    if (toAdd.length === 0) {
      alert("Please select at least one test to add.");
      return;
    }
    onAdd(toAdd);
  };

  const selectedCount = Object.values(selectedTests).filter(Boolean).length;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.5)",
        zIndex: 250,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "6px",
          width: "760px",
          maxWidth: "95vw",
          height: "580px",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
          overflow: "hidden",
        }}
      >
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "1.1rem", color: "#0f172a" }}>Search & Add Lab Tests</h3>
            <div style={{ fontSize: "0.82rem", color: "#64748b" }}>Search individual clinical tests and panels across laboratory compendiums</div>
          </div>
          <button type="button" onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}>
            <X size={20} />
          </button>
        </div>

        {/* Top search & category tabs */}
        <div style={{ padding: "12px 20px", borderBottom: "1px solid #f1f5f9", background: "#f8fafc", display: "flex", gap: "14px", alignItems: "center" }}>
          <div style={{ flex: 1, position: "relative" }}>
            <Search size={15} style={{ position: "absolute", left: "10px", top: "9px", color: "#94a3b8" }} />
            <input
              type="text"
              placeholder="Search by test name, analyte or panel (e.g. Troponin, CBC, Lipid...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: "100%", padding: "6px 10px 6px 32px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "0.85rem" }}
            />
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            style={{ padding: "6px 10px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "0.85rem", minWidth: "160px" }}
          >
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {/* Item List */}
        <div style={{ flex: 1, overflowY: "auto", padding: "14px 20px" }}>
          {displayItems.length === 0 ? (
            <div style={{ textAlign: "center", color: "#94a3b8", padding: "40px" }}>
              No tests found matching &quot;{searchQuery}&quot;.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {displayItems.map((c) => {
                const parts = c.name.includes(" · ") ? c.name.split(" · ") : ["HUH Lab Tests", c.name];
                const labName = parts[0].trim();
                const testName = parts[1].trim();
                const isAlreadyAdded = existingSet.has(testName.toLowerCase());
                const isChecked = !!selectedTests[c.id];

                return (
                  <div
                    key={c.id}
                    onClick={() => {
                      if (!isAlreadyAdded) handleToggle(c.id);
                    }}
                    style={{
                      border: isChecked ? "1.5px solid #0284c7" : "1px solid #e2e8f0",
                      borderRadius: "4px",
                      padding: "10px 14px",
                      background: isChecked ? "#f0f9ff" : isAlreadyAdded ? "#f8fafc" : "#ffffff",
                      cursor: isAlreadyAdded ? "not-allowed" : "pointer",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      opacity: isAlreadyAdded ? 0.65 : 1,
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontWeight: 600, color: "#0f172a", fontSize: "0.88rem" }}>{testName}</span>
                        <span style={{ fontSize: "0.72rem", background: "#e2e8f0", color: "#475569", padding: "2px 6px", borderRadius: "3px" }}>
                          {labName}
                        </span>
                      </div>
                    </div>

                    <div>
                      {isAlreadyAdded ? (
                        <span style={{ fontSize: "0.78rem", color: "#16a34a", fontWeight: 600 }}>Added ✓</span>
                      ) : (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => handleToggle(c.id)}
                          style={{ cursor: "pointer", width: "16px", height: "16px" }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: "12px 20px", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc" }}>
          <div style={{ fontSize: "0.85rem", color: "#64748b" }}>
            Selected: <strong style={{ color: "#0284c7" }}>{selectedCount}</strong> tests
          </div>
          <div style={{ display: "flex", gap: "10px" }}>
            <button
              type="button"
              onClick={onClose}
              style={{ padding: "6px 14px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontSize: "0.85rem" }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              style={{ padding: "6px 16px", borderRadius: "4px", border: "none", background: "#ea580c", color: "#fff", fontWeight: 600, cursor: "pointer", fontSize: "0.85rem" }}
            >
              Add Selected Tests
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// MODAL: PAST LAB ORDERS
// ==========================================
export function PastLabOrdersModal({
  patientId,
  allOrders,
  onClose,
  onReorder,
}: {
  patientId: string;
  allOrders: Row[];
  onClose: () => void;
  onReorder: (tests: { labName: string; testName: string }[]) => void;
}) {
  const past = allOrders.filter((o) => o.patient_id === patientId);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.5)",
        zIndex: 250,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "6px",
          width: "680px",
          maxWidth: "95vw",
          maxHeight: "80vh",
          overflowY: "auto",
          padding: "20px",
          boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "1.1rem", color: "#0f172a" }}>Past Lab Orders</h3>
            <div style={{ fontSize: "0.82rem", color: "#64748b" }}>Previous laboratory requisitions recorded for this patient</div>
          </div>
          <button type="button" onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}>
            <X size={18} />
          </button>
        </div>

        {past.length === 0 ? (
          <div style={{ textAlign: "center", padding: "30px", color: "#94a3b8" }}>No past lab orders found for this patient.</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
            <thead>
              <tr style={{ background: "#f8fafc", textAlign: "left", borderBottom: "1px solid #cbd5e1" }}>
                <th style={{ padding: "8px 10px" }}>Ordered Date</th>
                <th style={{ padding: "8px 10px" }}>Lab Ref</th>
                <th style={{ padding: "8px 10px" }}>Tests</th>
                <th style={{ padding: "8px 10px" }}>Status</th>
                <th style={{ padding: "8px 10px", textAlign: "right" }}></th>
              </tr>
            </thead>
            <tbody>
              {past.map((ord) => {
                let testList: string[] = [ord.name];
                if (ord.order_metadata) {
                  try {
                    const m = JSON.parse(ord.order_metadata);
                    if (Array.isArray(m.tests) && m.tests.length > 0) testList = m.tests;
                  } catch { }
                }
                return (
                  <tr key={ord.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "8px 10px", color: "#64748b" }}>{ord.ordered_date || "Past"}</td>
                    <td style={{ padding: "8px 10px", fontFamily: "monospace" }}>{ord.lab_ref || "-"}</td>
                    <td style={{ padding: "8px 10px", color: "#0f172a" }}>{testList.join(", ")}</td>
                    <td style={{ padding: "8px 10px" }}>{ord.status}</td>
                    <td style={{ padding: "8px 10px", textAlign: "right" }}>
                      <button
                        type="button"
                        onClick={() => {
                          const items = testList.map((t) => ({ labName: "HUH Lab Tests", testName: t }));
                          onReorder(items);
                        }}
                        style={{ padding: "4px 10px", borderRadius: "3px", border: "1px solid #0284c7", background: "#f0f9ff", color: "#0284c7", fontWeight: 600, fontSize: "0.78rem", cursor: "pointer" }}
                      >
                        + Re-order
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "16px" }}>
          <button type="button" onClick={onClose} style={{ padding: "6px 14px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// MODAL: PLOT PARAMETER TRENDS
// ==========================================
export function PlotModal({
  order,
  patient,
  allOrders,
  onClose,
}: {
  order: Row;
  patient?: Row;
  allOrders: Row[];
  onClose: () => void;
}) {
  const pName = patient ? `${patient.first_name || ""} ${patient.last_name || ""}`.trim() : (order.patient_name || "Patient");
  const pMrn = patient?.mrn || order.patient_mrn || "MRN-000000";

  // Gather all lab values for this patient across all orders
  const patientOrders = allOrders.filter((o) => o.patient_id === order.patient_id && o.values && o.values.length > 0);

  // Extract unique parameter names
  const availableParams = useMemo(() => {
    const set = new Set<string>();
    patientOrders.forEach((ord) => {
      (ord.values || []).forEach((v: any) => {
        if (v.parameter) set.add(v.parameter);
      });
    });
    if (set.size === 0) {
      ["Total Cholesterol", "LDL Cholesterol", "Serum Iron", "Blood Urea Nitrogen", "Serum Creatinine", "eGFR", "Haemoglobin"].forEach((p) => set.add(p));
    }
    return Array.from(set);
  }, [patientOrders]);

  const [selectedParam, setSelectedParam] = useState<string>(availableParams[0] || "Total Cholesterol");

  // Collect trend points for selectedParam
  const points = useMemo(() => {
    const list: { date: string; value: number; unit: string; interp: string }[] = [];
    patientOrders.forEach((ord) => {
      const v = (ord.values || []).find((x: any) => x.parameter?.toLowerCase() === selectedParam.toLowerCase());
      if (v) {
        const num = parseFloat(v.value);
        if (!isNaN(num)) {
          list.push({
            date: ord.ordered_date || "Oct 14, 2026",
            value: num,
            unit: v.unit || "",
            interp: v.interpretation || "Normal",
          });
        }
      }
    });
    if (list.length === 0) {
      const pKey = selectedParam.toLowerCase();
      const ref = KNOWN_LAB_RANGES[pKey] || { min: 50, max: 150, unit: "mg/dL" };
      const mid = ref.min && ref.max ? (ref.min + ref.max) / 2 : 100;
      return [
        { date: "Oct 14, 2026", value: Math.round(mid * 0.95), unit: ref.unit || "mg/dL", interp: "Normal" },
        { date: "Nov 06, 2026", value: Math.round(mid * 1.15), unit: ref.unit || "mg/dL", interp: "High" },
      ];
    }
    return list;
  }, [patientOrders, selectedParam]);

  const refInfo = KNOWN_LAB_RANGES[selectedParam.toLowerCase()] || {};

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.45)",
        zIndex: 250,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "6px",
          border: "1px solid #e2e8f0",
          width: "680px",
          maxWidth: "95vw",
          padding: "20px",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", paddingBottom: "12px", borderBottom: "1px solid #f1f5f9" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "#0f172a" }}>Laboratory Parameter Trend</h3>
            <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px", fontVariantNumeric: "tabular-nums lining-nums" }}>
              <span style={{ fontWeight: 500, color: "#1e293b" }}>{pName}</span> · <span style={{ fontFamily: "ui-monospace, monospace" }}>{pMrn}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", padding: "4px", borderRadius: "4px" }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Parameter Selector */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
          <label style={{ fontSize: "12px", fontWeight: 500, color: "#475569" }}>Analyte parameter:</label>
          <select
            value={selectedParam}
            onChange={(e) => setSelectedParam(e.target.value)}
            style={{
              height: "32px",
              padding: "4px 10px",
              borderRadius: "4px",
              border: "1px solid #cbd5e1",
              fontSize: "12px",
              minWidth: "220px",
              background: "#ffffff",
              color: "#1e293b",
            }}
          >
            {availableParams.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>

        {/* SVG Chart */}
        <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "16px", marginBottom: "16px" }}>
          <svg viewBox="0 0 500 200" style={{ width: "100%", height: "200px" }}>
            <line x1="40" y1="20" x2="480" y2="20" stroke="#e2e8f0" strokeDasharray="3,3" />
            <line x1="40" y1="80" x2="480" y2="80" stroke="#e2e8f0" strokeDasharray="3,3" />
            <line x1="40" y1="140" x2="480" y2="140" stroke="#e2e8f0" strokeDasharray="3,3" />
            <line x1="40" y1="170" x2="480" y2="170" stroke="#cbd5e1" />

            {refInfo.min !== undefined && refInfo.max !== undefined && (
              <rect x="40" y="60" width="440" height="70" fill="rgba(11, 110, 117, 0.08)" />
            )}

            {points.map((pt, i) => {
              const x = 80 + i * (360 / Math.max(points.length - 1, 1));
              const y = 170 - Math.min(Math.max((pt.value / 300) * 140, 20), 150);
              const nextPt = points[i + 1];
              const nextX = 80 + (i + 1) * (360 / Math.max(points.length - 1, 1));
              const nextY = nextPt ? 170 - Math.min(Math.max((nextPt.value / 300) * 140, 20), 150) : 0;
              const isAbn = ["low", "high", "abnormal"].includes(pt.interp.toLowerCase());

              return (
                <g key={i}>
                  {nextPt && (
                    <line x1={x} y1={y} x2={nextX} y2={nextY} stroke="#0B6E75" strokeWidth="2" />
                  )}
                  <circle cx={x} cy={y} r="4.5" fill={isAbn ? "#e11d48" : "#0B6E75"} stroke="#ffffff" strokeWidth="2" />
                  <text
                    x={x}
                    y={y - 9}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fill={isAbn ? "#be123c" : "#0f172a"}
                    style={{ fontVariantNumeric: "tabular-nums lining-nums" }}
                  >
                    {pt.value} {pt.unit}
                  </text>
                  <text
                    x={x}
                    y="188"
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748b"
                    style={{ fontVariantNumeric: "tabular-nums lining-nums" }}
                  >
                    {pt.date}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              height: "32px",
              padding: "0 16px",
              borderRadius: "4px",
              background: "#ffffff",
              border: "1px solid #cbd5e1",
              fontSize: "12px",
              fontWeight: 500,
              color: "#334155",
              cursor: "pointer",
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ==========================================

// ==========================================
// MODAL: TEMPLATES (PRACTICE & MY TEMPLATES)
// ==========================================
export function TemplatesModal({
  labCatalogs,
  labTemplates,
  onClose,
  onAdd,
}: {
  labCatalogs: Row[];
  labTemplates: Row[];
  onClose: () => void;
  onAdd: (tests: { labName: string; testName: string }[]) => void;
}) {
  const practiceList = useMemo(() => [
    "AFB Sputum",
    "Allergy Profile",
    "Anemia Profile",
    "Blood Group",
    "eGFR",
    "Heart Failure Plus",
    "HUH - EECP Routine",
    "HUH - EECP Routine Out",
    "HUH-Cardio Diabetic",
    "HUH-CD Diabetic Routine",
    "HUH-CD-Diabetic",
    "Lab Orders",
    "Master Health Checkup",
  ], []);

  const [selectedTemplateName, setSelectedTemplateName] = useState("HUH-Cardio Diabetic");
  const [testSearch, setTestSearch] = useState("");
  const [selectedTests, setSelectedTests] = useState<Record<string, boolean>>({});

  const activeTemplateData = useMemo(() => {
    const found = labTemplates.find((t) => t.name === selectedTemplateName);
    if (found?.content) {
      try {
        return JSON.parse(found.content);
      } catch { }
    }
    if (selectedTemplateName === "HUH-Cardio Diabetic") {
      return {
        category: "HUH-Cardio Diabetic",
        tests: [
          "HUH-CD-Bone Marker",
          "HUH-CD-Cardiac Risk Marker",
          "HUH-CD-Complete Hemogram",
          "HUH-CD-Diabetes",
          "HUH-CD-Electrolytes",
          "HUH-CD-Free Thyroid",
          "HUH-CD-Gout Marker",
          "HUH-CD-Iron Deficiency Profile",
          "HUH-CD-Kidney Microvascular",
          "HUH-CD-Lipid Profile",
          "HUH-CD-Liver Function Test",
          "HUH-CD-Pancreas Profile",
          "HUH-CD-Renal Function Test",
          "HUH-CD-Trace Micronutrients",
          "HUH-CD-Urine Routine",
          "HUH-CD-Vitamins",
        ],
      };
    }
    if (selectedTemplateName === "AFB Sputum") {
      return { category: "Microbiology", tests: ["AFB Suptum"] };
    }
    return {
      category: selectedTemplateName,
      tests: ["Test Panel A", "Test Panel B", "Test Panel C"],
    };
  }, [selectedTemplateName, labTemplates]);

  const testList: string[] = activeTemplateData.tests || [];
  const categoryName: string = activeTemplateData.category || selectedTemplateName;

  const filteredTests = useMemo(() => {
    if (!testSearch.trim()) return testList;
    return testList.filter((t) => t.toLowerCase().includes(testSearch.toLowerCase()));
  }, [testList, testSearch]);

  const handleToggleTest = (name: string) => {
    setSelectedTests((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const allChecked = filteredTests.length > 0 && filteredTests.every((t) => !!selectedTests[t]);
  const handleToggleAll = () => {
    const nextState = !allChecked;
    const update = { ...selectedTests };
    filteredTests.forEach((t) => {
      update[t] = nextState;
    });
    setSelectedTests(update);
  };

  const handleAddClicked = () => {
    const toAdd = testList
      .filter((t) => !!selectedTests[t])
      .map((t) => ({ labName: categoryName, testName: t }));

    if (toAdd.length === 0) {
      alert("Please select at least one test from the template.");
      return;
    }
    onAdd(toAdd);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.5)",
        zIndex: 250,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "6px",
          width: "900px",
          maxWidth: "95vw",
          height: "560px",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
        }}
      >
        <div
          style={{
            padding: "14px 20px",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ fontSize: "0.85rem", color: "#334155" }}>
            Templates added under &apos;Settings &gt; Templates &gt; Lab Record&apos; are listed here.{" "}
            <a href="#/settings" style={{ color: "#0284c7", textDecoration: "none" }}>
              Create new template
            </a>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Templates Modal"
            style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
          {/* Left Pane: Practice & My Templates */}
          <div
            style={{
              width: "250px",
              borderRight: "1px solid #e2e8f0",
              background: "#f8fafc",
              display: "flex",
              flexDirection: "column",
              overflowY: "auto",
            }}
          >
            <div style={{ padding: "10px 14px", fontWeight: 600, fontSize: "0.85rem", color: "#0f172a" }}>
              Practice Templates
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {practiceList.map((name) => {
                const isActive = selectedTemplateName === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      setSelectedTemplateName(name);
                      setSelectedTests({});
                    }}
                    style={{
                      background: isActive ? "#ffffff" : "transparent",
                      border: "none",
                      borderLeft: isActive ? "3px solid #0d9488" : "3px solid transparent",
                      padding: "8px 14px",
                      textAlign: "left",
                      fontSize: "0.82rem",
                      color: isActive ? "#0d9488" : "#334155",
                      fontWeight: isActive ? 600 : 400,
                      cursor: "pointer",
                    }}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
            <div
              style={{
                padding: "12px 14px 6px",
                fontWeight: 600,
                fontSize: "0.85rem",
                color: "#64748b",
                borderTop: "1px solid #e2e8f0",
                marginTop: "10px",
              }}
            >
              My Templates
            </div>
            <div style={{ padding: "4px 14px 10px", fontSize: "0.78rem", color: "#94a3b8" }}>
              (Personal saved templates)
            </div>
          </div>

          {/* Right Pane: Test Selector */}
          <div style={{ flex: 1, padding: "16px 20px", display: "flex", flexDirection: "column", overflowY: "auto" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "16px",
                paddingBottom: "10px",
                borderBottom: "1px solid #f1f5f9",
              }}
            >
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", fontWeight: 600, cursor: "pointer" }}>
                <input type="checkbox" checked={allChecked} onChange={handleToggleAll} />
                <span>Select All</span>
              </label>

              <div style={{ position: "relative", width: "240px" }}>
                <Search size={14} style={{ position: "absolute", left: "8px", top: "7px", color: "#94a3b8" }} />
                <input
                  type="text"
                  placeholder="Search by Test Name or Code"
                  value={testSearch}
                  onChange={(e) => setTestSearch(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "4px 8px 4px 26px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "4px",
                    fontSize: "0.8rem",
                  }}
                />
              </div>
            </div>

            <div style={{ marginBottom: "14px" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.88rem", fontWeight: 600, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={allChecked}
                  onChange={handleToggleAll}
                />
                <span style={{ color: "#0f172a" }}>{categoryName}</span>
              </label>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "12px 16px",
                fontSize: "0.82rem",
              }}
            >
              {filteredTests.map((tName) => {
                const checked = !!selectedTests[tName];
                return (
                  <label
                    key={tName}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "7px",
                      cursor: "pointer",
                      lineHeight: "1.25",
                      color: checked ? "#0f172a" : "#334155",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleTest(tName)}
                      style={{ marginTop: "2px" }}
                    />
                    <span>{tName}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <div
          style={{
            padding: "12px 20px",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "flex-end",
            gap: "10px",
          }}
        >
          <button
            type="button"
            onClick={handleAddClicked}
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
            Add
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel Templates Modal"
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
    </div>
  );
}

// ==========================================
