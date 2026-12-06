import React, { useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Eye,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { UseFormRegister, UseFormHandleSubmit, UseFormGetValues, UseFormSetValue } from "react-hook-form";
import { api, day, dateTime, label, navigate, Row } from "./api";
import { ErrorBox } from "./ui";
import {
  QuickChartNotesCanvas,
  BriefChartNotesCanvas,
  ComprehensiveChartNotesCanvas,
  NurseInputView,
  QuestionnairesView,
  ProcedureCodesView,
} from "./charmChartTypes";
import { ClinicalFormRenderer } from "./templates/components/clinical/ClinicalFormRenderer";
import { ClinicalTemplate } from "./templates/types";
import { ClinicalSelect } from "./ClinicalSelect";
import {
  RosModuleId,
  ROS_TEMPLATE_CATALOG,
  CagData,
  CinData,
  EcgData,
  EchoData,
  SystemicData,
  CagModuleCard,
  CinModuleCard,
  EcgModuleCard,
  EchoModuleCard,
  SystemicModuleCard,
} from "./EncounterRosModules";

function extractVal(valOrEvent: any): string {
  if (typeof valOrEvent === "string") return valOrEvent;
  if (valOrEvent && typeof valOrEvent === "object" && valOrEvent.target) {
    return String(valOrEvent.target.value ?? "");
  }
  return String(valOrEvent ?? "");
}

function getInitials(patient: Row): string {
  const first = patient?.first_name?.[0] || patient?.name?.[0] || "P";
  const last = patient?.last_name?.[0] || (patient?.name?.split(" ")?.[1]?.[0]) || "T";
  return `${first}${last}`.toUpperCase();
}

const COMPACT_SELECT_STYLE: React.CSSProperties = {
  height: 32,
  minHeight: 32,
  padding: "4px 10px",
  fontSize: 12.5,
  lineHeight: "1.3",
};

interface SectionProps {
  id: string;
  title: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function DocumentSection({
  id,
  title,
  headerRight,
  children,
  defaultOpen = true,
}: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section id={id} className="px-6 py-5 scroll-mt-32">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 text-left group cursor-pointer"
        >
          <span className="text-slate-400 group-hover:text-slate-700">
            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </span>
          <h3 className="text-[14px] font-semibold text-slate-900 group-hover:text-[#0B6E75] transition-colors">
            {title}
          </h3>
        </button>
        {headerRight && (
          <div className="flex flex-wrap items-center gap-2">{headerRight}</div>
        )}
      </div>
      {open && <div className="space-y-4">{children}</div>}
    </section>
  );
}

const DEFAULT_TEMPLATE_OPTIONS = [
  { id: "1", name: "Diabetes Management Template_Practice" },
  { id: "2", name: "Diet for Anemia_Practice" },
  { id: "3", name: "Diet for BP Patient_Practice" },
  { id: "4", name: "Diet For Cholesterol_Practice" },
  { id: "5", name: "Diet for Diabetes_Practice" },
  { id: "6", name: "Diet for Healthy Heart/Healthy Life_Practice" },
  { id: "7", name: "Diet for Kidney Disease_Practice" },
  { id: "8", name: "Diet for Thyroid Problem_Practice" },
  { id: "9", name: "Heart Failure Patient Diet_Practice" },
  { id: "10", name: "HUH EECP SOAP_Practice" },
  { id: "11", name: "Vaso-Meditech EECP SOAP_Practice" },
  { id: "12", name: "Treadmill Test ( TMT )_Practice" },
];

export interface EncounterSoapWorkspaceProps {
  id: string;
  patientId: string;
  user: Row;
  staff: Row[];
  facilities: Row[];
  chart: Row;
  encounter: Row;
  patient: Row;
  patientAge: number;
  latestVital?: Row;
  editable: boolean;
  busy: boolean;
  isDirty: boolean;
  saveError: unknown;
  subtabs: string[];
  consultSubTab: string;
  setConsultSubTab: (t: string) => void;
  currentChartType: string;
  old: Row[];
  source?: Row;
  previous: string;
  setPrevious: (v: string) => void;
  leftPaneOpen: boolean;
  setLeftPaneOpen: (v: boolean) => void;
  activeRailSection: string;
  scrollTo: (elemId: string, railId: string) => void;
  templates: { data?: Row[] };
  selectedTemplate: string;
  setSelectedTemplate: (v: string) => void;
  templateSearch: string;
  setTemplateSearch: (v: string) => void;
  templateDropdownOpen: boolean;
  setTemplateDropdownOpen: (v: boolean) => void;
  applyTemplate: (tplName: string) => void;
  setViewingTemplate: (t: Row | null) => void;
  activeLoadedTemplate: ClinicalTemplate | null;
  setActiveLoadedTemplate: (t: ClinicalTemplate | null) => void;
  templateAnswers: Record<number, string>;
  handleTemplateAnswerChange: (componentId: number, value: string) => void;
  loadingTemplate: boolean;
  ccQuestions: string[];
  ccAnswers: Record<number, "Yes" | "No" | "">;
  setCcAnswers: React.Dispatch<React.SetStateAction<Record<number, "Yes" | "No" | "">>>;
  postEecpOptions: string[];
  postEecpAssessment: Record<string, boolean>;
  setPostEecpAssessment: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  hpiInitialAssessment: boolean;
  setHpiInitialAssessment: (v: boolean) => void;
  hpiChestPain: "No" | "Yes" | "Other";
  setHpiChestPain: (v: "No" | "Yes" | "Other") => void;
  hpiFreq: string;
  setHpiFreq: (v: string) => void;
  hpiNitro: string;
  setHpiNitro: (v: string) => void;
  hpiWalk: string;
  setHpiWalk: (v: string) => void;
  hpiSob: "No" | "Yes" | "Other";
  setHpiSob: (v: "No" | "Yes" | "Other") => void;
  hpiNyha: string;
  setHpiNyha: (v: string) => void;
  hpiEdema: "No" | "Yes" | "Other";
  setHpiEdema: (v: "No" | "Yes" | "Other") => void;
  hpiEdemaStatus: string;
  setHpiEdemaStatus: (v: string) => void;
  hpiOrthopnea: "Yes" | "No";
  setHpiOrthopnea: (v: "Yes" | "No") => void;
  hpiPnd: "Yes" | "No";
  setHpiPnd: (v: "Yes" | "No") => void;
  hpiPalpitations: "Yes" | "No";
  setHpiPalpitations: (v: "Yes" | "No") => void;
  pmhInitialAssessment: boolean;
  setPmhInitialAssessment: (v: boolean) => void;
  pmhCad: string;
  setPmhCad: (v: string) => void;
  pmhPtca: string;
  setPmhPtca: (v: string) => void;
  pmhCabg: string;
  setPmhCabg: (v: string) => void;
  pmhMi: string;
  setPmhMi: (v: string) => void;
  pmhDm1: string;
  setPmhDm1: (v: string) => void;
  pmhDm2: string;
  setPmhDm2: (v: string) => void;
  pmhHtn: string;
  setPmhHtn: (v: string) => void;
  pmhLipid: string;
  setPmhLipid: (v: string) => void;
  rosCategories: Array<{ category: string; items: string[] }>;
  rosHeaders: Record<string, boolean>;
  setRosHeaders: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  rosChecked: Record<string, boolean>;
  setRosChecked: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  rosNotes: Record<string, { col1: string; col2: string }>;
  setRosNotes: React.Dispatch<
    React.SetStateAction<Record<string, { col1: string; col2: string }>>
  >;
  rosTemplate: string;
  setRosTemplate: (v: string) => void;
  tmtIndication: Record<string, boolean>;
  setTmtIndication: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  tmtProtocol: string;
  setTmtProtocol: (v: string) => void;
  tmtMaxHr: string;
  setTmtMaxHr: (v: string) => void;
  tmtBpSys: string;
  setTmtBpSys: (v: string) => void;
  tmtBpDia: string;
  setTmtBpDia: (v: string) => void;
  tmtDurationMin: string;
  setTmtDurationMin: (v: string) => void;
  tmtDurationSec: string;
  setTmtDurationSec: (v: string) => void;
  tmtPctApmhr: string;
  setTmtPctApmhr: (v: string) => void;
  tmtMeds: string;
  setTmtMeds: (v: string) => void;
  tmtMets: string;
  setTmtMets: (v: string) => void;
  tmtSymptoms: Record<string, boolean>;
  setTmtSymptoms: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  tmtEcgChanges: string;
  setTmtEcgChanges: (v: string) => void;
  tmtImpression: string;
  setTmtImpression: (v: string) => void;
  peLungsAuscultation: boolean;
  setPeLungsAuscultation: (v: boolean) => void;
  peLungsOther: boolean;
  setPeLungsOther: (v: boolean) => void;
  peHeartAuscultation: boolean;
  setPeHeartAuscultation: (v: boolean) => void;
  peHeartOther: boolean;
  setPeHeartOther: (v: boolean) => void;
  peRhythm: Record<string, boolean>;
  setPeRhythm: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  peHeartBlock: string;
  setPeHeartBlock: (v: string) => void;
  dietAvoidPotassium: boolean;
  setDietAvoidPotassium: (v: boolean) => void;
  dietFruits: boolean;
  setDietFruits: (v: boolean) => void;
  dietVeg: boolean;
  setDietVeg: (v: boolean) => void;
  dietOthers: boolean;
  setDietOthers: (v: boolean) => void;
  lifestyleItems: Record<string, boolean>;
  setLifestyleItems: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  treatmentNotesCheck: boolean;
  setTreatmentNotesCheck: (v: boolean) => void;
  treatmentNotesItems: Record<string, boolean>;
  setTreatmentNotesItems: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  instructionsItems: Record<string, boolean>;
  setInstructionsItems: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  repeatEecpCheck: boolean;
  setRepeatEecpCheck: (v: boolean) => void;
  symptoms: string[];
  outcomes: string[];
  register: UseFormRegister<Row>;
  handleSubmit: UseFormHandleSubmit<Row>;
  getValues: UseFormGetValues<Row>;
  setValue: UseFormSetValue<Row>;
  save: (values: Row, sign?: boolean) => Promise<void>;
  setModal: (m: string) => void;
  setActiveTplModal: (
    m: "diagnosis" | "prescription" | "supplement" | "symptoms" | "assessment" | "add_rx" | null
  ) => void;
  refresh: () => Promise<void>;
  notify: (msg: string) => void;
  soapTemplateApplied: boolean;
  setSoapTemplateApplied: (v: boolean) => void;
  templateScope: string;
  setTemplateScope: (v: string) => void;
  activeRosModules: RosModuleId[];
  onAddRosModule: (modId: RosModuleId) => void;
  onRemoveRosModule: (modId: RosModuleId) => void;
  cagData: CagData;
  setCagData: (v: CagData) => void;
  cinData: CinData;
  setCinData: (v: CinData) => void;
  ecgData: EcgData;
  setEcgData: (v: EcgData) => void;
  echoData: EchoData;
  setEchoData: (v: EchoData) => void;
  systemicData: SystemicData;
  setSystemicData: (v: SystemicData) => void;
}

export function EncounterSoapWorkspace(props: EncounterSoapWorkspaceProps) {
  const {
    id,
    patientId,
    user,
    staff,
    facilities,
    chart,
    encounter,
    patient,
    patientAge,
    latestVital,
    editable,
    busy,
    isDirty,
    saveError,
    subtabs,
    consultSubTab,
    setConsultSubTab,
    currentChartType,
    old,
    source,
    previous,
    setPrevious,
    leftPaneOpen,
    setLeftPaneOpen,
    activeRailSection,
    scrollTo,
    templates,
    selectedTemplate,
    setSelectedTemplate,
    templateSearch,
    setTemplateSearch,
    templateDropdownOpen,
    setTemplateDropdownOpen,
    applyTemplate,
    setViewingTemplate,
    activeLoadedTemplate,
    setActiveLoadedTemplate,
    templateAnswers,
    handleTemplateAnswerChange,
    loadingTemplate,
    ccQuestions,
    ccAnswers,
    setCcAnswers,
    postEecpOptions,
    postEecpAssessment,
    setPostEecpAssessment,
    hpiInitialAssessment,
    setHpiInitialAssessment,
    hpiChestPain,
    setHpiChestPain,
    hpiFreq,
    setHpiFreq,
    hpiNitro,
    setHpiNitro,
    hpiWalk,
    setHpiWalk,
    hpiSob,
    setHpiSob,
    hpiNyha,
    setHpiNyha,
    hpiEdema,
    setHpiEdema,
    hpiEdemaStatus,
    setHpiEdemaStatus,
    hpiOrthopnea,
    setHpiOrthopnea,
    hpiPnd,
    setHpiPnd,
    hpiPalpitations,
    setHpiPalpitations,
    pmhInitialAssessment,
    setPmhInitialAssessment,
    pmhCad,
    setPmhCad,
    pmhPtca,
    setPmhPtca,
    pmhCabg,
    setPmhCabg,
    pmhMi,
    setPmhMi,
    pmhDm1,
    setPmhDm1,
    pmhDm2,
    setPmhDm2,
    pmhHtn,
    setPmhHtn,
    pmhLipid,
    setPmhLipid,
    rosCategories,
    rosHeaders,
    setRosHeaders,
    rosChecked,
    setRosChecked,
    rosNotes,
    setRosNotes,
    tmtIndication,
    setTmtIndication,
    tmtProtocol,
    setTmtProtocol,
    tmtMaxHr,
    setTmtMaxHr,
    tmtBpSys,
    setTmtBpSys,
    tmtBpDia,
    setTmtBpDia,
    tmtDurationMin,
    setTmtDurationMin,
    tmtDurationSec,
    setTmtDurationSec,
    tmtPctApmhr,
    setTmtPctApmhr,
    tmtMeds,
    setTmtMeds,
    tmtMets,
    setTmtMets,
    tmtEcgChanges,
    setTmtEcgChanges,
    tmtImpression,
    setTmtImpression,
    peLungsAuscultation,
    setPeLungsAuscultation,
    peLungsOther,
    setPeLungsOther,
    peHeartAuscultation,
    setPeHeartAuscultation,
    peHeartOther,
    setPeHeartOther,
    peRhythm,
    setPeRhythm,
    peHeartBlock,
    setPeHeartBlock,
    dietAvoidPotassium,
    setDietAvoidPotassium,
    dietFruits,
    setDietFruits,
    dietVeg,
    setDietVeg,
    dietOthers,
    setDietOthers,
    lifestyleItems,
    setLifestyleItems,
    treatmentNotesCheck,
    setTreatmentNotesCheck,
    treatmentNotesItems,
    setTreatmentNotesItems,
    instructionsItems,
    setInstructionsItems,
    repeatEecpCheck,
    setRepeatEecpCheck,
    outcomes,
    register,
    handleSubmit,
    getValues,
    setValue,
    save,
    setModal,
    setActiveTplModal,
    refresh,
    notify,
    soapTemplateApplied,
    setSoapTemplateApplied,
    templateScope,
    setTemplateScope,
    activeRosModules,
    onAddRosModule,
    onRemoveRosModule,
    cagData,
    setCagData,
    cinData,
    setCinData,
    ecgData,
    setEcgData,
    echoData,
    setEchoData,
    systemicData,
    setSystemicData,
  } = props;

  const [visitDetailsOpen, setVisitDetailsOpen] = useState(false);
  const [templateFormExpanded, setTemplateFormExpanded] = useState(false);
  const [rosPickerOpen, setRosPickerOpen] = useState(false);
  const [rosPickerSearch, setRosPickerSearch] = useState("");
  const [activeRosCat, setActiveRosCat] = useState(rosCategories[0]?.category || "General");

  const isSigned = encounter.status === "signed";
  const encounterOrdersAndMeds = [
    ...(chart?.medications || []),
    ...(chart?.orders || []),
    ...(chart?.diagnoses || []),
  ].filter((r: Row) => r.encounter_id === id);

  const railItems = soapTemplateApplied
    ? [
        { id: "CC", target: "sec-cc", label: "Chief Complaints" },
        { id: "SYM", target: "sec-sym", label: "Post-EECP Symptoms" },
        { id: "HPI", target: "sec-hpi", label: "History of Present Illness" },
        { id: "PMH", target: "sec-pmh", label: "Past Medical History" },
        { id: "ROS", target: "sec-ros", label: "Review of Systems" },
        { id: "VS", target: "sec-vitals", label: "Vital Signs" },
        { id: "PE", target: "sec-pe", label: "Physical Exam" },
        { id: "A", target: "sec-assessment", label: "Assessment" },
        { id: "P", target: "sec-plan", label: "Plan & Orders" },
        { id: "FU", target: "sec-fu", label: "Follow-up" },
      ]
    : [
        { id: "CC", target: "sec-cc", label: "Chief Complaints" },
        { id: "VS", target: "sec-vitals", label: "Vital Signs" },
        { id: "P", target: "sec-plan", label: "Orders" },
        { id: "FU", target: "sec-fu", label: "Follow-up" },
      ];

  const handleSyncTmt = () => {
    const age = patientAge || 58;
    const apmhrVal = 220 - age;
    const targetVal = Math.round(apmhrVal * 0.85);
    const pct = ((Number(tmtMaxHr || 142) / apmhrVal) * 100).toFixed(1);
    setValue(
      "assessment",
      `Treadmill Stress Test (TMT) - ${tmtProtocol}:\n- Max HR: ${tmtMaxHr} bpm (${pct}% of ${apmhrVal} bpm; target ${targetVal})\n- Peak BP: ${tmtBpSys}/${tmtBpDia} mmHg · ${tmtMets} METs (${tmtDurationMin}m ${tmtDurationSec}s)\n- ECG: ${tmtEcgChanges}\n- Impression: ${tmtImpression}`,
      { shouldDirty: true, shouldTouch: true }
    );
    notify("Synced TMT findings to Assessment.");
  };

  const handleSyncCag = () => {
    const vesselSummary = Object.entries(cagData.vessels)
      .map(
        ([vessel, info]) =>
          `- ${vessel}: ${info.severity}${info.notes ? ` (${info.notes})` : ""}`
      )
      .join("\n");
    const activeViews = Object.entries(cagData.views)
      .filter(([_, on]) => on)
      .map(([v]) => v)
      .join(", ");
    const block = `Coronary Angiogram (CAG):\n- ${cagData.recommendation} (${cagData.accessSite}${activeViews ? `; ${activeViews}` : ""})\n${vesselSummary}`;
    const prev = getValues("assessment") || "";
    setValue("assessment", prev ? `${prev}\n\n${block}` : block, {
      shouldDirty: true,
      shouldTouch: true,
    });
    notify("Synced CAG findings to Assessment.");
  };

  const handleSyncEcg = () => {
    const leads = Object.entries(ecgData.stLeads)
      .filter(([_, on]) => on)
      .map(([l]) => l)
      .join(", ");
    const bbb = Object.entries(ecgData.bbb)
      .filter(([_, on]) => on)
      .map(([b]) => b)
      .join(", ");
    const block = `ECG Findings:\n- ${ecgData.baselineText}\n- ST: ${ecgData.stPattern}${leads ? ` (${leads})` : ""} · BBB: ${bbb || "None"} · Rhythm: ${ecgData.sinusNode}`;
    const prev = getValues("assessment") || "";
    setValue("assessment", prev ? `${prev}\n\n${block}` : block, {
      shouldDirty: true,
      shouldTouch: true,
    });
    notify("Synced ECG findings to Assessment.");
  };

  const handleSyncEcho = () => {
    const terr = Object.entries(echoData.territories)
      .map(([k, v]) => `- ${k}: ${v}`)
      .join("\n");
    const block = `2D Echocardiography:\n- LVEF: ${echoData.lvef}\n- ${echoData.summaryText}\n${terr}`;
    const prev = getValues("assessment") || "";
    setValue("assessment", prev ? `${prev}\n\n${block}` : block, {
      shouldDirty: true,
      shouldTouch: true,
    });
    notify("Synced Echo findings to Assessment.");
  };

  const rawTemplates =
    templates.data && templates.data.length > 0
      ? templates.data
      : DEFAULT_TEMPLATE_OPTIONS;

  const templateList = rawTemplates.filter((t) => {
    const nameLower = (t.name || "").toLowerCase();
    const typeLower = (t.type || t.template_type || "").toLowerCase();
    const matchesSearch =
      !templateSearch || nameLower.includes(templateSearch.toLowerCase());
    if (!matchesSearch) return false;
    if (!templateScope || templateScope === "All") return true;
    if (templateScope === "SOAP") {
      return (
        typeLower === "soap" ||
        nameLower.includes("soap") ||
        nameLower.includes("management template")
      );
    }
    if (templateScope === "Review of Systems") {
      return (
        typeLower.includes("review of systems") ||
        nameLower.includes("angiogram") ||
        nameLower.includes("ecg") ||
        nameLower.includes("echo") ||
        nameLower.includes("nephropathy") ||
        nameLower.includes("systemic review") ||
        nameLower.includes("treadmill") ||
        nameLower.includes("tmt")
      );
    }
    if (templateScope === "Diet Recommendations") {
      return typeLower.includes("diet") || nameLower.includes("diet");
    }
    return (
      typeLower.includes(templateScope.toLowerCase()) ||
      nameLower.includes(templateScope.toLowerCase())
    );
  });

  const hasDrugAllergies = (chart?.allergies || []).some(
    (a: Row) =>
      a.allergen &&
      !String(a.allergen).toLowerCase().includes("not yet assessed")
  );
  const allergyText = chart?.allergies?.length
    ? chart.allergies.map((a: Row) => a.allergen).join(", ")
    : "None";

  return (
    <div className="max-w-[1380px] mx-auto space-y-4 pb-10">
      {/* TOP PATIENT & ENCOUNTER BAR */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-visible">
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate("/chart-notes")}
              title="Back to Chart Notes"
              className="w-7 h-7 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer shrink-0"
            >
              <ArrowLeft size={15} />
            </button>

            <div className="w-8 h-8 rounded-full bg-[#0B6E75] text-white flex items-center justify-center font-semibold text-xs shrink-0 overflow-hidden">
              {patient.photo_url ? (
                <img
                  src={patient.photo_url}
                  alt={patient.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                getInitials(patient)
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <button
                  type="button"
                  onClick={() => navigate(`/patients/${patientId}`)}
                  className="text-[15px] font-semibold text-slate-900 hover:text-[#0B6E75] hover:underline truncate cursor-pointer"
                >
                  {patient.name || "Patient"}
                </button>
                <span className="text-[12px] text-slate-500 tabular-nums">
                  {patient.sex || patient.gender || "Adult"} · {patientAge}y · {patient.mrn || "MRN"}
                </span>
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                    isSigned
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {isSigned ? "Signed" : "Draft"}
                </span>
              </div>
              <div className="text-[11.5px] text-slate-500 flex flex-wrap items-center gap-x-3 mt-0.5 tabular-nums">
                <span>
                  BP {latestVital?.bp_sys && latestVital?.bp_dia ? `${latestVital.bp_sys}/${latestVital.bp_dia}` : "--"} · Wt {latestVital?.weight_kg || "--"} kg
                </span>
                <span className={hasDrugAllergies ? "text-rose-600 font-medium" : ""}>
                  Allergies: {allergyText}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setModal("preview")}
              className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
            >
              Preview SOAP
            </button>
            <button
              type="button"
              onClick={() => setModal("history")}
              className="h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[12px] font-medium cursor-pointer"
            >
              History
            </button>
            {editable && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSubmit((v) => save(v, false))}
                  className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-medium cursor-pointer disabled:opacity-50"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setModal("sign")}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck size={13} />
                  <span>Sign Note</span>
                </button>
              </>
            )}
            {user.role === "doctor" && isSigned && (
              <button
                type="button"
                onClick={() => setModal("amend")}
                className="h-8 px-3 rounded-md bg-[#0B6E75] text-white text-[12px] font-semibold cursor-pointer"
              >
                + Amend
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(`/patients/${patientId}`)}
              className="h-8 px-2 rounded-md text-slate-500 hover:text-slate-800 text-[12px] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {/* QUIET SUB-BAR */}
        <div className="px-4 py-2 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 rounded-b-lg">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1">
              {subtabs.map((tabName) => {
                const active = consultSubTab === tabName;
                return (
                  <button
                    key={tabName}
                    type="button"
                    onClick={() => setConsultSubTab(tabName)}
                    className={`px-2.5 py-1 rounded-md text-[12px] cursor-pointer transition-colors ${
                      active
                        ? "bg-white text-slate-900 font-semibold border border-slate-200"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tabName === "Chart Notes" ? "SOAP Note" : tabName}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setLeftPaneOpen(!leftPaneOpen)}
              className="text-[12px] text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              {leftPaneOpen ? "Hide outline" : "Show outline"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-40">
              <ClinicalSelect
                aria-label="Provider"
                value={encounter.provider_id || ""}
                onChange={async (val) => {
                  const nextProv = extractVal(val);
                  if (!nextProv || nextProv === encounter.provider_id) return;
                  try {
                    await api(`/encounters/${id}`, "PATCH", { provider_id: nextProv });
                    await refresh();
                    notify("Provider updated.");
                  } catch (err) {
                    notify("Failed to update provider: " + String(err));
                  }
                }}
                options={staff
                  .filter((s) => s.role === "doctor" || s.id === encounter.provider_id)
                  .map((s) => ({ value: s.id, label: s.name }))}
              />
            </div>

            <div className="w-44">
              <ClinicalSelect
                aria-label="Visit Type"
                value={encounter.visit_type || "EECP On-going Visit"}
                onChange={async (val) => {
                  const nextVt = extractVal(val);
                  if (!nextVt || nextVt === encounter.visit_type) return;
                  try {
                    await api(`/encounters/${id}`, "PATCH", { visit_type: nextVt });
                    await refresh();
                    notify("Visit type updated.");
                  } catch (err) {
                    notify("Failed to update visit type: " + String(err));
                  }
                }}
                options={[
                  { value: "EECP On-going Visit", label: "EECP On-going Visit" },
                  { value: "Initial Cardiology Consultation", label: "Initial Consultation" },
                  { value: "EECP 24th Day", label: "EECP 24th Day" },
                  { value: "Follow-up Review", label: "Follow-up Review" },
                  { value: "Comprehensive Cardiology Evaluation", label: "Comprehensive Eval" },
                ]}
              />
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setVisitDetailsOpen((v) => !v)}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[12px] cursor-pointer"
              >
                <MoreHorizontal size={14} />
              </button>
              {visitDetailsOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-lg shadow-lg z-40 p-3 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-800">Encounter Info</span>
                    <button
                      type="button"
                      onClick={() => setVisitDetailsOpen(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-1">Facility</label>
                    <select
                      style={COMPACT_SELECT_STYLE}
                      className="w-full rounded border border-slate-200 bg-slate-50"
                    >
                      {facilities.length > 0 ? (
                        facilities.map((f) => (
                          <option key={f.id} value={f.name}>
                            {f.name}
                          </option>
                        ))
                      ) : (
                        <option>Heal Your Heart Neelankarai</option>
                      )}
                    </select>
                  </div>
                  <div className="flex items-center justify-between text-[11.5px] text-slate-500">
                    <span>Date:</span>
                    <strong className="text-slate-800">
                      {encounter.created_at ? day(encounter.created_at) : "Today"}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ErrorBox error={saveError} />

      {/* MAIN DOCUMENT WORKSPACE */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* QUIET BORDERLESS LEFT OUTLINE */}
        {leftPaneOpen && (
          <aside className="w-full lg:w-52 shrink-0 lg:sticky lg:top-4 space-y-4 text-[12.5px]">
            <nav className="space-y-0.5">
              {railItems.map((item) => {
                const active = activeRailSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => scrollTo(item.target, item.id)}
                    className={`w-full px-2.5 py-1.5 rounded-md text-left transition-colors cursor-pointer ${
                      active
                        ? "bg-[#EFF8F7] text-[#0B6E75] font-semibold"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {old.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide px-1">
                  Prior Visit
                </div>
                <ClinicalSelect
                  aria-label="Previous consultation"
                  value={source?.id || ""}
                  onChange={(val) => setPrevious(extractVal(val))}
                  options={old.map((r: Row) => ({
                    value: r.id,
                    label: `${day(r.created_at)} · ${
                      staff.find((s) => s.id === r.provider_id)?.name || "Doctor"
                    }`,
                  }))}
                  className="w-full"
                />
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => {
                      if (source) {
                        setValue("chief_complaint", source.chief_complaint || "", { shouldDirty: true });
                        setValue("assessment", source.assessment || "", { shouldDirty: true });
                        notify("Copied CC & Assessment from prior visit.");
                      }
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 h-7 px-2 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] text-slate-700 cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw size={10} />
                    <span>Copy CC/A</span>
                  </button>
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => {
                      if (source) {
                        setValue(
                          "plan",
                          (getValues("plan") || "") + (getValues("plan") ? "\n" : "") + (source.plan || ""),
                          { shouldDirty: true }
                        );
                        notify("Imported plan from prior visit.");
                      }
                    }}
                    className="flex-1 h-7 px-2 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] text-slate-700 cursor-pointer disabled:opacity-40"
                  >
                    Copy Plan
                  </button>
                </div>
              </div>
            )}
          </aside>
        )}

        {/* SINGLE UNIFIED CLINICAL NOTE SHEET */}
        <div className="flex-1 min-w-0 w-full">
          <form onSubmit={handleSubmit((v) => save(v, false))} className="space-y-4">
            <fieldset disabled={!editable || busy} className="border-0 p-0 m-0 min-w-0">
              {consultSubTab === "Questionnaires" ? (
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <QuestionnairesView />
                </div>
              ) : consultSubTab === "Procedure Codes" ? (
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <ProcedureCodesView />
                </div>
              ) : consultSubTab === "Nurse Input" ? (
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <NurseInputView register={register} encounter={encounter} editable={editable} />
                </div>
              ) : currentChartType === "Quick" ? (
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <QuickChartNotesCanvas
                    chart={chart}
                    patient={patient}
                    encounter={encounter}
                    register={register}
                    setValue={setValue}
                    getValues={getValues}
                    setActiveTplModal={setActiveTplModal}
                    setModal={setModal}
                    editable={editable}
                  />
                </div>
              ) : currentChartType === "Brief" ? (
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <BriefChartNotesCanvas
                    chart={chart}
                    patient={patient}
                    encounter={encounter}
                    register={register}
                    setValue={setValue}
                    getValues={getValues}
                    setActiveTplModal={setActiveTplModal}
                    setModal={setModal}
                    editable={editable}
                  />
                </div>
              ) : currentChartType === "Comprehensive" ? (
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <ComprehensiveChartNotesCanvas
                    chart={chart}
                    patient={patient}
                    encounter={encounter}
                    register={register}
                    setValue={setValue}
                    getValues={getValues}
                    setActiveTplModal={setActiveTplModal}
                    setModal={setModal}
                    editable={editable}
                  />
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                  {/* COMPACT TEMPLATE PICKER ROW */}
                  <div className="px-6 py-3 bg-slate-50/60 rounded-t-lg space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[12.5px] font-medium text-slate-700">
                          Clinical Practice Template
                        </span>
                        <select
                          aria-label="Template scope filter"
                          value={templateScope}
                          onChange={(e) => {
                            setTemplateScope(e.target.value);
                            setTemplateDropdownOpen(true);
                          }}
                          style={{ ...COMPACT_SELECT_STYLE, width: 152 }}
                          className="rounded-md border border-slate-200 bg-white text-slate-700"
                        >
                          <option value="SOAP">SOAP Templates</option>
                          <option value="All">All Scopes</option>
                          <option value="Chief Complaints">Chief Complaints</option>
                          <option value="Review of Systems">Review of Systems</option>
                          <option value="Assessment Notes">Assessment Notes</option>
                          <option value="Diet Recommendations">Diet Recommendations</option>
                          <option value="Physical Examination">Physical Exam</option>
                        </select>

                        <div className="relative w-56">
                          <Search
                            size={13}
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                          />
                          <input
                            type="text"
                            placeholder="Search templates..."
                            value={templateSearch}
                            onFocus={() => setTemplateDropdownOpen(true)}
                            onChange={(e) => {
                              setTemplateSearch(e.target.value);
                              setTemplateDropdownOpen(true);
                            }}
                            className="w-full h-8 pl-8 pr-7 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                          />
                          <button
                            type="button"
                            onClick={() => setTemplateDropdownOpen(!templateDropdownOpen)}
                            aria-label="Toggle templates dropdown"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <ChevronDown size={13} />
                          </button>

                          {templateDropdownOpen && (
                            <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-40 max-h-60 overflow-y-auto divide-y divide-slate-100 py-1">
                              {templateList.length === 0 ? (
                                <div className="px-3 py-3 text-center text-xs text-slate-500">
                                  No matching templates
                                </div>
                              ) : (
                                templateList.map((t) => (
                                  <button
                                    key={t.id || t.name}
                                    type="button"
                                    onClick={() => {
                                      const isEecp = (t.name || "").toLowerCase().includes("eecp");
                                      applyTemplate(t.name);
                                      setTemplateFormExpanded(!isEecp);
                                    }}
                                    className={`w-full px-3 py-1.5 text-left text-[12.5px] flex items-center justify-between hover:bg-slate-50 cursor-pointer ${
                                      selectedTemplate === t.name
                                        ? "text-[#0B6E75] font-semibold"
                                        : "text-slate-700"
                                    }`}
                                  >
                                    <span className="truncate">{t.name}</span>
                                    {selectedTemplate === t.name && <Check size={12} />}
                                  </button>
                                ))
                              )}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const tmt =
                              templates.data?.find((t) => t.name.includes("EECP")) || {
                                name: "HUH EECP SOAP_Practice",
                                code: "EECP_SOAP",
                              };
                            setViewingTemplate(tmt);
                          }}
                          className="h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[12px] cursor-pointer"
                        >
                          Browse
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        {!soapTemplateApplied ? (
                          <button
                            type="button"
                            onClick={() => {
                              applyTemplate("HUH EECP SOAP_Practice");
                              setTemplateFormExpanded(false);
                            }}
                            className="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-[#0B6E75]/30 bg-white hover:bg-[#EFF8F7] text-[#0B6E75] text-[12px] font-medium cursor-pointer"
                          >
                            <Plus size={12} />
                            <span>Load HUH EECP SOAP</span>
                          </button>
                        ) : (
                          <>
                            <span className="text-[12px] font-medium text-[#0B6E75]">
                              {activeLoadedTemplate?.name || selectedTemplate || "HUH EECP SOAP_Practice"}
                            </span>
                            {activeLoadedTemplate && (
                              <button
                                type="button"
                                onClick={() => setTemplateFormExpanded((prev) => !prev)}
                                className="inline-flex items-center gap-1 text-[11.5px] text-slate-600 hover:text-slate-900 px-2 py-1 rounded hover:bg-slate-100 cursor-pointer"
                              >
                                <span>{templateFormExpanded ? "Hide Form" : "Structured Form"}</span>
                                {templateFormExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setActiveLoadedTemplate(null);
                                setSelectedTemplate("");
                                setTemplateSearch("");
                                setSoapTemplateApplied(false);
                                setTemplateFormExpanded(false);
                              }}
                              className="text-[11.5px] text-slate-400 hover:text-rose-600 px-1.5 py-1 cursor-pointer"
                            >
                              Clear
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {loadingTemplate && (
                      <div className="text-xs text-slate-500 flex items-center gap-1.5">
                        <Clock size={12} className="animate-spin text-[#0B6E75]" />
                        <span>Loading template...</span>
                      </div>
                    )}

                    {activeLoadedTemplate && templateFormExpanded && !loadingTemplate && (
                      <div className="pt-2 border-t border-slate-200">
                        <ClinicalFormRenderer
                          template={activeLoadedTemplate}
                          answers={templateAnswers}
                          onAnswer={handleTemplateAnswerChange}
                          disabled={busy}
                        />
                      </div>
                    )}
                  </div>

                  {/* CHIEF COMPLAINTS */}
                  <DocumentSection
                    id="sec-cc"
                    title="Chief Complaints"
                    headerRight={
                      soapTemplateApplied ? (
                        <button
                          type="button"
                          onClick={() => setActiveTplModal("symptoms")}
                          className="text-[12px] font-medium text-[#0B6E75] hover:underline cursor-pointer"
                        >
                          Symptoms Templates
                        </button>
                      ) : undefined
                    }
                  >
                    {soapTemplateApplied && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y md:divide-y-0 border-t border-b border-slate-100 py-1">
                        {ccQuestions.map((q, i) => {
                          const ans = ccAnswers[i] || "";
                          return (
                            <div
                              key={i}
                              className="py-2 flex items-center justify-between gap-3 border-b border-slate-100 last:border-b-0"
                            >
                              <span className="text-[12.5px] text-slate-700 leading-snug">
                                {q}
                              </span>
                              <div className="inline-flex items-center border border-slate-200 rounded overflow-hidden shrink-0">
                                {(["Yes", "No"] as const).map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      setCcAnswers((prev) => ({
                                        ...prev,
                                        [i]: prev[i] === opt ? "" : opt,
                                      }))
                                    }
                                    className={`px-2 py-0.5 text-[11px] cursor-pointer ${
                                      ans === opt
                                        ? opt === "Yes"
                                          ? "bg-amber-100 text-amber-900 font-semibold"
                                          : "bg-[#EFF8F7] text-[#0B6E75] font-semibold"
                                        : "bg-white text-slate-500 hover:bg-slate-50"
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <textarea
                      rows={2}
                      aria-label="Chief complaint"
                      placeholder="Primary reason for consultation and symptom narrative..."
                      {...register("chief_complaint")}
                      className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#0B6E75]"
                    />
                  </DocumentSection>

                  {/* EXPANDED SUBJECTIVE SECTIONS WHEN SOAP TEMPLATE IS APPLIED */}
                  {soapTemplateApplied && (
                    <>
                      {/* POST-EECP SYMPTOMS */}
                      <DocumentSection
                        id="sec-sym"
                        title="Post-EECP Assessment"
                        headerRight={
                          <label className="inline-flex items-center gap-1.5 text-[12px] text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              className="rounded text-[#0B6E75]"
                              checked={postEecpOptions.every((opt) => postEecpAssessment[opt])}
                              onChange={(e) => {
                                const all: Record<string, boolean> = {};
                                postEecpOptions.forEach((opt) => {
                                  all[opt] = e.target.checked;
                                });
                                setPostEecpAssessment(all);
                              }}
                            />
                            <span>Select all</span>
                          </label>
                        }
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                          {postEecpOptions.map((opt) => (
                            <label
                              key={opt}
                              className="flex items-center gap-2 text-[12.5px] text-slate-700 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                className="rounded text-[#0B6E75]"
                                checked={postEecpAssessment[opt] || false}
                                onChange={(e) =>
                                  setPostEecpAssessment((prev) => ({
                                    ...prev,
                                    [opt]: e.target.checked,
                                  }))
                                }
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      </DocumentSection>

                      {/* HISTORY OF PRESENT ILLNESS */}
                      <DocumentSection
                        id="sec-hpi"
                        title="History of Present Illness"
                        headerRight={
                          <label className="inline-flex items-center gap-1.5 text-[12px] text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              className="rounded text-[#0B6E75]"
                              checked={hpiInitialAssessment}
                              onChange={(e) => setHpiInitialAssessment(e.target.checked)}
                            />
                            <span>Initial Assessment</span>
                          </label>
                        }
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div>
                            <label className="text-[11.5px] text-slate-500 block mb-1">
                              Chest Pain Frequency (/ week)
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. 2 / week"
                              value={hpiFreq}
                              onChange={(e) => setHpiFreq(e.target.value)}
                              className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px]"
                            />
                          </div>
                          <div>
                            <label className="text-[11.5px] text-slate-500 block mb-1">
                              S/L Nitroglycerin (/ week)
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. 1 / week"
                              value={hpiNitro}
                              onChange={(e) => setHpiNitro(e.target.value)}
                              className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px]"
                            />
                          </div>
                          <div>
                            <label className="text-[11.5px] text-slate-500 block mb-1">
                              Pain-Free Walk Time (min)
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. 15 mins"
                              value={hpiWalk}
                              onChange={(e) => setHpiWalk(e.target.value)}
                              className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2.5 pt-1">
                          <div className="flex items-center justify-between py-1 border-b border-slate-100">
                            <span className="text-[12.5px] text-slate-700">Chest Pain?</span>
                            <div className="inline-flex border border-slate-200 rounded overflow-hidden">
                              {(["No", "Yes", "Other"] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => setHpiChestPain(opt)}
                                  className={`px-2 py-0.5 text-[11px] cursor-pointer ${
                                    hpiChestPain === opt
                                      ? "bg-[#EFF8F7] text-[#0B6E75] font-semibold"
                                      : "bg-white text-slate-500"
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center justify-between py-1 border-b border-slate-100">
                            <span className="text-[12.5px] text-slate-700">Edema of Legs?</span>
                            <div className="inline-flex border border-slate-200 rounded overflow-hidden">
                              {(["No", "Yes", "Other"] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => setHpiEdema(opt)}
                                  className={`px-2 py-0.5 text-[11px] cursor-pointer ${
                                    hpiEdema === opt
                                      ? "bg-[#EFF8F7] text-[#0B6E75] font-semibold"
                                      : "bg-white text-slate-500"
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center justify-between py-1 border-b border-slate-100">
                            <span className="text-[12.5px] text-slate-700">Shortness of Breath?</span>
                            <div className="flex items-center gap-2">
                              {hpiSob === "Yes" && (
                                <div className="inline-flex gap-1">
                                  {["Class I", "Class II", "Class III", "Class IV"].map((cls) => (
                                    <button
                                      key={cls}
                                      type="button"
                                      onClick={() => setHpiNyha(cls)}
                                      className={`px-1.5 py-0.5 rounded text-[10.5px] border cursor-pointer ${
                                        hpiNyha === cls
                                          ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75]"
                                          : "border-slate-200 text-slate-500"
                                      }`}
                                    >
                                      {cls.replace("Class ", "")}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <div className="inline-flex border border-slate-200 rounded overflow-hidden">
                                {(["No", "Yes", "Other"] as const).map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => setHpiSob(opt)}
                                    className={`px-2 py-0.5 text-[11px] cursor-pointer ${
                                      hpiSob === opt
                                        ? "bg-[#EFF8F7] text-[#0B6E75] font-semibold"
                                        : "bg-white text-slate-500"
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between py-1 border-b border-slate-100">
                            <span className="text-[12.5px] text-slate-700">
                              Orthopnea / PND / Palpitations
                            </span>
                            <div className="flex items-center gap-1.5">
                              {[
                                { label: "Orthopnea", val: hpiOrthopnea, set: setHpiOrthopnea },
                                { label: "PND", val: hpiPnd, set: setHpiPnd },
                                { label: "Palp", val: hpiPalpitations, set: setHpiPalpitations },
                              ].map((row) => (
                                <button
                                  key={row.label}
                                  type="button"
                                  onClick={() => row.set(row.val === "Yes" ? "No" : "Yes")}
                                  className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                                    row.val === "Yes"
                                      ? "bg-amber-50 border-amber-300 text-amber-800 font-medium"
                                      : "bg-white border-slate-200 text-slate-500"
                                  }`}
                                >
                                  {row.label}: {row.val}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {hpiEdema === "Yes" && (
                          <div className="flex items-center gap-2 text-[12px]">
                            <span className="text-slate-500">Edema status:</span>
                            {["Improving", "Worsening", "Stable"].map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setHpiEdemaStatus(st)}
                                className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                                  hpiEdemaStatus === st
                                    ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75]"
                                    : "border-slate-200 text-slate-600"
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        )}

                        <textarea
                          rows={2}
                          aria-label="History of present illness"
                          placeholder="HPI narrative..."
                          {...register("hpi")}
                          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                        />
                      </DocumentSection>

                      {/* PAST MEDICAL HISTORY */}
                      <DocumentSection
                        id="sec-pmh"
                        title="Past Medical History"
                        headerRight={
                          <label className="inline-flex items-center gap-1.5 text-[12px] text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              className="rounded text-[#0B6E75]"
                              checked={pmhInitialAssessment}
                              onChange={(e) => setPmhInitialAssessment(e.target.checked)}
                            />
                            <span>Initial Assessment</span>
                          </label>
                        }
                      >
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {[
                            { label: "CAD Diagnosis", val: pmhCad, set: setPmhCad },
                            { label: "PTCA / Stent", val: pmhPtca, set: setPmhPtca },
                            { label: "CABG Surgery", val: pmhCabg, set: setPmhCabg },
                            { label: "Myocardial Infarction", val: pmhMi, set: setPmhMi },
                            { label: "Diabetes Type 1", val: pmhDm1, set: setPmhDm1 },
                            { label: "Diabetes Type 2", val: pmhDm2, set: setPmhDm2 },
                            { label: "Hypertension", val: pmhHtn, set: setPmhHtn },
                            { label: "Hyperlipidemia", val: pmhLipid, set: setPmhLipid },
                          ].map((item) => (
                            <div key={item.label}>
                              <label className="text-[11.5px] text-slate-500 block mb-1">
                                {item.label}
                              </label>
                              <input
                                type="text"
                                placeholder="Years / notes"
                                value={item.val}
                                onChange={(e) => item.set(e.target.value)}
                                className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                              />
                            </div>
                          ))}
                        </div>

                        <textarea
                          rows={2}
                          aria-label="Past medical history"
                          placeholder="Prior hospitalizations, surgical history, or family history..."
                          {...register("medical_history")}
                          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                        />
                      </DocumentSection>

                      {/* REVIEW OF SYSTEMS */}
                      <DocumentSection
                        id="sec-ros"
                        title="Review of Systems"
                        headerRight={
                          <div className="relative flex items-center gap-2">
                            {activeRosModules.length > 0 && (
                              <span className="text-[11.5px] font-medium text-[#0B6E75] tabular-nums">
                                {activeRosModules.length} added
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label="ROS Templates"
                              onClick={() => setRosPickerOpen((p) => !p)}
                              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[#0B6E75]/35 bg-[#EFF8F7] hover:bg-[#0B6E75] text-[#0B6E75] hover:text-white text-[12px] font-medium transition-colors cursor-pointer"
                            >
                              <Plus size={12} />
                              <span>Templates</span>
                            </button>

                            {rosPickerOpen && (
                              <div className="absolute right-0 top-full mt-1.5 w-80 bg-white border border-slate-200 rounded-lg shadow-xl z-40 p-2.5 space-y-2">
                                <div className="relative">
                                  <Search
                                    size={12}
                                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                  />
                                  <input
                                    type="text"
                                    placeholder="Filter ROS templates..."
                                    value={rosPickerSearch}
                                    onChange={(e) => setRosPickerSearch(e.target.value)}
                                    className="w-full h-8 pl-7 pr-2.5 rounded border border-slate-200 bg-slate-50 text-[12px]"
                                  />
                                </div>
                                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                                  {ROS_TEMPLATE_CATALOG.filter(
                                    (opt) =>
                                      !rosPickerSearch ||
                                      opt.name.toLowerCase().includes(rosPickerSearch.toLowerCase()) ||
                                      opt.shortLabel.toLowerCase().includes(rosPickerSearch.toLowerCase())
                                  ).map((opt) => {
                                    const added = activeRosModules.includes(opt.id);
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                          onAddRosModule(opt.id);
                                          setRosPickerOpen(false);
                                          setRosPickerSearch("");
                                        }}
                                        className="w-full px-2 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                                      >
                                        <div className="min-w-0">
                                          <div className="text-[12.5px] font-medium text-slate-800 truncate">
                                            {opt.name}
                                          </div>
                                          <div className="text-[11px] text-slate-500">
                                            {opt.subtitle}
                                          </div>
                                        </div>
                                        <span className="text-[11px] font-medium text-[#0B6E75] shrink-0">
                                          {added ? "Added" : "+ Add"}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        }
                      >
                        {/* Baseline Underline ROS Tabs */}
                        <div>
                          <div className="flex flex-wrap gap-4 border-b border-slate-200 mb-3">
                            {rosCategories.map((cat) => {
                              const isCurr = activeRosCat === cat.category;
                              const cnt = cat.items.filter((it) => rosChecked[it]).length;
                              return (
                                <button
                                  key={cat.category}
                                  type="button"
                                  onClick={() => setActiveRosCat(cat.category)}
                                  className={`pb-2 text-[12.5px] border-b-2 -mb-px cursor-pointer transition-colors ${
                                    isCurr
                                      ? "border-[#0B6E75] text-[#0B6E75] font-semibold"
                                      : "border-transparent text-slate-500 hover:text-slate-800"
                                  }`}
                                >
                                  {cat.category}
                                  {cnt > 0 ? ` (${cnt})` : ""}
                                </button>
                              );
                            })}
                          </div>

                          {rosCategories
                            .filter((c) => c.category === activeRosCat)
                            .map((cat) => (
                              <div key={cat.category} className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap gap-1.5">
                                    {cat.items.map((item) => {
                                      const on = rosChecked[item] || false;
                                      return (
                                        <button
                                          key={item}
                                          type="button"
                                          onClick={() =>
                                            setRosChecked((p) => ({
                                              ...p,
                                              [item]: !p[item],
                                            }))
                                          }
                                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[12px] border cursor-pointer ${
                                            on
                                              ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                                              : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                                          }`}
                                        >
                                          {on && <Check size={11} />}
                                          <span>{item}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                  <label className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      className="rounded text-[#0B6E75]"
                                      checked={rosHeaders[cat.category] ?? true}
                                      onChange={(e) =>
                                        setRosHeaders((p) => ({
                                          ...p,
                                          [cat.category]: e.target.checked,
                                        }))
                                      }
                                    />
                                    <span>Include in note</span>
                                  </label>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <input
                                    type="text"
                                    placeholder={`${cat.category} observations...`}
                                    value={rosNotes[cat.category]?.col1 || ""}
                                    onChange={(e) =>
                                      setRosNotes((p) => ({
                                        ...p,
                                        [cat.category]: {
                                          ...p[cat.category],
                                          col1: e.target.value,
                                        },
                                      }))
                                    }
                                    className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px]"
                                  />
                                  <input
                                    type="text"
                                    placeholder="Additional notes..."
                                    value={rosNotes[cat.category]?.col2 || ""}
                                    onChange={(e) =>
                                      setRosNotes((p) => ({
                                        ...p,
                                        [cat.category]: {
                                          ...p[cat.category],
                                          col2: e.target.value,
                                        },
                                      }))
                                    }
                                    className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px]"
                                  />
                                </div>
                              </div>
                            ))}
                        </div>

                        {/* Cumulatively Appended ROS Modules */}
                        {activeRosModules.map((modId) => {
                          if (modId === "cag") {
                            return (
                              <CagModuleCard
                                key="cag"
                                data={cagData}
                                onChange={setCagData}
                                onSync={handleSyncCag}
                                onRemove={() => onRemoveRosModule("cag")}
                              />
                            );
                          }
                          if (modId === "cin") {
                            return (
                              <CinModuleCard
                                key="cin"
                                data={cinData}
                                onChange={setCinData}
                                onRemove={() => onRemoveRosModule("cin")}
                              />
                            );
                          }
                          if (modId === "ecg") {
                            return (
                              <EcgModuleCard
                                key="ecg"
                                data={ecgData}
                                onChange={setEcgData}
                                onSync={handleSyncEcg}
                                onRemove={() => onRemoveRosModule("ecg")}
                              />
                            );
                          }
                          if (modId === "echo") {
                            return (
                              <EchoModuleCard
                                key="echo"
                                data={echoData}
                                onChange={setEchoData}
                                onSync={handleSyncEcho}
                                onRemove={() => onRemoveRosModule("echo")}
                              />
                            );
                          }
                          if (modId === "systemic") {
                            return (
                              <SystemicModuleCard
                                key="systemic"
                                data={systemicData}
                                onChange={setSystemicData}
                                onRemove={() => onRemoveRosModule("systemic")}
                              />
                            );
                          }
                          if (modId === "tmt") {
                            return (
                              <div key="tmt" className="pt-4 mt-4 border-t border-slate-200 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5">
                                    <h4 className="text-[13px] font-semibold text-slate-900">
                                      Treadmill Stress Test (TMT)
                                    </h4>
                                    <span className="text-[11.5px] font-medium text-[#0B6E75] tabular-nums">
                                      {tmtPctApmhr}% APMHR
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={handleSyncTmt}
                                      className="text-[12px] font-medium text-[#0B6E75] hover:underline cursor-pointer"
                                    >
                                      Sync to Assessment
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onRemoveRosModule("tmt")}
                                      title="Remove TMT module"
                                      className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  <div>
                                    <label className="text-[11.5px] text-slate-500 block mb-1">
                                      Protocol
                                    </label>
                                    <div className="flex flex-wrap gap-1.5">
                                      {["Standard Bruce Protocol", "Modified Bruce Protocol", "Naughton Protocol"].map(
                                        (p) => (
                                          <button
                                            key={p}
                                            type="button"
                                            onClick={() => setTmtProtocol(p)}
                                            className={`px-2 py-1 rounded text-[11.5px] border cursor-pointer ${
                                              tmtProtocol === p
                                                ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                                                : "bg-white border-slate-200 text-slate-600"
                                            }`}
                                          >
                                            {p}
                                          </button>
                                        )
                                      )}
                                    </div>
                                  </div>

                                  <div>
                                    <label className="text-[11.5px] text-slate-500 block mb-1">
                                      Indications
                                    </label>
                                    <div className="flex flex-wrap gap-1.5">
                                      {[
                                        "Exertional Chest Pain",
                                        "Known / Suspected CAD",
                                        "Post-EECP Assessment",
                                      ].map((ind) => {
                                        const on = tmtIndication[ind] || false;
                                        return (
                                          <button
                                            key={ind}
                                            type="button"
                                            onClick={() =>
                                              setTmtIndication((p) => ({ ...p, [ind]: !p[ind] }))
                                            }
                                            className={`px-2 py-1 rounded text-[11.5px] border cursor-pointer ${
                                              on
                                                ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                                                : "bg-white border-slate-200 text-slate-600"
                                            }`}
                                          >
                                            {ind}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                  <div>
                                    <label className="text-[11.5px] text-slate-500 block mb-1">
                                      Max HR (bpm)
                                    </label>
                                    <input
                                      type="number"
                                      value={tmtMaxHr}
                                      onChange={(e) => {
                                        setTmtMaxHr(e.target.value);
                                        const apmhr = 220 - patientAge;
                                        const val = Number(e.target.value);
                                        if (val > 0) setTmtPctApmhr(((val / apmhr) * 100).toFixed(1));
                                      }}
                                      className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px] tabular-nums"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[11.5px] text-slate-500 block mb-1">
                                      Peak BP (mmHg)
                                    </label>
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="number"
                                        value={tmtBpSys}
                                        onChange={(e) => setTmtBpSys(e.target.value)}
                                        className="w-full h-8 px-2 rounded-md border border-slate-200 text-[12.5px] tabular-nums"
                                      />
                                      <span className="text-slate-400">/</span>
                                      <input
                                        type="number"
                                        value={tmtBpDia}
                                        onChange={(e) => setTmtBpDia(e.target.value)}
                                        className="w-full h-8 px-2 rounded-md border border-slate-200 text-[12.5px] tabular-nums"
                                      />
                                    </div>
                                  </div>
                                  <div>
                                    <label className="text-[11.5px] text-slate-500 block mb-1">
                                      Workload (METs)
                                    </label>
                                    <input
                                      type="number"
                                      step="0.1"
                                      value={tmtMets}
                                      onChange={(e) => setTmtMets(e.target.value)}
                                      className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px] tabular-nums"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[11.5px] text-slate-500 block mb-1">
                                      Time (min / sec)
                                    </label>
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="number"
                                        value={tmtDurationMin}
                                        onChange={(e) => setTmtDurationMin(e.target.value)}
                                        className="w-full h-8 px-2 rounded-md border border-slate-200 text-[12.5px] tabular-nums"
                                      />
                                      <input
                                        type="number"
                                        value={tmtDurationSec}
                                        onChange={(e) => setTmtDurationSec(e.target.value)}
                                        className="w-full h-8 px-2 rounded-md border border-slate-200 text-[12.5px] tabular-nums"
                                      />
                                    </div>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  <div>
                                    <label className="text-[11.5px] text-slate-500 block mb-1">
                                      ECG Changes
                                    </label>
                                    <select
                                      style={COMPACT_SELECT_STYLE}
                                      value={tmtEcgChanges}
                                      onChange={(e) => setTmtEcgChanges(e.target.value)}
                                      className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
                                    >
                                      <option>No ischemic ST-segment depression or elevation</option>
                                      <option>Horizontal ST depression &gt;= 1.0 mm</option>
                                      <option>Downsloping ST depression &gt;= 1.0 mm</option>
                                      <option>Upsloping ST depression</option>
                                      <option>Frequent premature ventricular contractions (PVCs)</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="text-[11.5px] text-slate-500 block mb-1">
                                      Impression
                                    </label>
                                    <input
                                      type="text"
                                      value={tmtImpression}
                                      onChange={(e) => setTmtImpression(e.target.value)}
                                      className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px]"
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        })}

                        <textarea
                          rows={2}
                          aria-label="Review of systems"
                          placeholder="General ROS narrative..."
                          {...register("ros")}
                          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                        />
                      </DocumentSection>
                    </>
                  )}

                  {/* VITAL SIGNS (ALWAYS VISIBLE) */}
                  <DocumentSection
                    id="sec-vitals"
                    title="Vital Signs"
                    headerRight={
                      ["doctor", "assistant", "therapist"].includes(user.role) &&
                      editable && (
                        <button
                          type="button"
                          onClick={() => setModal("vitals")}
                          className="text-[12px] font-medium text-[#0B6E75] hover:underline cursor-pointer"
                        >
                          + Record Vitals
                        </button>
                      )
                    }
                  >
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="text-[11.5px] text-slate-500 block mb-1">
                          Blood Pressure (mmHg)
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            placeholder="120"
                            defaultValue={latestVital?.bp_sys || ""}
                            className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[13px] tabular-nums"
                          />
                          <span className="text-slate-400">/</span>
                          <input
                            placeholder="80"
                            defaultValue={latestVital?.bp_dia || ""}
                            className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[13px] tabular-nums"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11.5px] text-slate-500 block mb-1">
                          Pulse (bpm)
                        </label>
                        <input
                          placeholder="72"
                          defaultValue={latestVital?.pulse_bpm || ""}
                          className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[13px] tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="text-[11.5px] text-slate-500 block mb-1">
                          Weight (kg) / Height (cm)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            placeholder="68"
                            defaultValue={latestVital?.weight_kg || ""}
                            className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[13px] tabular-nums"
                          />
                          <input
                            placeholder="165"
                            defaultValue={latestVital?.height_cm || ""}
                            className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[13px] tabular-nums"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11.5px] text-slate-500 block mb-1">
                          Resp Rate / Pattern
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            placeholder="18"
                            className="w-16 h-8 px-2 rounded-md border border-slate-200 text-[13px] tabular-nums"
                          />
                          <select
                            defaultValue="Normal"
                            style={COMPACT_SELECT_STYLE}
                            className="flex-1 rounded-md border border-slate-200 bg-white text-slate-800"
                          >
                            <option>Normal</option>
                            <option>Dyspneic</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </DocumentSection>

                  {/* PHYSICAL EXAM & ASSESSMENT (ONLY WHEN SOAP TEMPLATE APPLIED) */}
                  {soapTemplateApplied && (
                    <>
                      <DocumentSection
                        id="sec-pe"
                        title="Physical Examination"
                        headerRight={
                          <button
                            type="button"
                            onClick={() => {
                              const t =
                                templates.data?.find((x) => x.name.includes("EECP")) || {
                                  name: "HUH EECP SOAP_Practice",
                                  code: "EECP_SOAP",
                                };
                              setViewingTemplate(t);
                            }}
                            className="text-[12px] font-medium text-[#0B6E75] hover:underline cursor-pointer"
                          >
                            PE Templates
                          </button>
                        }
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          <div className="space-y-1.5">
                            <div className="text-[12px] font-medium text-slate-700">Lungs</div>
                            <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                className="rounded text-[#0B6E75]"
                                checked={peLungsAuscultation}
                                onChange={(e) => setPeLungsAuscultation(e.target.checked)}
                              />
                              <span>Auscultation recorded</span>
                            </label>
                            <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                className="rounded text-[#0B6E75]"
                                checked={peLungsOther}
                                onChange={(e) => setPeLungsOther(e.target.checked)}
                              />
                              <span>Abnormal findings</span>
                            </label>
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-[12px] font-medium text-slate-700">Heart</div>
                            <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                className="rounded text-[#0B6E75]"
                                checked={peHeartAuscultation}
                                onChange={(e) => setPeHeartAuscultation(e.target.checked)}
                              />
                              <span>Auscultation recorded</span>
                            </label>
                            <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                className="rounded text-[#0B6E75]"
                                checked={peHeartOther}
                                onChange={(e) => setPeHeartOther(e.target.checked)}
                              />
                              <span>Murmur / extra sounds</span>
                            </label>
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-[12px] font-medium text-slate-700">Rhythm</div>
                            <div className="flex flex-wrap gap-1">
                              {["Pacemaker", "LBBB", "RBBB", "Atrial Fibrillation", "Atrial Flutter"].map(
                                (rhythm) => {
                                  const on = peRhythm[rhythm] || false;
                                  return (
                                    <button
                                      key={rhythm}
                                      type="button"
                                      onClick={() =>
                                        setPeRhythm((p) => ({ ...p, [rhythm]: !p[rhythm] }))
                                      }
                                      className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                                        on
                                          ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                                          : "bg-white border-slate-200 text-slate-600"
                                      }`}
                                    >
                                      {rhythm}
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-[12px] font-medium text-slate-700">Heart Block</div>
                            <div className="flex flex-wrap gap-1">
                              {["First - Degree", "Second - Degree", "Third - Degree", "Other"].map(
                                (hb) => (
                                  <button
                                    key={hb}
                                    type="button"
                                    onClick={() => setPeHeartBlock(peHeartBlock === hb ? "" : hb)}
                                    className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                                      peHeartBlock === hb
                                        ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                                        : "bg-white border-slate-200 text-slate-600"
                                    }`}
                                  >
                                    {hb}
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          aria-label="Physical examination"
                          placeholder="Physical examination narrative..."
                          {...register("examination")}
                          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                        />
                      </DocumentSection>

                      <DocumentSection
                        id="sec-assessment"
                        title="Assessment & Diagnoses"
                        headerRight={
                          <div className="flex flex-wrap items-center gap-3 text-[12px]">
                            <button
                              type="button"
                              onClick={() => setActiveTplModal("assessment")}
                              className="text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              CAG / Echo Templates
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTplModal("diagnosis")}
                              className="text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              Diagnosis Templates
                            </button>
                            <button
                              type="button"
                              onClick={() => setModal("diagnoses")}
                              className="font-medium text-[#0B6E75] hover:underline cursor-pointer"
                            >
                              + Add Diagnosis
                            </button>
                          </div>
                        }
                      >
                        {(chart?.diagnoses || []).length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {(chart.diagnoses || []).map((d: Row) => (
                              <span
                                key={d.id}
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[12px] text-slate-800"
                              >
                                {d.code && (
                                  <span className="font-mono text-[11px] font-semibold text-[#0B6E75]">
                                    {d.code}
                                  </span>
                                )}
                                <span>{d.description || d.diagnosis || d.name}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        <textarea
                          rows={3}
                          aria-label="Assessment"
                          placeholder="Assessment notes and clinical synthesis..."
                          {...register("assessment")}
                          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                        />
                      </DocumentSection>
                    </>
                  )}

                  {/* PLAN / ORDERS & FOLLOW-UP */}
                  <DocumentSection
                    id="sec-plan"
                    title={soapTemplateApplied ? "Plan & Orders" : "Orders & Follow-Up"}
                    headerRight={
                      <div className="flex flex-wrap items-center gap-3 text-[12px]">
                        <button
                          type="button"
                          onClick={() => setActiveTplModal("prescription")}
                          className="text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Rx Templates
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTplModal("add_rx")}
                          className="font-medium text-[#0B6E75] hover:underline cursor-pointer"
                        >
                          + Prescriptions
                        </button>
                        <button
                          type="button"
                          onClick={() => setModal("orders")}
                          className="font-medium text-[#0B6E75] hover:underline cursor-pointer"
                        >
                          + Lab Orders
                        </button>
                        <button
                          type="button"
                          onClick={() => setModal("orders")}
                          className="font-medium text-[#0B6E75] hover:underline cursor-pointer"
                        >
                          + Echo / Imaging
                        </button>
                      </div>
                    }
                  >
                    {encounterOrdersAndMeds.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pb-1">
                        {encounterOrdersAndMeds.map((r: Row) => (
                          <span
                            key={r.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-[12px] text-slate-800"
                          >
                            <span>{r.trade_name || r.name || r.description}</span>
                            <span className="text-[10.5px] text-slate-500">
                              {r.status || "active"}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                    {soapTemplateApplied && (
                      <>
                        <textarea
                          rows={3}
                          aria-label="Care plan"
                          placeholder="Care plan and therapy directives..."
                          {...register("plan")}
                          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                        />

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[12.5px] font-medium text-slate-800">
                                Diet Recommendation
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setTemplateScope("Diet Recommendations");
                                  setTemplateDropdownOpen(true);
                                }}
                                className="text-[11.5px] text-[#0B6E75] hover:underline cursor-pointer"
                              >
                                Diet Templates
                              </button>
                            </div>
                            <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                className="rounded text-[#0B6E75]"
                                checked={dietAvoidPotassium}
                                onChange={(e) => setDietAvoidPotassium(e.target.checked)}
                              />
                              <span>Avoid high-potassium foods</span>
                            </label>
                            {dietAvoidPotassium && (
                              <div className="flex flex-wrap gap-3 pl-5 text-[12px]">
                                {[
                                  { label: "Fruits", val: dietFruits, set: setDietFruits },
                                  { label: "Vegetables", val: dietVeg, set: setDietVeg },
                                  { label: "Others", val: dietOthers, set: setDietOthers },
                                ].map((d) => (
                                  <label key={d.label} className="flex items-center gap-1.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      className="rounded text-[#0B6E75]"
                                      checked={d.val}
                                      onChange={(e) => d.set(e.target.checked)}
                                    />
                                    <span>{d.label}</span>
                                  </label>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="space-y-2">
                            <span className="text-[12.5px] font-medium text-slate-800 block">
                              Lifestyle Modifications
                            </span>
                            <div className="grid grid-cols-2 gap-1.5 text-[12px] text-slate-700">
                              {[
                                "Regular physical exercise",
                                "Avoid alcohol",
                                "Quit smoking",
                                "Yoga / Relaxation",
                                "Maintain ideal BMI",
                                "Medication adherence",
                              ].map((ls) => (
                                <label key={ls} className="flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    className="rounded text-[#0B6E75]"
                                    checked={lifestyleItems[ls] || false}
                                    onChange={(e) =>
                                      setLifestyleItems((p) => ({ ...p, [ls]: e.target.checked }))
                                    }
                                  />
                                  <span>{ls}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-slate-100">
                          <label className="flex items-center gap-2 text-[12.5px] font-medium text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              className="rounded text-[#0B6E75]"
                              checked={treatmentNotesCheck}
                              onChange={(e) => setTreatmentNotesCheck(e.target.checked)}
                            />
                            <span>EECP Treatment Protocol Parameters</span>
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              "Inflation < 75-150 ms",
                              "Deflation 150-300 ms",
                              "SpO2 > 96%",
                              "D/S ratio >= 1.2",
                              "Restrict fluid",
                              "Pressure 200-260 mmHg",
                            ].map((item) => {
                              const on = treatmentNotesItems[item] || false;
                              return (
                                <button
                                  key={item}
                                  type="button"
                                  onClick={() =>
                                    setTreatmentNotesItems((p) => ({ ...p, [item]: !p[item] }))
                                  }
                                  className={`px-2 py-0.5 rounded text-[11.5px] border cursor-pointer ${
                                    on
                                      ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                                      : "bg-white border-slate-200 text-slate-600"
                                  }`}
                                >
                                  {item}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-100">
                          <div className="space-y-1.5">
                            <div className="text-[12.5px] font-medium text-slate-800">
                              Patient Instructions
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {[
                                "Take medication regularly",
                                "Salt restricted diet",
                                "Potassium low diet",
                                "Fluid restriction",
                                "Know your drug",
                                "Report chest pain / SOB",
                              ].map((inst) => (
                                <label
                                  key={inst}
                                  className="flex items-center gap-1.5 text-[12px] text-slate-700 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    className="rounded text-[#0B6E75]"
                                    checked={instructionsItems[inst] || false}
                                    onChange={(e) =>
                                      setInstructionsItems((p) => ({
                                        ...p,
                                        [inst]: e.target.checked,
                                      }))
                                    }
                                  />
                                  <span>{inst}</span>
                                </label>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="flex items-center gap-2 text-[12.5px] font-medium text-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                className="rounded text-[#0B6E75]"
                                checked={repeatEecpCheck}
                                onChange={(e) => setRepeatEecpCheck(e.target.checked)}
                              />
                              <span>When to repeat EECP treatment?</span>
                            </label>
                            <p className="text-[11.5px] text-slate-500">
                              May repeat after evaluating response to the 35-session course.
                            </p>
                          </div>
                        </div>
                      </>
                    )}

                    {/* FOLLOW-UP & OUTCOME */}
                    <div
                      id="sec-fu"
                      className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-4 scroll-mt-32"
                    >
                      <div className="md:col-span-2">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[12px] font-medium text-slate-700">
                            Follow-up Instructions
                          </label>
                          <button
                            type="button"
                            onClick={() => notify("Follow-up appointment requested")}
                            className="text-[11.5px] text-[#0B6E75] hover:underline cursor-pointer"
                          >
                            + Request Follow-up
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          placeholder="Return timeline and advice..."
                          {...register("follow_up")}
                          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                        />
                      </div>

                      <div>
                        <label className="text-[12px] font-medium text-slate-700 block mb-1">
                          Post-EECP Outcome
                        </label>
                        <select
                          style={COMPACT_SELECT_STYLE}
                          {...register("outcome")}
                          className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
                        >
                          <option value="">Not assessed</option>
                          {outcomes.map((x) => (
                            <option key={x} value={x}>
                              {x}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </DocumentSection>
                </div>
              )}
            </fieldset>

            {encounter.carry_forwards?.map((r: Row) => (
              <div
                key={r.id}
                className="px-4 py-2 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600"
              >
                Historical {label(r.section)} copied from {dateTime(r.source_date)}.
              </div>
            ))}

            {editable && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-[12px] text-slate-500">
                  {isDirty ? "Unsaved changes" : "Saved"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModal("preview")}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
                  >
                    <Eye size={13} />
                    <span>Preview SOAP</span>
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Save size={13} />
                    <span>Save Draft</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setModal("sign")}
                    className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck size={13} />
                    <span>Sign Note</span>
                  </button>
                </div>
              </div>
            )}
          </form>

          {encounter.amendments?.map((a: Row) => (
            <div
              key={a.id}
              className="mt-4 p-3.5 rounded-lg bg-amber-50/50 border border-amber-200 text-xs space-y-1"
            >
              <div className="font-semibold text-amber-900">
                Signed Amendment · {dateTime(a.created_at)}
              </div>
              <div className="text-amber-800">
                <strong>Reason:</strong> {a.reason}
              </div>
              <div className="text-slate-800 whitespace-pre-wrap">{a.content}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
