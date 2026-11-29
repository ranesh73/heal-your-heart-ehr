import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  Calendar,
  Download,
  Edit2,
  FileText,
  Mail,
  MessageSquare,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Upload,
  User,
} from "lucide-react";
import { dateTime, day, Row } from "./api";
import { ClinicalFlowsheets } from "./clinicalFlowsheets";
import { useApp } from "./context";

export function cleanDiagnosisTitle(d: Row): string {
  const desc = (d.description || "").trim();
  const code = (d.code || "").trim();
  if (!code) return desc;
  if (
    desc.toLowerCase().includes(`[${code.toLowerCase()}]`) ||
    desc.toLowerCase().endsWith(code.toLowerCase())
  ) {
    return desc;
  }
  return `${desc} [${code}]`;
}

export function cleanMedicationTitle(m: Row): string {
  const baseName = (m.trade_name || m.name || m.generic_name || "").trim();
  const dose = (m.dose || "").trim();
  const generic = (m.generic_name || "").trim();
  let title = baseName;
  if (dose) {
    const cleanedDose = dose.replace(/\s+/g, "").toLowerCase();
    const cleanedBase = baseName.replace(/\s+/g, "").toLowerCase();
    if (!cleanedBase.includes(cleanedDose)) {
      title = `${title} ${dose}`;
    }
  }
  if (generic && !title.toLowerCase().includes(generic.toLowerCase()) && generic !== baseName) {
    title = `${title} [${generic}]`;
  }
  return title;
}

export function computePatientAge(dob?: string): string {
  if (!dob) return "--";
  const d = new Date(dob);
  if (isNaN(d.getTime())) return "--";
  const n = new Date();
  const years =
    n.getFullYear() -
    d.getFullYear() -
    (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())
      ? 1
      : 0);
  return String(Math.max(0, years));
}

export const DEFAULT_FACESHEET_WIDGETS: Record<string, boolean> = {
  allergies: true,
  medications: true,
  diagnoses: true,
  history: true,
  vitals: true,
  vaccines: true,
  eecp: true,
};

export function loadFaceSheetPrefs(patientId?: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(`hyh_facesheet_prefs_${patientId || "global"}`);
    if (raw) return { ...DEFAULT_FACESHEET_WIDGETS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return { ...DEFAULT_FACESHEET_WIDGETS };
}

/* ============================================================================
   1. DASHBOARD SECTION (Face Sheet, Flowsheet, Treatment Plan, Screening, Timeline)
   ============================================================================ */
export function PatientDashboardSection({
  p,
  chart,
  clinical,
  subTab,
  setSubTab,
  writable,
  onOpenModal,
  onNavigateSection,
}: {
  p: Row;
  chart: Row;
  clinical: boolean;
  subTab: string;
  setSubTab: (tab: string) => void;
  writable: (kind: string) => boolean;
  onOpenModal: (modal: string) => void;
  onNavigateSection: (section: string) => void;
}) {
  const widgetPrefs = useMemo(() => loadFaceSheetPrefs(p.id), [p.id, subTab]);

  const activeAllergies: Row[] = chart.allergies || [];
  const activeMeds: Row[] = (chart.medications || []).filter(
    (m: Row) => m.status !== "discontinued" && !m.is_supplement
  );
  const supplements: Row[] = (chart.medications || []).filter(
    (m: Row) => m.status !== "discontinued" && !!m.is_supplement
  );
  const diagnoses: Row[] = chart.diagnoses || [];
  const historyList: Row[] = chart.history || [];
  const vaccines: Row[] = chart.vaccines || [];
  const latestVital: Row | undefined = (chart.vitals || [])[0];
  const plans: Row[] = chart.plans || [];
  const orders: Row[] = chart.orders || [];

  const computedBmi = (() => {
    if (!latestVital) return "--";
    if (latestVital.bmi) return String(latestVital.bmi);
    if (latestVital.weight_kg && latestVital.height_cm) {
      const hm = Number(latestVital.height_cm) / 100;
      if (hm > 0) return (Number(latestVital.weight_kg) / (hm * hm)).toFixed(1);
    }
    return "--";
  })();

  const screeningRows = useMemo(() => {
    const findLatestOrder = (kw: string) =>
      orders.find((o: Row) => (o.name || "").toLowerCase().includes(kw.toLowerCase()));

    const lipid = findLatestOrder("lipid");
    const ecg = findLatestOrder("ecg");
    const echo = findLatestOrder("echo");
    const hba1c = findLatestOrder("hba1c") || findLatestOrder("diabetes");

    return [
      {
        exam: "Lipid Profile (TC, LDL, HDL, Triglycerides)",
        interval: "Every 6 Months",
        status: lipid ? lipid.status || "Completed" : "Recommended",
        finding: lipid?.result || (lipid ? "Recorded in Lab Records" : "Due / Pending"),
      },
      {
        exam: "12-Lead Resting Electrocardiogram (ECG)",
        interval: "Annual",
        status: ecg ? ecg.status || "Completed" : "Recommended",
        finding: ecg?.result || (ecg ? "Recorded in Images" : "Pending"),
      },
      {
        exam: "2D Echocardiogram / LVEF Evaluation",
        interval: "Annual",
        status: echo ? echo.status || "Completed" : "Recommended",
        finding: echo?.result || (echo ? "Recorded in Images" : "Pending"),
      },
      {
        exam: "Glycated Hemoglobin (HbA1c)",
        interval: "Every 3 Months",
        status: hba1c ? hba1c.status || "Completed" : "Recommended",
        finding: hba1c?.result || (hba1c ? "Recorded in Lab Records" : "Pending"),
      },
    ];
  }, [orders]);

  const timelineItems = useMemo(() => {
    return [
      ...(chart.encounters || []).map((e: Row) => ({
        id: `enc-${e.id}`,
        date: e.created_at,
        type: "Consultation",
        title: e.visit_type || "Clinical Consultation",
        detail: e.chief_complaint || e.status || "",
      })),
      ...(chart.appointments || []).map((a: Row) => ({
        id: `apt-${a.id}`,
        date: a.start_at || a.created_at,
        type: "Appointment",
        title: a.visit_type || "Scheduled Visit",
        detail: a.status || "",
      })),
      ...(chart.orders || []).map((o: Row) => ({
        id: `ord-${o.id}`,
        date: o.ordered_date || o.created_at,
        type: o.kind === "Image" || o.kind === "Imaging" ? "Imaging" : "Lab",
        title: o.name,
        detail: o.status || "",
      })),
      ...(chart.documents || []).map((d: Row) => ({
        id: `doc-${d.id}`,
        date: d.created_at,
        type: "Document",
        title: d.title || d.filename || "Uploaded Document",
        detail: "",
      })),
    ].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  }, [chart]);

  const availableTabs = [
    "Face Sheet",
    ...(clinical ? ["Flowsheet"] : []),
    "Treatment Plan",
    "Health Screening",
    "Timeline",
  ];

  function handleDownloadSummary() {
    const summaryText = [
      "PATIENT SUMMARY - HEAL YOUR HEART EHR",
      `Name: ${p.name}`,
      `MRN: ${p.mrn || p.record_number || "--"}`,
      `DOB: ${p.dob || "--"} (${computePatientAge(p.dob)} yrs / ${p.sex || p.gender || "--"})`,
      `Phone: ${p.phone || "N/A"}`,
      `Email: ${p.email || "N/A"}`,
      "",
      "ACTIVE DIAGNOSES:",
      diagnoses.map((d) => `- ${cleanDiagnosisTitle(d)}`).join("\n") || "None",
      "",
      "CURRENT MEDICATIONS:",
      activeMeds
        .map((m) => `- ${cleanMedicationTitle(m)} : ${m.maen || m.frequency || ""}`)
        .join("\n") || "None",
      "",
      "ALLERGIES:",
      activeAllergies
        .map((a) => `- ${a.substance || a.allergen} (${a.severity || ""})`)
        .join("\n") || "None",
      "",
      "RECENT VITALS:",
      (chart.vitals || [])
        .slice(0, 3)
        .map(
          (v: Row) =>
            `- ${v.created_at ? dateTime(v.created_at) : ""}: BP ${v.bp_sys}/${v.bp_dia} mmHg, HR ${v.pulse_bpm} bpm, SpO2 ${v.spo2_pct}%`
        )
        .join("\n") || "None",
    ].join("\n");

    const blob = new Blob([summaryText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `patient_summary_${p.mrn || p.name}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Header + Segmented Tabs */}
      <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <h2 className="text-[16px] font-semibold text-slate-900">Summary</h2>
          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-md">
            {availableTabs.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={subTab === t}
                onClick={() => setSubTab(t)}
                className={`px-3 py-1 rounded text-[12.5px] font-medium transition-colors cursor-pointer ${
                  subTab === t
                    ? "bg-white text-[#0B6E75] font-semibold shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[12px] font-medium cursor-pointer"
          >
            <Printer size={13} />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSummary}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[12px] font-medium cursor-pointer"
          >
            <Download size={13} />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection("Customize")}
            className="h-7 px-2.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[12px] font-medium cursor-pointer"
          >
            Customize
          </button>
        </div>
      </div>

      {/* FACE SHEET */}
      {subTab === "Face Sheet" && (
        <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {/* Left Column */}
          <div className="space-y-4">
            {widgetPrefs.allergies && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-slate-800">
                    Allergies ({activeAllergies.length})
                  </span>
                  {writable("allergies") && (
                    <button
                      type="button"
                      onClick={() => onOpenModal("allergies")}
                      className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                    >
                      + Add
                    </button>
                  )}
                </div>
                <div className="divide-y divide-slate-100">
                  {activeAllergies.length === 0 ? (
                    <div className="px-4 py-4 text-[12.5px] text-slate-400">No allergies recorded.</div>
                  ) : (
                    activeAllergies.map((a) => (
                      <div key={a.id} className="px-4 py-2.5 flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[13px] font-medium text-rose-700">
                            {a.substance || a.allergen || "Allergen"}
                          </div>
                          <div className="text-[11.5px] text-slate-500 mt-0.5">
                            {a.reaction || "Verified in chart"}
                            {a.severity ? ` · ${a.severity}` : ""}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium capitalize">
                          {a.status || "active"}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {widgetPrefs.medications && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onNavigateSection("Medications")}
                    className="text-[12.5px] font-semibold text-slate-800 hover:text-[#0B6E75] cursor-pointer"
                  >
                    Active Medications ({activeMeds.length})
                  </button>
                  {writable("medications") && (
                    <button
                      type="button"
                      onClick={() => onOpenModal("medications")}
                      className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                    >
                      + Prescribe
                    </button>
                  )}
                </div>
                <div className="divide-y divide-slate-100">
                  {activeMeds.length === 0 ? (
                    <div className="px-4 py-4 text-[12.5px] text-slate-400">
                      No active medications.
                    </div>
                  ) : (
                    activeMeds.map((m) => (
                      <div key={m.id} className="px-4 py-2.5">
                        <div className="text-[13px] font-medium text-slate-900">
                          {cleanMedicationTitle(m)}
                        </div>
                        <div className="text-[11.5px] text-slate-500 mt-0.5">
                          {m.maen || m.frequency || "1 - 0 - 0"} · {m.duration || "Ongoing"}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {supplements.length > 0 && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-slate-800">
                    Supplements ({supplements.length})
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {supplements.map((s) => (
                    <div key={s.id} className="px-4 py-2 text-[12.5px] text-slate-800">
                      {cleanMedicationTitle(s)}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {widgetPrefs.vitals && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onNavigateSection("Vitals")}
                    className="text-[12.5px] font-semibold text-slate-800 hover:text-[#0B6E75] cursor-pointer"
                  >
                    Latest Vitals
                  </button>
                  {writable("vitals") && (
                    <button
                      type="button"
                      onClick={() => onOpenModal("vitals")}
                      className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                    >
                      + Record
                    </button>
                  )}
                </div>
                {latestVital ? (
                  <div className="p-3.5 grid grid-cols-4 gap-2 text-center">
                    <div className="p-2 rounded bg-slate-50 border border-slate-100">
                      <div className="text-[10.5px] text-slate-500 uppercase">BP</div>
                      <div className="text-[13px] font-semibold text-slate-900 tabular-nums mt-0.5">
                        {latestVital.bp_sys && latestVital.bp_dia
                          ? `${latestVital.bp_sys}/${latestVital.bp_dia}`
                          : "--"}
                      </div>
                    </div>
                    <div className="p-2 rounded bg-slate-50 border border-slate-100">
                      <div className="text-[10.5px] text-slate-500 uppercase">Pulse</div>
                      <div className="text-[13px] font-semibold text-slate-900 tabular-nums mt-0.5">
                        {latestVital.pulse_bpm ? `${latestVital.pulse_bpm} bpm` : "--"}
                      </div>
                    </div>
                    <div className="p-2 rounded bg-slate-50 border border-slate-100">
                      <div className="text-[10.5px] text-slate-500 uppercase">SpO₂</div>
                      <div className="text-[13px] font-semibold text-slate-900 tabular-nums mt-0.5">
                        {latestVital.spo2_pct ? `${latestVital.spo2_pct}%` : "--"}
                      </div>
                    </div>
                    <div className="p-2 rounded bg-slate-50 border border-slate-100">
                      <div className="text-[10.5px] text-slate-500 uppercase">BMI</div>
                      <div className="text-[13px] font-semibold text-slate-900 tabular-nums mt-0.5">
                        {computedBmi}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="px-4 py-4 text-[12.5px] text-slate-400">No vitals recorded.</div>
                )}
              </div>
            )}
          </div>

          {/* Right Column */}
          <div className="space-y-4">
            {widgetPrefs.diagnoses && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onNavigateSection("Diagnoses")}
                    className="text-[12.5px] font-semibold text-slate-800 hover:text-[#0B6E75] cursor-pointer"
                  >
                    Active Diagnoses ({diagnoses.length})
                  </button>
                  {writable("diagnoses") && (
                    <button
                      type="button"
                      onClick={() => onOpenModal("diagnoses")}
                      className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                    >
                      + Add
                    </button>
                  )}
                </div>
                <div className="divide-y divide-slate-100">
                  {diagnoses.length === 0 ? (
                    <div className="px-4 py-4 text-[12.5px] text-slate-400">No diagnoses recorded.</div>
                  ) : (
                    diagnoses.map((d) => (
                      <div key={d.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium text-slate-900">
                          {cleanDiagnosisTitle(d)}
                        </span>
                        <span className="text-[11.5px] text-slate-500 tabular-nums shrink-0">
                          {d.created_at ? day(d.created_at) : d.onset_date ? day(d.onset_date) : "--"}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {widgetPrefs.history && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-slate-800">
                    Medical &amp; Surgical History ({historyList.length})
                  </span>
                  {writable("history") && (
                    <button
                      type="button"
                      onClick={() => onOpenModal("history")}
                      className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                    >
                      + Add
                    </button>
                  )}
                </div>
                <div className="divide-y divide-slate-100">
                  {historyList.length === 0 ? (
                    <div className="px-4 py-4 text-[12.5px] text-slate-400">No history recorded.</div>
                  ) : (
                    historyList.map((h) => (
                      <div key={h.id} className="px-4 py-2.5 text-[12.5px] text-slate-700">
                        <span className="font-semibold text-[#0B6E75]">
                          {h.category || "Medical"}:{" "}
                        </span>
                        <span>{h.content || h.description}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {widgetPrefs.vaccines && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onNavigateSection("Vaccines")}
                    className="text-[12.5px] font-semibold text-slate-800 hover:text-[#0B6E75] cursor-pointer"
                  >
                    Immunizations ({vaccines.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateSection("Vaccines")}
                    className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                  >
                    View all →
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {vaccines.length === 0 ? (
                    <div className="px-4 py-4 text-[12.5px] text-slate-400">
                      No immunizations recorded.
                    </div>
                  ) : (
                    vaccines.slice(0, 4).map((v) => (
                      <div key={v.id} className="px-4 py-2 flex items-center justify-between gap-2 text-[12.5px]">
                        <span className="font-medium text-slate-800 truncate">
                          {v.name || v.vaccine_name || "Vaccine"}
                        </span>
                        <span className="text-[11.5px] text-slate-500 tabular-nums shrink-0">
                          {v.administered_at
                            ? day(v.administered_at)
                            : v.created_at
                            ? day(v.created_at)
                            : "--"}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {widgetPrefs.eecp && plans.length > 0 && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-slate-800">
                    EECP Treatment Plan
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateSection("EECP Treatment")}
                    className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                  >
                    Open →
                  </button>
                </div>
                <div className="p-3.5 space-y-2">
                  {plans.map((pl) => (
                    <div key={pl.id} className="text-[12.5px]">
                      <div className="flex items-center justify-between font-medium text-slate-800">
                        <span>{pl.program || "35-Hour EECP Course"}</span>
                        <span className="text-[#0B6E75] font-semibold tabular-nums">
                          {pl.completed || 0} / {pl.session_count || 35} sessions
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === "Flowsheet" && (
        <div className="p-4">
          <ClinicalFlowsheets patientId={p.id} writable={clinical} />
        </div>
      )}

      {subTab === "Treatment Plan" && (
        <div className="p-5 space-y-3">
          {plans.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-slate-400">
              No active EECP treatment plan. Enroll the patient from the EECP Treatment tab.
            </div>
          ) : (
            plans.map((pl) => (
              <div
                key={pl.id}
                className="p-4 rounded-md border border-slate-200 bg-slate-50/50 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-semibold text-slate-900">
                    {pl.program || "EECP · 35-session course"}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold capitalize">
                    {pl.status || "Draft"}
                  </span>
                </div>
                <div className="text-[12.5px] text-slate-600 tabular-nums">
                  Completed: <strong>{pl.completed || 0} of {pl.session_count || 35} sessions</strong>
                  {" · "}Start Date: {pl.start_date ? day(pl.start_date) : "--"}
                </div>
                <progress
                  max={pl.session_count || 35}
                  value={pl.completed || 0}
                  className="w-full h-2 rounded"
                />
                <div>
                  <button
                    type="button"
                    onClick={() => onNavigateSection("EECP Treatment")}
                    className="h-8 px-3 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer"
                  >
                    Open Daily Treatment Chart
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "Health Screening" && (
        <div className="overflow-visible">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/40 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide">
                <th className="py-2.5 px-5">Screening Evaluation</th>
                <th className="py-2.5 px-4">Interval</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-5">Latest Finding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {screeningRows.map((row) => (
                <tr key={row.exam} className="hover:bg-slate-50/60">
                  <td className="py-3 px-5 font-medium text-slate-900">{row.exam}</td>
                  <td className="py-3 px-4 text-slate-600">{row.interval}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold capitalize">
                      {row.status}
                    </span>
                  </td>
                  <td className="py-3 px-5 text-slate-600 line-clamp-1">{row.finding}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === "Timeline" && (
        <div className="p-5">
          {timelineItems.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-slate-400">
              No longitudinal care events recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
              {timelineItems.map((item) => (
                <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
                        {item.type}
                      </span>
                      <span className="text-[13px] font-medium text-slate-900 truncate">
                        {item.title}
                      </span>
                    </div>
                    {item.detail && (
                      <div className="text-[11.5px] text-slate-500 mt-0.5 capitalize">
                        {item.detail}
                      </div>
                    )}
                  </div>
                  <span className="text-[12px] text-slate-500 tabular-nums shrink-0">
                    {item.date ? day(item.date) : "--"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   2. PATIENT DETAILS & PHR PORTAL ACCESS
   ============================================================================ */
export function PatientDetailsSection({
  p,
  writableEdit,
  phrAccessData,
  phrActionLoading,
  onEnablePhr,
  onResetPhrPassword,
  onRevokePhrAccess,
  onEditDemographics,
}: {
  p: Row;
  writableEdit: boolean;
  phrAccessData?: Row;
  phrActionLoading: boolean;
  onEnablePhr: (email?: string) => void;
  onResetPhrPassword: () => void;
  onRevokePhrAccess: () => void;
  onEditDemographics: () => void;
}) {
  const { staff } = useApp();
  const age = computePatientAge(p.dob);
  const fullAddress =
    [p.address, p.area, p.city, p.state, p.postal_code].filter(Boolean).join(", ") || "--";
  const clinicianName =
    staff.find((s) => s.id === p.provider_id)?.name || "Unassigned";

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-slate-900">
          Patient Details &amp; Demographics
        </h2>
        {writableEdit && (
          <button
            type="button"
            onClick={onEditDemographics}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium cursor-pointer"
          >
            <Edit2 size={13.5} />
            <span>Edit Demographics</span>
          </button>
        )}
      </div>

      <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-5 text-[13px]">
        <div className="border border-slate-200 rounded-md p-4 space-y-3">
          <div className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-500 pb-2 border-b border-slate-100">
            Identity &amp; Contact
          </div>
          <div className="grid grid-cols-3 gap-2">
            <span className="text-slate-500">Full Name</span>
            <span className="col-span-2 font-semibold text-slate-900">{p.name}</span>

            <span className="text-slate-500">Patient ID / MRN</span>
            <span className="col-span-2 font-mono font-medium text-slate-800">
              {p.mrn || p.record_number || "--"}
            </span>

            <span className="text-slate-500">Date of Birth</span>
            <span className="col-span-2 text-slate-800 tabular-nums">
              {p.dob ? day(p.dob) : "--"} ({age} yrs · {p.sex || p.gender || "--"})
            </span>

            <span className="text-slate-500">Phone</span>
            <span className="col-span-2 text-slate-800 tabular-nums">{p.phone || "--"}</span>

            <span className="text-slate-500">Address</span>
            <span className="col-span-2 text-slate-700">{fullAddress}</span>
          </div>
        </div>

        <div className="border border-slate-200 rounded-md p-4 space-y-3">
          <div className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-500 pb-2 border-b border-slate-100">
            Clinical Assignment &amp; Patient Portal
          </div>
          <div className="grid grid-cols-3 gap-2">
            <span className="text-slate-500">Email</span>
            <span className="col-span-2 text-slate-800">{p.email || "--"}</span>

            <span className="text-slate-500">Emergency Contact</span>
            <span className="col-span-2 text-slate-800">
              {p.emergency_name
                ? `${p.emergency_name} (${p.emergency_phone || "No phone"})`
                : "--"}
            </span>

            <span className="text-slate-500">Attending Clinician</span>
            <span className="col-span-2 font-medium text-slate-900">{clinicianName}</span>

            <span className="text-slate-500">Residency Type</span>
            <span className="col-span-2 text-slate-800">{p.residency || "Domestic"}</span>

            <span className="text-slate-500">Registered On</span>
            <span className="col-span-2 text-slate-800 tabular-nums">
              {p.created_at ? day(p.created_at) : "--"}
            </span>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-slate-600">PHR Patient Portal</span>
            {!phrAccessData?.enabled ? (
              <button
                type="button"
                disabled={phrActionLoading}
                onClick={() => onEnablePhr(p.email)}
                className="h-8 px-3 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {phrActionLoading ? "Enabling..." : "Enable PHR Access"}
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                  PHR Active
                </span>
                <button
                  type="button"
                  disabled={phrActionLoading}
                  onClick={onResetPhrPassword}
                  className="text-[#0B6E75] font-medium hover:underline cursor-pointer"
                >
                  Reset Password
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  disabled={phrActionLoading}
                  onClick={onRevokePhrAccess}
                  className="text-rose-600 font-medium hover:underline cursor-pointer"
                >
                  Revoke
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   3. DIAGNOSES, ALLERGIES, DOCUMENTS, APPOINTMENTS, MESSAGES, CHAT, CUSTOMIZE
   ============================================================================ */
export function PatientDiagnosesSection({
  diagnoses = [],
  writable,
  onAdd,
  onSelect,
}: {
  diagnoses: Row[];
  writable: boolean;
  onAdd: () => void;
  onSelect: (r: Row) => void;
}) {
  const [filter, setFilter] = useState<"all" | "active" | "resolved">("all");
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return diagnoses.filter((d) => {
      const st = (d.status || "active").toLowerCase();
      if (filter !== "all" && st !== filter) return false;
      if (query) {
        const hay = `${d.description || ""} ${d.code || ""}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [diagnoses, filter, q]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-[16px] font-semibold text-slate-900">
            Diagnoses ({diagnoses.length})
          </h2>
        </div>
        {writable && (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
          >
            <Plus size={14} />
            <span>Add Diagnosis</span>
          </button>
        )}
      </div>

      <div className="px-5 py-2.5 border-b border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(["all", "active", "resolved"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-2.5 py-1 rounded text-[12px] font-medium capitalize cursor-pointer ${
                filter === f
                  ? "bg-[#0B6E75]/10 text-[#0B6E75] border border-[#0B6E75]/30"
                  : "text-slate-600 hover:bg-slate-100 border border-transparent"
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search size={13.5} className="absolute left-2.5 top-2.5 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search diagnosis or ICD-10..."
            className="h-8 pl-8 pr-3 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-800 w-56 focus:outline-none focus:border-[#0B6E75]"
          />
        </div>
      </div>

      <table className="w-full text-left border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/40 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide">
            <th className="py-2.5 px-5">Diagnosis &amp; Code</th>
            <th className="py-2.5 px-4 whitespace-nowrap">Recorded</th>
            <th className="py-2.5 px-5 text-right">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <tr>
              <td colSpan={3} className="py-10 text-center text-slate-400">
                No matching diagnoses.
              </td>
            </tr>
          ) : (
            filtered.map((d) => {
              const st = (d.status || "active").toLowerCase();
              return (
                <tr
                  key={d.id}
                  onClick={() => onSelect(d)}
                  className="hover:bg-slate-50/70 cursor-pointer transition-colors"
                >
                  <td className="py-3 px-5">
                    <span className="font-medium text-slate-900">{d.description}</span>
                    {d.code && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] font-semibold">
                        {d.code}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                    {d.created_at ? day(d.created_at) : d.onset_date ? day(d.onset_date) : "--"}
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                        st === "active"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {d.status || "Active"}
                    </span>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

export function PatientAllergiesSection({
  allergies = [],
  writable,
  onAdd,
  onSelect,
}: {
  allergies: Row[];
  writable: boolean;
  onAdd: () => void;
  onSelect: (r: Row) => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-slate-900">
          Allergies &amp; Adverse Reactions ({allergies.length})
        </h2>
        {writable && (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
          >
            <Plus size={14} />
            <span>Add Allergy</span>
          </button>
        )}
      </div>

      <table className="w-full text-left border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/40 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide">
            <th className="py-2.5 px-5">Allergen &amp; Reaction</th>
            <th className="py-2.5 px-4">Severity</th>
            <th className="py-2.5 px-4 whitespace-nowrap">Recorded</th>
            <th className="py-2.5 px-5 text-right">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {allergies.length === 0 ? (
            <tr>
              <td colSpan={4} className="py-10 text-center text-slate-400">
                No allergies or adverse reactions recorded.
              </td>
            </tr>
          ) : (
            allergies.map((a) => (
              <tr
                key={a.id}
                onClick={() => onSelect(a)}
                className="hover:bg-slate-50/70 cursor-pointer transition-colors"
              >
                <td className="py-3 px-5">
                  <div className="font-medium text-slate-900">
                    {a.substance || a.allergen || "Allergen"}
                  </div>
                  {a.reaction && (
                    <div className="text-[12px] text-slate-500 mt-0.5">{a.reaction}</div>
                  )}
                </td>
                <td className="py-3 px-4 text-slate-700 capitalize">{a.severity || "--"}</td>
                <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                  {a.created_at ? day(a.created_at) : "--"}
                </td>
                <td className="py-3 px-5 text-right">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold capitalize">
                    {a.status || "Active"}
                  </span>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function PatientDocumentsSection({
  documents = [],
  orders = [],
  onUpload,
  onSelect,
}: {
  documents: Row[];
  orders?: Row[];
  onUpload: () => void;
  onSelect: (r: Row) => void;
}) {
  const [q, setQ] = useState("");

  const mergedDocs = useMemo(() => {
    const map = new Map<string, Row>();
    documents.forEach((d) => map.set(d.id, d));
    orders.forEach((o) => {
      (o.documents || []).forEach((d: Row) => {
        if (!map.has(d.id)) {
          map.set(d.id, { ...d, source_order: o.name });
        }
      });
    });
    const list = Array.from(map.values());
    const query = q.trim().toLowerCase();
    if (!query) return list;
    return list.filter((d) =>
      `${d.title || ""} ${d.filename || ""} ${d.category || ""} ${d.source_order || ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [documents, orders, q]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-slate-900">
          Documents ({mergedDocs.length})
        </h2>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={13.5} className="absolute left-2.5 top-2.5 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search documents..."
              className="h-8 pl-8 pr-3 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-800 w-52 focus:outline-none focus:border-[#0B6E75]"
            />
          </div>
          <button
            type="button"
            onClick={onUpload}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
          >
            <Upload size={13.5} />
            <span>Upload Document</span>
          </button>
        </div>
      </div>

      <table className="w-full text-left border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/40 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide">
            <th className="py-2.5 px-5">Document</th>
            <th className="py-2.5 px-4">Type / Source</th>
            <th className="py-2.5 px-4 whitespace-nowrap">Uploaded</th>
            <th className="py-2.5 px-5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {mergedDocs.length === 0 ? (
            <tr>
              <td colSpan={4} className="py-10 text-center text-slate-400">
                No documents uploaded for this patient yet.
              </td>
            </tr>
          ) : (
            mergedDocs.map((d) => (
              <tr
                key={d.id}
                onClick={() => onSelect(d)}
                className="hover:bg-slate-50/70 cursor-pointer transition-colors"
              >
                <td className="py-3 px-5">
                  <div className="flex items-center gap-2 font-medium text-slate-900">
                    <FileText size={14} className="text-[#0B6E75] shrink-0" />
                    <span>{d.title || d.filename || "Clinical Document"}</span>
                  </div>
                </td>
                <td className="py-3 px-4 text-slate-600 text-[12px]">
                  {d.category || d.source_order || "Clinical Upload"}
                </td>
                <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                  {d.created_at ? day(d.created_at) : "--"}
                </td>
                <td
                  className="py-3 px-5 text-right whitespace-nowrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  {d.size > 0 ? (
                    <a
                      href={`/api/documents/${d.id}/download`}
                      download={d.filename || "document"}
                      className="text-[12px] font-semibold text-[#0B6E75] hover:underline"
                    >
                      Download
                    </a>
                  ) : (
                    <span className="text-[11.5px] text-slate-400">Metadata only</span>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function PatientAppointmentsSection({
  appointments = [],
  canBook,
  onBook,
  renderTable,
}: {
  appointments: Row[];
  canBook: boolean;
  onBook: () => void;
  renderTable: (rows: Row[]) => React.ReactNode;
}) {
  const [filter, setFilter] = useState<"all" | "upcoming" | "completed">("all");

  const filtered = useMemo(() => {
    const now = new Date();
    return appointments.filter((a) => {
      const st = (a.status || "").toLowerCase();
      if (filter === "upcoming") {
        return new Date(a.start_at) >= now && st !== "cancelled" && st !== "completed";
      }
      if (filter === "completed") {
        return st === "completed";
      }
      return true;
    });
  }, [appointments, filter]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <h2 className="text-[16px] font-semibold text-slate-900">
            Appointments ({appointments.length})
          </h2>
          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-md">
            {(
              [
                { id: "all", label: "All" },
                { id: "upcoming", label: "Upcoming" },
                { id: "completed", label: "Completed" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`px-2.5 py-1 rounded text-[12px] font-medium cursor-pointer ${
                  filter === t.id ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {canBook && (
          <button
            type="button"
            onClick={onBook}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
          >
            <Plus size={14} />
            <span>Book Appointment</span>
          </button>
        )}
      </div>

      <div className="p-0">{renderTable(filtered)}</div>
    </div>
  );
}

export function PatientMessagesSection({
  messages = [],
  onCompose,
  onSelect,
}: {
  messages: Row[];
  onCompose: () => void;
  onSelect: (m: Row) => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-slate-900">
          Messages ({messages.length})
        </h2>
        <button
          type="button"
          onClick={onCompose}
          className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
        >
          <Plus size={14} />
          <span>Compose</span>
        </button>
      </div>

      <div className="divide-y divide-slate-100">
        {messages.length === 0 ? (
          <div className="py-12 text-center text-[13px] text-slate-400">
            No internal care-team or portal messages for this patient.
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              onClick={() => onSelect(m)}
              className="px-5 py-3 hover:bg-slate-50/70 cursor-pointer flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="font-medium text-slate-900">{m.subject || m.title || "Message"}</div>
                <div className="text-[12px] text-slate-500 mt-0.5 line-clamp-1">
                  {m.body || m.content || ""}
                </div>
              </div>
              <span className="text-[11.5px] text-slate-500 tabular-nums shrink-0">
                {m.created_at ? day(m.created_at) : "--"}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function PatientChatHistorySection({ logs = [] }: { logs?: Row[] }) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200">
        <h2 className="text-[16px] font-semibold text-slate-900">
          SMS &amp; WhatsApp Outreach Logs
        </h2>
      </div>
      {logs.length === 0 ? (
        <div className="py-12 px-4 text-center text-[13px] text-slate-400">
          Appointment reminders, lab-ready alerts, and SMS/WhatsApp confirmations will appear here.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {logs.map((l, idx) => (
            <div key={l.id || idx} className="px-5 py-3 text-[13px] text-slate-800">
              {l.message || l.content}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PatientCustomizeSection({
  patientId,
  onSaved,
}: {
  patientId: string;
  onSaved: () => void;
}) {
  const { notify } = useApp();
  const [prefs, setPrefs] = useState<Record<string, boolean>>(() => loadFaceSheetPrefs(patientId));

  const items: Array<{ key: string; label: string }> = [
    { key: "allergies", label: "Allergies & Adverse Reactions" },
    { key: "medications", label: "Active Medications" },
    { key: "diagnoses", label: "Active Diagnoses & ICD Codes" },
    { key: "vitals", label: "Latest Vitals Snapshot" },
    { key: "history", label: "Medical & Surgical History" },
    { key: "vaccines", label: "Immunizations (Vaccines)" },
    { key: "eecp", label: "EECP Treatment Plan Snapshot" },
  ];

  function handleSave() {
    try {
      localStorage.setItem(`hyh_facesheet_prefs_${patientId}`, JSON.stringify(prefs));
      notify("Dashboard Face Sheet preferences saved.");
    } catch {
      // ignore
    }
    onSaved();
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h2 className="text-[16px] font-semibold text-slate-900">
          Customize Dashboard Widgets
        </h2>
        <button
          type="button"
          onClick={handleSave}
          className="h-8 px-4 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
        >
          Save Preferences
        </button>
      </div>

      <div className="p-5 max-w-xl space-y-2.5">
        <p className="text-[12.5px] text-slate-500 mb-3">
          Choose which clinical cards appear on this patient&apos;s Summary Face Sheet.
        </p>
        {items.map((item) => (
          <label
            key={item.key}
            className="flex items-center gap-2.5 p-2.5 rounded border border-slate-200 hover:bg-slate-50 text-[13px] text-slate-800 cursor-pointer"
          >
            <input
              type="checkbox"
              checked={Boolean(prefs[item.key])}
              onChange={(e) => setPrefs((p) => ({ ...p, [item.key]: e.target.checked }))}
              className="rounded text-[#0B6E75]"
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
