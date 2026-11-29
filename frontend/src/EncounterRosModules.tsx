import React from "react";
import { Check, X } from "lucide-react";

export type RosModuleId = "cag" | "tmt" | "cin" | "ecg" | "echo" | "systemic";

export interface RosTemplateOption {
  id: RosModuleId;
  name: string;
  shortLabel: string;
  subtitle: string;
}

export const ROS_TEMPLATE_CATALOG: RosTemplateOption[] = [
  {
    id: "cag",
    name: "Coronary Angiogram_Practice",
    shortLabel: "Coronary Angiogram (CAG)",
    subtitle: "Access site, views & vessel stenosis",
  },
  {
    id: "ecg",
    name: "ECG_Practice",
    shortLabel: "ECG Interpretation",
    subtitle: "Baseline intervals, ST-T & blocks",
  },
  {
    id: "echo",
    name: "Echocardiography_Practice",
    shortLabel: "Echocardiography",
    subtitle: "LVEF & wall motion territories",
  },
  {
    id: "cin",
    name: "Risk prediction for contrast induced nephropathy_Practice",
    shortLabel: "CIN Risk Score",
    subtitle: "Pre-procedure Mehran risk score",
  },
  {
    id: "systemic",
    name: "Systemic review_Practice",
    shortLabel: "Systemic Review",
    subtitle: "Multi-system clinical status",
  },
  {
    id: "tmt",
    name: "Treadmill Test ( TMT )_Practice",
    shortLabel: "Treadmill Stress Test (TMT)",
    subtitle: "Bruce protocol, APMHR & METs",
  },
];

export interface CagData {
  recommendation: string;
  accessSite: string;
  views: Record<string, boolean>;
  vessels: Record<string, { severity: string; notes: string }>;
}

export const DEFAULT_CAG_DATA: CagData = {
  recommendation: "Coronary Angiogram (CAG) Recommended",
  accessSite: "Right Radial",
  views: { CRANIAL: true, CAUDAL: true },
  vessels: {
    "Left Main Coronary Artery (LMCA)": {
      severity: "Normal / No Flow-Limiting Stenosis",
      notes: "",
    },
    "Left Anterior Descending (LAD)": {
      severity: "Normal / No Flow-Limiting Stenosis",
      notes: "",
    },
    "Left Circumflex (LCx)": {
      severity: "Normal / No Flow-Limiting Stenosis",
      notes: "",
    },
    "Ramus Intermedius (RI)": {
      severity: "Normal / No Flow-Limiting Stenosis",
      notes: "",
    },
    "Right Coronary Artery (RCA)": {
      severity: "Normal / No Flow-Limiting Stenosis",
      notes: "",
    },
  },
};

export interface CinData {
  factors: Record<string, boolean>;
  contrastBand: string;
  egfrBand: string;
}

export const CIN_RISK_FACTORS = [
  {
    key: "hypotension",
    label: "Hypotension (SBP < 80 mmHg for >= 1 hr)",
    points: 5,
  },
  { key: "iabp", label: "Intra-aortic balloon pump (IABP)", points: 5 },
  {
    key: "chf",
    label: "Congestive Heart Failure (NYHA III/IV)",
    points: 5,
  },
  { key: "age75", label: "Age > 75 years", points: 4 },
  {
    key: "anemia",
    label: "Anemia (Hct < 39% men / < 36% women)",
    points: 3,
  },
  { key: "diabetes", label: "Diabetes Mellitus", points: 3 },
];

export const DEFAULT_CIN_DATA: CinData = {
  factors: {},
  contrastBand: "100 mL (+1)",
  egfrBand: ">= 60 (0)",
};

export function computeCinScore(cin: CinData): {
  score: number;
  riskLabel: string;
  tone: "emerald" | "amber" | "rose";
} {
  let score = 0;
  CIN_RISK_FACTORS.forEach((f) => {
    if (cin.factors[f.key]) score += f.points;
  });
  if (cin.contrastBand.includes("+1")) score += 1;
  else if (cin.contrastBand.includes("+2")) score += 2;
  else if (cin.contrastBand.includes("+3")) score += 3;

  if (cin.egfrBand.includes("+2")) score += 2;
  else if (cin.egfrBand.includes("+4")) score += 4;
  else if (cin.egfrBand.includes("+6")) score += 6;

  if (score <= 5) {
    return { score, riskLabel: "Low Risk (7.5% CIN)", tone: "emerald" };
  }
  if (score <= 10) {
    return { score, riskLabel: "Moderate Risk (14% CIN)", tone: "amber" };
  }
  if (score <= 15) {
    return { score, riskLabel: "High Risk (26.1% CIN)", tone: "rose" };
  }
  return { score, riskLabel: "Very High Risk (57.3% CIN)", tone: "rose" };
}

export interface EcgData {
  baselineText: string;
  stPattern: string;
  stLeads: Record<string, boolean>;
  bbb: Record<string, boolean>;
  sinusNode: string;
  avBlock: string;
}

export const DEFAULT_ECG_DATA: EcgData = {
  baselineText:
    "Normal sinus rhythm with no acute ischemic changes or conduction abnormalities.",
  stPattern: "None / Isoelectric",
  stLeads: {},
  bbb: {},
  sinusNode: "Normal Sinus Rhythm",
  avBlock: "None",
};

export interface EchoData {
  lvef: string;
  summaryText: string;
  territories: Record<string, string>;
}

export const DEFAULT_ECHO_DATA: EchoData = {
  lvef: "55-60%",
  summaryText:
    "Normal LV size and systolic function (EF 55-60%). No regional wall motion abnormalities.",
  territories: {
    "Left Anterior Descending (LAD)": "Normokinetic",
    "Left Circumflex (LCx)": "Normokinetic",
    "Right Coronary Artery (RCA)": "Normokinetic",
  },
};

export interface SystemicData {
  checked: Record<string, boolean>;
  notes: string;
}

export const DEFAULT_SYSTEMIC_DATA: SystemicData = {
  checked: {
    "General Status": true,
    "Cardiovascular Status": true,
  },
  notes: "",
};

const VESSEL_SEVERITIES = [
  "Normal / No Flow-Limiting Stenosis",
  "Mild (< 50%)",
  "Moderate (50-69%)",
  "Severe (>= 70%)",
  "CTO / 100% Occluded",
];

const COMPACT_SELECT_STYLE: React.CSSProperties = {
  height: 32,
  minHeight: 32,
  padding: "4px 10px",
  fontSize: 12.5,
  lineHeight: "1.3",
};

export function CagModuleCard({
  data,
  onChange,
  onSync,
  onRemove,
}: {
  data: CagData;
  onChange: (next: CagData) => void;
  onSync: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="pt-4 mt-4 border-t border-slate-200 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[13px] font-semibold text-slate-900">
          Coronary Angiogram Report (CAG)
        </h4>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSync}
            className="text-[12px] font-medium text-[#0B6E75] hover:underline cursor-pointer"
          >
            Sync to Assessment
          </button>
          <button
            type="button"
            onClick={onRemove}
            title="Remove CAG module"
            className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">
            Recommendation
          </label>
          <select
            style={COMPACT_SELECT_STYLE}
            value={data.recommendation}
            onChange={(e) => onChange({ ...data, recommendation: e.target.value })}
            className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
          >
            <option>Coronary Angiogram (CAG) Recommended</option>
            <option>CAG Completed - Review Findings</option>
            <option>CAG Deferred - Medical Management</option>
          </select>
        </div>

        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">
            Access Site
          </label>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {["Right Radial", "Right Femoral", "Left Radial"].map((site) => (
              <button
                key={site}
                type="button"
                onClick={() => onChange({ ...data, accessSite: site })}
                className={`px-2.5 py-1 rounded text-[11.5px] border cursor-pointer ${
                  data.accessSite === site
                    ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                    : "bg-white border-slate-200 text-slate-600"
                }`}
              >
                {site}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">
            Views
          </label>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {["CRANIAL", "CAUDAL", "RAO", "LAO"].map((v) => {
              const on = data.views[v] || false;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...data,
                      views: { ...data.views, [v]: !on },
                    })
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11.5px] border cursor-pointer ${
                    on
                      ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                      : "bg-white border-slate-200 text-slate-600"
                  }`}
                >
                  {on && <Check size={11} />}
                  <span>{v}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
        {Object.entries(data.vessels).map(([vessel, info]) => (
          <div
            key={vessel}
            className="px-3 py-2 bg-white grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
          >
            <div className="md:col-span-4 text-[12px] font-medium text-slate-800">
              {vessel}
            </div>
            <div className="md:col-span-4">
              <select
                style={COMPACT_SELECT_STYLE}
                value={info.severity}
                onChange={(e) =>
                  onChange({
                    ...data,
                    vessels: {
                      ...data.vessels,
                      [vessel]: { ...info, severity: e.target.value },
                    },
                  })
                }
                className="w-full rounded border border-slate-200 bg-white text-slate-800"
              >
                {VESSEL_SEVERITIES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4">
              <input
                type="text"
                placeholder="Notes (branches / lesion)"
                value={info.notes}
                onChange={(e) =>
                  onChange({
                    ...data,
                    vessels: {
                      ...data.vessels,
                      [vessel]: { ...info, notes: e.target.value },
                    },
                  })
                }
                className="w-full h-8 px-2.5 rounded border border-slate-200 text-[12px] text-slate-700"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CinModuleCard({
  data,
  onChange,
  onRemove,
}: {
  data: CinData;
  onChange: (next: CinData) => void;
  onRemove: () => void;
}) {
  const { score, riskLabel, tone } = computeCinScore(data);
  const badgeCls =
    tone === "emerald"
      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
      : tone === "amber"
      ? "text-amber-700 bg-amber-50 border-amber-200"
      : "text-rose-700 bg-rose-50 border-rose-200";

  return (
    <div className="pt-4 mt-4 border-t border-slate-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h4 className="text-[13px] font-semibold text-slate-900">
            Contrast-Induced Nephropathy (CIN) Risk Score
          </h4>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums ${badgeCls}`}
          >
            Score {score} · {riskLabel}
          </span>
        </div>
        <button
          type="button"
          onClick={onRemove}
          title="Remove CIN Risk module"
          className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5">
        {CIN_RISK_FACTORS.map((f) => {
          const on = data.factors[f.key] || false;
          return (
            <label
              key={f.key}
              className="flex items-center justify-between gap-2 py-1 text-[12px] text-slate-700 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="rounded text-[#0B6E75]"
                  checked={on}
                  onChange={(e) =>
                    onChange({
                      ...data,
                      factors: { ...data.factors, [f.key]: e.target.checked },
                    })
                  }
                />
                <span>{f.label}</span>
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                +{f.points}
              </span>
            </label>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">
            Contrast Volume
          </label>
          <select
            style={COMPACT_SELECT_STYLE}
            value={data.contrastBand}
            onChange={(e) => onChange({ ...data, contrastBand: e.target.value })}
            className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
          >
            <option>100 mL (+1)</option>
            <option>200 mL (+2)</option>
            <option>&gt;= 300 mL (+3)</option>
          </select>
        </div>

        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">
            Baseline eGFR (mL/min/1.73m²)
          </label>
          <select
            style={COMPACT_SELECT_STYLE}
            value={data.egfrBand}
            onChange={(e) => onChange({ ...data, egfrBand: e.target.value })}
            className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
          >
            <option>&gt;= 60 (0)</option>
            <option>40 - 60 (+2)</option>
            <option>20 - 40 (+4)</option>
            <option>&lt; 20 (+6)</option>
          </select>
        </div>
      </div>
    </div>
  );
}

export function EcgModuleCard({
  data,
  onChange,
  onSync,
  onRemove,
}: {
  data: EcgData;
  onChange: (next: EcgData) => void;
  onSync: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="pt-4 mt-4 border-t border-slate-200 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[13px] font-semibold text-slate-900">
          ECG Baseline Interpretation
        </h4>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSync}
            className="text-[12px] font-medium text-[#0B6E75] hover:underline cursor-pointer"
          >
            Sync to Assessment
          </button>
          <button
            type="button"
            onClick={onRemove}
            title="Remove ECG module"
            className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <textarea
        rows={2}
        value={data.baselineText}
        onChange={(e) => onChange({ ...data, baselineText: e.target.value })}
        className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">
            ST-Segment Pattern
          </label>
          <select
            style={COMPACT_SELECT_STYLE}
            value={data.stPattern}
            onChange={(e) => onChange({ ...data, stPattern: e.target.value })}
            className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
          >
            <option>None / Isoelectric</option>
            <option>ST Elevation</option>
            <option>ST Depression (&gt;= 1 mm)</option>
            <option>T-Wave Inversion</option>
          </select>
        </div>

        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">
            Rhythm
          </label>
          <select
            style={COMPACT_SELECT_STYLE}
            value={data.sinusNode}
            onChange={(e) => onChange({ ...data, sinusNode: e.target.value })}
            className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
          >
            <option>Normal Sinus Rhythm</option>
            <option>Sinus Bradycardia</option>
            <option>Sinus Tachycardia</option>
            <option>Atrial Fibrillation</option>
            <option>Atrial Flutter</option>
          </select>
        </div>

        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">
            AV Block
          </label>
          <select
            style={COMPACT_SELECT_STYLE}
            value={data.avBlock}
            onChange={(e) => onChange({ ...data, avBlock: e.target.value })}
            className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
          >
            <option>None</option>
            <option>1st Degree AV Block</option>
            <option>2nd Degree Mobitz I (Wenckebach)</option>
            <option>2nd Degree Mobitz II</option>
            <option>3rd Degree Complete Heart Block</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11.5px] text-slate-500 mr-1">Leads:</span>
          {["Anterior (V1-V4)", "Lateral (I, aVL, V5-V6)", "Inferior (II, III, aVF)"].map(
            (lead) => {
              const on = data.stLeads[lead] || false;
              return (
                <button
                  key={lead}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...data,
                      stLeads: { ...data.stLeads, [lead]: !on },
                    })
                  }
                  className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                    on
                      ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                      : "bg-white border-slate-200 text-slate-600"
                  }`}
                >
                  {lead}
                </button>
              );
            }
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11.5px] text-slate-500 mr-1">BBB:</span>
          {["LBBB", "RBBB", "IVCD"].map((b) => {
            const on = data.bbb[b] || false;
            return (
              <button
                key={b}
                type="button"
                onClick={() =>
                  onChange({
                    ...data,
                    bbb: { ...data.bbb, [b]: !on },
                  })
                }
                className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                  on
                    ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                    : "bg-white border-slate-200 text-slate-600"
                }`}
              >
                {b}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function EchoModuleCard({
  data,
  onChange,
  onSync,
  onRemove,
}: {
  data: EchoData;
  onChange: (next: EchoData) => void;
  onSync: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="pt-4 mt-4 border-t border-slate-200 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[13px] font-semibold text-slate-900">
          2D Echocardiography
        </h4>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSync}
            className="text-[12px] font-medium text-[#0B6E75] hover:underline cursor-pointer"
          >
            Sync to Assessment
          </button>
          <button
            type="button"
            onClick={onRemove}
            title="Remove Echo module"
            className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">
            LVEF (%)
          </label>
          <input
            type="text"
            value={data.lvef}
            onChange={(e) => onChange({ ...data, lvef: e.target.value })}
            className="w-full h-8 px-2.5 rounded-md border border-slate-200 bg-white text-[12.5px] tabular-nums"
          />
        </div>
        {Object.entries(data.territories).map(([terr, val]) => (
          <div key={terr}>
            <label className="text-[11.5px] text-slate-500 block mb-1 truncate">
              {terr.replace("Left Anterior Descending ", "").replace("Left Circumflex ", "").replace("Right Coronary Artery ", "")} Wall Motion
            </label>
            <select
              style={COMPACT_SELECT_STYLE}
              value={val}
              onChange={(e) =>
                onChange({
                  ...data,
                  territories: { ...data.territories, [terr]: e.target.value },
                })
              }
              className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
            >
              <option>Normokinetic</option>
              <option>Hypokinetic</option>
              <option>Akinetic</option>
              <option>Dyskinetic</option>
            </select>
          </div>
        ))}
      </div>

      <textarea
        rows={2}
        value={data.summaryText}
        onChange={(e) => onChange({ ...data, summaryText: e.target.value })}
        className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
      />
    </div>
  );
}

export function SystemicModuleCard({
  data,
  onChange,
  onRemove,
}: {
  data: SystemicData;
  onChange: (next: SystemicData) => void;
  onRemove: () => void;
}) {
  const systems = [
    "General Status",
    "Cardiovascular Status",
    "Renal Status",
    "Gastrointestinal Evaluation",
    "Neurological Status",
  ];
  return (
    <div className="pt-4 mt-4 border-t border-slate-200 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[13px] font-semibold text-slate-900">
          Systemic Review
        </h4>
        <button
          type="button"
          onClick={onRemove}
          title="Remove Systemic Review module"
          className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {systems.map((sys) => {
          const on = data.checked[sys] || false;
          return (
            <button
              key={sys}
              type="button"
              onClick={() =>
                onChange({
                  ...data,
                  checked: { ...data.checked, [sys]: !on },
                })
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[12px] border cursor-pointer ${
                on
                  ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                  : "bg-white border-slate-200 text-slate-600"
              }`}
            >
              {on && <Check size={11} />}
              <span>{sys}</span>
            </button>
          );
        })}
      </div>

      <textarea
        rows={2}
        placeholder="Systemic review findings..."
        value={data.notes}
        onChange={(e) => onChange({ ...data, notes: e.target.value })}
        className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
      />
    </div>
  );
}
