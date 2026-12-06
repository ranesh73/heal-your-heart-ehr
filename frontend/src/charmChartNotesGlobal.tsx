import React, { useState, useMemo, useEffect } from "react";
import {
  Plus,
  Search,
  Trash2,
  X,
  CheckCircle2,
  FileText,
  Building2,
  Video,
  Check,
  RotateCcw,
} from "lucide-react";
import { api, navigate, Row } from "./api";
import { useApp } from "./context";
import { useQuery } from "@tanstack/react-query";
import { ClinicalSelect } from "./ClinicalSelect";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type StatusTab = "Unsigned" | "Today" | "Signed" | "All";

const VISIT_TYPE_PRESETS = [
  "EECP On-going Visit",
  "Cardiology Consultation",
  "Follow-up Visit",
  "EECP Treatment 20 Sessions",
  "Walk-in (New Patient Visit)",
];

const NUM_STYLE: React.CSSProperties = {
  fontVariantNumeric: "tabular-nums lining-nums",
  fontFeatureSettings: '"zero" 0',
};

const MRN_STYLE: React.CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  fontVariantNumeric: "tabular-nums lining-nums",
  fontFeatureSettings: '"zero" 0',
};

function extractSelectValue(valOrEvent: any): string {
  if (typeof valOrEvent === "string") return valOrEvent;
  if (valOrEvent && typeof valOrEvent === "object" && valOrEvent.target) {
    return String(valOrEvent.target.value ?? "");
  }
  return String(valOrEvent ?? "");
}

function getPatientDisplayName(pat?: Row): string {
  if (!pat) return "Patient";
  return (
    pat.name ||
    [pat.first_name, pat.last_name].filter(Boolean).join(" ").trim() ||
    "Patient"
  );
}

function getPatientInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PT";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getPatientDemographics(pat?: Row): string {
  if (!pat) return "";
  const s = pat.sex || pat.gender ? (String(pat.sex || pat.gender).toUpperCase().startsWith("M") ? "M" : "F") : "";
  let age = "";
  if (pat.age !== undefined && pat.age !== null && pat.age !== "") {
    age = `${pat.age} y`;
  } else if (pat.dob) {
    const birth = new Date(pat.dob);
    if (!Number.isNaN(birth.getTime())) {
      const yr = new Date().getFullYear() - birth.getFullYear();
      if (yr >= 0 && yr < 130) age = `${yr} y`;
    }
  }
  return [s, age].filter(Boolean).join(", ");
}

function isSameLocalDay(dateStr?: string): boolean {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function CharmChartNotesGlobal() {
  const { user, patients, staff, refresh, notify } = useApp();

  // Worklist Filters
  const [activeTab, setActiveTab] = useState<StatusTab>("Unsigned");
  const [providerFilter, setProviderFilter] = useState<string>("All");
  const [visitTypeFilter, setVisitTypeFilter] = useState<string>("All");
  const [patientSearch, setPatientSearch] = useState<string>("");

  // Start Consultation Launcher Modal State
  const [showConsultModal, setShowConsultModal] = useState(false);
  const [modalPatientQuery, setModalPatientQuery] = useState("");
  const [consultPatientId, setConsultPatientId] = useState("");
  const [consultProviderId, setConsultProviderId] = useState("");
  const [consultVisitType, setConsultVisitType] = useState("EECP On-going Visit");
  const [consultMode, setConsultMode] = useState<"In Person" | "TeleHealth">("In Person");
  const [consultChiefComplaint, setConsultChiefComplaint] = useState("");
  const [creatingConsult, setCreatingConsult] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Set default provider to currently logged-in user if doctor/assistant
  useEffect(() => {
    if (user?.id && !consultProviderId) {
      setConsultProviderId(user.id);
    }
  }, [user, consultProviderId]);

  // Fast mapping tables
  const patientsMap = useMemo(() => {
    const map = new Map<string, Row>();
    (patients || []).forEach((p) => {
      if (p.id) map.set(p.id, p);
    });
    return map;
  }, [patients]);

  const staffMap = useMemo(() => {
    const map = new Map<string, Row>();
    (staff || []).forEach((s) => {
      if (s.id) map.set(s.id, s);
    });
    return map;
  }, [staff]);

  // Query global encounters across practice
  const encountersQuery = useQuery({
    queryKey: ["chart-notes-encounters"],
    queryFn: async () => {
      const res = await api<Row[]>("/encounters");
      return res || [];
    },
    refetchInterval: 30000,
  });

  const allEncounters = encountersQuery.data || [];

  // Tab counts
  const tabCounts = useMemo(() => {
    let unsigned = 0;
    let today = 0;
    let signed = 0;

    for (const enc of allEncounters) {
      const isSigned = enc.status === "signed";
      if (!isSigned) unsigned++;
      if (isSigned) signed++;
      if (isSameLocalDay(enc.created_at)) today++;
    }

    return {
      Unsigned: unsigned,
      Today: today,
      Signed: signed,
      All: allEncounters.length,
    };
  }, [allEncounters]);

  // Filtered encounters
  const filteredEncounters = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    return allEncounters.filter((enc) => {
      const isSigned = enc.status === "signed";

      if (activeTab === "Unsigned" && isSigned) return false;
      if (activeTab === "Signed" && !isSigned) return false;
      if (activeTab === "Today" && !isSameLocalDay(enc.created_at)) return false;

      if (providerFilter !== "All" && enc.provider_id !== providerFilter) {
        return false;
      }

      if (visitTypeFilter !== "All") {
        const vt = (enc.visit_type || "").toLowerCase();
        const target = visitTypeFilter.toLowerCase();
        if (!vt.includes(target) && !target.includes(vt)) {
          return false;
        }
      }

      if (q) {
        const p = patientsMap.get(enc.patient_id);
        const prov = staffMap.get(enc.provider_id);
        const nameMatch = getPatientDisplayName(p).toLowerCase().includes(q);
        const mrnMatch = (p?.mrn || "").toLowerCase().includes(q);
        const idMatch = (enc.patient_id || "").toLowerCase().includes(q);
        const provMatch = (prov?.name || "").toLowerCase().includes(q);
        const visitMatch = (enc.visit_type || "").toLowerCase().includes(q);
        if (!nameMatch && !mrnMatch && !idMatch && !provMatch && !visitMatch) {
          return false;
        }
      }

      return true;
    });
  }, [
    allEncounters,
    activeTab,
    providerFilter,
    visitTypeFilter,
    patientSearch,
    patientsMap,
    staffMap,
  ]);

  // Modal patient search list
  const modalFilteredPatients = useMemo(() => {
    const q = modalPatientQuery.trim().toLowerCase();
    if (!q) return patients.slice(0, 8);
    return patients
      .filter((p) => {
        const name = getPatientDisplayName(p).toLowerCase();
        const mrn = (p.mrn || "").toLowerCase();
        const phone = (p.phone || "").toLowerCase();
        return name.includes(q) || mrn.includes(q) || phone.includes(q);
      })
      .slice(0, 12);
  }, [patients, modalPatientQuery]);

  const selectedModalPatient = useMemo(
    () => patientsMap.get(consultPatientId),
    [patientsMap, consultPatientId]
  );

  const hasExtraFilters =
    providerFilter !== "All" ||
    visitTypeFilter !== "All" ||
    patientSearch.trim().length > 0;

  const resetFilters = () => {
    setProviderFilter("All");
    setVisitTypeFilter("All");
    setPatientSearch("");
  };

  const openConsultLauncher = () => {
    setConsultPatientId("");
    setModalPatientQuery("");
    setConsultChiefComplaint("");
    setConsultVisitType("EECP On-going Visit");
    setConsultMode("In Person");
    setShowConsultModal(true);
  };

  const handleStartConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consultPatientId) {
      notify("Please select a patient before starting consultation.");
      return;
    }
    setCreatingConsult(true);
    try {
      const payload: Record<string, any> = {
        patient_id: consultPatientId,
        provider_id: consultProviderId || user?.id || null,
        visit_type: consultVisitType,
        mode: consultMode,
        status: "draft",
        chief_complaint: consultChiefComplaint.trim() || undefined,
        reason: consultChiefComplaint.trim() || consultVisitType,
      };

      const newEnc = await api<Row>("/encounters", "POST", payload);
      notify("Consultation created.");
      setShowConsultModal(false);
      refresh();
      encountersQuery.refetch();

      if (newEnc?.id) {
        navigate(`/encounter/${newEnc.id}/${consultPatientId}`);
      }
    } catch (err: any) {
      notify("Failed to initialize consultation: " + (err.message || String(err)));
    } finally {
      setCreatingConsult(false);
    }
  };

  const handleDeleteEncounter = async (e: React.MouseEvent, enc: Row) => {
    e.stopPropagation();
    if (enc.status === "signed") {
      notify("Signed and finalized clinical notes cannot be deleted.");
      return;
    }
    const pat = patientsMap.get(enc.patient_id);
    const patName = getPatientDisplayName(pat);
    if (!window.confirm(`Delete draft chart note for ${patName}?`)) {
      return;
    }
    setDeletingId(enc.id);
    try {
      await api(`/encounters/${enc.id}`, "DELETE");
      notify("Draft chart note deleted.");
      encountersQuery.refetch();
    } catch (err: any) {
      notify("Error deleting chart note: " + (err.message || String(err)));
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "—";
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatTime = (dateStr?: string) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  };

  const getRecordId = (patientId: string, pat?: Row) => {
    return (
      pat?.mrn ||
      (patientId ? "HYN-" + patientId.slice(0, 6).toUpperCase() : "—")
    );
  };

  const tabs: { id: StatusTab; label: string; count: number }[] = [
    { id: "Unsigned", label: "Unsigned", count: tabCounts.Unsigned },
    { id: "Today", label: "Today", count: tabCounts.Today },
    { id: "Signed", label: "Signed", count: tabCounts.Signed },
    { id: "All", label: "All Notes", count: tabCounts.All },
  ];

  return (
    <div className="max-w-[1440px] mx-auto space-y-4">
      {/* 1. Header Bar: Subtracted fluff, clear hierarchy */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-1 border-b border-slate-200">
        <div>
          <h1
            style={{ fontSize: "21px", fontWeight: 600, letterSpacing: 0 }}
            className="text-slate-900 leading-snug"
          >
            Chart Notes
          </h1>
          <div className="text-[12.5px] text-slate-500 mt-0.5">
            Clinical encounter worklist and signed SOAP documentation
          </div>
        </div>

        <button
          type="button"
          onClick={openConsultLauncher}
          style={{ borderRadius: "4px" }}
          className="inline-flex items-center justify-center gap-1.5 bg-[#0B6E75] hover:bg-[#08545A] text-white text-[12px] font-semibold h-8 px-3 transition-colors cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
        >
          <Plus size={14} />
          <span>New consultation</span>
        </button>
      </div>

      {/* 2. Worklist Card Container: Clean 6px radius, 1px border, zero floaty shadow */}
      <div
        style={{ borderRadius: "6px", borderWidth: "1px" }}
        className="bg-white border-slate-200 overflow-hidden"
      >
        {/* Filter Toolbar: 4px grid rhythm, 32px standard input heights */}
        <div className="p-3 border-b border-slate-200 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 bg-white">
          {/* Segmented Status Tabs */}
          <div
            style={{ borderRadius: "4px" }}
            className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 shrink-0"
            role="tablist"
            aria-label="Chart note status filter"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  style={{ borderRadius: "3px" }}
                  className={`inline-flex items-center gap-1.5 px-2.5 h-7 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? "bg-white text-slate-900 font-semibold shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    style={NUM_STYLE}
                    className={`px-1.5 py-0.2 rounded text-[10.5px] font-medium ${
                      tab.id === "Unsigned" && tab.count > 0
                        ? isActive
                          ? "bg-amber-100 text-amber-800"
                          : "bg-amber-100/80 text-amber-700"
                        : isActive
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-slate-200/70 text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Secondary Filters */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0 flex-1 justify-end">
            {/* Search Input */}
            <div className="relative w-full sm:w-56 shrink-0">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                placeholder="Search patient, MRN, clinician…"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                style={{ borderRadius: "4px" }}
                className="w-full h-8 pl-8 pr-7 bg-white border border-slate-200 text-[12px] text-slate-800 placeholder-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E75] transition-colors"
              />
              {patientSearch && (
                <button
                  type="button"
                  onClick={() => setPatientSearch("")}
                  title="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Provider Filter */}
            <div className="w-full sm:w-44 shrink-0">
              <ClinicalSelect
                aria-label="Clinician"
                placeholder="Clinician"
                value={providerFilter}
                onChange={(val) => setProviderFilter(extractSelectValue(val))}
                options={[
                  { value: "All", label: "All Clinicians" },
                  ...(staff || [])
                    .filter((s) => ["doctor", "assistant"].includes(s.role))
                    .map((s) => ({ value: s.id, label: s.name })),
                ]}
              />
            </div>

            {/* Visit Type Filter */}
            <div className="w-full sm:w-48 shrink-0">
              <ClinicalSelect
                aria-label="Visit Type"
                placeholder="Visit Type"
                value={visitTypeFilter}
                onChange={(val) => setVisitTypeFilter(extractSelectValue(val))}
                options={[
                  { value: "All", label: "All Visit Types" },
                  ...VISIT_TYPE_PRESETS.map((vt) => ({ value: vt, label: vt })),
                ]}
              />
            </div>

            {/* Reset Button */}
            {hasExtraFilters && (
              <button
                type="button"
                onClick={resetFilters}
                style={{ borderRadius: "4px" }}
                className="h-8 px-2.5 text-[11.5px] font-medium text-slate-600 hover:text-slate-900 border border-slate-200 bg-white hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* 3. Encounters Table / Worklist */}
        {encountersQuery.isLoading ? (
          <div className="p-8 text-center text-[12.5px] text-slate-500">
            Loading chart notes…
          </div>
        ) : filteredEncounters.length === 0 ? (
          <div className="p-8 text-center">
            <h3 className="text-[14px] font-semibold text-slate-800">
              {activeTab === "Unsigned" && !hasExtraFilters
                ? "No unsigned notes pending"
                : "No chart notes match your filter criteria"}
            </h3>
            <p className="text-[12px] text-slate-500 mt-1 max-w-md mx-auto">
              {activeTab === "Unsigned" && !hasExtraFilters
                ? "All consultation notes have been finalized and signed."
                : "Clear your filters or select a different status view."}
            </p>
            <div className="flex items-center justify-center gap-2 mt-3">
              {hasExtraFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  style={{ borderRadius: "4px" }}
                  className="px-3 h-7 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11.5px] font-medium transition-colors cursor-pointer"
                >
                  Clear filters
                </button>
              ) : (
                activeTab !== "All" && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("All")}
                    style={{ borderRadius: "4px" }}
                    className="px-3 h-7 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11.5px] font-medium transition-colors cursor-pointer"
                  >
                    View all notes
                  </button>
                )
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-[12px] font-medium text-slate-500 whitespace-nowrap">
                  <th className="py-2.5 pl-4 pr-3 font-medium">Patient / MRN</th>
                  <th className="py-2.5 px-3 font-medium">Visit type &amp; mode</th>
                  <th className="py-2.5 px-3 font-medium">Clinician</th>
                  <th className="py-2.5 px-3 font-medium">Encounter date</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 pl-3 pr-4 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEncounters.map((enc) => {
                  const pat = patientsMap.get(enc.patient_id);
                  const prov = staffMap.get(enc.provider_id);
                  const patName = getPatientDisplayName(pat);
                  const initials = getPatientInitials(patName);
                  const demographics = getPatientDemographics(pat);
                  const mrn = getRecordId(enc.patient_id, pat);
                  const isSigned = enc.status === "signed";
                  const mode = enc.mode || "In Person";
                  const visitType = enc.visit_type || "EECP On-going Visit";
                  const isTelehealth = mode.toLowerCase().includes("tele");

                  return (
                    <tr
                      key={enc.id}
                      onClick={() =>
                        navigate(`/encounter/${enc.id}/${enc.patient_id}`)
                      }
                      className="hover:bg-slate-50 transition-colors cursor-pointer group"
                    >
                      {/* Patient & MRN */}
                      <td className="py-2.5 pl-4 pr-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-[11px] shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900 group-hover:text-[#0B6E75] truncate block">
                              {patName}
                            </span>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5 whitespace-nowrap">
                              <span style={MRN_STYLE}>{mrn}</span>
                              {demographics && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span>{demographics}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Visit Type & Mode */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-medium text-slate-800">
                          {visitType}
                        </div>
                        <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                          {isTelehealth ? (
                            <Video size={11} className="text-slate-500" />
                          ) : (
                            <Building2 size={11} className="text-slate-400" />
                          )}
                          <span>{mode}</span>
                        </div>
                      </td>

                      {/* Clinician */}
                      <td className="py-2.5 px-3 text-slate-700 font-medium whitespace-nowrap">
                        {prov?.name || "Dr. Ramasamy S"}
                      </td>

                      {/* Date */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div style={NUM_STYLE} className="text-slate-800 font-medium">
                          {formatDate(enc.created_at)}
                        </div>
                        {formatTime(enc.created_at) && (
                          <div style={NUM_STYLE} className="text-[11px] text-slate-400 mt-0.5">
                            {formatTime(enc.created_at)}
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {isSigned ? (
                          <span
                            style={{ borderRadius: "4px" }}
                            className="inline-block px-2 py-0.5 text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200"
                          >
                            Signed
                          </span>
                        ) : (
                          <span
                            style={{ borderRadius: "4px" }}
                            className="inline-block px-2 py-0.5 text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200"
                          >
                            Unsigned draft
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/encounter/${enc.id}/${enc.patient_id}`);
                            }}
                            style={{ borderRadius: "4px" }}
                            className={`h-6 px-2 text-[11.5px] font-medium border transition-colors cursor-pointer ${
                              isSigned
                                ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                : "border-slate-200 bg-white text-[#0B6E75] hover:bg-slate-50 font-semibold"
                            }`}
                          >
                            {isSigned ? "Open note" : "Resume"}
                          </button>

                          {!isSigned && (
                            <button
                              type="button"
                              onClick={(e) => handleDeleteEncounter(e, enc)}
                              disabled={deletingId === enc.id}
                              title="Delete draft note"
                              aria-label="Delete draft note"
                              style={{ borderRadius: "4px" }}
                              className="h-6 w-6 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. Fast Consultation Launcher Modal: shadcn Dialog */}
      <Dialog open={showConsultModal} onOpenChange={setShowConsultModal}>
        <DialogContent className="p-0 max-w-[540px] bg-white border-slate-200 overflow-hidden gap-0">
          <DialogHeader className="px-5 py-3.5 bg-white border-b border-slate-200 text-left">
            <DialogTitle
              style={{ fontSize: "16px", fontWeight: 600, letterSpacing: 0 }}
              className="text-slate-900 m-0"
            >
              Start clinical consultation
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleStartConsultation}>
              <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
                {/* Patient Search & Picker */}
                <div>
                  <label className="block text-[12px] font-medium text-slate-600 mb-1.5">
                    Patient <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      placeholder="Search patient by name, MRN, or phone..."
                      value={modalPatientQuery}
                      onChange={(e) => setModalPatientQuery(e.target.value)}
                      style={{ borderRadius: "4px" }}
                      className="w-full h-[34px] pl-8 pr-7 bg-white border border-slate-300 text-[12.5px] text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#0B6E75] focus:ring-1 focus:ring-[#0B6E75]"
                    />
                    {modalPatientQuery && (
                      <button
                        type="button"
                        onClick={() => setModalPatientQuery("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  {/* Selected Patient Banner */}
                  {selectedModalPatient && (
                    <div
                      style={{ borderRadius: "4px" }}
                      className="mt-2 p-2.5 bg-slate-50 border border-slate-200 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <Check size={14} className="text-[#0B6E75]" />
                        <div>
                          <div className="text-[12.5px] font-semibold text-slate-900">
                            {getPatientDisplayName(selectedModalPatient)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            MRN: {selectedModalPatient.mrn || "—"} · {getPatientDemographics(selectedModalPatient)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConsultPatientId("")}
                        className="text-[11px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
                      >
                        Change
                      </button>
                    </div>
                  )}

                  {/* Search candidate list */}
                  {!consultPatientId && (
                    <div
                      style={{ borderRadius: "4px" }}
                      className="mt-1.5 border border-slate-200 max-h-40 overflow-y-auto divide-y divide-slate-100"
                    >
                      {modalFilteredPatients.length === 0 ? (
                        <div className="p-3 text-center text-[11.5px] text-slate-400">
                          No matching patient found
                        </div>
                      ) : (
                        modalFilteredPatients.map((p) => (
                          <div
                            key={p.id}
                            onClick={() => {
                              setConsultPatientId(p.id);
                              setModalPatientQuery("");
                            }}
                            className="p-2 hover:bg-slate-50 cursor-pointer flex items-center justify-between text-[12px]"
                          >
                            <div>
                              <span className="font-medium text-slate-800">
                                {getPatientDisplayName(p)}
                              </span>
                              <span className="text-slate-400 text-[11px] ml-2">
                                {p.mrn}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {getPatientDemographics(p)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* Visit Type Presets */}
                <div>
                  <label className="block text-[12px] font-medium text-slate-600 mb-1.5">
                    Visit type
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {VISIT_TYPE_PRESETS.map((vt) => {
                      const isSelected = consultVisitType === vt;
                      return (
                        <button
                          key={vt}
                          type="button"
                          onClick={() => setConsultVisitType(vt)}
                          style={{ borderRadius: "4px" }}
                          className={`px-3 py-1.5 text-left text-[12px] border transition-colors cursor-pointer ${
                            isSelected
                              ? "border-[#0B6E75] bg-[#EFF8F7] text-[#0B6E75] font-semibold"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {vt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Encounter Mode & Attending Clinician */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-slate-600 mb-1.5">
                      Encounter mode
                    </label>
                    <div className="inline-flex w-full items-center gap-1 bg-slate-100/90 p-0.5 rounded-[4px] border border-slate-200/70 h-[34px]">
                      {(["In Person", "TeleHealth"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setConsultMode(m)}
                          style={{ borderRadius: "4px" }}
                          className={`flex-1 h-[28px] text-[12px] transition-colors cursor-pointer ${
                            consultMode === m
                              ? "bg-white text-slate-900 font-semibold border border-slate-200/80 shadow-2xs"
                              : "text-slate-600 font-medium hover:text-slate-900"
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Attending Clinician */}
                  <div>
                    <label className="block text-[12px] font-medium text-slate-600 mb-1.5">
                      Attending clinician
                    </label>
                    <select
                      value={consultProviderId}
                      onChange={(e) => setConsultProviderId(e.target.value)}
                      style={{ borderRadius: "4px", paddingTop: 0, paddingBottom: 0, lineHeight: "32px" }}
                      className="w-full h-[34px] px-2.5 bg-white border border-slate-300 text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75] focus:ring-1 focus:ring-[#0B6E75]"
                    >
                      {(staff || [])
                        .filter((s) => ["doctor", "assistant"].includes(s.role))
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Chief Complaint / Clinical Reason */}
                <div>
                  <label className="block text-[12px] font-medium text-slate-600 mb-1.5">
                    Chief complaint / primary indication
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Refractory angina evaluation, post-EECP session check..."
                    value={consultChiefComplaint}
                    onChange={(e) => setConsultChiefComplaint(e.target.value)}
                    style={{ borderRadius: "4px" }}
                    className="w-full h-[34px] px-3 bg-white border border-slate-300 text-[12.5px] text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#0B6E75] focus:ring-1 focus:ring-[#0B6E75]"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowConsultModal(false)}
                  style={{ borderRadius: "4px" }}
                  className="h-8 px-3 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!consultPatientId || creatingConsult}
                  style={{ borderRadius: "4px" }}
                  className="h-8 px-3.5 bg-[#0B6E75] hover:bg-[#08545A] text-white text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
                >
                  {creatingConsult ? "Starting…" : "Start consultation"}
                </button>
              </div>
            </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
