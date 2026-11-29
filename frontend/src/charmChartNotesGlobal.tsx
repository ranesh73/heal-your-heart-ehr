import React, { useState, useMemo, useEffect } from "react";
import {
  ClipboardList,
  Plus,
  Search,
  Trash2,
  Clock,
  X,
  CheckCircle2,
  FileText,
  Building2,
  Video,
  ArrowRight,
  Check,
  RotateCcw,
  Stethoscope,
} from "lucide-react";
import { api, navigate, Row } from "./api";
import { useApp } from "./context";
import { useQuery } from "@tanstack/react-query";
import { ClinicalSelect } from "./ClinicalSelect";

type StatusTab = "Unsigned" | "Today" | "Signed" | "All";

const VISIT_TYPE_PRESETS = [
  "EECP On-going Visit",
  "Cardiology Consultation",
  "Follow-up Visit",
  "EECP Treatment 20 Sessions",
  "Walk-in (New Patient Visit)",
];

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

function getPatientAgeLabel(pat?: Row): string {
  if (!pat) return "";
  if (pat.age !== undefined && pat.age !== null && pat.age !== "") {
    return `${pat.age}y`;
  }
  if (pat.dob) {
    const birth = new Date(pat.dob);
    if (!Number.isNaN(birth.getTime())) {
      const now = new Date();
      let age = now.getFullYear() - birth.getFullYear();
      const m = now.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
        age--;
      }
      if (age >= 0 && age < 130) return `${age}y`;
    }
  }
  return "";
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
  const [consultPatientId, setConsultPatientId] = useState<string>("");
  const [consultProviderId, setConsultProviderId] = useState<string>(
    user?.role === "doctor"
      ? user.id
      : staff.find((s) => s.role === "doctor")?.id || ""
  );
  const [consultVisitType, setConsultVisitType] = useState<string>(
    "EECP On-going Visit"
  );
  const [consultMode, setConsultMode] = useState<string>("In Person");
  const [creatingNote, setCreatingNote] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!consultProviderId && staff.length > 0) {
      if (user?.role === "doctor") {
        setConsultProviderId(user.id);
      } else {
        const doc = staff.find((s) => s.role === "doctor");
        if (doc) setConsultProviderId(doc.id);
      }
    }
  }, [user, staff, consultProviderId]);

  const encountersQuery = useQuery({
    queryKey: ["encounters"],
    queryFn: () => api<Row[]>("/encounters"),
  });

  const doctorStaff = useMemo(() => {
    return staff.filter((s) => s.role === "doctor" || s.role === "admin");
  }, [staff]);

  const patientsMap = useMemo(() => {
    const map = new Map<string, Row>();
    patients.forEach((p) => map.set(p.id, p));
    return map;
  }, [patients]);

  const staffMap = useMemo(() => {
    const map = new Map<string, Row>();
    staff.forEach((s) => map.set(s.id, s));
    return map;
  }, [staff]);

  const allEncounters = useMemo(() => {
    const list = encountersQuery.data || [];
    return [...list].sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return tb - ta;
    });
  }, [encountersQuery.data]);

  // Tab counts
  const tabCounts = useMemo(() => {
    let unsigned = 0;
    let today = 0;
    let signed = 0;
    allEncounters.forEach((enc) => {
      const isSigned = enc.status === "signed";
      if (isSigned) signed++;
      else unsigned++;
      if (isSameLocalDay(enc.created_at)) today++;
    });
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
    setModalPatientQuery("");
    setConsultPatientId("");
    setShowConsultModal(true);
  };

  const handleStartConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consultPatientId) {
      notify("Please select a patient to begin the consultation.");
      return;
    }
    const provId =
      user.role === "doctor"
        ? user.id
        : consultProviderId ||
          staff.find((s) => s.role === "doctor")?.id ||
          user.id;
    setCreatingNote(true);
    try {
      const created = await api<any>("/encounters", "POST", {
        patient_id: consultPatientId,
        provider_id: provId,
        visit_type: consultVisitType,
        mode: consultMode,
      });
      await encountersQuery.refetch();
      await refresh();
      setShowConsultModal(false);
      navigate(`/encounter/${created.id}/${consultPatientId}`);
    } catch (err: any) {
      notify(
        "Failed to create consultation note: " + (err.message || String(err))
      );
    } finally {
      setCreatingNote(false);
    }
  };

  const handleDeleteEncounter = async (
    e: React.MouseEvent,
    enc: Row
  ) => {
    e.stopPropagation();
    if (enc.status === "signed") {
      notify("Signed encounters cannot be deleted.");
      return;
    }
    const pat = patientsMap.get(enc.patient_id);
    const patName = getPatientDisplayName(pat);
    if (
      !window.confirm(
        `Delete the unsigned draft chart note for ${patName}? This cannot be undone.`
      )
    ) {
      return;
    }

    setDeletingId(enc.id);
    try {
      await api(`/encounters/${enc.id}`, "DELETE");
      notify("Draft chart note deleted.");
      await encountersQuery.refetch();
      await refresh();
    } catch (err: any) {
      notify("Could not delete note: " + (err.message || String(err)));
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (dateStr?: string) => {
    const d = dateStr ? new Date(dateStr) : new Date();
    if (Number.isNaN(d.getTime())) return "-";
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
      hour12: true,
    });
  };

  const getRecordId = (patientId: string, pat?: Row) => {
    return (
      pat?.mrn ||
      (patientId ? "HYN-" + patientId.slice(0, 6).toUpperCase() : "-")
    );
  };

  const tabs: { id: StatusTab; label: string; count: number }[] = [
    { id: "Unsigned", label: "Unsigned", count: tabCounts.Unsigned },
    { id: "Today", label: "Today", count: tabCounts.Today },
    { id: "Signed", label: "Signed", count: tabCounts.Signed },
    { id: "All", label: "All Notes", count: tabCounts.All },
  ];

  return (
    <div className="max-w-[1440px] mx-auto space-y-5">
      {/* 1. Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900 tracking-tight leading-tight">
            Chart Notes
          </h1>
          <p className="text-[13px] text-slate-500 mt-0.5">
            Clinical encounters, EECP progress documentation &amp; signed SOAP records
          </p>
        </div>

        <button
          type="button"
          onClick={openConsultLauncher}
          className="inline-flex items-center justify-center gap-2 bg-[#0B6E75] hover:bg-[#09595F] text-white text-[13px] font-semibold px-4 py-2 rounded-lg shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Plus size={16} />
          <span>Start Consultation</span>
        </button>
      </div>

      {/* 2. Worklist Toolbar: Status Tabs + Instant Search + Compact Filters */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap xl:flex-nowrap items-center justify-between gap-3 bg-white">
          {/* Segmented Status Tabs */}
          <div
            className="inline-flex items-center p-1 bg-slate-100/90 rounded-lg border border-slate-200/70 shrink-0"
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? "bg-white text-slate-900 font-semibold shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[11px] font-semibold tabular-nums ${
                      tab.id === "Unsigned" && tab.count > 0
                        ? isActive
                          ? "bg-amber-100 text-amber-800"
                          : "bg-amber-100/80 text-amber-700"
                        : isActive
                        ? "bg-teal-50 text-[#0B6E75]"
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
            <div className="relative w-full sm:w-52 xl:w-56 shrink-0">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                placeholder="Search patient, MRN, or doctor..."
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                className="w-full h-9 pl-8 pr-7 bg-slate-50 border border-slate-200 rounded-lg text-[12.5px] text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#0B6E75] focus:border-[#0B6E75] transition"
              />
              {patientSearch && (
                <button
                  type="button"
                  onClick={() => setPatientSearch("")}
                  title="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Provider Filter */}
            <div className="w-36 shrink-0">
              <ClinicalSelect
                aria-label="Filter by provider"
                value={providerFilter}
                onChange={(val) => setProviderFilter(extractSelectValue(val))}
                options={[
                  { value: "All", label: "All Providers" },
                  ...doctorStaff.map((d) => ({ value: d.id, label: d.name })),
                ]}
              />
            </div>

            {/* Visit Type Filter */}
            <div className="w-40 shrink-0">
              <ClinicalSelect
                aria-label="Filter by visit type"
                value={visitTypeFilter}
                onChange={(val) => setVisitTypeFilter(extractSelectValue(val))}
                options={[
                  { value: "All", label: "All Visit Types" },
                  ...VISIT_TYPE_PRESETS.map((vt) => ({ value: vt, label: vt })),
                ]}
                menuWidthClass="w-64"
              />
            </div>

            {hasExtraFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 h-9 px-2 text-[12px] font-medium text-slate-500 hover:text-[#0B6E75] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* 3. Worklist Table */}
        {encountersQuery.isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 text-[13px]">
            <Clock size={22} className="animate-spin text-[#0B6E75]" />
            <span>Loading clinical encounters...</span>
          </div>
        ) : filteredEncounters.length === 0 ? (
          <div className="py-16 px-6 flex flex-col items-center justify-center text-center">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mb-3">
              <ClipboardList size={22} />
            </div>
            <h3 className="text-[14.5px] font-semibold text-slate-800">
              {activeTab === "Unsigned" && !hasExtraFilters
                ? "All caught up — no unsigned notes"
                : "No chart notes match your current view"}
            </h3>
            <p className="text-[12.5px] text-slate-500 mt-1 max-w-md">
              {activeTab === "Unsigned" && !hasExtraFilters
                ? "Every consultation note has been signed and finalized. Start a new consultation or view all historical notes."
                : "Try clearing your search or switching status tabs."}
            </p>
            <div className="flex items-center gap-2.5 mt-4">
              {hasExtraFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium transition-colors cursor-pointer"
                >
                  Clear Filters
                </button>
              ) : (
                activeTab !== "All" && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("All")}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium transition-colors cursor-pointer"
                  >
                    View All Notes
                  </button>
                )
              )}
              <button
                type="button"
                onClick={openConsultLauncher}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold transition-colors cursor-pointer"
              >
                <Plus size={14} />
                <span>Start Consultation</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[12px] font-medium text-slate-500 whitespace-nowrap">
                  <th className="py-2.5 pl-5 pr-3">Patient / MRN</th>
                  <th className="py-2.5 px-3">Visit type &amp; mode</th>
                  <th className="py-2.5 px-3">Clinician</th>
                  <th className="py-2.5 px-3">Encounter date</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {filteredEncounters.map((enc) => {
                  const pat = patientsMap.get(enc.patient_id);
                  const prov = staffMap.get(enc.provider_id);
                  const patName = getPatientDisplayName(pat);
                  const initials = getPatientInitials(patName);
                  const ageLabel = getPatientAgeLabel(pat);
                  const genderLabel = pat?.gender || pat?.sex || "";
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
                      className="hover:bg-slate-50/90 transition-colors cursor-pointer group"
                    >
                      {/* Patient & MRN */}
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-[#EFF8F7] border border-[#0B6E75]/15 text-[#0B6E75] flex items-center justify-center font-semibold text-[11.5px] shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/patients/${enc.patient_id}`);
                              }}
                              className="font-semibold text-slate-900 hover:text-[#0B6E75] hover:underline text-left truncate block cursor-pointer"
                              title="Open Patient Chart"
                            >
                              {patName}
                            </button>
                            <div className="text-[11.5px] text-slate-500 flex items-center gap-1.5 mt-0.5 tabular-nums whitespace-nowrap">
                              <span>{mrn}</span>
                              {(genderLabel || ageLabel) && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span>
                                    {[genderLabel, ageLabel]
                                      .filter(Boolean)
                                      .join(" / ")}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Visit Type & Mode */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-slate-800">
                          {visitType}
                        </div>
                        <div className="inline-flex items-center gap-1 text-[11.5px] text-slate-500 mt-0.5">
                          {isTelehealth ? (
                            <Video size={12} className="text-[#0B6E75]" />
                          ) : (
                            <Building2 size={12} className="text-slate-400" />
                          )}
                          <span>{mode}</span>
                        </div>
                      </td>

                      {/* Clinician */}
                      <td className="py-3 px-3 text-slate-700 font-medium whitespace-nowrap">
                        {prov?.name || "Dr. Ramasamy S"}
                      </td>

                      {/* Date */}
                      <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                        <div className="text-slate-800 font-medium">
                          {formatDate(enc.created_at)}
                        </div>
                        {formatTime(enc.created_at) && (
                          <div className="text-[11.5px] text-slate-400 mt-0.5">
                            {formatTime(enc.created_at)}
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isSigned ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 whitespace-nowrap">
                            <CheckCircle2 size={12} />
                            <span>Signed</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 whitespace-nowrap">
                            <Clock size={12} />
                            <span>Unsigned Draft</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/encounter/${enc.id}/${enc.patient_id}`);
                            }}
                            className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md border text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                              isSigned
                                ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                : "border-[#0B6E75]/30 bg-[#EFF8F7] text-[#0B6E75] hover:bg-[#0B6E75] hover:text-white"
                            }`}
                          >
                            {isSigned ? (
                              <>
                                <FileText size={12} />
                                <span>View Note</span>
                              </>
                            ) : (
                              <>
                                <span>Resume</span>
                                <ArrowRight size={12} />
                              </>
                            )}
                          </button>

                          {!isSigned && (
                            <button
                              type="button"
                              onClick={(e) => handleDeleteEncounter(e, enc)}
                              disabled={deletingId === enc.id}
                              title="Delete Draft Note"
                              aria-label="Delete draft note"
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 size={14} />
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

      {/* 4. Fast Encounter Launcher Modal */}
      {showConsultModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setShowConsultModal(false)}
        >
          <div
            className="bg-white w-full max-w-[560px] rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#EFF8F7] border border-[#0B6E75]/20 text-[#0B6E75] flex items-center justify-center">
                  <Stethoscope size={16} />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 leading-tight">
                    Start Clinical Consultation
                  </h3>
                  <p className="text-[11.5px] text-slate-500 mt-0.5">
                    Select a patient and visit preset to open the SOAP workspace
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowConsultModal(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleStartConsultation}>
              <div className="p-5 space-y-5">
                {/* Step 1: Searchable Patient Selector */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[12px] font-semibold text-slate-700">
                      Patient <span className="text-red-500">*</span>
                    </label>
                    {selectedModalPatient && (
                      <button
                        type="button"
                        onClick={() => setConsultPatientId("")}
                        className="text-[11.5px] font-medium text-[#0B6E75] hover:underline cursor-pointer"
                      >
                        Change patient
                      </button>
                    )}
                  </div>

                  {selectedModalPatient ? (
                    <div className="flex items-center justify-between p-3 rounded-xl bg-[#EFF8F7] border border-[#0B6E75]/30">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[#0B6E75] text-white flex items-center justify-center font-semibold text-xs shrink-0">
                          {getPatientInitials(
                            getPatientDisplayName(selectedModalPatient)
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 text-[13.5px] truncate">
                            {getPatientDisplayName(selectedModalPatient)}
                          </div>
                          <div className="text-[11.5px] text-slate-600 flex items-center gap-1.5 mt-0.5 tabular-nums">
                            <span>
                              {getRecordId(
                                selectedModalPatient.id,
                                selectedModalPatient
                              )}
                            </span>
                            {selectedModalPatient.dob && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span>DOB: {selectedModalPatient.dob}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <Check size={16} className="text-[#0B6E75] shrink-0" />
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white focus-within:border-[#0B6E75] focus-within:ring-1 focus-within:ring-[#0B6E75] transition">
                      <div className="relative border-b border-slate-100">
                        <Search
                          size={14}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                        />
                        <input
                          type="text"
                          autoFocus
                          placeholder="Type patient name, MRN, or phone..."
                          value={modalPatientQuery}
                          onChange={(e) => setModalPatientQuery(e.target.value)}
                          className="w-full h-10 pl-9 pr-3 text-[13px] text-slate-800 placeholder-slate-400 !border-0 !ring-0 focus:!outline-none focus:!shadow-none bg-slate-50/50 focus:bg-white transition-colors"
                        />
                      </div>
                      <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
                        {modalFilteredPatients.length === 0 ? (
                          <div className="py-6 text-center text-[12px] text-slate-500">
                            No matching patients found.
                          </div>
                        ) : (
                          modalFilteredPatients.map((p) => {
                            const name = getPatientDisplayName(p);
                            const mrn = getRecordId(p.id, p);
                            const age = getPatientAgeLabel(p);
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setConsultPatientId(p.id)}
                                className="w-full px-3.5 py-2.5 text-left flex items-center justify-between hover:bg-[#EFF8F7]/70 transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-7 h-7 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center font-semibold text-[11px] shrink-0">
                                    {getPatientInitials(name)}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-medium text-slate-900 text-[12.5px] truncate">
                                      {name}
                                    </div>
                                    <div className="text-[11px] text-slate-500 tabular-nums">
                                      {mrn}
                                      {age ? ` · ${age}` : ""}
                                      {p.phone ? ` · ${p.phone}` : ""}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-[11px] font-medium text-[#0B6E75] shrink-0">
                                  Select
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 2: 1-Click Visit Type Presets */}
                <div>
                  <label className="text-[12px] font-semibold text-slate-700 block mb-2">
                    Visit Type <span className="text-red-500">*</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {VISIT_TYPE_PRESETS.map((vt) => {
                      const active = consultVisitType === vt;
                      return (
                        <button
                          key={vt}
                          type="button"
                          onClick={() => setConsultVisitType(vt)}
                          className={`px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-all cursor-pointer ${
                            active
                              ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-semibold shadow-2xs"
                              : "bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          {vt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 3: Clinician & Mode */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[12px] font-semibold text-slate-700 block mb-1.5">
                      Clinician / Provider
                    </label>
                    <ClinicalSelect
                      value={consultProviderId}
                      onChange={(val) =>
                        setConsultProviderId(extractSelectValue(val))
                      }
                      options={doctorStaff.map((d) => ({
                        value: d.id,
                        label: `${d.name} (${d.role})`,
                      }))}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label className="text-[12px] font-semibold text-slate-700 block mb-1.5">
                      Consultation Mode
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200/80 h-9">
                      {[
                        { value: "In Person", icon: Building2 },
                        { value: "Telehealth", icon: Video },
                      ].map((item) => {
                        const Icon = item.icon;
                        const active = consultMode === item.value;
                        return (
                          <button
                            key={item.value}
                            type="button"
                            onClick={() => setConsultMode(item.value)}
                            className={`flex items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition-all cursor-pointer ${
                              active
                                ? "bg-white text-[#0B6E75] font-semibold shadow-2xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            <Icon size={13} />
                            <span>{item.value}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowConsultModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[12.5px] font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingNote || !consultPatientId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B6E75] hover:bg-[#09595F] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[12.5px] font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  <span>
                    {creatingNote ? "Opening Workspace..." : "Open Chart Note"}
                  </span>
                  {!creatingNote && <ArrowRight size={14} />}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
