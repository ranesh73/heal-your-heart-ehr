import { Row } from "../../api";

// Known standard laboratory reference ranges dictionary for auto-population (matching CharmHealth compendium)
export const KNOWN_LAB_RANGES: Record<string, { min?: number; max?: number; text?: string; unit?: string }> = {
  // Electrolytes & Minerals
  "calcium": { min: 8.6, max: 10.2, unit: "mg/dL" },
  "magnesium": { min: 1.6, max: 2.6, unit: "mg/dL" },
  "phosphorous": { min: 2.5, max: 4.5, unit: "mg/dL" },
  "sodium": { min: 135.0, max: 145.0, unit: "mEq/L" },
  "potassium": { min: 3.5, max: 5.0, unit: "mEq/L" },
  "pottasium": { min: 3.5, max: 5.0, unit: "mEq/L" },
  "chloride": { min: 96.0, max: 106.0, unit: "mEq/L" },
  "bicarbonate": { min: 22.0, max: 29.0, unit: "mEq/L" },

  // Iron Profile (matching Frame 14)
  "serum iron": { min: 65.0, max: 174.0, text: "Male: 65-174", unit: "ug/dL" },
  "serum ferritin": { min: 24.0, max: 336.0, text: "Male: 24-336", unit: "ng/ml" },
  "total iron binding capacity": { min: 225.0, max: 535.0, text: "Male: 225-535", unit: "ug/dL" },
  "transferrin saturation": { min: 20.0, max: 50.0, unit: "%" },

  // Renal Function (matching Frame 24)
  "blood urea nitrogen": { min: 7.0, max: 20.0, unit: "mg/dL" },
  "bun-blood urea nitrogen": { min: 7.0, max: 20.0, unit: "mg/dL" },
  "creatinine": { min: 0.7, max: 1.3, unit: "mg/dL" },
  "creatinine serum": { min: 0.7, max: 1.3, unit: "mg/dL" },
  "urea serum": { min: 13.0, max: 43.0, unit: "mg/dL" },
  "urea": { min: 13.0, max: 43.0, unit: "mg/dL" },
  "bun/sr.creatinine ratio": { min: 9.1, max: 23.1, unit: "Ratio" },
  "bun / sr. creatinine ratio": { min: 9.1, max: 23.1, unit: "Ratio" },
  "bun creatinine ratio": { min: 9.1, max: 23.1, unit: "Ratio" },
  "uric acid": { min: 4.2, max: 7.3, unit: "mg/dL" },
  "egfr": { min: 60.0, text: "less than 60 is abnormal", unit: "ml/min/1.73m2" },
  "cystain c": { min: 0.5, max: 1.0, unit: "mg/dl" },
  "cystatin c": { min: 0.5, max: 1.0, unit: "mg/dl" },
  "urine microalbumin": { text: "< 30 mg/L", unit: "mg/L" },
  "urine creatinine": { min: 22.0, max: 328.0, text: "22-328 mg/dL", unit: "mg/dL" },
  "micro albumin creatinine ratio": { text: "< 30 mg/g", unit: "mg/g" },

  // Lipid Profile (matching Frame 20)
  "total cholesterol": { min: 130.0, max: 200.0, unit: "mg/dL" },
  "hdl cholesterol": { min: 40.0, max: 60.0, unit: "mg/dL" },
  "ldl cholesterol": { min: 0.0, max: 100.0, unit: "mg/dL" },
  "vldl cholesterol": { min: 2.0, max: 30.0, unit: "mg/dL" },
  "triglyceride": { min: 50.0, max: 150.0, unit: "mg/dL" },
  "triglycerides": { min: 50.0, max: 150.0, unit: "mg/dL" },
  "tc / hdl ratio": { min: 3.0, max: 5.0, unit: "Ratio" },
  "ldl / hdl ratio": { min: 1.5, max: 3.5, unit: "Ratio" },

  // Complete Hemogram / CBC
  "haemoglobin": { min: 13.0, max: 17.0, unit: "g/dL" },
  "haemoglobin-hb": { min: 13.0, max: 17.0, unit: "g/dL" },
  "hemoglobin": { min: 13.0, max: 17.0, unit: "g/dL" },
  "hematocrit(pcv)": { min: 30.0, max: 40.0, unit: "%" },
  "pcv": { min: 30.0, max: 40.0, unit: "%" },
  "total wbc count": { min: 4000.0, max: 10000.0, unit: "cells/cumm" },
  "neutrophils": { min: 40.0, max: 80.0, unit: "%" },
  "lymphocytes": { min: 20.0, max: 40.0, unit: "%" },
  "eosinophils": { min: 1.0, max: 6.0, unit: "%" },
  "monocytes": { min: 2.0, max: 10.0, unit: "%" },
  "basophils": { text: "<2", unit: "%" },
  "platelet count": { min: 150000, max: 450000, unit: "cells/cumm" },
  "red cell distribution width sd": { min: 39.0, max: 46.0, unit: "fL" },
  "red cell distribution width cv": { min: 11.5, max: 14.5, unit: "%" },

  // Cardiac Biomarkers & Risk Markers
  "cardiac troponin i": { min: 0.0, max: 0.04, text: "< 0.04 ng/mL", unit: "ng/mL" },
  "nt-probnp": { min: 0.0, max: 125.0, text: "< 125 pg/mL", unit: "pg/mL" },
  "hs c-reactive protein": { text: "<1.0 mg/L (Low Risk)", unit: "mg/L" },
  "hs c-reactive protein (hscrp)": { text: "<1.0 mg/L (Low Risk)", unit: "mg/L" },
  "hs-crp": { text: "<1.0 mg/L (Low Risk)", unit: "mg/L" },
  "apolipoprotein-a1": { min: 111.0, max: 184.0, unit: "mg/dL" },
  "apolipoprotein-b": { min: 81.0, max: 156.0, unit: "mg/dL" },
  "apo b/apo a1 ratio": { min: 0.35, max: 1.0, unit: "Ratio" },
  "apob/apo a1 ratio": { min: 0.35, max: 1.0, unit: "Ratio" },
  "lipoprotein": { text: "<30 mg/dL", unit: "mg/dL" },
  "lipoprotein-a": { text: "<30 mg/dL", unit: "mg/dL" },
  "homocysteine": { min: 5.0, max: 15.0, unit: "umol/L" },

  // Diabetes & Metabolic
  "fasting blood sugar": { min: 70.0, max: 100.0, unit: "mg/dL" },
  "postprandial blood sugar": { min: 70.0, max: 140.0, unit: "mg/dL" },
  "postprandial sugar": { min: 70.0, max: 140.0, unit: "mg/dL" },
  "hba1c": { min: 4.0, max: 5.6, unit: "%" },
  "average blood glucose": { min: 70.0, max: 126.0, unit: "mg/dL" },

  // Thyroid Function Profile
  "tsh": { min: 0.4, max: 4.2, unit: "uIU/mL" },
  "free t3": { min: 2.3, max: 4.2, unit: "pg/mL" },
  "free t4": { min: 0.8, max: 1.8, unit: "ng/dL" },

  // Liver Function Profile (LFT)
  "total bilirubin": { min: 0.2, max: 1.2, unit: "mg/dL" },
  "direct bilirubin": { min: 0.0, max: 0.3, unit: "mg/dL" },
  "sgot / ast": { min: 10.0, max: 40.0, unit: "U/L" },
  "sgpt / alt": { min: 7.0, max: 56.0, unit: "U/L" },
  "alkaline phosphatase": { min: 44.0, max: 147.0, unit: "U/L" },
  "total protein": { min: 6.0, max: 8.3, unit: "g/dL" },
  "albumin serum": { min: 3.5, max: 5.5, unit: "g/dL" },
};

// Default panel analytes mapping for comprehensive compendium fallback
const DEFAULT_PANEL_PARAMETERS: Record<string, { name: string; unit: string; minRef?: number; maxRef?: number; textRef?: string }[]> = {
  "iron profile": [
    { name: "Serum Iron", unit: "ug/dL", minRef: 65, maxRef: 174, textRef: "Male: 65-174" },
    { name: "Serum Ferritin", unit: "ng/ml", minRef: 24, maxRef: 336, textRef: "Male: 24-336" },
    { name: "Total Iron Binding Capacity", unit: "ug/dL", minRef: 225, maxRef: 535, textRef: "Male: 225-535" },
    { name: "Transferrin Saturation", unit: "%", minRef: 20, maxRef: 50 },
  ],
  "renal function": [
    { name: "Blood Urea Nitrogen", unit: "mg/dL", minRef: 7, maxRef: 20 },
    { name: "Creatinine Serum", unit: "mg/dL", minRef: 0.7, maxRef: 1.3 },
    { name: "Urea Serum", unit: "mg/dL", minRef: 13, maxRef: 43 },
    { name: "BUN/Sr.Creatinine Ratio", unit: "Ratio", minRef: 9.1, maxRef: 23.1 },
    { name: "Uric Acid", unit: "mg/dL", minRef: 4.2, maxRef: 7.3 },
    { name: "eGFR", unit: "ml/min/1.73m2", minRef: 60, textRef: "less than 60 is abnormal" },
    { name: "Cystain C", unit: "mg/dl", minRef: 0.5, maxRef: 1.0 },
  ],
  "lipid profile": [
    { name: "Total Cholesterol", unit: "mg/dL", minRef: 130, maxRef: 200 },
    { name: "HDL Cholesterol", unit: "mg/dL", minRef: 40, maxRef: 60 },
    { name: "LDL Cholesterol", unit: "mg/dL", maxRef: 100 },
    { name: "VLDL Cholesterol", unit: "mg/dL", minRef: 2, maxRef: 30 },
    { name: "Triglycerides", unit: "mg/dL", minRef: 50, maxRef: 150 },
  ],
  "complete hemogram": [
    { name: "Haemoglobin", unit: "g/dL", minRef: 13.0, maxRef: 17.0 },
    { name: "Hematocrit(PCV)", unit: "%", minRef: 30.0, maxRef: 40.0 },
    { name: "Total WBC Count", unit: "cells/cumm", minRef: 4000, maxRef: 10000 },
    { name: "Neutrophils", unit: "%", minRef: 40, maxRef: 80 },
    { name: "Lymphocytes", unit: "%", minRef: 20, maxRef: 40 },
    { name: "Eosinophils", unit: "%", minRef: 1, maxRef: 6 },
    { name: "Monocytes", unit: "%", minRef: 2, maxRef: 10 },
    { name: "Basophils", unit: "%", textRef: "<2" },
    { name: "Platelet Count", unit: "cells/cumm", minRef: 150000, maxRef: 450000 },
    { name: "Red Cell Distribution Width SD", unit: "fL", minRef: 39, maxRef: 46 },
    { name: "Red Cell Distribution Width CV", unit: "%", minRef: 11.5, maxRef: 14.5 },
  ],
  "electrolytes": [
    { name: "Sodium", unit: "mEq/L", minRef: 135, maxRef: 145 },
    { name: "Potassium", unit: "mEq/L", minRef: 3.5, maxRef: 5.0 },
    { name: "Chloride", unit: "mEq/L", minRef: 96, maxRef: 106 },
    { name: "Bicarbonate", unit: "mEq/L", minRef: 22, maxRef: 29 },
  ],
  "bone marker": [
    { name: "Calcium", unit: "mg/dL", minRef: 8.6, maxRef: 10.2 },
    { name: "Magnesium", unit: "mg/dL", minRef: 1.6, maxRef: 2.6 },
    { name: "Phosphorous", unit: "mg/dL", minRef: 2.5, maxRef: 4.5 },
  ],
  "cardiac risk marker": [
    { name: "Cardiac Troponin I", unit: "ng/mL", maxRef: 0.04, textRef: "< 0.04 ng/mL" },
    { name: "NT-proBNP", unit: "pg/mL", maxRef: 125, textRef: "< 125 pg/mL" },
    { name: "hs-CRP", unit: "mg/L", maxRef: 1.0, textRef: "< 1.0 mg/L (Low Risk)" },
    { name: "Apolipoprotein-A1", unit: "mg/dL", minRef: 111, maxRef: 184 },
    { name: "Apolipoprotein-B", unit: "mg/dL", minRef: 81, maxRef: 156 },
    { name: "Apo B/Apo A1 Ratio", unit: "Ratio", minRef: 0.35, maxRef: 1.0 },
    { name: "Lipoprotein-A", unit: "mg/dL", textRef: "<30 mg/dL" },
    { name: "Homocysteine", unit: "umol/L", minRef: 5, maxRef: 15 },
  ],
  "diabetic": [
    { name: "Fasting Blood Sugar", unit: "mg/dL", minRef: 70, maxRef: 100 },
    { name: "Postprandial Blood Sugar", unit: "mg/dL", minRef: 70, maxRef: 140 },
    { name: "HbA1c", unit: "%", minRef: 4.0, maxRef: 5.6 },
  ],
  "thyroid": [
    { name: "TSH", unit: "uIU/mL", minRef: 0.4, maxRef: 4.2 },
    { name: "Free T3", unit: "pg/mL", minRef: 2.3, maxRef: 4.2 },
    { name: "Free T4", unit: "ng/dL", minRef: 0.8, maxRef: 1.8 },
  ],
  "liver function": [
    { name: "Total Bilirubin", unit: "mg/dL", minRef: 0.2, maxRef: 1.2 },
    { name: "Direct Bilirubin", unit: "mg/dL", minRef: 0.0, maxRef: 0.3 },
    { name: "SGOT / AST", unit: "U/L", minRef: 10, maxRef: 40 },
    { name: "SGPT / ALT", unit: "U/L", minRef: 7, maxRef: 56 },
    { name: "Alkaline Phosphatase", unit: "U/L", minRef: 44, maxRef: 147 },
    { name: "Total Protein", unit: "g/dL", minRef: 6.0, maxRef: 8.3 },
    { name: "Albumin Serum", unit: "g/dL", minRef: 3.5, maxRef: 5.5 },
  ],
};

export interface AnalyteItem {
  name: string;
  result: string;
  unit: string;
  minRef?: number;
  maxRef?: number;
  textRef?: string;
  interpretation: string; // '-', 'Normal', 'Low', 'High', 'Abnormal'
  comments: string;
}

// Helper to resolve primary lab name from order
export function getOrderLabName(order: Row): string {
  if (order.order_metadata) {
    try {
      const meta = JSON.parse(order.order_metadata);
      if (meta.template_name) return meta.template_name;
      if (meta.primary_lab) return meta.primary_lab;
    } catch { }
  }
  if (order.name && order.name.includes(" · ")) {
    return order.name.split(" · ")[0].trim();
  }
  return "HUH-Cardio Diabetic";
}

// Helper to parse tests array from order
export function getOrderTests(order: Row): string[] {
  if (order.order_metadata) {
    try {
      const meta = JSON.parse(order.order_metadata);
      if (Array.isArray(meta.tests) && meta.tests.length > 0) {
        return meta.tests;
      }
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
  return ["Routine Diagnostic Evaluation"];
}

// Helper to resolve parameter definitions for any test with multi-level fallback
export function getTestAnalytes(tName: string, labCatalogs: Row[] = []): AnalyteItem[] {
  const normTarget = tName.toLowerCase().replace(/^(huh\s*[-–—]?\s*|huh-cd-)/i, "").trim();

  // 1. Check catalogs
  const matchedCatalog = labCatalogs.find((c) => {
    const cName = c.name.toLowerCase().replace(/^(huh\s*[-–—]?\s*|huh-cd-)/i, "").trim();
    return cName.includes(normTarget) || normTarget.includes(cName);
  });

  let rawParams: any[] = [];
  if (matchedCatalog?.content) {
    try {
      const parsed = JSON.parse(matchedCatalog.content);
      if (Array.isArray(parsed.parameters) && parsed.parameters.length > 0) {
        rawParams = parsed.parameters.map((p: any) =>
          typeof p === "string" ? { name: p, unit: "" } : p
        );
      }
    } catch { }
  }

  // 2. Check DEFAULT_PANEL_PARAMETERS fallback
  if (rawParams.length === 0) {
    for (const [panelKey, defs] of Object.entries(DEFAULT_PANEL_PARAMETERS)) {
      if (normTarget.includes(panelKey) || panelKey.includes(normTarget)) {
        rawParams = defs;
        break;
      }
    }
  }

  // 3. Fallback to generic analyte if completely unknown
  if (rawParams.length === 0) {
    rawParams = [{ name: tName, unit: "" }];
  }

  return rawParams.map((p) => {
    const pKey = p.name.toLowerCase().trim();
    const refDict = KNOWN_LAB_RANGES[pKey] || {};
    return {
      name: p.name,
      result: "",
      unit: p.unit || refDict.unit || "",
      minRef: refDict.min ?? p.minRef,
      maxRef: refDict.max ?? p.maxRef,
      textRef: refDict.text || p.reference_range || p.textRef || "",
      interpretation: "-",
      comments: "",
    };
  });
}

// Helper to generate & download official Lab Report PDF (matching CharmHealth Frame 32)
export function exportOrderAsPdf(order: Row, patient?: Row, staffList: Row[] = []) {
  const pName = patient ? `${patient.first_name || ""} ${patient.last_name || ""}`.trim() : (order.patient_name || "Patient");
  const pMrn = patient?.mrn || order.patient_mrn || `HYN-MR-${order.patient_id?.slice(0, 6) || "000000"}`;
  const pDob = patient?.dob || order.patient_dob || "1968-01-12";
  const pSex = patient?.sex || order.patient_sex || "Male";
  const doctor = staffList.find((s) => s.id === order.author_id || s.id === order.reviewed_by)?.name || order.ordered_by || "Dr. Ramasamy S";
  const labRef = order.lab_ref || `00020${order.id?.slice(0, 3) || "733"}`;
  const values: any[] = order.values || [];

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${pName}_TestDetails</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; padding: 24px; color: #1e293b; }
    .header { border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
    .title { color: #0f766e; font-size: 20px; font-weight: bold; margin: 0; }
    .subtitle { color: #64748b; font-size: 13px; margin-top: 4px; }
    .meta-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; font-size: 13px; margin-bottom: 20px; }
    .meta-label { color: #64748b; font-size: 11px; text-transform: uppercase; margin-bottom: 2px; }
    .meta-val { font-weight: 600; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 24px; }
    th { background: #f1f5f9; color: #334155; text-align: left; padding: 8px 10px; border-bottom: 1px solid #cbd5e1; font-weight: 600; }
    td { padding: 8px 10px; border-bottom: 1px solid #f1f5f9; }
    .flag-high, .flag-low { color: #dc2626; font-weight: bold; }
    .flag-normal { color: #16a34a; font-weight: 600; }
    .footer { margin-top: 40px; border-top: 1px solid #cbd5e1; padding-top: 16px; display: flex; justify-content: space-between; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="title">HEAL YOUR HEART CLINIC</div>
      <div class="subtitle">Cardiovascular Care & Diagnostics · Neelankarai, Chennai</div>
    </div>
    <div style="text-align: right;">
      <div style="font-weight: 700; color: #0f172a;">LABORATORY TEST REPORT</div>
      <div style="font-size: 12px; color: #64748b;">Ref: ${labRef} · ${order.ordered_date || "Today"}</div>
    </div>
  </div>

  <div class="meta-box">
    <div><div class="meta-label">Patient</div><div class="meta-val">${pName}</div></div>
    <div><div class="meta-label">MRN</div><div class="meta-val">${pMrn}</div></div>
    <div><div class="meta-label">DOB / Sex</div><div class="meta-val">${pDob} (${pSex})</div></div>
    <div><div class="meta-label">Clinician</div><div class="meta-val">${doctor}</div></div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width: 28%;">Test / Parameter</th>
        <th style="width: 16%;">Result</th>
        <th style="width: 14%;">Unit</th>
        <th style="width: 24%;">Reference Range</th>
        <th style="width: 18%;">Interpretation</th>
      </tr>
    </thead>
    <tbody>
      ${values.length === 0 ? `<tr><td colspan="5" style="text-align:center; padding: 20px; color:#94a3b8;">No test values recorded.</td></tr>` :
      values.map((v) => {
        const interp = v.interpretation || "-";
        const isAbn = ["low", "high", "abnormal"].includes(interp.toLowerCase());
        return `<tr>
            <td style="font-weight: 600;">${v.parameter || v.test_name}</td>
            <td class="${isAbn ? 'flag-high' : ''}">${v.value}</td>
            <td style="color:#64748b;">${v.unit || "-"}</td>
            <td style="color:#64748b;">${v.reference_range || "-"}</td>
            <td class="${isAbn ? 'flag-high' : 'flag-normal'}">${interp}</td>
          </tr>`;
      }).join("")
    }
    </tbody>
  </table>

  <div class="footer">
    <div>Report Electronically Generated · Confidential Medical Record</div>
    <div>Approved By: ${doctor}</div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html" });
  const filename = `${pName.replace(/\s+/g, "_")}_TestDetails.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface CharmLabOrdersProps {
  patientId?: string;
  encounterId?: string;
  isGlobal?: boolean;
}
