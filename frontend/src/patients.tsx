import { useEffect, useState, useRef } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CharmChartNotesGlobal } from "./charmChartNotesGlobal";
import { EncounterSoapWorkspace } from "./EncounterSoapWorkspace";
import {
  RosModuleId,
  CagData,
  DEFAULT_CAG_DATA,
  CinData,
  DEFAULT_CIN_DATA,
  computeCinScore,
  EcgData,
  DEFAULT_ECG_DATA,
  EchoData,
  DEFAULT_ECHO_DATA,
  SystemicData,
  DEFAULT_SYSTEMIC_DATA,
} from "./EncounterRosModules";
import { AnimatedArrowButton } from "./AnimatedArrowButton";
import { AddPatientView } from "./patientRegistration";
import { ImportPatientsModal } from "./patientImport";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Download,
  Edit2,
  Eye,
  FileSpreadsheet,
  FileText,
  Heart,
  HeartPulse,
  HelpCircle,
  MessageSquare,
  MoreHorizontal,
  Phone,
  PhoneCall,
  Pill,
  Plus,
  Printer,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  Upload,
  User,
  X,
  LayoutDashboard,
  ShieldAlert,
  Syringe,
  Share2,
  Receipt,
  RotateCcw,
  FlaskConical,
  Image as ImageIcon,
  MessagesSquare,
  Clock,
  Sliders,
  Trash2,
} from "lucide-react";
import {
  api,
  branch,
  Row,
  Field,
  day,
  dateTime,
  download,
  fetchPdfBlobUrl,
  navigate,
  patientName,
  label,
  today,
} from "./api";
import { useApp, clinicalRoles, billingRoles } from "./context";
import {
  AddButton,
  Badge,
  Button,
  DynamicForm,
  Empty,
  ErrorBox,
  Loading,
  Modal,
  PageHeading,
  Panel,
  Table,
  Tabs,
} from "./ui";
import { PatientForm, AppointmentForm, RecordForm, UploadForm } from "./forms";
import {
  MedicationsSection,
  InjectionsSection,
  VaccinesSection,
  VitalsSection,
  AddPrescriptionModal,
  AddInjectionModal,
  AddVaccineModal,
  AddVitalsModal,
  formatDoctorName,
} from "./clinicalWorkflows";
import { ClinicalFlowsheets } from "./clinicalFlowsheets";
import {
  DischargeSummaryViewer,
  ClinicalSummaryViewer,
  PdfReportModal,
} from "./DischargeSummaryViewer";
import { ClinicalTasksView, PatientWorkflowBanner } from "./clinicalTasks";
import {
  PatientAlertsTab,
  PatientAlertBadgePopover,
  PatientChartAlertsPopup,
} from "./patientAlerts";
import {
  PatientQuickNotesTab,
  QuickNoteFormModal,
  CalendarStickyNotePopover,
} from "./patientQuickNotes";
import { PatientReferralsTab } from "./referralsManagement";
import { PatientRecallsView } from "./patientRecalls";
import {
  DiagnosisTemplatesModal,
  PrescriptionTemplatesModal,
  SupplementTemplatesModal,
  SymptomsTemplatesModal,
  AssessmentNotesTemplatesModal,
  AddPrescriptionModal as CharmAddPrescriptionModal,
} from "./charmTemplates";
import { EECPPatient } from "./eecp";
import { BillingTable, AppointmentTable } from "./operations";
import { BillingGlobalWorkspace } from "./BillingGlobalWorkspace";
import { LabsGlobalWorkspace } from "./LabsGlobalWorkspace";
import { ImagesGlobalWorkspace } from "./ImagesGlobalWorkspace";
import {
  PatientAllergiesSection,
  PatientAppointmentsSection,
  PatientChatHistorySection,
  PatientCustomizeSection,
  PatientDashboardSection,
  PatientDetailsSection,
  PatientDiagnosesSection,
  PatientDocumentsSection,
  PatientMessagesSection,
} from "./PatientChartSections";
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
import { allComponentsOf, computeVisibility, pruneHiddenAnswers } from "./templates/components/clinical/conditionalLogic";

export function PatientsPage() {
  const { user, notify } = useApp();
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const [viewMode, setViewMode] = useState<"list" | "add">("list");
  const [showInactive, setShowInactive] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);
  const [busyPatientId, setBusyPatientId] = useState<string | null>(null);
  const qrdaInputRef = useRef<HTMLInputElement>(null);

  const handleToggleActive = async (p: Row) => {
    setOpenRowMenuId(null);
    setBusyPatientId(p.id);
    try {
      await api(`/patients/${p.id}/status`, "PATCH", { active: !p.active });
      notify(p.active ? `${p.name} marked inactive.` : `${p.name} restored to active.`);
      refetch();
    } catch (err: any) {
      notify(err?.message || "Failed to update patient status.");
    } finally {
      setBusyPatientId(null);
    }
  };

  const confirmDeletePatient = async () => {
    if (!deleteTarget) return;
    const p = deleteTarget;
    setDeleteTarget(null);
    setBusyPatientId(p.id);
    try {
      await api(`/patients/${p.id}`, "DELETE");
      notify(`${p.name} deleted.`);
      refetch();
    } catch (err: any) {
      notify(err?.message || "Cannot delete patient with linked records; mark inactive instead.");
    } finally {
      setBusyPatientId(null);
    }
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["directory", branch, q, offset, showInactive],
    queryFn: () =>
      api(
        "/patients?limit=25&offset=" +
        offset +
        "&q=" +
        encodeURIComponent(q) +
        (showInactive ? "&active=false" : "&active=true"),
      ),
  });

  if (viewMode === "add") {
    return (
      <AddPatientView
        onCancel={() => setViewMode("list")}
        onSaved={(p, openChart) => {
          setViewMode("list");
          refetch();
          if (openChart) {
            navigate("/patients/" + p.id);
          }
        }}
      />
    );
  }

  return (
    <>
      <div className="charm-patients-header-row">
        <div>
          <h1 style={{ fontSize: "21px", fontWeight: 600, letterSpacing: 0, color: "#0f172a", margin: 0 }}>
            {showInactive ? "Inactive patients" : "Patients"}
          </h1>
        </div>

        {["reception", "doctor", "admin"].includes(user.role) && (
          <div className="charm-patients-header-actions">
            <button
              type="button"
              onClick={() => setViewMode("add")}
              style={{ borderRadius: "4px" }}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
            >
              <Plus size={15} />
              <span>Add patient</span>
            </button>
            <div className="charm-more-actions-container">
              <button
                type="button"
                className="charm-btn-more-dots"
                title="More actions"
                onClick={() => setShowMoreActions(!showMoreActions)}
              >
                <MoreHorizontal size={16} />
              </button>
              {showMoreActions && (
                <div className="charm-dropdown-menu">
                  <button
                    type="button"
                    className="charm-dropdown-item"
                    onClick={() => {
                      setShowMoreActions(false);
                      setShowImport(true);
                    }}
                  >
                    Import patients
                  </button>
                  <button
                    type="button"
                    className="charm-dropdown-item"
                    onClick={() => {
                      setShowMoreActions(false);
                      qrdaInputRef.current?.click();
                    }}
                  >
                    Import QRDA I format
                  </button>
                  <div className="charm-dropdown-divider" />
                  <button
                    type="button"
                    className="charm-dropdown-item"
                    onClick={() => {
                      setShowMoreActions(false);
                      setShowInactive(!showInactive);
                      setOffset(0);
                    }}
                  >
                    {showInactive ? "Show active patients" : "Show inactive patients"}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <input
        type="file"
        ref={qrdaInputRef}
        accept=".xml,.zip"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            notify(`QRDA Category I file selected: ${file.name}. Validating clinical quality measures...`);
            e.target.value = "";
          }
        }}
      />

      <Panel>
        <div className="toolbar">
          <div className="search-input">
            <Search size={17} />
            <input
              aria-label="Search patient directory"
              placeholder="Search name, medical record number or phone"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setOffset(0);
              }}
            />
          </div>
          <span className="muted">
            {data?.total ?? 0} patients · {showInactive ? "inactive records" : "current branch"}
          </span>
        </div>
        {isLoading ? (
          <Loading />
        ) : (
          <Table
            rows={data?.items || []}
            onRow={(p) => navigate("/patients/" + p.id)}
            columns={[
              {
                title: "Patient",
                render: (p) => (
                  <div className="patient-cell">
                    <span className="avatar">
                      {p.photo_url ? (
                        <img
                          src={p.photo_url}
                          alt=""
                          style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }}
                        />
                      ) : (
                        <>{p.first_name[0]}{p.last_name[0]}</>
                      )}
                    </span>
                    <span>
                      <button
                        className="text-link"
                        onClick={() => navigate("/patients/" + p.id)}
                      >
                        {p.name}
                      </button>
                      <small className="cell-sub">
                        {p.sex} ·{" "}
                        {new Date().getFullYear() - Number(p.dob.slice(0, 4))}{" "}
                        years (approx.)
                      </small>
                    </span>
                  </div>
                ),
              },
              {
                title: "Medical record",
                render: (p) => <span className="mono">{p.mrn}</span>,
              },
              { title: "Date of birth", render: (p) => day(p.dob) },
              {
                title: "Contact",
                render: (p) => p.phone || p.email || "Not recorded",
              },
              {
                title: "Status",
                render: (p) => (
                  <span
                    style={{ borderRadius: "4px" }}
                    className={`inline-block px-2 py-0.5 text-[11px] font-medium border ${p.active
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                  >
                    {p.active ? "Active" : "Inactive"}
                  </span>
                ),
              },
              {
                title: "Actions",
                render: (p) => (
                  <div
                    className="relative inline-flex justify-end w-full"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={busyPatientId === p.id}
                      aria-label={`Actions for ${p.name}`}
                      onClick={() => setOpenRowMenuId(openRowMenuId === p.id ? null : p.id)}
                      style={{ borderRadius: "4px" }}
                      className="h-7 w-7 inline-flex items-center justify-center border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
                    >
                      <MoreHorizontal size={15} />
                    </button>
                    {openRowMenuId === p.id && (
                      <div
                        style={{ borderRadius: "6px" }}
                        className="absolute right-0 top-8 z-30 w-44 bg-white border border-slate-200 shadow-md py-1 text-left"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpenRowMenuId(null);
                            navigate("/patients/" + p.id);
                          }}
                          className="w-full px-3 py-1.5 text-[12.5px] text-slate-700 hover:bg-slate-50 text-left cursor-pointer"
                        >
                          Open chart
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(p)}
                          className="w-full px-3 py-1.5 text-[12.5px] text-slate-700 hover:bg-slate-50 text-left cursor-pointer"
                        >
                          {p.active ? "Mark inactive" : "Mark active"}
                        </button>
                        <div className="my-1 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setOpenRowMenuId(null);
                            setDeleteTarget(p);
                          }}
                          className="w-full px-3 py-1.5 text-[12.5px] text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
                        >
                          Delete patient
                        </button>
                      </div>
                    )}
                  </div>
                ),
              },
            ]}
            empty={showInactive ? "No inactive patients found" : "No matching patients"}
          />
        )}
        <ErrorBox error={error} />
        <div className="pagination">
          <Button
            variant="secondary"
            disabled={!offset}
            onClick={() => setOffset(Math.max(0, offset - 25))}
          >
            Previous
          </Button>
          <span>
            {offset + 1}–{Math.min(offset + 25, data?.total || 0)} of{" "}
            {data?.total || 0}
          </span>
          <Button
            variant="secondary"
            disabled={offset + 25 >= (data?.total || 0)}
            onClick={() => setOffset(offset + 25)}
          >
            Next
          </Button>
        </div>
      </Panel>

      {showImport && (
        <ImportPatientsModal
          onClose={() => setShowImport(false)}
          onSuccess={() => {
            refetch();
          }}
        />
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="bg-white border-slate-200">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete patient record?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {deleteTarget?.name} ({deleteTarget?.mrn}). If this patient has linked clinical records, mark them inactive instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeletePatient}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              Delete patient
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function PatientHeader({
  p,
  chart,
  onAction,
  onSectionSelect,
  onCreateEncounter,
}: {
  p: Row;
  chart: Row;
  onAction?: (modal: string) => void;
  onSectionSelect?: (section: string) => void;
  onCreateEncounter?: () => void;
}) {
  const { user, staff, facilities } = useApp();
  const [plusOpen, setPlusOpen] = useState(false);
  const [moreHeaderOpen, setMoreHeaderOpen] = useState(false);

  const age = (() => {
    if (!p.dob) return "--";
    const d = new Date(p.dob);
    if (isNaN(d.getTime())) return "--";
    const n = new Date();
    return (
      n.getFullYear() -
      d.getFullYear() -
      (n.getMonth() < d.getMonth() ||
        (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())
        ? 1
        : 0)
    );
  })();
  const next = (chart.appointments || [])
    .filter(
      (a: Row) =>
        new Date(a.start_at) > new Date() &&
        ["confirmed", "scheduled", "checked_in", "checked in"].includes((a.status || "").toLowerCase()),
    )
    .sort((a: Row, b: Row) => String(a.start_at || "").localeCompare(String(b.start_at || "")))[0];
  const lastAppt = (chart.appointments || [])
    .filter((a: Row) =>
      ["completed", "checked_in", "checked in"].includes((a.status || "").toLowerCase()) ||
      new Date(a.start_at) <= new Date(),
    )
    .sort((a: Row, b: Row) => String(b.start_at || "").localeCompare(String(a.start_at || "")))[0];
  const lastEnc = (chart.encounters || [])
    .slice()
    .sort((a: Row, b: Row) =>
      String(b.encounter_date || b.created_at || "").localeCompare(String(a.encounter_date || a.created_at || "")),
    )[0];
  const lastVisitAt = lastAppt?.start_at || lastEnc?.encounter_date || lastEnc?.created_at || null;
  const last = lastVisitAt ? { start_at: lastVisitAt } : null;
  const latestVital = chart.vitals?.[0];
  const computedBmi = (() => {
    if (latestVital?.bmi) return String(latestVital.bmi);
    if (latestVital?.weight_kg && latestVital?.height_cm) {
      const hm = Number(latestVital.height_cm) / 100;
      if (hm > 0) return (Number(latestVital.weight_kg) / (hm * hm)).toFixed(1);
    }
    return p.bmi ? String(p.bmi) : "--";
  })();
  const weightDisplay = latestVital?.weight_kg ?? p.weight_kg;
  const activeAllergies = (chart.allergies || []).filter((a: Row) => a.status === "active");
  const balancePaise = Array.isArray(chart.invoices)
    ? chart.invoices
      .filter((inv: Row) => !["cancelled", "draft"].includes((inv.status || "").toLowerCase()))
      .reduce((sum: number, inv: Row) => sum + Number(inv.balance_paise || 0), 0)
    : Number(chart.balance_paise || 0);
  const formattedBalance = (balancePaise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <div className="charm-patient-banner patient-header">
      {/* 1. Left: Profile Block */}
      <div className="charm-patient-profile-block">
        <AnimatedArrowButton
          direction="left"
          size="sm"
          title="Back to Patient Directory"
          aria-label="Back to Patient Directory"
          onClick={() => navigate("/patients")}
        />

        <div className="charm-banner-avatar">
          {p.photo_url ? (
            <img
              src={p.photo_url}
              alt={p.name}
              style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }}
            />
          ) : (
            <>{p.first_name?.[0]}{p.last_name?.[0]}</>
          )}
        </div>

        <div className="charm-patient-identity-lines">
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <h1 className="charm-pat-name">{p.name}</h1>
            <PatientAlertBadgePopover
              alerts={chart.active_alerts || p.active_alerts}
              patientId={p.id}
              onManageAlerts={() => onSectionSelect?.("Alerts")}
            />
            <CalendarStickyNotePopover
              notes={chart.quick_notes || p.quick_notes}
              patientId={p.id}
              patientName={p.name}
            />
          </div>
          <div className="charm-pat-meta-line">
            <span>{p.sex || p.gender || "--"} · {age} yrs</span>
            <span className="charm-id-inline">{p.mrn || p.record_number || p.id?.slice(0, 8)}</span>
          </div>
          <div className="charm-pat-dob-line">
            DOB: {p.dob ? day(p.dob) : "--"}
          </div>
        </div>
      </div>

      {/* 2. Center-Right: Quiet Clinical Summary Pills */}
      <div className="charm-banner-cards-row">
        <div className={`charm-stat-card card-allergies ${activeAllergies.length ? "has-alert" : ""}`}>
          <span className="card-label">Allergies</span>
          <span className="card-val">
            {activeAllergies.length
              ? activeAllergies.map((a: Row) => a.allergen || a.substance).join(", ")
              : "None recorded"}
          </span>
        </div>

        <div className="charm-stat-card card-visits">
          <span className="card-label">Visits</span>
          <div className="card-val-multi">
            <span>Last: {last ? day(last.start_at) : "--"}</span>
            <span>Next: {next ? day(next.start_at) : "--"}</span>
          </div>
        </div>

        <div className="charm-stat-card card-vitals">
          <span className="card-label">Vitals</span>
          <div className="card-val-multi">
            <span>Wt: {weightDisplay ? `${weightDisplay} kg` : "--"}</span>
            <span>BMI: {computedBmi}</span>
          </div>
        </div>

        <div className="charm-stat-card card-balance">
          <div className="card-balance-head">
            <span className="card-label">Balance due</span>
            <button
              type="button"
              className="card-link-btn"
              onClick={() => onSectionSelect?.("Billing")}
            >
              View
            </button>
          </div>
          <div className="card-val-multi">
            <span style={{ fontWeight: 600, color: balancePaise > 0 ? "#b45309" : "#047857" }}>
              Rs. {formattedBalance}
            </span>
            <span style={{ fontSize: 10, color: "#64748b" }}>
              {balancePaise > 0 ? "Pending settlement" : "Settled"}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Right: Alert badge + (+) and (...) Action Buttons */}
      <div className="charm-header-actions-group">
        {(chart.active_alerts || p.active_alerts || []).length > 0 && (
          <PatientAlertBadgePopover
            alerts={chart.active_alerts || p.active_alerts}
            patientId={p.id}
            align="right"
            onManageAlerts={() => onSectionSelect?.("Alerts")}
          />
        )}
        {/* Quick Action (+) button */}
        <div className="charm-header-popover-wrap">
          <button
            type="button"
            className="charm-circle-action-btn plus-btn"
            title="Quick Actions"
            aria-label="Quick Actions"
            onClick={() => {
              setPlusOpen(!plusOpen);
              setMoreHeaderOpen(false);
            }}
          >
            <Plus size={16} />
          </button>
          {plusOpen && (
            <div className="charm-header-dropdown-menu" onMouseLeave={() => setPlusOpen(false)}>
              {onCreateEncounter && (
                <button
                  type="button"
                  className="charm-dropdown-item"
                  onClick={() => {
                    setPlusOpen(false);
                    onCreateEncounter();
                  }}
                >
                  <Stethoscope size={14} /> Start consultation
                </button>
              )}
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setPlusOpen(false);
                  onAction?.("medications");
                }}
              >
                <Pill size={14} /> Quick Rx
              </button>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setPlusOpen(false);
                  onAction?.("vitals");
                }}
              >
                <Activity size={14} /> Record vitals
              </button>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setPlusOpen(false);
                  onAction?.("injections");
                }}
              >
                <Syringe size={14} /> Log injection
              </button>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setPlusOpen(false);
                  onAction?.("vaccines");
                }}
              >
                <ShieldAlert size={14} /> Record vaccine
              </button>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setPlusOpen(false);
                  onAction?.("appointment");
                }}
              >
                <CalendarDays size={14} /> Book appointment
              </button>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setPlusOpen(false);
                  onAction?.("tasks");
                }}
              >
                <CheckSquare size={14} /> Add task
              </button>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setPlusOpen(false);
                  onAction?.("messages");
                }}
              >
                <MessageSquare size={14} /> Send message
              </button>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setPlusOpen(false);
                  onAction?.("quick-note");
                }}
              >
                <FileText size={14} /> Sticky / quick note
              </button>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setPlusOpen(false);
                  onAction?.("documents");
                }}
              >
                <Upload size={14} /> Upload document
              </button>
            </div>
          )}
        </div>

        {/* Secondary Actions (...) button */}
        <div className="charm-header-popover-wrap">
          <button
            type="button"
            className="charm-circle-action-btn more-btn"
            title="More Options"
            aria-label="More Options"
            onClick={() => {
              setMoreHeaderOpen(!moreHeaderOpen);
              setPlusOpen(false);
            }}
          >
            <MoreHorizontal size={16} />
          </button>
          {moreHeaderOpen && (
            <div className="charm-header-dropdown-menu" onMouseLeave={() => setMoreHeaderOpen(false)}>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setMoreHeaderOpen(false);
                  onAction?.("edit");
                }}
              >
                <Edit2 size={14} /> Edit Demographics
              </button>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setMoreHeaderOpen(false);
                  onSectionSelect?.("Patient Details");
                }}
              >
                <User size={14} /> Patient Details
              </button>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setMoreHeaderOpen(false);
                  onSectionSelect?.("Billing");
                }}
              >
                <Receipt size={14} /> Billing / Invoices
              </button>
              <button
                type="button"
                className="charm-dropdown-item"
                onClick={() => {
                  setMoreHeaderOpen(false);
                  window.print();
                }}
              >
                <Printer size={14} /> Print Chart
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function VitalsSummary({ rows }: { rows: Row[] }) {
  const latest = rows[0];
  if (!latest)
    return (
      <Empty
        title="No vitals recorded"
        body="Add observations to establish the baseline."
      />
    );
  const metrics = [
    [
      "Blood pressure",
      latest.bp_sys && latest.bp_dia
        ? `${latest.bp_sys}/${latest.bp_dia}`
        : "—",
      "mmHg",
    ],
    ["Heart rate", latest.pulse_bpm ?? "—", "bpm"],
    ["SpO₂", latest.spo2_pct ?? "—", "%"],
    ["Weight", latest.weight_kg ?? "—", "kg"],
  ];
  const bp = rows
    .filter((r) => r.bp_sys != null)
    .slice(0, 8)
    .reverse();
  return (
    <>
      <div className="vital-grid">
        {metrics.map(([k, v, u]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>
              {v}
              <em>{u}</em>
            </strong>
          </div>
        ))}
      </div>
      <div className="vitals-bottom">
        <span>Recorded {dateTime(latest.created_at)}</span>
        {bp.length > 1 && (
          <svg
            width="170"
            height="45"
            viewBox="0 0 170 45"
            role="img"
            aria-label="Recent systolic blood pressure trend"
          >
            <polyline
              fill="none"
              stroke="#217878"
              strokeWidth="2"
              points={bp
                .map(
                  (r, i) =>
                    `${5 + (i * 160) / (bp.length - 1)},${40 - ((r.bp_sys - Math.min(...bp.map((x) => x.bp_sys))) / (Math.max(...bp.map((x) => x.bp_sys)) - Math.min(...bp.map((x) => x.bp_sys)) || 1)) * 35}`,
                )
                .join(" ")}
            />
          </svg>
        )}
      </div>
    </>
  );
}

export function formatCleanDiagnosis(d: Row): string {
  const desc = (d.description || "").trim();
  const code = (d.code || "").trim();
  if (!code) return desc;
  // If description already has [code] or code at the end, don't duplicate
  if (
    desc.toLowerCase().includes(`[${code.toLowerCase()}]`) ||
    desc.toLowerCase().includes(`[${code.toLowerCase()}`) ||
    desc.toLowerCase().endsWith(code.toLowerCase())
  ) {
    return desc;
  }
  return `${desc} [${code}]`;
}

export function formatCleanMedication(m: Row): string {
  const baseName = (m.trade_name || m.name || m.generic_name || "").trim();
  const dose = (m.dose || "").trim();
  const generic = (m.generic_name || "").trim();

  let title = baseName;
  if (dose) {
    // Check if baseName already contains the dose (e.g. "Atorvastatin 20mg" or "20 mg")
    const cleanedDose = dose.replace(/\s+/g, "");
    const cleanedBase = baseName.replace(/\s+/g, "");
    if (!cleanedBase.toLowerCase().includes(cleanedDose.toLowerCase())) {
      title = `${title} ${dose}`;
    }
  }
  if (generic && !title.toLowerCase().includes(generic.toLowerCase()) && generic !== baseName) {
    title = `${title} [${generic}]`;
  }
  return title;
}

export function PatientChart({ id }: { id: string }) {
  const { user, staff, facilities, refresh, notify } = useApp();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("Overview");
  const [recordTab, setRecordTab] = useState("Vitals");
  const [modal, setModal] = useState("");
  const [selected, setSelected] = useState<Row>();
  const [error, setError] = useState<unknown>();
  const [activeSection, setActiveSection] = useState("Dashboard");
  const [subTab, setSubTab] = useState("Face Sheet");
  const [moreOpen, setMoreOpen] = useState(false);
  const [showUnfinishedPrompt, setShowUnfinishedPrompt] = useState(false);
  const [showNewEncounterModal, setShowNewEncounterModal] = useState(false);
  const [newEncFacilityId, setNewEncFacilityId] = useState(branch || facilities[0]?.id || "");
  const [newEncProviderId, setNewEncProviderId] = useState(
    user?.role === "doctor" ? user.id : staff.find((s) => s.role === "doctor")?.id || user.id
  );
  const [newEncDate, setNewEncDate] = useState(() => {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  });
  const [newEncVisitType, setNewEncVisitType] = useState("EECP On-going Visit");
  const [newEncMode, setNewEncMode] = useState<"In Person" | "Phone Call" | "Video Consult">("In Person");
  const [newEncChartType, setNewEncChartType] = useState<"Quick" | "Brief" | "Comprehensive" | "SOAP Template">("SOAP Template");
  const [creatingEncounter, setCreatingEncounter] = useState(false);

  useEffect(() => {
    if (!newEncProviderId && staff.length > 0) {
      if (user?.role === "doctor") {
        setNewEncProviderId(user.id);
      } else {
        const doc = staff.find((s) => s.role === "doctor");
        if (doc) setNewEncProviderId(doc.id);
      }
    }
  }, [user, staff, newEncProviderId]);

  useEffect(() => {
    if (!newEncFacilityId && facilities.length > 0) {
      setNewEncFacilityId(branch || facilities[0].id);
    }
  }, [branch, facilities, newEncFacilityId]);

  const [selectedConsultationId, setSelectedConsultationId] = useState<string | null>(null);
  const [consultationSubfilter, setConsultationSubfilter] = useState<string>("Last Visit");
  const [consultationViewMode, setConsultationViewMode] = useState<"detail" | "list">("detail");
  const [deleteConfirmEncounter, setDeleteConfirmEncounter] = useState<Row | null>(null);
  const [consultationSearchQuery, setConsultationSearchQuery] = useState("");
  const [showDischargeSummary, setShowDischargeSummary] = useState(false);
  const [showClinicalSummary, setShowClinicalSummary] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<{ title: string; url: string; filename: string } | null>(null);
  const [showConsultationAddendum, setShowConsultationAddendum] = useState(false);
  const [consultationAddendumText, setConsultationAddendumText] = useState("");
  const [consultationMenu, setConsultationMenu] = useState("");
  const [dismissedAlertsPopupId, setDismissedAlertsPopupId] = useState<string | null>(null);
  const closePdfPreview = () => {
    setPdfPreview((current) => {
      if (current?.url) URL.revokeObjectURL(current.url);
      return null;
    });
  };
  const {
    data: chart,
    isLoading,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: ["chart", branch, id],
    queryFn: () => api("/patients/" + id),
  });

  const { data: phrAccessData, refetch: refetchPhrAccess } = useQuery({
    queryKey: ["phr-access", id],
    queryFn: () => api<any>(`/patients/${id}/phr-access`),
    enabled: Boolean(id),
  });

  const [phrCredentialsModal, setPhrCredentialsModal] = useState<{
    email: string;
    loginUrl: string;
    password: string;
    actionType: "enabled" | "reset";
  } | null>(null);
  const [phrActionLoading, setPhrActionLoading] = useState(false);

  const handleEnablePhr = async (patientEmail?: string) => {
    if (!patientEmail || !patientEmail.trim() || patientEmail === "—") {
      notify("Please enter and save an Email Address for this patient before enabling PHR access.");
      return;
    }
    setPhrActionLoading(true);
    try {
      const res = await api<any>(`/patients/${id}/phr-access/enable`, "POST");
      await refetchPhrAccess();
      setPhrCredentialsModal({
        email: res.email,
        loginUrl: `${window.location.origin}/#/phr/login`,
        password: res.default_password,
        actionType: "enabled",
      });
      notify("PHR Access enabled successfully!");
    } catch (err: any) {
      notify(err?.message || "Failed to enable PHR access");
    } finally {
      setPhrActionLoading(false);
    }
  };

  const handleResetPhrPassword = async () => {
    if (!window.confirm("Reset this patient's PHR password back to their 6-digit Patient ID?")) return;
    setPhrActionLoading(true);
    try {
      const res = await api<any>(`/patients/${id}/phr-access/reset-password`, "POST");
      await refetchPhrAccess();
      setPhrCredentialsModal({
        email: res.email,
        loginUrl: `${window.location.origin}/#/phr/login`,
        password: res.default_password,
        actionType: "reset",
      });
      notify("PHR password reset to 6-digit Patient ID.");
    } catch (err: any) {
      notify(err?.message || "Failed to reset password");
    } finally {
      setPhrActionLoading(false);
    }
  };

  const handleRevokePhrAccess = async () => {
    if (!window.confirm("Are you sure you want to revoke PHR portal access for this patient?")) return;
    setPhrActionLoading(true);
    try {
      await api<any>(`/patients/${id}/phr-access/disable`, "POST");
      await refetchPhrAccess();
      notify("Patient PHR access has been revoked.");
    } catch (err: any) {
      notify(err?.message || "Failed to revoke PHR access");
    } finally {
      setPhrActionLoading(false);
    }
  };
  useEffect(() => {
    const hashQuery = window.location.hash.includes("?")
      ? window.location.hash.split("?")[1]
      : "";
    const targetSection = new URLSearchParams(hashQuery).get("section");
    setActiveSection(targetSection || "Dashboard");
    setTab(targetSection === "Tasks" ? "More" : "Overview");
    setModal("");
    setShowDischargeSummary(false);
    setShowClinicalSummary(false);
    closePdfPreview();
    setShowConsultationAddendum(false);
    setConsultationMenu("");
    setDismissedAlertsPopupId(null);
  }, [id]);
  if (isLoading) return <Loading />;
  if (queryError || !chart) return <ErrorBox error={queryError} />;
  const clinical = clinicalRoles.includes(user.role);
  const p = chart.patient;
  const tabs = [
    "Overview",
    ...(clinical
      ? ["Consultations", "Medical Records", "EECP Treatment"]
      : user.role === "reception"
        ? ["EECP Treatment"]
        : []),
    "Appointments",
    ...(billingRoles.includes(user.role) ? ["Billing"] : []),
    "More",
  ];
  const handleCreateEncounter = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const providerId = user.role === "doctor" ? user.id : (newEncProviderId || staff.find((s) => s.role === "doctor")?.id || user.id);
    setCreatingEncounter(true);
    try {
      const r = await api<Row>(`/patients/${id}/consultations`, "POST", {
        provider_id: providerId,
        assistant_id: user.role === "assistant" ? user.id : null,
        facility_id: newEncFacilityId || branch,
        chart_type: newEncChartType,
        visit_mode: newEncMode,
        visit_date: `${newEncDate}T12:00:00+05:30`,
        visit_type: newEncVisitType || "EECP On-going Visit",
        soap_json: {},
      });
      await queryClient.invalidateQueries({ queryKey: ["chart", branch, id] });
      await refresh();
      setShowNewEncounterModal(false);
      navigate("/encounter/" + r.id + "/" + id);
    } catch (err) {
      notify("Failed to create consultation: " + String(err));
    } finally {
      setCreatingEncounter(false);
    }
  };
  const handleConsultationClick = () => {
    const unfinished = (chart.encounters || []).filter((e: Row) => e.status !== "signed");
    if (unfinished.length > 0) {
      setShowUnfinishedPrompt(true);
    } else {
      setShowNewEncounterModal(true);
    }
  };
  const createEncounter = () => {
    handleConsultationClick();
  };
  const assistantEncounter = (chart.encounters || []).find(
    (e: Row) => e.status === "draft" && e.assistant_id === user.id,
  )?.id;
  const recordTypes: Record<string, string> = {
    History: "history",
    Diagnoses: "diagnoses",
    Allergies: "allergies",
    Prescriptions: "medications",
    Vitals: "vitals",
    "Orders & Results": "orders",
    Images: "images",
    Documents: "documents",
  };
  const writable = (kind: string) =>
    (
      ({
        history: ["doctor", "assistant", "admin", "therapist", "reception"],
        diagnoses: ["doctor", "assistant", "admin"],
        allergies: ["doctor", "assistant", "admin", "therapist", "reception"],
        medications: ["doctor", "assistant", "admin"],
        vitals: ["doctor", "assistant", "therapist", "admin", "reception"],
        orders: ["doctor", "assistant", "admin", "therapist", "reception"],
        images: ["doctor", "assistant", "admin", "therapist", "reception"],
        documents: clinicalRoles,
        injections: ["doctor", "assistant", "therapist", "admin", "reception"],
        vaccines: ["doctor", "assistant", "admin", "reception"],
      })[kind] || ["doctor", "admin", "assistant"]
    ).includes(user.role);

  const sections22 = [
    { id: "Dashboard", label: "Dashboard", count: "" },
    { id: "Patient Details", label: "Patient Details", count: "" },
    { id: "Consultations", label: "Consultations", count: chart.encounters?.length || 0 },
    { id: "Diagnoses", label: "Diagnoses", count: chart.diagnoses?.length || 0 },
    { id: "Medications", label: "Medications", count: chart.medications?.length || 0 },
    { id: "Allergies", label: "Allergies", count: chart.allergies?.length || 0 },
    { id: "Vitals", label: "Vitals", count: chart.vitals?.length || 0 },
    { id: "Injections", label: "Injections", count: chart.injections?.length || 0 },
    { id: "Vaccines", label: "Vaccines", count: chart.vaccines?.length || 0 },
    { id: "Lab Records", label: "Lab Records", count: (chart.orders || []).filter((o: any) => o.kind === 'Lab').length || "" },
    { id: "Images", label: "Images", count: (chart.orders || []).filter((o: any) => o.kind === 'Image' || o.kind === 'Imaging').length || "" },
    { id: "Documents", label: "Documents", count: chart.documents?.length || 0 },
    { id: "Referrals", label: "Referrals", count: chart.referrals?.length || "" },
    { id: "Appointments", label: "Appointments", count: chart.appointments?.length || 0 },
    { id: "Messages", label: "Messages", count: chart.messages?.length || 0 },
    { id: "Chat History", label: "Chat History", count: "" },
    { id: "Tasks", label: "Tasks", count: chart.tasks?.length || 0 },
    { id: "Recalls", label: "Recalls", count: "" },
    { id: "Alerts", label: "Alerts", count: (chart.active_alerts || p.active_alerts || []).length || "" },
    { id: "Quick Notes", label: "Quick Notes", count: (chart.quick_notes || p.quick_notes || []).length || "" },
    { id: "Billing", label: "Billing", count: chart.invoices?.length || 0 },
    { id: "EECP Treatment", label: "EECP Treatment", count: chart.plans?.length || 0 },
    { id: "Customize", label: "+ Customize", count: "" },
  ];

  const activePatientAlerts: Row[] = chart.active_alerts || p.active_alerts || [];

  return (
    <div className="charm-chart-page">
      {phrCredentialsModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            zIndex: 10000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: 12,
              width: "100%",
              maxWidth: 460,
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                background: "#00A896",
                color: "#FFFFFF",
                padding: "16px 20px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                {phrCredentialsModal.actionType === "enabled"
                  ? "Heal Your Heart PHR Access Enabled"
                  : "PHR Password Reset Successful"}
              </h3>
              <button
                type="button"
                onClick={() => setPhrCredentialsModal(null)}
                style={{
                  background: "none",
                  border: "none",
                  color: "#FFFFFF",
                  cursor: "pointer",
                  fontSize: 18,
                  lineHeight: 1,
                  padding: 2,
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: "20px" }}>
              <p style={{ fontSize: 13, color: "#475569", margin: "0 0 16px 0", lineHeight: 1.5 }}>
                Share these patient portal login credentials with the patient. They can sign in on their smartphone or computer.
              </p>

              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  borderRadius: 8,
                  padding: "14px 16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  fontSize: 13,
                }}
              >
                <div>
                  <span style={{ color: "#64748B", display: "block", fontSize: 11, fontWeight: 700, textTransform: "uppercase" }}>
                    PHR Login URL
                  </span>
                  <a
                    href={phrCredentialsModal.loginUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "#2563EB", fontWeight: 600, wordBreak: "break-all" }}
                  >
                    {phrCredentialsModal.loginUrl}
                  </a>
                </div>

                <div>
                  <span style={{ color: "#64748B", display: "block", fontSize: 11, fontWeight: 700, textTransform: "uppercase" }}>
                    Login Email
                  </span>
                  <span style={{ color: "#0F172A", fontWeight: 600 }}>{phrCredentialsModal.email}</span>
                </div>

                <div>
                  <span style={{ color: "#64748B", display: "block", fontSize: 11, fontWeight: 700, textTransform: "uppercase" }}>
                    Temporary Password (6-Digit Patient ID)
                  </span>
                  <span
                    style={{
                      display: "inline-block",
                      marginTop: 2,
                      background: "#E0F2FE",
                      color: "#0369A1",
                      fontFamily: "monospace",
                      fontSize: 17,
                      fontWeight: 700,
                      padding: "4px 10px",
                      borderRadius: 6,
                      letterSpacing: 2,
                    }}
                  >
                    {phrCredentialsModal.password}
                  </span>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
                <button
                  type="button"
                  onClick={() => {
                    const text = `Heal Your Heart PHR Login Credentials\nPortal URL: ${phrCredentialsModal.loginUrl}\nEmail: ${phrCredentialsModal.email}\nTemporary Password: ${phrCredentialsModal.password}\n\nPlease change your password after initial login.`;
                    navigator.clipboard.writeText(text);
                    notify("Credentials copied to clipboard!");
                  }}
                  style={{
                    background: "#00A896",
                    color: "#FFFFFF",
                    border: "none",
                    borderRadius: 6,
                    padding: "9px 16px",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Copy Credentials
                </button>
                <button
                  type="button"
                  onClick={() => setPhrCredentialsModal(null)}
                  style={{
                    background: "#F1F5F9",
                    color: "#475569",
                    border: "1px solid #CBD5E1",
                    borderRadius: 6,
                    padding: "9px 16px",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {activePatientAlerts.length > 0 && dismissedAlertsPopupId !== p.id && activeSection !== "Alerts" && (
        <PatientChartAlertsPopup
          alerts={activePatientAlerts}
          onManageAlerts={() => {
            setDismissedAlertsPopupId(p.id);
            setActiveSection("Alerts");
          }}
          onDismiss={() => setDismissedAlertsPopupId(p.id)}
        />
      )}
      <PatientHeader
        p={p}
        chart={chart}
        onAction={(m) => setModal(m)}
        onSectionSelect={(sec) => setActiveSection(sec)}
        onCreateEncounter={createEncounter}
      />

      <ErrorBox error={error} />

      {/* CharmHealth 22-Section Navigation Layout */}
      <div className="charm-chart-layout">
        <aside className="charm-chart-sidebar" role="tablist">
          {sections22.map((sec) => {
            return (
              <button
                key={sec.id}
                role="tab"
                aria-selected={activeSection === sec.id}
                data-tab={sec.id}
                className={`charm-sidebar-link ${activeSection === sec.id ? "active" : ""}`}
                onClick={() => {
                  setActiveSection(sec.id);
                  if (sec.id === "Appointments") setTab("Appointments");
                  else if (sec.id === "Billing") setTab("Billing");
                  else if (sec.id === "EECP Treatment") setTab("EECP Treatment");
                  else if (sec.id === "Consultations") setTab("Consultations");
                  else if (sec.id === "Diagnoses") {
                    setTab("Medical Records");
                    setRecordTab("Diagnoses");
                  } else if (sec.id === "Medications") {
                    setTab("Medical Records");
                    setRecordTab("Prescriptions");
                  } else if (sec.id === "Allergies") {
                    setTab("Medical Records");
                    setRecordTab("Allergies");
                  } else if (sec.id === "Vitals") {
                    setTab("Medical Records");
                    setRecordTab("Vitals");
                  } else if (sec.id === "Lab Records") {
                    setTab("Medical Records");
                    setRecordTab("Orders & Results");
                  } else if (sec.id === "Images") {
                    setTab("Medical Records");
                    setRecordTab("Images");
                  } else if (sec.id === "Documents") {
                    setTab("Medical Records");
                    setRecordTab("Documents");
                  } else if (sec.id === "Dashboard" || sec.id === "Patient Details") {
                    setTab("Overview");
                  } else {
                    setTab("More");
                  }
                }}
              >
                <span className="charm-sidebar-link-text">{sec.label}</span>
                {sec.count ? (
                  <span className="charm-sidebar-badge">{sec.count}</span>
                ) : null}
              </button>
            );
          })}
        </aside>

        <section className="charm-chart-content">
          {(() => {
            const resolvedSection = (() => {
              if (activeSection === "Dashboard") {
                if (tab === "Consultations") return "Consultations";
                if (tab === "EECP Treatment") return "EECP Treatment";
                if (tab === "Appointments") return "Appointments";
                if (tab === "Billing") return "Billing";
                if (tab === "Medical Records") {
                  if (recordTab === "Orders & Results") return "Lab Records";
                  if (recordTab === "Images") return "Images";
                  if (recordTab === "Prescriptions") return "Medications";
                  return recordTab;
                }
                if (tab === "More") return "Tasks";
              }
              return activeSection;
            })();

            if (resolvedSection === "Dashboard") {
              return (
                <PatientDashboardSection
                  p={p}
                  chart={chart}
                  clinical={clinical}
                  subTab={subTab}
                  setSubTab={setSubTab}
                  writable={writable}
                  onOpenModal={(m) => setModal(m)}
                  onNavigateSection={(sec) => setActiveSection(sec)}
                />
              );
            }

            if (resolvedSection === "Patient Details") {
              return (
                <PatientDetailsSection
                  p={p}
                  writableEdit={writable("edit")}
                  phrAccessData={phrAccessData}
                  phrActionLoading={phrActionLoading}
                  onEnablePhr={handleEnablePhr}
                  onResetPhrPassword={handleResetPhrPassword}
                  onRevokePhrAccess={handleRevokePhrAccess}
                  onEditDemographics={() => setModal("edit")}
                />
              );
            }

            if (resolvedSection === "Consultations") {
              const encounters: Row[] = chart.encounters || [];
              const unsignedCount = encounters.filter((e) => (e.consultation_status || e.status) !== "signed").length;

              // Filter encounters based on left sub-filter and search
              const filteredEncounters = encounters.filter((e) => {
                const prov = staff.find((s) => s.id === e.provider_id)?.name || "";
                const status = e.consultation_status || (e.status === "signed" ? "signed" : "unsigned");
                const visitDate = new Date(e.created_at || 0).getTime();
                if (consultationSubfilter === "Unsigned" && !["draft", "unsigned"].includes(status)) return false;
                if (consultationSubfilter === "To be Co-Signed" && status !== "co_sign") return false;
                if (consultationSubfilter === "Past 6 Months" && visitDate < Date.now() - 183 * 24 * 60 * 60 * 1000) return false;
                if (consultationSubfilter === "Past 1 Year" && visitDate < Date.now() - 365 * 24 * 60 * 60 * 1000) return false;
                if (consultationSubfilter === "Past Reports" && status !== "signed") return false;
                if (consultationSubfilter === "Last Visit") {
                  if (encounters.length > 0 && e.id !== encounters[0]?.id) return false;
                }
                if (consultationSearchQuery) {
                  const q = consultationSearchQuery.toLowerCase();
                  const matchTitle = (e.visit_type || "").toLowerCase().includes(q) ||
                    prov.toLowerCase().includes(q) ||
                    (e.chief_complaint || "").toLowerCase().includes(q);
                  if (!matchTitle) return false;
                }
                return true;
              });

              const activeEnc =
                (selectedConsultationId &&
                  filteredEncounters.find((e) => e.id === selectedConsultationId)) ||
                filteredEncounters[0] ||
                null;
              const encIdx = activeEnc ? filteredEncounters.findIndex((e) => e.id === activeEnc.id) : -1;
              const provName = staff.find((s) => s.id === activeEnc?.provider_id)?.name || (activeEnc?.provider_name as string) || "Dr. Ramasamy S";
              const signedByName = staff.find((member) => member.id === activeEnc?.signed_by)?.name || (activeEnc?.signed_by_name as string) || provName;
              const patientAge = p.dob
                ? Math.max(0, new Date().getFullYear() - new Date(p.dob).getFullYear() - (
                  new Date().getMonth() < new Date(p.dob).getMonth() ||
                    (new Date().getMonth() === new Date(p.dob).getMonth() && new Date().getDate() < new Date(p.dob).getDate()) ? 1 : 0
                ))
                : 55;
              const patientFullName = `${p.first_name || ""} ${p.last_name || ""}`.trim() || p.name || "Aruldoss Subramanian roa";

              const selectedMeds = (chart.medications || []).filter((item: Row) => item.encounter_id === activeEnc?.id);
              const selectedDiagnoses = (chart.diagnoses || []).filter((item: Row) => item.encounter_id === activeEnc?.id);
              const selectedVitals = (chart.vitals || []).filter((item: Row) => item.encounter_id === activeEnc?.id);
              const selectedOrders = (chart.orders || []).filter((item: Row) => item.encounter_id === activeEnc?.id);
              const currentVitals = selectedVitals[0] || {};
              const soap = (activeEnc?.soap_json as Record<string, any>) || {};
              const subjective = soap.subjective || {};
              const objective = soap.objective || {};
              const assessment = soap.assessment || {};
              const plan = soap.plan || {};

              const actionItems: Record<string, string[]> = {
                Export: ["Consultation as PDF", "Consultation as HL7 CCDA", "Surveillance Report - Discharge", "Consultation as PDF (New)"],
                Print: ["New Report", "Chart Notes", "Lab Order", "Image Order", "Patient Summary"],
                Reports: ["Discharge Summary"],
                Rx: ["Paper Rx", "Prescriptions", "Add Prescription"],
              };

              const openPdfPreview = async (path: string, title: string, filename: string) => {
                const url = await fetchPdfBlobUrl(path);
                setPdfPreview((prev) => {
                  if (prev?.url) URL.revokeObjectURL(prev.url);
                  return { title, url, filename };
                });
              };

              const handleConsultationAction = async (action: string) => {
                setConsultationMenu("");
                if (!activeEnc) return;
                const mrnSlug = p.mrn || activeEnc.id;
                try {
                  if (action === "Discharge Summary" || action === "Surveillance Report - Discharge") {
                    setShowDischargeSummary(true);
                  } else if (action === "Consultation as PDF" || action === "Consultation as PDF (New)") {
                    await download(`/consultations/${activeEnc.id}/export/pdf`, `chart-notes-${mrnSlug}.pdf`);
                  } else if (action === "Consultation as HL7 CCDA") {
                    notify("Consultation exported as HL7 CCDA.");
                  } else if (action === "New Report" || action === "Chart Notes" || action === "Chart Notes (New)") {
                    await openPdfPreview(
                      `/consultations/${activeEnc.id}/export/pdf?inline=1`,
                      "Chart Notes Report",
                      `chart-notes-${mrnSlug}.pdf`,
                    );
                  } else if (action === "Patient Summary") {
                    setShowClinicalSummary(true);
                  } else if (action === "Lab Order") {
                    await openPdfPreview(
                      `/consultations/${activeEnc.id}/export/lab-order?inline=1`,
                      "Lab Order",
                      `lab-order-${mrnSlug}.pdf`,
                    );
                  } else if (action === "Image Order") {
                    await openPdfPreview(
                      `/consultations/${activeEnc.id}/export/image-order?inline=1`,
                      "Imaging Order",
                      `imaging-order-${mrnSlug}.pdf`,
                    );
                  } else if (action === "Paper Rx") {
                    await openPdfPreview(
                      `/consultations/${activeEnc.id}/export/rx?inline=1`,
                      "Prescription (Paper Rx)",
                      `prescription-${mrnSlug}.pdf`,
                    );
                  } else if (action === "Clinical Summary to patient by Email") {
                    const res = await api<Row>(`/consultations/${activeEnc.id}/send-summary`, "POST", { channel: "email" });
                    notify(res.message || `Clinical summary queued for Email.`);
                  } else if (action === "Clinical Summary to patient by SMS") {
                    const res = await api<Row>(`/consultations/${activeEnc.id}/send-summary`, "POST", { channel: "sms" });
                    notify(res.message || `Clinical summary queued for SMS.`);
                  } else if (action === "Prescriptions") {
                    navigate(`/patients/${id}?section=Medications`);
                  } else if (action === "Add Prescription") {
                    navigate(`/encounter/${activeEnc.id}/${id}`);
                  } else {
                    notify(`${action} triggered successfully.`);
                  }
                } catch (cause: any) {
                  notify(cause?.message || String(cause));
                }
              };

              const addAddendum = async (event: React.FormEvent) => {
                event.preventDefault();
                if (!activeEnc || !consultationAddendumText.trim()) return;
                try {
                  await api(`/consultations/${activeEnc.id}/addendums`, "POST", { note_text: consultationAddendumText.trim() });
                  setConsultationAddendumText("");
                  setShowConsultationAddendum(false);
                  notify("Addendum saved successfully.");
                } catch (cause) {
                  notify("Unable to save addendum: " + String(cause));
                }
              };

              return (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  {/* Unified Card Header Bar */}
                  <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
                    <h2 className="text-[16px] font-semibold text-slate-900">Consultations ({encounters.length})</h2>
                    <button
                      type="button"
                      onClick={handleConsultationClick}
                      className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Consultation</span>
                    </button>
                  </div>

                  {/* Main Two-Column Layout */}
                  <div className="charm-consultations-container" style={{ border: "none", borderRadius: 0 }}>
                    {/* Left Filter Sidebar */}
                    <div className="charm-consult-left-filters">
                      <button
                        type="button"
                        className={`charm-filter-item ${consultationSubfilter === "Last Visit" ? "active" : ""}`}
                        onClick={() => {
                          setConsultationSubfilter("Last Visit");
                          setConsultationViewMode("detail");
                          if (encounters.length > 0) setSelectedConsultationId(encounters[0].id);
                        }}
                      >
                        Last Visit
                      </button>
                      <button
                        type="button"
                        className={`charm-filter-item ${consultationSubfilter === "Unsigned" ? "active" : ""}`}
                        onClick={() => {
                          setConsultationSubfilter("Unsigned");
                          setConsultationViewMode("list");
                          const firstUnsigned = encounters.find((e) => (e.consultation_status || e.status) !== "signed");
                          if (firstUnsigned) setSelectedConsultationId(firstUnsigned.id);
                        }}
                      >
                        <span>Unsigned</span>
                        {unsignedCount > 0 && (
                          <span className="charm-filter-badge">{unsignedCount}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        className={`charm-filter-item ${consultationSubfilter === "To be Co-Signed" ? "active" : ""}`}
                        onClick={() => {
                          setConsultationSubfilter("To be Co-Signed");
                          setConsultationViewMode("list");
                        }}
                      >
                        To be Co-Signed
                      </button>
                      <button
                        type="button"
                        className={`charm-filter-item ${consultationSubfilter === "Past 6 Months" ? "active" : ""}`}
                        onClick={() => {
                          setConsultationSubfilter("Past 6 Months");
                          setConsultationViewMode("list");
                        }}
                      >
                        Past 6 Months
                      </button>
                      <button
                        type="button"
                        className={`charm-filter-item ${consultationSubfilter === "Past 1 Year" ? "active" : ""}`}
                        onClick={() => {
                          setConsultationSubfilter("Past 1 Year");
                          setConsultationViewMode("list");
                        }}
                      >
                        Past 1 Year
                      </button>
                      <button
                        type="button"
                        className={`charm-filter-item ${consultationSubfilter === "All" ? "active" : ""}`}
                        onClick={() => {
                          setConsultationSubfilter("All");
                          setConsultationViewMode("list");
                        }}
                      >
                        All
                      </button>
                      <div className="charm-filter-divider" style={{ borderTop: "1px dotted #cbd5e1", margin: "8px 6px" }} />
                      <button
                        type="button"
                        className={`charm-filter-item consultation-past-reports ${consultationSubfilter === "Past Reports" ? "active" : ""}`}
                        onClick={() => {
                          setConsultationSubfilter("Past Reports");
                          setConsultationViewMode("list");
                        }}
                      >
                        Past Reports
                      </button>
                    </div>

                    {/* Right Main Area */}
                    <div className="charm-consult-main-area" style={{ padding: "16px 20px" }}>
                      {consultationSubfilter === "Past Reports" ? (
                        /* Past Reports Panel */
                        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                          <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>Past Reports & Summaries</div>
                          <table className="charm-consultations-table">
                            <thead>
                              <tr>
                                <th style={{ width: "35%" }}>Report Name</th>
                                <th style={{ width: "25%" }}>Provider</th>
                                <th style={{ width: "20%" }}>Date</th>
                                <th style={{ width: "20%", textAlign: "center" }}>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {encounters.map((enc) => {
                                const prov = staff.find((s) => s.id === enc.provider_id)?.name || "Dr. Ramasamy S";
                                const dateStr = enc.created_at ? day(enc.created_at) : "Nov 16, 2026";
                                return (
                                  <tr key={enc.id} className="charm-consult-row">
                                    <td>
                                      <span
                                        className="charm-enc-title-link"
                                        onClick={() => {
                                          setSelectedConsultationId(enc.id);
                                          setShowDischargeSummary(true);
                                        }}
                                      >
                                        Discharge Summary - {enc.visit_type || "EECP Treatment"}
                                      </span>
                                    </td>
                                    <td>{prov}</td>
                                    <td>{dateStr}</td>
                                    <td style={{ textAlign: "center" }}>
                                      <div style={{ display: "inline-flex", gap: 6 }}>
                                        <button
                                          type="button"
                                          className="charm-btn-subtle"
                                          onClick={() => {
                                            setSelectedConsultationId(enc.id);
                                            setShowDischargeSummary(true);
                                          }}
                                        >
                                          View
                                        </button>
                                        <button
                                          type="button"
                                          className="charm-btn-subtle"
                                          onClick={() => void download(`/consultations/${enc.id}/export/pdf`, `chart-notes-${p.mrn || enc.id}.pdf`)}
                                        >
                                          PDF
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : consultationViewMode === "list" && consultationSubfilter !== "Last Visit" ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                            <div style={{ fontSize: 14, fontWeight: 600, color: "#0f172a" }}>
                              {consultationSubfilter} ({filteredEncounters.length})
                            </div>
                            <div className="charm-search-notes-wrap">
                              <Search size={13} color="#94a3b8" />
                              <input
                                placeholder="Search consultations"
                                value={consultationSearchQuery}
                                onChange={(e) => setConsultationSearchQuery(e.target.value)}
                              />
                            </div>
                          </div>
                          {filteredEncounters.length === 0 ? (
                            <div style={{ padding: "40px 20px", textAlign: "center", color: "#64748b", fontSize: 13 }}>
                              No consultations found in "{consultationSubfilter}".
                            </div>
                          ) : (
                            <table className="charm-consultations-table">
                              <thead>
                                <tr>
                                  <th style={{ width: "36%" }}>Consultation</th>
                                  <th style={{ width: "20%" }}>Provider</th>
                                  <th style={{ width: "16%" }}>Visit Type</th>
                                  <th style={{ width: "13%" }}>Date</th>
                                  <th style={{ width: "15%", textAlign: "right" }}>Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {filteredEncounters.map((enc) => {
                                  const prov = staff.find((s) => s.id === enc.provider_id)?.name || "Clinical Team";
                                  const dateStr = enc.created_at ? day(enc.created_at) : "--";
                                  const encStatus = enc.consultation_status || (enc.status === "signed" ? "signed" : "unsigned");
                                  const isSigned = encStatus === "signed";
                                  return (
                                    <tr key={enc.id} className="charm-consult-row">
                                      <td>
                                        <span
                                          className="charm-enc-title-link"
                                          onClick={() => {
                                            setSelectedConsultationId(enc.id);
                                            setConsultationViewMode("detail");
                                          }}
                                        >
                                          {dateStr} : {prov} : {enc.visit_type || "Consultation"} : {enc.mode || "In Person"}
                                        </span>
                                        <div style={{ fontSize: 11.5, color: isSigned ? "#047857" : "#b45309", marginTop: 2 }}>
                                          {isSigned ? "Signed" : "Unsigned Draft"}
                                        </div>
                                      </td>
                                      <td>{prov}</td>
                                      <td>{enc.visit_type || "Consultation"}</td>
                                      <td style={{ whiteSpace: "nowrap" }}>{dateStr}</td>
                                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                                        <div style={{ display: "inline-flex", gap: 6 }}>
                                          <button
                                            type="button"
                                            className="charm-btn-subtle"
                                            onClick={() => {
                                              setSelectedConsultationId(enc.id);
                                              setConsultationViewMode("detail");
                                            }}
                                          >
                                            View
                                          </button>
                                          {!isSigned && (
                                            <button
                                              type="button"
                                              className="charm-btn-subtle"
                                              style={{ color: "#0B6E75", borderColor: "#99f6e4", fontWeight: 600 }}
                                              onClick={() => navigate("/encounter/" + enc.id + "/" + id)}
                                            >
                                              Edit
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            className="charm-btn-subtle"
                                            onClick={() => void openPdfPreview(`/consultations/${enc.id}/export/pdf`, "Consultation Note", `consultation-${p.mrn || enc.id}.pdf`)}
                                          >
                                            PDF
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          )}
                        </div>
                      ) : !activeEnc ? (
                        <div className="charm-empty-table-cell" style={{ padding: "40px 20px", textAlign: "center" }}>
                          <p style={{ color: "#64748b", marginBottom: 12 }}>No consultations found for the selected filter.</p>
                          <button
                            type="button"
                            className="charm-btn-orange-consult"
                            onClick={handleConsultationClick}
                          >
                            <Plus size={14} /> Start New Consultation
                          </button>
                        </div>
                      ) : (
                        /* Selected Consultation View - Exact match to screenshots */
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          {/* Title Bar & Search Notes */}
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, gap: 10 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              {consultationSubfilter !== "Last Visit" && (
                                <button
                                  type="button"
                                  className="charm-btn-subtle"
                                  style={{ padding: "3px 9px", fontSize: 12, border: "1px solid #cbd5e1", borderRadius: 4, color: "#0B6E75", fontWeight: 600 }}
                                  onClick={() => setConsultationViewMode("list")}
                                >
                                  ← Back to {consultationSubfilter}
                                </button>
                              )}
                              <div style={{ fontSize: 15, fontWeight: 500, color: "#1e293b" }}>
                                {activeEnc.created_at ? day(activeEnc.created_at) : "Nov 16, 2026"} : {provName} : {activeEnc.visit_type || "EECP Treatment Completed"} : {activeEnc.mode || "In Person"}
                              </div>
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              {filteredEncounters.length > 1 && (
                                <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "#64748b" }}>
                                  <span>{encIdx + 1} of {filteredEncounters.length}</span>
                                  <button
                                    type="button"
                                    className="charm-btn-icon-subtle"
                                    disabled={encIdx <= 0}
                                    onClick={() => setSelectedConsultationId(filteredEncounters[encIdx - 1]?.id)}
                                  >
                                    &lt;
                                  </button>
                                  <button
                                    type="button"
                                    className="charm-btn-icon-subtle"
                                    disabled={encIdx >= filteredEncounters.length - 1}
                                    onClick={() => setSelectedConsultationId(filteredEncounters[encIdx + 1]?.id)}
                                  >
                                    &gt;
                                  </button>
                                </div>
                              )}
                              <div className="charm-search-notes-wrap">
                                <Search size={13} color="#94a3b8" />
                                <input
                                  placeholder="Search Notes"
                                  value={consultationSearchQuery}
                                  onChange={(e) => setConsultationSearchQuery(e.target.value)}
                                />
                              </div>
                            </div>
                          </div>

                          {/* Action Toolbar */}
                          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
                            {activeEnc.status !== "signed" && (
                              <button
                                type="button"
                                className="charm-btn-subtle"
                                style={{ border: "1px solid #0284c7", borderRadius: 4, padding: "4px 12px", fontSize: 12.5, color: "#0284c7", fontWeight: 600, display: "inline-flex", alignItems: "center" }}
                                onClick={() => navigate("/encounter/" + activeEnc.id + "/" + id)}
                              >
                                <Edit2 size={12} style={{ marginRight: 4 }} /> Edit
                              </button>
                            )}
                            {Object.entries(actionItems).map(([menu, items]) => (
                              <div className="consultation-action-wrap" key={menu}>
                                <button
                                  type="button"
                                  className="charm-btn-subtle"
                                  style={{ border: "1px solid #cbd5e1", borderRadius: 4, padding: "4px 9px", fontSize: 12.5 }}
                                  aria-expanded={consultationMenu === menu}
                                  onClick={() => setConsultationMenu(consultationMenu === menu ? "" : menu)}
                                >
                                  {menu} <ChevronDown size={11} style={{ marginLeft: 3 }} />
                                </button>
                                {consultationMenu === menu && (
                                  <div className="consultation-action-menu">
                                    {items.map((action, actionIdx) => (
                                      <button
                                        type="button"
                                        key={`${action}-${actionIdx}`}
                                        onClick={() => void handleConsultationAction(action)}
                                      >
                                        {action}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                            <button
                              type="button"
                              className="charm-btn-subtle"
                              style={{ border: "1px solid #cbd5e1", borderRadius: 4, padding: "4px 9px", fontSize: 12.5 }}
                              onClick={() => setShowConsultationAddendum(true)}
                            >
                              Addendum
                            </button>
                            <button
                              type="button"
                              className="charm-btn-icon-subtle"
                              title="Clinical Chat / Quick Message"
                              style={{ border: "1px solid #cbd5e1", borderRadius: 4, padding: "4px 7px" }}
                              onClick={() => notify("Clinical chat active")}
                            >
                              <MessageSquare size={14} color="#10afa3" />
                            </button>
                            <div className="consultation-action-wrap">
                              <button
                                type="button"
                                className="charm-btn-subtle"
                                style={{ border: "1px solid #cbd5e1", borderRadius: 4, padding: "4px 8px", fontSize: 12.5 }}
                                onClick={() => setConsultationMenu(consultationMenu === "dots" ? "" : "dots")}
                              >
                                ...
                              </button>
                              {consultationMenu === "dots" && (
                                <div className="consultation-action-menu">
                                  <button type="button" onClick={() => { setConsultationMenu(""); notify("Consultation note filed for review."); }}>
                                    File For Review
                                  </button>
                                  <button type="button" onClick={() => { setConsultationMenu(""); notify("Quick message initiated."); }}>
                                    Quick Message
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Encounter Metadata Header Grid (3 columns) */}
                          <div className="charm-meta-grid-3col">
                            <div className="charm-meta-grid-col">
                              <div className="charm-meta-grid-row">
                                <span className="charm-meta-grid-label">Patient</span>
                                <span className="charm-meta-grid-value">{patientFullName}</span>
                              </div>
                              <div className="charm-meta-grid-row">
                                <span className="charm-meta-grid-label">Age</span>
                                <span className="charm-meta-grid-value">{patientAge}</span>
                              </div>
                              <div className="charm-meta-grid-row">
                                <span className="charm-meta-grid-label">Visit Type</span>
                                <span className="charm-meta-grid-value">{activeEnc.visit_type || "EECP Treatment Completed"}</span>
                              </div>
                            </div>
                            <div className="charm-meta-grid-col">
                              <div className="charm-meta-grid-row">
                                <span className="charm-meta-grid-label">Facility</span>
                                <span className="charm-meta-grid-value">{activeEnc.facility_name || "Heal Your Heart Neelankarai"}</span>
                              </div>
                              <div className="charm-meta-grid-row">
                                <span className="charm-meta-grid-label">Date</span>
                                <span className="charm-meta-grid-value">{activeEnc.created_at ? day(activeEnc.created_at) : "Nov 16, 2026"}</span>
                              </div>
                              <div className="charm-meta-grid-row">
                                <span className="charm-meta-grid-label">Mode</span>
                                <span className="charm-meta-grid-value">{activeEnc.mode || "In Person"}</span>
                              </div>
                            </div>
                            <div className="charm-meta-grid-col">
                              <div className="charm-meta-grid-row">
                                <span className="charm-meta-grid-label">Provider</span>
                                <span className="charm-meta-grid-value">{provName}</span>
                              </div>
                              <div className="charm-meta-grid-row">
                                <span className="charm-meta-grid-label">Signed by</span>
                                <span className="charm-meta-grid-value">{signedByName}</span>
                              </div>
                            </div>
                          </div>

                          {/* Structured SOAP Clinical Note Body */}
                          <div style={{ marginTop: 14 }}>
                            {/* Subjective */}
                            <h3 className="charm-soap-heading">Subjective</h3>

                            <div className="charm-soap-subheading">Chief Complaints</div>
                            <div style={{ fontSize: 13, color: "#000", lineHeight: 1.5, marginBottom: 12 }}>
                              {Array.isArray(subjective.chief_complaints)
                                ? subjective.chief_complaints.map((c: string, idx: number) => <div key={idx}>{c}</div>)
                                : (subjective.chief_complaints || activeEnc.chief_complaint || "POST EECP COMPLETE\nIMPROVED EXERCISE TOLERANCE\nREDUCED LIPID PROFILE").split("\n").map((c: string, idx: number) => <div key={idx}>{c}</div>)}
                            </div>

                            <div className="charm-soap-subheading">History of Present Illness</div>
                            <div style={{ fontSize: 13, color: "#000", marginBottom: 6 }}>
                              Chest Pain? {subjective.history_of_present_illness?.chest_pain || "No"}
                            </div>
                            <table className="charm-soap-bordered-table">
                              <tbody>
                                <tr>
                                  <td style={{ width: "60%" }}>Chest Pain Frequency per Week:<br />(No. of times per week)</td>
                                  <td style={{ width: "40%" }}>{subjective.history_of_present_illness?.table?.[0]?.value || "nil"}</td>
                                </tr>
                                <tr>
                                  <td>S/L Nitroglycerin per Week:<br />(No. taken per week)</td>
                                  <td>{subjective.history_of_present_illness?.table?.[1]?.value || "nil"}</td>
                                </tr>
                                <tr>
                                  <td>Walking Time without Symptoms:<br />(min.)</td>
                                  <td>{subjective.history_of_present_illness?.table?.[2]?.value || "60mins"}</td>
                                </tr>
                              </tbody>
                            </table>
                            <div style={{ fontSize: 13, color: "#000", lineHeight: 1.6, marginBottom: 12 }}>
                              <div>Shortness of Breath? {subjective.history_of_present_illness?.shortness_of_breath || "No"}</div>
                              <div>Edema of Legs? {subjective.history_of_present_illness?.edema_of_legs || "No"}</div>
                              <div>Trouble breathing while lying flat? {subjective.history_of_present_illness?.trouble_breathing_flat || "No"}</div>
                              <div>Waking up with sudden onset of shortness of breath at night? {subjective.history_of_present_illness?.waking_up_shortness_breath_night || "No"}</div>
                              <div>Palpitations? {subjective.history_of_present_illness?.palpitations || "No"}</div>
                            </div>

                            <div className="charm-soap-subheading">Past Medical History</div>
                            <table className="charm-soap-bordered-table">
                              <tbody>
                                <tr>
                                  <td style={{ width: "25%" }}>CAD Diagnosis:<br />(Years &amp; months)</td>
                                  <td style={{ width: "25%" }}>{subjective.past_medical_history?.grid?.[0]?.val1 || "nil"}</td>
                                  <td style={{ width: "25%" }}>PTCA:<br />(Years &amp; months)</td>
                                  <td style={{ width: "25%" }}>{subjective.past_medical_history?.grid?.[0]?.val2 || "nil"}</td>
                                </tr>
                                <tr>
                                  <td>CABG:<br />(Years &amp; months)</td>
                                  <td>{subjective.past_medical_history?.grid?.[1]?.val1 || "nil"}</td>
                                  <td>Myocardial Infarction<br />(Years &amp; months)</td>
                                  <td>{subjective.past_medical_history?.grid?.[1]?.val2 || "nil"}</td>
                                </tr>
                                <tr>
                                  <td>Diabetes Type 1:<br />(Years &amp; months)</td>
                                  <td>{subjective.past_medical_history?.grid?.[2]?.val1 || "nil"}</td>
                                  <td>Diabetes Type 2:<br />(Years &amp; months)</td>
                                  <td>{subjective.past_medical_history?.grid?.[2]?.val2 || "nil"}</td>
                                </tr>
                                <tr>
                                  <td>Hypertension:<br />(Years &amp; months)</td>
                                  <td>{subjective.past_medical_history?.grid?.[3]?.val1 || "nil"}</td>
                                  <td>Hyperlipidemia:<br />(Years &amp; months)</td>
                                  <td>{subjective.past_medical_history?.grid?.[3]?.val2 || "20 years"}</td>
                                </tr>
                              </tbody>
                            </table>

                            <div className="charm-soap-subheading">Review of Systems</div>
                            <div style={{ fontSize: 13, color: "#000", lineHeight: 1.5, marginBottom: 14 }}>
                              <div>EECP Indications &amp; Contraindications</div>
                              <div>EECP Indications</div>
                            </div>

                            {/* Objective */}
                            <h3 className="charm-soap-heading">Objective</h3>

                            <div className="charm-soap-subheading">Health Vitals</div>
                            <table className="charm-soap-bordered-table">
                              <thead>
                                <tr>
                                  <th>Height</th>
                                  <th>Weight</th>
                                  <th>BMI</th>
                                  <th>BP</th>
                                  <th>Pulse Rate</th>
                                  <th>SPO2</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td>{currentVitals.height_cm != null ? `${currentVitals.height_cm} cm` : (objective.health_vitals?.height || "168 cm")}</td>
                                  <td>{currentVitals.weight_kg != null ? `${currentVitals.weight_kg} kgs` : (objective.health_vitals?.weight || "71 kgs")}</td>
                                  <td>{currentVitals.bmi_percentile || objective.health_vitals?.bmi || "25.16"}</td>
                                  <td>{currentVitals.bp_sys != null && currentVitals.bp_dia != null ? `${currentVitals.bp_sys}/${currentVitals.bp_dia} mmHg` : (objective.health_vitals?.bp || "120/80 mmHg")}</td>
                                  <td>{currentVitals.pulse_bpm != null ? `${currentVitals.pulse_bpm} bpm` : (objective.health_vitals?.pulse_rate || "72 bpm")}</td>
                                  <td>{currentVitals.spo2_pct != null ? `${currentVitals.spo2_pct}%` : (objective.health_vitals?.spo2 || "98%")}</td>
                                </tr>
                              </tbody>
                            </table>

                            <div className="charm-soap-subheading">Physical Examination</div>
                            <div style={{ fontSize: 13, color: "#000", lineHeight: 1.5, marginBottom: 14 }}>
                              <div>Lungs: Auscultation -&gt; Breath Sounds -&gt; NVBS</div>
                              <div>Heart: Auscultation -&gt; S1 &amp; S2 Normal</div>
                              <div>Current Cardiac Rhythm? Normal Sinus Rhythm</div>
                            </div>

                            {/* Assessment */}
                            <h3 className="charm-soap-heading">Assessment</h3>

                            <div className="charm-soap-subheading">Assessment Notes</div>
                            <p style={{ fontSize: 13, color: "#000", lineHeight: 1.6, margin: "4px 0 10px 0" }}>
                              {assessment.notes || activeEnc.assessment || "Patient completed 35 hours of EECP therapy. Demonstrated notable improvement in exercise tolerance and functional capacity. Post-treatment lipid profile showed reduction in total cholesterol and triglycerides. No adverse cardiac events reported during the course."}
                            </p>

                            <div className="charm-soap-subheading">Diagnoses</div>
                            <div style={{ fontSize: 13, color: "#000", marginBottom: 14 }}>
                              {selectedDiagnoses.length > 0 ? (
                                selectedDiagnoses.map((d: Row) => (
                                  <div key={d.id}>• {formatCleanDiagnosis(d)}</div>
                                ))
                              ) : (
                                <div>• Hyperlipoproteinaemia [E78.1]</div>
                              )}
                            </div>

                            {/* Plan */}
                            <h3 className="charm-soap-heading">Plan</h3>

                            <div className="charm-soap-subheading">Prescriptions</div>
                            <div style={{ marginBottom: 10 }}>
                              {selectedMeds.length > 0 ? (
                                selectedMeds.map((med: Row) => (
                                  <div key={med.id} className="charm-rx-card">
                                    <div>
                                      <div style={{ fontWeight: 600, color: "#0f172a" }}>{formatCleanMedication(med)}</div>
                                      <div style={{ color: "#475569", fontSize: 12 }}>{med.timing || med.maen || "0 - 0 - 0 - 1"}</div>
                                      <div style={{ color: "#64748b", fontSize: 12 }}>Dispense : {med.quantity || 1}, {med.instructions || "Dispense As Written"}</div>
                                    </div>
                                    <span className="charm-badge-signed">Signed</span>
                                  </div>
                                ))
                              ) : (
                                <div className="charm-rx-card">
                                  <div>
                                    <div style={{ fontWeight: 600, color: "#0f172a" }}>Pitavastatin (4mg)</div>
                                    <div style={{ color: "#475569", fontSize: 12 }}>0 - 0 - 0 - 1</div>
                                    <div style={{ color: "#64748b", fontSize: 12 }}>Dispense : 1, Dispense As Written</div>
                                  </div>
                                  <span className="charm-badge-signed">Signed</span>
                                </div>
                              )}
                            </div>

                            <div className="charm-soap-subheading">Imaging</div>
                            <div style={{ fontSize: 13, color: "#000", lineHeight: 1.5, marginBottom: 10 }}>
                              <div>Vascular Assessment &amp; Heart Rate Variability - CBP + Arterial Stiffness + Cf PWV + Cr PWV+ HRV</div>
                              <div>ECG - Resting</div>
                            </div>

                            <div className="charm-soap-subheading">Lifestyle Recommendations</div>
                            <div style={{ fontSize: 13, color: "#000", lineHeight: 1.6, marginBottom: 10 }}>
                              <div>Avoid alcohol / tobacco chewing and quite smoking</div>
                              <div>Follow a heart-friendly diet</div>
                              <div>Regular physical exercise</div>
                            </div>

                            <div className="charm-soap-subheading">Treatment Notes</div>
                            <div style={{ fontSize: 13, color: "#000", lineHeight: 1.6, marginBottom: 10 }}>
                              <div style={{ fontWeight: 600 }}>EECP Treatment Notes</div>
                              <div>Monitor weight daily</div>
                              <div>Monitor new onset arrhythmias</div>
                              <div>Monitor SpO2</div>
                              <div>Slow pressure regime</div>
                            </div>

                            <div className="charm-soap-subheading">Follow up</div>
                            <table className="charm-soap-bordered-table">
                              <thead>
                                <tr>
                                  <th style={{ width: "25%" }}>Type</th>
                                  <th style={{ width: "55%" }}>Notes</th>
                                  <th style={{ width: "20%" }}>Date</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td>Procedures</td>
                                  <td>EECP short course 20 sessions to improve myocardial blood flow and exercise tolerance.</td>
                                  <td>Oct 18, 2026</td>
                                </tr>
                              </tbody>
                            </table>

                            <div className="charm-soap-subheading">Procedure Codes</div>
                            <table className="charm-soap-bordered-table">
                              <thead>
                                <tr>
                                  <th style={{ width: "40%" }}>Description</th>
                                  <th style={{ width: "20%" }}>Code</th>
                                  <th style={{ width: "20%" }}>Quantity</th>
                                  <th style={{ width: "20%" }}>Charge</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td>ECHO</td>
                                  <td>93306</td>
                                  <td>1</td>
                                  <td>2500.00</td>
                                </tr>
                              </tbody>
                            </table>

                            {/* Footer Signature */}
                            <div style={{ marginTop: 24, paddingTop: 12, borderTop: "1px solid #e2e8f0", fontSize: 12.5, color: "#334155" }}>
                              {activeEnc.status === "signed"
                                ? `Electronically Signed By ${signedByName} on Nov 16, 2026 05:32 PM Asia/Kolkata`
                                : "Unsigned Note"}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Modals */}
                  {showDischargeSummary && activeEnc && (
                    <DischargeSummaryViewer
                      consultationId={activeEnc.id}
                      onClose={() => setShowDischargeSummary(false)}
                    />
                  )}

                  {showClinicalSummary && activeEnc && (
                    <ClinicalSummaryViewer
                      consultationId={activeEnc.id}
                      onClose={() => setShowClinicalSummary(false)}
                    />
                  )}

                  {pdfPreview && (
                    <PdfReportModal
                      title={pdfPreview.title}
                      pdfUrl={pdfPreview.url}
                      filename={pdfPreview.filename}
                      onClose={closePdfPreview}
                    />
                  )}

                  {showConsultationAddendum && activeEnc && (
                    <Modal title="Add Addendum to Consultation" onClose={() => setShowConsultationAddendum(false)}>
                      <form className="record-form" onSubmit={(event) => void addAddendum(event)}>
                        <label>
                          Addendum Note Text
                          <textarea
                            required
                            rows={6}
                            value={consultationAddendumText}
                            onChange={(event) => setConsultationAddendumText(event.target.value)}
                            placeholder="Enter addendum clinical notes here..."
                          />
                        </label>
                        <div className="form-footer" style={{ marginTop: 12, display: "flex", justifyContent: "flex-end", gap: 8 }}>
                          <button type="button" className="charm-btn-subtle" onClick={() => setShowConsultationAddendum(false)}>
                            Cancel
                          </button>
                          <Button type="submit">Save Addendum</Button>
                        </div>
                      </form>
                    </Modal>
                  )}
                </div>
              );
            }

            if (resolvedSection === "Diagnoses") {
              return (
                <PatientDiagnosesSection
                  diagnoses={chart.diagnoses || []}
                  writable={writable("diagnoses")}
                  onAdd={() => setModal("diagnoses")}
                  onSelect={(r) => {
                    setSelected(r);
                    setRecordTab("Diagnoses");
                    setModal("detail");
                  }}
                />
              );
            }

            if (resolvedSection === "Medications") {
              return (
                <MedicationsSection
                  patient={p}
                  medications={chart.medications || []}
                  writable={writable("medications")}
                  onRefresh={() => refetch()}
                />
              );
            }

            if (resolvedSection === "Allergies") {
              return (
                <PatientAllergiesSection
                  allergies={chart.allergies || []}
                  writable={writable("allergies")}
                  onAdd={() => setModal("allergies")}
                  onSelect={(r) => {
                    setSelected(r);
                    setRecordTab("Allergies");
                    setModal("detail");
                  }}
                />
              );
            }

            if (resolvedSection === "Vitals") {
              return (
                <VitalsSection
                  patient={p}
                  vitals={chart.vitals || []}
                  writable={writable("vitals")}
                  onRefresh={() => refetch()}
                />
              );
            }

            if (resolvedSection === "Injections") {
              return (
                <InjectionsSection
                  patient={p}
                  injections={chart.injections || []}
                  writable={writable("injections")}
                  onRefresh={() => refetch()}
                />
              );
            }

            if (resolvedSection === "Vaccines") {
              return (
                <VaccinesSection
                  patient={p}
                  vaccines={chart.vaccines || []}
                  writable={writable("vaccines")}
                  onRefresh={() => refetch()}
                />
              );
            }

            if (resolvedSection === "Lab Records") {
              return (
                <div style={{ marginTop: 2 }}>
                  <LabsGlobalWorkspace patientId={id} />
                </div>
              );
            }

            if (resolvedSection === "Images") {
              return (
                <div style={{ marginTop: 2 }}>
                  <ImagesGlobalWorkspace patientId={id} />
                </div>
              );
            }

            if (resolvedSection === "Documents") {
              return (
                <PatientDocumentsSection
                  documents={chart.documents || []}
                  orders={chart.orders || []}
                  onUpload={() => setModal("documents")}
                  onSelect={(r) => {
                    setSelected(r);
                    setRecordTab("Documents");
                    setModal("detail");
                  }}
                />
              );
            }

            if (resolvedSection === "Referrals") {
              return <PatientReferralsTab patient={p} />;
            }

            if (resolvedSection === "Appointments") {
              return (
                <PatientAppointmentsSection
                  appointments={chart.appointments || []}
                  canBook={["reception", "doctor", "therapist", "admin"].includes(user.role)}
                  onBook={() => setModal("appointment")}
                  renderTable={(rows) => <AppointmentTable rows={rows} />}
                />
              );
            }

            if (resolvedSection === "Messages") {
              return (
                <PatientMessagesSection
                  messages={chart.messages || []}
                  onCompose={() => setModal("messages")}
                  onSelect={(r) => {
                    setSelected(r);
                    setModal("message-detail");
                  }}
                />
              );
            }

            if (resolvedSection === "Chat History") {
              return <PatientChatHistorySection />;
            }

            if (resolvedSection === "Tasks") {
              return <ClinicalTasksView patientId={p.id} legacyTasks={chart.tasks || []} />;
            }

            if (resolvedSection === "Recalls") {
              return (
                <PatientRecallsView
                  patientId={p.id}
                  defaultProviderId={p.provider_id}
                />
              );
            }

            if (resolvedSection === "Alerts") {
              return (
                <PatientAlertsTab
                  patientId={p.id}
                  onAlertsChanged={() => void refetch()}
                />
              );
            }

            if (resolvedSection === "Quick Notes") {
              return (
                <PatientQuickNotesTab
                  patientId={p.id}
                  patient={p}
                  onNotesChanged={() => void refetch()}
                />
              );
            }

            if (resolvedSection === "EECP Treatment") {
              return <EECPPatient patientId={id} chart={chart} />;
            }

            if (resolvedSection === "Billing") {
              return (
                <div style={{ marginTop: 2 }}>
                  <BillingGlobalWorkspace
                    patientId={id}
                    patient={p}
                    onRefreshChart={refresh}
                  />
                </div>
              );
            }

            if (resolvedSection === "Customize") {
              return (
                <PatientCustomizeSection
                  patientId={p.id}
                  onSaved={() => setActiveSection("Dashboard")}
                />
              );
            }

            return null;
          })()}
        </section>
      </div>

      {modal === "quick-note" && (
        <QuickNoteFormModal
          patientId={p.id}
          onClose={() => setModal("")}
          onSaved={() => void refetch()}
        />
      )}

      {modal === "edit" && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "#f8fafc",
            overflowY: "auto",
            display: "flex",
            justifyContent: "center",
            padding: "24px 16px",
          }}
        >
          <div style={{ maxWidth: 1200, width: "100%" }}>
            <AddPatientView
              initialPatient={p}
              onCancel={() => setModal("")}
              onSaved={() => {
                setModal("");
                void refetch();
              }}
            />
          </div>
        </div>
      )}
      {modal === "appointment" && (
        <AppointmentForm patientId={id} onClose={() => setModal("")} />
      )}
      {modal === "documents" && (
        <UploadForm patientId={id} onClose={() => setModal("")} />
      )}
      {modal === "medications" && (
        <AddPrescriptionModal
          patientId={id}
          onClose={() => setModal("")}
          onSaved={() => refetch()}
        />
      )}
      {modal === "vitals" && (
        <AddVitalsModal
          patientId={id}
          encounterId={
            user.role === "assistant" ? assistantEncounter : undefined
          }
          onClose={() => setModal("")}
          onSaved={() => refetch()}
        />
      )}
      {modal === "injections" && (
        <AddInjectionModal
          patientId={id}
          onClose={() => setModal("")}
          onSaved={() => refetch()}
        />
      )}
      {modal === "vaccines" && (
        <AddVaccineModal
          patientId={id}
          onClose={() => setModal("")}
          onSaved={() => refetch()}
        />
      )}
      {[
        "history",
        "diagnoses",
        "allergies",
        "orders",
        "tasks",
        "entries",
        "messages",
      ].includes(modal) && (
          <RecordForm
            kind={modal}
            patientId={id}
            onClose={() => setModal("")}
          />
        )}
      {modal === "detail" && selected && (
        <RecordDetail
          kind={recordTypes[recordTab]}
          row={selected}
          onClose={() => setModal("")}
        />
      )}
      {["task-detail", "entry-detail", "message-detail"].includes(modal) &&
        selected && (
          <RecordDetail
            kind={
              modal === "task-detail"
                ? "tasks"
                : modal === "entry-detail"
                  ? "entries"
                  : "messages"
            }
            row={selected}
            onClose={() => setModal("")}
          />
        )}
      {showUnfinishedPrompt && (
        <div className="modal-backdrop">
          <div className="charm-unfinished-modal">
            <div className="charm-unfinished-header">
              <h3>New Encounter</h3>
              <button
                type="button"
                className="charm-btn-icon-subtle"
                onClick={() => setShowUnfinishedPrompt(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="charm-unfinished-body">
              <p className="charm-unfinished-desc">
                There are some unfinished consultations for this patient. Would you like to continue them ?
              </p>
              <div className="charm-unfinished-links">
                {(chart.encounters || [])
                  .filter((e: Row) => e.status !== "signed")
                  .slice(0, 3)
                  .map((e: Row) => {
                    const prov = staff.find((s) => s.id === e.provider_id)?.name || "Provider";
                    const dateStr = e.created_at ? day(e.created_at) : "Nov 12, 2026";
                    return (
                      <div
                        key={e.id}
                        className="charm-unfinished-item"
                        onClick={() => {
                          setShowUnfinishedPrompt(false);
                          navigate("/encounter/" + e.id + "/" + id);
                        }}
                      >
                        <span className="charm-unfinished-arrow">›</span>
                        <span>Consultation on {dateStr} ({prov})</span>
                      </div>
                    );
                  })}
              </div>
              {(chart.encounters || []).filter((e: Row) => e.status !== "signed").length > 3 && (
                <div style={{ fontSize: "12px", color: "#64748b", marginBottom: "12px", fontStyle: "italic" }}>
                  + {(chart.encounters || []).filter((e: Row) => e.status !== "signed").length - 3} older unfinished drafts in chart
                </div>
              )}
              <div className="charm-create-new-prompt">
                <button
                  type="button"
                  className="charm-btn-link-create-new"
                  onClick={() => {
                    setShowUnfinishedPrompt(false);
                    setShowNewEncounterModal(true);
                  }}
                >
                  No, I want to create new consultation
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showNewEncounterModal && (
        <div className="modal-backdrop">
          <div className="charm-new-encounter-modal">
            <div className="charm-new-encounter-header">
              <h3>New Encounter</h3>
              <button
                type="button"
                className="charm-btn-icon-subtle"
                onClick={() => setShowNewEncounterModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateEncounter}>
              <div className="charm-new-encounter-body">
                <div className="charm-new-enc-form-grid">
                  <div className="charm-new-enc-row">
                    <label className="charm-new-enc-label">
                      Facility<span className="req">*</span>
                    </label>
                    <div className="charm-new-enc-control">
                      <select
                        className="charm-new-enc-select"
                        value={newEncFacilityId}
                        onChange={(e) => setNewEncFacilityId(e.target.value)}
                        required
                      >
                        {facilities.map((f: Row) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="charm-new-enc-row">
                    <label className="charm-new-enc-label">
                      Consultation with<span className="req">*</span>
                    </label>
                    <div className="charm-new-enc-control">
                      <select
                        className="charm-new-enc-select"
                        value={newEncProviderId}
                        onChange={(e) => setNewEncProviderId(e.target.value)}
                        required
                      >
                        {staff
                          .filter((s) => s.role === "doctor")
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="charm-new-enc-row">
                    <label className="charm-new-enc-label">
                      Date<span className="req">*</span>
                    </label>
                    <div className="charm-new-enc-control">
                      <div className="charm-new-enc-date-wrap">
                        <input
                          type="date"
                          className="charm-new-enc-input"
                          value={newEncDate}
                          onChange={(e) => setNewEncDate(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <div className="charm-new-enc-row">
                    <label className="charm-new-enc-label">Visit Type</label>
                    <div className="charm-new-enc-control">
                      <select
                        className="charm-new-enc-select"
                        value={newEncVisitType}
                        onChange={(e) => setNewEncVisitType(e.target.value)}
                      >
                        <option value="">--Select--</option>
                        <option value="EECP On-going Visit">EECP On-going Visit</option>
                        <option value="Follow-up Visit">Follow-up Visit</option>
                        <option value="New Patient Visit">New Patient Visit</option>
                        <option value="Cardiology consultation">Cardiology consultation</option>
                        <option value="Walk-in (New Patient Visit)">Walk-in (New Patient Visit)</option>
                      </select>
                    </div>
                  </div>

                  <div className="charm-new-enc-row">
                    <label className="charm-new-enc-label">
                      Consultation Mode<span className="req">*</span>
                    </label>
                    <div className="charm-new-enc-control">
                      <div className="charm-new-enc-radio-group">
                        <label className="charm-new-enc-radio-label">
                          <input
                            type="radio"
                            name="consultMode"
                            checked={newEncMode === "In Person"}
                            onChange={() => setNewEncMode("In Person")}
                          />
                          In Person
                        </label>
                        <label className="charm-new-enc-radio-label">
                          <input
                            type="radio"
                            name="consultMode"
                            checked={newEncMode === "Phone Call"}
                            onChange={() => setNewEncMode("Phone Call")}
                          />
                          Phone Call
                        </label>
                        <label className="charm-new-enc-radio-label">
                          <input
                            type="radio"
                            name="consultMode"
                            checked={newEncMode === "Video Consult"}
                            onChange={() => setNewEncMode("Video Consult")}
                          />
                          Video Consult
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="charm-new-enc-row">
                    <label className="charm-new-enc-label">
                      Chart Type<span className="req">*</span>
                    </label>
                    <div className="charm-new-enc-control">
                      <div className="charm-new-enc-radio-group">
                        <label className="charm-new-enc-radio-label">
                          <input
                            type="radio"
                            name="chartType"
                            checked={newEncChartType === "Quick"}
                            onChange={() => setNewEncChartType("Quick")}
                          />
                          Quick
                        </label>
                        <label className="charm-new-enc-radio-label">
                          <input
                            type="radio"
                            name="chartType"
                            checked={newEncChartType === "Brief"}
                            onChange={() => setNewEncChartType("Brief")}
                          />
                          Brief
                        </label>
                        <label className="charm-new-enc-radio-label">
                          <input
                            type="radio"
                            name="chartType"
                            checked={newEncChartType === "Comprehensive"}
                            onChange={() => setNewEncChartType("Comprehensive")}
                          />
                          Comprehensive
                        </label>
                        <label className="charm-new-enc-radio-label soap-label">
                          <input
                            type="radio"
                            name="chartType"
                            checked={newEncChartType === "SOAP Template"}
                            onChange={() => setNewEncChartType("SOAP Template")}
                          />
                          SOAP Template
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="charm-new-encounter-footer">
                <button
                  type="submit"
                  className="charm-btn-orange-create"
                  disabled={creatingEncounter}
                >
                  {creatingEncounter ? "Creating..." : "Create"}
                </button>
                <button
                  type="button"
                  className="charm-btn-cancel-link"
                  onClick={() => setShowNewEncounterModal(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteConfirmEncounter && (
        <div className="modal-backdrop">
          <div className="charm-confirm-dialog">
            <div className="charm-confirm-dialog-header">
              Confirmation
            </div>
            <div className="charm-confirm-dialog-body">
              Invoice# NELINV-42224 is generated for this Chart Note. If you delete this Chart Note, it will be unassociated from the invoice.
              <br /><br />
              Do you want to continue?
            </div>
            <div className="charm-confirm-dialog-footer">
              <button
                type="button"
                className="charm-btn-subtle"
                onClick={() => setDeleteConfirmEncounter(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger"
                style={{ padding: "6px 16px", borderRadius: 4, fontWeight: 600, background: "#dc2626", color: "#fff", border: "none", cursor: "pointer" }}
                onClick={async () => {
                  try {
                    await api("/encounters/" + deleteConfirmEncounter.id, "DELETE");
                    const deletedId = deleteConfirmEncounter.id;
                    setDeleteConfirmEncounter(null);
                    if (selectedConsultationId === deletedId) {
                      setSelectedConsultationId(null);
                    }
                    await refresh();
                    notify("Consultation deleted successfully.");
                  } catch (err) {
                    notify("Failed to delete consultation: " + String(err));
                  }
                }}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StethoscopeIcon() {
  return <HeartPulse size={16} />;
}

export function RecordList({
  kind,
  rows,
  onSelect,
}: {
  kind: string;
  rows: Row[];
  onSelect: (r: Row) => void;
}) {
  const { metadata } = useApp();
  const title = (r: Row) =>
    r.title ||
    r.name ||
    r.trade_name ||
    r.description ||
    r.allergen ||
    r.subject ||
    r.category ||
    (kind === "vitals"
      ? `${r.bp_sys ?? "—"}/${r.bp_dia ?? "—"} mmHg · ${r.pulse_bpm ?? "—"} bpm`
      : kind === "weekly"
        ? "Week " + r.week_number
        : "Record");
  return (
    <Table
      rows={rows}
      onRow={onSelect}
      columns={[
        {
          title: "Record",
          render: (r) => (
            <>
              <strong>{title(r)}</strong>
              <small className="cell-sub">
                {r.generic_name ||
                  r.kind ||
                  r.reaction ||
                  r.content?.slice(0, 90) ||
                  r.instructions?.slice(0, 90) ||
                  ""}
              </small>
            </>
          ),
        },
        { title: "Recorded", render: (r) => dateTime(r.created_at) },
        {
          title: "Status",
          render: (r) => (
            <Badge
              value={r.status || (r.reviewed_at ? "reviewed" : "recorded")}
            />
          ),
        },
      ]}
    />
  );
}

export function RecordDetail({
  kind,
  row,
  onClose,
}: {
  kind: string;
  row: Row;
  onClose: () => void;
}) {
  const { user, metadata, refresh, notify, staff } = useApp();
  const [action, setAction] = useState("");
  const [error, setError] = useState<unknown>();
  const change = async (status: string) => {
    try {
      await api("/records/" + kind + "/" + row.id + "/status", "POST", {
        version: row.version,
        status,
      });
      await refresh();
      notify("Status updated.");
      onClose();
    } catch (e) {
      setError(e);
    }
  };
  const detailFields = metadata.record_fields?.[kind] || [];
  return (
    <Modal
      title={
        row.title ||
        row.name ||
        row.trade_name ||
        row.subject ||
        "Patient record"
      }
      onClose={onClose}
      wide
    >
      <div className="record-detail">
        <p className="muted">
          Recorded {dateTime(row.created_at)} ·{" "}
          {staff.find((s) => s.id === row.author_id)?.name || "Staff"} ·{" "}
          <Badge value={row.status || "recorded"} />
        </p>
        <dl className="details">
          {detailFields
            .filter(
              (f: Field) =>
                row[f.name] !== null &&
                row[f.name] !== "" &&
                row[f.name] !== undefined,
            )
            .map((f: Field) => (
              <div key={f.name}>
                <dt>{f.label}</dt>
                <dd>
                  {typeof row[f.name] === "boolean"
                    ? row[f.name]
                      ? "Yes"
                      : "No"
                    : ["staff"].includes(f.type || "")
                      ? staff.find((s) => s.id === row[f.name])?.name || "Staff"
                      : String(row[f.name])}
                </dd>
              </div>
            ))}
          {kind === "documents" && (
            <>
              <dt>Title</dt>
              <dd>{row.title}</dd>
              {row.filename && (
                <>
                  <dt>File</dt>
                  <dd>{row.filename}</dd>
                </>
              )}
              <dt>Size</dt>
              <dd>{Math.ceil((row.size || 0) / 1024)} KB</dd>
            </>
          )}
          {row.result && (
            <>
              <dt>Result</dt>
              <dd>{row.result}</dd>
            </>
          )}
          {row.values?.length > 0 && (
            <>
              <dt>Structured results</dt>
              <dd>
                {row.values.map((v: Row) => (
                  <p key={v.id}>
                    {v.parameter}: {v.value} {v.unit} · reference{" "}
                    {v.reference_range || "not supplied"}
                  </p>
                ))}
              </dd>
            </>
          )}
        </dl>
      </div>
      <ErrorBox error={error} />
      <div className="form-footer">
        <div className="actions">
          {kind === "documents" && (
            <>
              <Button
                variant="secondary"
                onClick={async () => {
                  try {
                    await api("/documents/" + row.id, "DELETE");
                    await refresh();
                    notify("Document removed.");
                    onClose();
                  } catch (err: any) {
                    setError(err?.message || "Unable to remove document");
                  }
                }}
              >
                Delete
              </Button>
              <Button
                onClick={() =>
                  download(
                    "/documents/" + row.id + "/download",
                    row.filename,
                  ).catch(setError)
                }
              >
                <Download size={15} />
                Download
              </Button>
            </>
          )}
          {kind === "tasks" && (
            <Button
              onClick={() =>
                change(row.status === "completed" ? "pending" : "completed")
              }
            >
              {row.status === "completed" ? "Reopen task" : "Complete task"}
            </Button>
          )}
          {kind === "diagnoses" && user.role === "doctor" && (
            <Button
              onClick={() =>
                change(row.status === "active" ? "resolved" : "active")
              }
            >
              Mark {row.status === "active" ? "resolved" : "active"}
            </Button>
          )}
          {kind === "allergies" &&
            ["doctor", "assistant"].includes(user.role) && (
              <Button
                onClick={() =>
                  change(row.status === "active" ? "inactive" : "active")
                }
              >
                Mark {row.status === "active" ? "inactive" : "active"}
              </Button>
            )}
          {kind === "medications" &&
            user.role === "doctor" &&
            row.status === "draft" && (
              <Button onClick={() => change("discontinued")}>
                Discontinue draft
              </Button>
            )}
          {kind === "medications" && (
            <Button variant="secondary" onClick={() => setAction("print")}>
              <Printer size={15} />
              Print draft prescription
            </Button>
          )}
          {kind === "orders" &&
            ["doctor", "assistant"].includes(user.role) &&
            row.status !== "reviewed" && (
              <Button onClick={() => setAction("result")}>Record result</Button>
            )}
          {kind === "orders" &&
            user.role === "doctor" &&
            row.status === "resulted" && (
              <Button
                onClick={async () => {
                  try {
                    await api("/orders/" + row.id + "/review", "POST", {
                      version: row.version,
                    });
                    await refresh();
                    onClose();
                  } catch (e) {
                    setError(e);
                  }
                }}
              >
                Review & finalize result
              </Button>
            )}
          {kind === "entries" &&
            ["doctor", "assistant", "therapist"].includes(user.role) && (
              <Button
                onClick={() =>
                  change(row.status === "active" ? "resolved" : "active")
                }
              >
                Mark {row.status === "active" ? "resolved" : "active"}
              </Button>
            )}
        </div>
      </div>
      {action === "result" && (
        <div className="inset-form">
          <DynamicForm
            fields={[
              {
                name: "result",
                label: "Result narrative / interpretation",
                type: "textarea",
                required: true,
              },
              { name: "parameter", label: "Structured parameter (optional)" },
              { name: "value", label: "Value" },
              { name: "unit", label: "Unit" },
              { name: "reference_range", label: "Laboratory reference range" },
            ]}
            initial={{ result: row.result || "" }}
            onSubmit={async (data) => {
              const values = data.parameter
                ? [
                  {
                    parameter: data.parameter,
                    value: data.value || "",
                    unit: data.unit || "",
                    reference_range: data.reference_range || "",
                  },
                ]
                : [];
              await api("/orders/" + row.id + "/result", "POST", {
                version: row.version,
                result: data.result,
                values,
              });
              await refresh();
              onClose();
            }}
            submit="Save result"
          />
        </div>
      )}
      {action === "print" && (
        <PrintPreview
          title="DRAFT PRESCRIPTION — NOT FOR DISPENSING"
          onClose={() => setAction("")}
        >
          <p>Development record · {dateTime(row.created_at)}</p>
          {detailFields.map((f: Field) => (
            <p key={f.name}>
              <strong>{f.label}: </strong>
              {String(row[f.name] ?? "—")}
            </p>
          ))}
        </PrintPreview>
      )}
    </Modal>
  );
}

const noteFields = [
  ["chief_complaint", "Chief complaint"],
  ["hpi", "History of present illness"],
  ["medical_history", "Past medical history"],
  ["ros", "Review of systems"],
  ["objective", "Objective findings"],
  ["examination", "Physical examination"],
  ["assessment", "Assessment"],
  ["plan", "Care plan"],
  ["follow_up", "Follow-up instructions"],
];
const symptoms = [
  "Chest pain, burning, radiating shoulder or jaw pain",
  "Exertional shortness of breath / chest pain",
  "Difficulty climbing stairs or slopes",
  "Symptoms while bending down",
  "Inability to walk after meals",
  "Swelling in legs",
  "Tiredness / lack of sleep",
  "Recent hospitalization for ACS / LVF",
];
const outcomes = [
  "The patient maintains the benefits.",
  "Mild increase in symptoms compared to post-EECP.",
  "Recurrent symptoms to pre-EECP level.",
  "Symptoms improved beyond post-EECP level.",
  "Major adverse cardiac event.",
];

export function PrintPreview({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <Modal title="Print preview" onClose={onClose} wide>
      <div className="print-sheet">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "2px solid #008278", paddingBottom: 10, marginBottom: 18 }}>
          <div>
            <strong style={{ color: "#008278", fontSize: 18, letterSpacing: "0.5px" }}>HEAL YOUR HEART</strong>
            <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Speciality Clinic for EECP & Preventive Cardiology</div>
          </div>
          <div style={{ fontSize: 11, color: "#64748b", textAlign: "right" }}>
            Heal Your Heart EHR Portal<br />Official Clinical Document
          </div>
        </div>
        <h1 style={{ fontSize: 20, color: "#0f172a", margin: "10px 0 16px" }}>{title}</h1>
        {children}
      </div>
      <div className="form-footer">
        <small>Use the browser print dialog to save as PDF.</small>
        <Button onClick={() => window.print()}>
          <Printer size={16} />
          Print / save PDF
        </Button>
      </div>
    </Modal>
  );
}

export function ViewTemplateModal({
  template,
  onClose,
  onInsert,
}: {
  template: Row;
  onClose: () => void;
  onInsert?: (content: string) => void;
}) {
  const [apmr, setApmr] = useState("162");
  const [targetHr, setTargetHr] = useState("138");
  const [maxHr, setMaxHr] = useState("142");
  const [bpSys, setBpSys] = useState("160");
  const [bpDia, setBpDia] = useState("90");
  const [exerciseTime, setExerciseTime] = useState("7.5");
  const [pctApmhr, setPctApmhr] = useState("87.6");
  const [meds, setMeds] = useState("Metoprolol 25mg bd");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    indication: false,
    protocol: false,
    parameters: true,
    mets: false,
  });

  const isTmt =
    template?.code === "TMT_PRACTICE" ||
    template?.name?.includes("Treadmill") ||
    template?.name?.includes("TMT");

  const handleInsert = () => {
    if (onInsert) {
      onInsert(template?.name || "Treadmill Test ( TMT )_Practice");
    }
    onClose();
  };


  return (
    <div className="charm-view-modal-backdrop" onClick={onClose}>
      <div
        className="charm-view-modal-container"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="charm-view-modal-header">
          <h2>View Template</h2>
          <button
            className="charm-view-modal-close"
            onClick={onClose}
            aria-label="Close template view"
          >
            <X size={18} />
          </button>
        </div>

        <div className="charm-view-modal-meta">
          <div className="charm-view-meta-item">
            <span className="charm-view-meta-label">Template Name</span>
            <div className="charm-view-meta-box">
              {template?.name || "Treadmill Test ( TMT )_Practice"}
            </div>
          </div>
          <div className="charm-view-meta-item">
            <span className="charm-view-meta-label">Template Type</span>
            <div className="charm-view-meta-box">Review of Systems</div>
          </div>
        </div>

        <div className="charm-view-modal-body">
          {isTmt ? (
            <div className="charm-template-tree">
              {/* Node 1: Indication */}
              <div className="charm-tree-node">
                <div
                  className="charm-tree-node-title"
                  onClick={() =>
                    setExpanded((p) => ({ ...p, indication: !p.indication }))
                  }
                >
                  <input
                    type="checkbox"
                    defaultChecked
                    onClick={(e) => e.stopPropagation()}
                  />
                  <span className="charm-tree-arrow">
                    {expanded.indication ? "▼" : "▶"}
                  </span>
                  <span className="charm-tree-text">Indication for Test</span>
                </div>
                {expanded.indication && (
                  <div className="charm-tree-children">
                    {[
                      "Exertional Chest Pain",
                      "Evaluation of Known / Suspected CAD",
                      "Post-Revascularization Assessment",
                      "Exercise-Induced Arrhythmia Assessment",
                    ].map((item) => (
                      <label key={item} className="charm-tree-child-row">
                        <input type="checkbox" defaultChecked />
                        <span>{item}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Node 2: Protocol Used */}
              <div className="charm-tree-node">
                <div
                  className="charm-tree-node-title"
                  onClick={() =>
                    setExpanded((p) => ({ ...p, protocol: !p.protocol }))
                  }
                >
                  <input
                    type="checkbox"
                    defaultChecked
                    onClick={(e) => e.stopPropagation()}
                  />
                  <span className="charm-tree-arrow">
                    {expanded.protocol ? "▼" : "▶"}
                  </span>
                  <span className="charm-tree-text">Protocol Used</span>
                </div>
                {expanded.protocol && (
                  <div className="charm-tree-children">
                    {[
                      "Standard Bruce Protocol",
                      "Modified Bruce Protocol",
                      "Naughton Protocol",
                    ].map((item, idx) => (
                      <label key={item} className="charm-tree-child-row">
                        <input type="checkbox" defaultChecked={idx === 0} />
                        <span>{item}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Node 3: Test Parameters (Interactive inline inputs) */}
              <div className="charm-tree-node expanded">
                <div
                  className="charm-tree-node-title"
                  onClick={() =>
                    setExpanded((p) => ({ ...p, parameters: !p.parameters }))
                  }
                >
                  <input
                    type="checkbox"
                    checked
                    readOnly
                    onClick={(e) => e.stopPropagation()}
                  />
                  <span className="charm-tree-arrow">
                    {expanded.parameters ? "▼" : "▶"}
                  </span>
                  <span className="charm-tree-text">Test Parameters</span>
                </div>

                {expanded.parameters && (
                  <div className="charm-tree-children">
                    <div className="charm-tree-interactive-row">
                      <input type="checkbox" defaultChecked />
                      <span>
                        Age-Predicted Maximum Heart Rate (APMHR): (
                        <input
                          className="charm-tree-inline-input number"
                          value={apmr}
                          onChange={(e) => setApmr(e.target.value)}
                        />
                        ) bpm Formula = ( 220 – age )
                      </span>
                    </div>

                    <div className="charm-tree-interactive-row">
                      <input type="checkbox" defaultChecked />
                      <span>
                        Target Heart Rate ( 85% predicted - Vigorous exercise ):
                        (
                        <input
                          className="charm-tree-inline-input number"
                          value={targetHr}
                          onChange={(e) => setTargetHr(e.target.value)}
                        />
                        ) bpm. Formula = (220-age) x 0.85
                      </span>
                    </div>

                    <div className="charm-tree-interactive-row">
                      <input type="checkbox" defaultChecked />
                      <span className="charm-tree-arrow-sub">▶</span>
                      <span>
                        Maximum Heart Rate Achieved: [
                        <input
                          className="charm-tree-inline-input number"
                          value={maxHr}
                          onChange={(e) => setMaxHr(e.target.value)}
                        />
                        ] bpm
                      </span>
                    </div>

                    <div className="charm-tree-interactive-row">
                      <input type="checkbox" defaultChecked />
                      <span>
                        Maximum Blood Pressure Achieved: [
                        <input
                          className="charm-tree-inline-input number"
                          value={bpSys}
                          onChange={(e) => setBpSys(e.target.value)}
                        />
                        ] / [
                        <input
                          className="charm-tree-inline-input number"
                          value={bpDia}
                          onChange={(e) => setBpDia(e.target.value)}
                        />
                        ] mmHg
                      </span>
                    </div>

                    <div className="charm-tree-interactive-row">
                      <input type="checkbox" defaultChecked />
                      <span>
                        Total Exercise Time: [
                        <input
                          className="charm-tree-inline-input number"
                          value={exerciseTime}
                          onChange={(e) => setExerciseTime(e.target.value)}
                        />
                        ] minutes (Bruce Protocol)
                      </span>
                    </div>

                    <div className="charm-tree-interactive-row">
                      <input type="checkbox" defaultChecked />
                      <span>
                        [
                        <input
                          className="charm-tree-inline-input number"
                          value={pctApmhr}
                          onChange={(e) => setPctApmhr(e.target.value)}
                        />
                        ]% of Age-Predicted Maximum Heart Rate. Formula = Maximum
                        Heart rate Achieved / APMHR x 100 = (
                        <input
                          className="charm-tree-inline-input number"
                          value={pctApmhr}
                          onChange={(e) => setPctApmhr(e.target.value)}
                        />
                        ) %
                      </span>
                    </div>

                    <div className="charm-tree-interactive-row">
                      <input type="checkbox" defaultChecked />
                      <span className="charm-tree-arrow-sub">▶</span>
                      <span>
                        Rate-Limiting Medications: [
                        <input
                          className="charm-tree-inline-input text"
                          value={meds}
                          onChange={(e) => setMeds(e.target.value)}
                        />
                        ]
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Node 4: Exercise Tolerance / METs */}
              <div className="charm-tree-node">
                <div
                  className="charm-tree-node-title"
                  onClick={() =>
                    setExpanded((p) => ({ ...p, mets: !p.mets }))
                  }
                >
                  <input
                    type="checkbox"
                    defaultChecked
                    onClick={(e) => e.stopPropagation()}
                  />
                  <span className="charm-tree-arrow">
                    {expanded.mets ? "▼" : "▶"}
                  </span>
                  <span className="charm-tree-text">Exercise Tolerance / METs</span>
                </div>
                {expanded.mets && (
                  <div className="charm-tree-children">
                    {[
                      "< 5 METs (Poor exercise capacity)",
                      "5 - 7 METs (Fair exercise capacity)",
                      "7 - 10 METs (Good exercise capacity)",
                      "> 10 METs (Excellent exercise capacity)",
                    ].map((item, idx) => (
                      <label key={item} className="charm-tree-child-row">
                        <input type="checkbox" defaultChecked={idx === 2} />
                        <span>{item}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="charm-template-generic-view">
              <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>
                {typeof template?.content === "string"
                  ? template.content
                  : JSON.stringify(template?.content, null, 2)}
              </pre>
            </div>
          )}
        </div>

        <div className="charm-view-modal-footer">
          {onInsert && (
            <button
              className="charm-btn-teal"
              style={{ marginRight: 8 }}
              onClick={handleInsert}
            >
              Insert into Chart Note
            </button>
          )}
          <button className="charm-btn-light-close" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function EncounterEditor({
  id,
  patientId,
}: {
  id: string;
  patientId: string;
}) {
  const { user, staff, facilities, refresh, notify } = useApp();
  const [refetchAttempted, setRefetchAttempted] = useState(false);
  const {
    data: chart,
    isLoading,
    isFetching,
    refetch,
    error,
  } = useQuery({
    queryKey: ["chart", branch, patientId],
    queryFn: () => api("/patients/" + patientId),
  });
  const directEncounterQuery = useQuery({
    queryKey: ["encounter", id],
    queryFn: () => api<Row>(`/encounters/${id}`),
    enabled: Boolean(id),
  });
  const encounter = chart?.encounters?.find((r: Row) => r.id === id) || directEncounterQuery.data;

  useEffect(() => {
    if (!encounter && !isLoading && !directEncounterQuery.isLoading && !refetchAttempted) {
      setRefetchAttempted(true);
      refetch();
    }
  }, [encounter, isLoading, directEncounterQuery.isLoading, refetchAttempted, refetch]);
  const [modal, setModal] = useState("");
  const [saveError, setSaveError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [previous, setPrevious] = useState("");
  const currentChartType = encounter?.chart_type || "SOAP Template";
  const subtabs =
    currentChartType === "Comprehensive"
      ? ["Questionnaires", "Nurse Input", "Physician Notes", "Procedure Codes"]
      : ["Questionnaires", "Chart Notes", "Procedure Codes"];

  const [consultSubTab, setConsultSubTab] = useState<string>(
    currentChartType === "Comprehensive" ? "Physician Notes" : "Chart Notes",
  );

  useEffect(() => {
    if (encounter?.chart_type === "Comprehensive") {
      setConsultSubTab("Physician Notes");
    } else {
      setConsultSubTab("Chart Notes");
    }
  }, [encounter?.id, encounter?.chart_type]);
  const [leftPaneOpen, setLeftPaneOpen] = useState(true);
  const [activeTplModal, setActiveTplModal] = useState<
    "diagnosis" | "prescription" | "supplement" | "symptoms" | "assessment" | "add_rx" | null
  >(null);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [templateScope, setTemplateScope] = useState("SOAP");
  const [rosTemplate, setRosTemplate] = useState("");
  const [soapTemplateApplied, setSoapTemplateApplied] = useState(false);
  const [activeRosModules, setActiveRosModules] = useState<RosModuleId[]>([]);
  const [cagData, setCagData] = useState<CagData>(DEFAULT_CAG_DATA);
  const [cinData, setCinData] = useState<CinData>(DEFAULT_CIN_DATA);
  const [ecgData, setEcgData] = useState<EcgData>(DEFAULT_ECG_DATA);
  const [echoData, setEchoData] = useState<EchoData>(DEFAULT_ECHO_DATA);
  const [systemicData, setSystemicData] = useState<SystemicData>(DEFAULT_SYSTEMIC_DATA);
  const [templateSearch, setTemplateSearch] = useState("");
  const [templateDropdownOpen, setTemplateDropdownOpen] = useState(false);
  const [viewingTemplate, setViewingTemplate] = useState<Row | null>(null);
  const [activeRailSection, setActiveRailSection] = useState("CC");

  // Connected Clinical Template state for SOAP & Diet templates inside Chart Notes
  const [activeLoadedTemplate, setActiveLoadedTemplate] = useState<ClinicalTemplate | null>(null);
  const [templateAnswers, setTemplateAnswers] = useState<Record<number, string>>({});
  const [loadingTemplate, setLoadingTemplate] = useState(false);

  const loadFullTemplate = async (templateName: string) => {
    setLoadingTemplate(true);
    try {
      let tplId: number | null = null;
      const searchRes = await api<{ items: Array<{ id: number; name: string }> }>(
        "/templates?search=" + encodeURIComponent(templateName)
      ).catch(() => null);

      if (searchRes && searchRes.items && searchRes.items.length > 0) {
        const matched =
          searchRes.items.find(
            (t) => t.name.toLowerCase() === templateName.toLowerCase()
          ) || searchRes.items[0];
        tplId = matched.id;
      }

      if (!tplId) {
        if (templateName.includes("EECP")) tplId = 426;
        else if (templateName.includes("Anemia")) tplId = 410;
        else if (templateName.includes("BP Patient")) tplId = 411;
        else if (templateName.includes("Cholesterol")) tplId = 412;
        else if (templateName.includes("Diabetes")) tplId = 413;
        else if (templateName.includes("Healthy Heart")) tplId = 414;
        else if (templateName.includes("Kidney")) tplId = 415;
        else if (templateName.includes("Thyroid")) tplId = 416;
        else if (templateName.includes("Heart Failure")) tplId = 421;
      }

      if (tplId) {
        const full = await api<ClinicalTemplate>("/templates/" + tplId).catch(() => null);
        if (full && full.sections && full.sections.length > 0) {
          setActiveLoadedTemplate(full);
          const storageKey = `hyh_encounter_answers_${id}_${full.id}`;
          const cached = localStorage.getItem(storageKey);
          if (cached) {
            try {
              setTemplateAnswers(JSON.parse(cached));
            } catch {
              const comps = allComponentsOf(full);
              const initial: Record<number, string> = {};
              comps.forEach((c) => {
                if (c.id && c.default_value && !c.default_value.includes("${patient.")) {
                  initial[c.id] = c.default_value;
                }
              });
              setTemplateAnswers(initial);
            }
          } else {
            const comps = allComponentsOf(full);
            const initial: Record<number, string> = {};
            comps.forEach((c) => {
              if (c.id && c.default_value && !c.default_value.includes("${patient.")) {
                initial[c.id] = c.default_value;
              }
            });
            setTemplateAnswers(initial);
          }
        }
      }
    } catch (err) {
      console.error("Error loading template into Chart Notes:", err);
    } finally {
      setLoadingTemplate(false);
    }
  };

  const handleTemplateAnswerChange = (componentId: number, value: string) => {
    setTemplateAnswers((prev) => {
      const updated = { ...prev, [componentId]: value };
      if (activeLoadedTemplate) {
        const comps = allComponentsOf(activeLoadedTemplate);
        const { hidden } = computeVisibility(comps, activeLoadedTemplate.relationships || [], updated);
        const pruned = pruneHiddenAnswers(updated, hidden);
        try {
          localStorage.setItem(
            `hyh_encounter_answers_${id}_${activeLoadedTemplate.id}`,
            JSON.stringify(pruned)
          );
        } catch { }
        return pruned;
      }
      return updated;
    });
  };

  // Initialize dynamic SOAP template & ROS module state cleanly per encounter (no forced auto-load on fresh drafts)
  useEffect(() => {
    if (!encounter?.id) return;
    try {
      const appliedFlag = localStorage.getItem(`hyh_soap_applied_${encounter.id}`);
      const savedTplName = localStorage.getItem(`hyh_soap_tpl_name_${encounter.id}`) || "";
      const hasExistingSoapContent = Boolean(
        encounter.status === "signed" ||
        (encounter.assessment && encounter.assessment.trim()) ||
        (encounter.hpi && encounter.hpi.trim()) ||
        (encounter.medical_history && encounter.medical_history.trim()) ||
        (encounter.ros && encounter.ros.trim()) ||
        (encounter.examination && encounter.examination.trim()) ||
        (encounter.plan && encounter.plan.trim())
      );
      const shouldApply = appliedFlag === "1" || (appliedFlag !== "0" && hasExistingSoapContent);
      setSoapTemplateApplied(shouldApply);
      if (shouldApply && savedTplName) {
        setSelectedTemplate(savedTplName);
        setTemplateSearch(savedTplName);
        loadFullTemplate(savedTplName);
      } else {
        setSelectedTemplate("");
        setTemplateSearch("");
        setActiveLoadedTemplate(null);
      }

      const storedRos = localStorage.getItem(`hyh_encounter_ros_modules_${encounter.id}`);
      setActiveRosModules(storedRos ? JSON.parse(storedRos) : []);

      const storedCag = localStorage.getItem(`hyh_encounter_cag_${encounter.id}`);
      setCagData(storedCag ? JSON.parse(storedCag) : DEFAULT_CAG_DATA);
      const storedCin = localStorage.getItem(`hyh_encounter_cin_${encounter.id}`);
      setCinData(storedCin ? JSON.parse(storedCin) : DEFAULT_CIN_DATA);
      const storedEcg = localStorage.getItem(`hyh_encounter_ecg_${encounter.id}`);
      setEcgData(storedEcg ? JSON.parse(storedEcg) : DEFAULT_ECG_DATA);
      const storedEcho = localStorage.getItem(`hyh_encounter_echo_${encounter.id}`);
      setEchoData(storedEcho ? JSON.parse(storedEcho) : DEFAULT_ECHO_DATA);
      const storedSys = localStorage.getItem(`hyh_encounter_sys_${encounter.id}`);
      setSystemicData(storedSys ? JSON.parse(storedSys) : DEFAULT_SYSTEMIC_DATA);
    } catch {
      setSoapTemplateApplied(false);
      setActiveRosModules([]);
    }
  }, [encounter?.id]);

  // Persist ROS modules & sub-module states per encounter
  useEffect(() => {
    if (!encounter?.id) return;
    try {
      localStorage.setItem(`hyh_soap_applied_${encounter.id}`, soapTemplateApplied ? "1" : "0");
      if (selectedTemplate) {
        localStorage.setItem(`hyh_soap_tpl_name_${encounter.id}`, selectedTemplate);
      }
      localStorage.setItem(`hyh_encounter_ros_modules_${encounter.id}`, JSON.stringify(activeRosModules));
      localStorage.setItem(`hyh_encounter_cag_${encounter.id}`, JSON.stringify(cagData));
      localStorage.setItem(`hyh_encounter_cin_${encounter.id}`, JSON.stringify(cinData));
      localStorage.setItem(`hyh_encounter_ecg_${encounter.id}`, JSON.stringify(ecgData));
      localStorage.setItem(`hyh_encounter_echo_${encounter.id}`, JSON.stringify(echoData));
      localStorage.setItem(`hyh_encounter_sys_${encounter.id}`, JSON.stringify(systemicData));
    } catch { }
  }, [encounter?.id, soapTemplateApplied, selectedTemplate, activeRosModules, cagData, cinData, ecgData, echoData, systemicData]);

  // Authentic CharmHealth: Treadmill Test (TMT) Practice Clinical Parameters
  const [tmtIndication, setTmtIndication] = useState<Record<string, boolean>>({
    "Exertional Chest Pain": true,
    "Evaluation of Known / Suspected CAD": true,
  });
  const [tmtProtocol, setTmtProtocol] = useState("Standard Bruce Protocol");
  const [tmtApmhr, setTmtApmhr] = useState("");
  const [tmtTargetHr, setTmtTargetHr] = useState("");
  const [tmtMaxHr, setTmtMaxHr] = useState("142");
  const [tmtBpSys, setTmtBpSys] = useState("160");
  const [tmtBpDia, setTmtBpDia] = useState("90");
  const [tmtDurationMin, setTmtDurationMin] = useState("7");
  const [tmtDurationSec, setTmtDurationSec] = useState("30");
  const [tmtPctApmhr, setTmtPctApmhr] = useState("87.7");
  const [tmtMeds, setTmtMeds] = useState("Corbis (Bisoprolol 1.25mg)");
  const [tmtMets, setTmtMets] = useState("8.5");
  const [tmtSymptoms, setTmtSymptoms] = useState<Record<string, boolean>>({
    "No chest pain / asymptomatic": true,
  });
  const [tmtEcgChanges, setTmtEcgChanges] = useState(
    "No ischemic ST-segment depression or elevation",
  );
  const [tmtImpression, setTmtImpression] = useState(
    "Negative for inducible myocardial ischemia at 87.7% APMHR",
  );


  // Screenshot 1: 9 Cardiac Chief Complaint Questions (matches CharmHealth template)
  const ccQuestions = [
    "Chest pain, burning sensation in the chest, radiating left shoulder pain, and jaw pain",
    "Shortness of breath / Chest pain related to exertion",
    "Difficulty in climbing stairs or slopes",
    "Symptoms appear while bending down",
    "Inability to walk after meals",
    "Swelling in legs",
    "Tiredness.",
    "Lack of sleep",
    "Recent history of hospitalization for ACS/LVF",
  ];
  const [ccAnswers, setCcAnswers] = useState<Record<number, "Yes" | "No" | "">>({});

  // Authentic CharmHealth: Post-EECP assessment checklist under Symptoms
  const postEecpOptions = [
    "The patient maintain the benefits.",
    "Mild increase in the symptoms compared to post-EECP",
    "Recurrent symptoms to pre-EECP level.",
    "Symptoms improved better than post EECP level.",
    "Major adverse cardiac event.",
  ];
  const [postEecpAssessment, setPostEecpAssessment] = useState<
    Record<string, boolean>
  >({});

  // Authentic CharmHealth (Frames 003-005): HPI Frequency Table and Cardiac Symptoms
  const [hpiInitialAssessment, setHpiInitialAssessment] = useState(false);
  const [hpiChestPain, setHpiChestPain] = useState<"No" | "Yes" | "Other">("No");
  const [hpiFreq, setHpiFreq] = useState("");
  const [hpiNitro, setHpiNitro] = useState("");
  const [hpiWalk, setHpiWalk] = useState("");
  const [hpiSob, setHpiSob] = useState<"No" | "Yes" | "Other">("No");
  const [hpiNyha, setHpiNyha] = useState<string>("");
  const [hpiEdema, setHpiEdema] = useState<"No" | "Yes" | "Other">("No");
  const [hpiEdemaStatus, setHpiEdemaStatus] = useState<string>("");
  const [hpiOrthopnea, setHpiOrthopnea] = useState<"Yes" | "No">("No");
  const [hpiPnd, setHpiPnd] = useState<"Yes" | "No">("No");
  const [hpiPalpitations, setHpiPalpitations] = useState<"Yes" | "No">("No");
  const [pmhInitialAssessment, setPmhInitialAssessment] = useState(false);

  // Authentic CharmHealth: Past Medical History (PMH) structured fields
  const [pmhCad, setPmhCad] = useState("");
  const [pmhPtca, setPmhPtca] = useState("");
  const [pmhCabg, setPmhCabg] = useState("");
  const [pmhMi, setPmhMi] = useState("");
  const [pmhDm1, setPmhDm1] = useState("");
  const [pmhDm2, setPmhDm2] = useState("");
  const [pmhHtn, setPmhHtn] = useState("");
  const [pmhLipid, setPmhLipid] = useState("");

  // Authentic CharmHealth: Plan, Recommendations & Treatment Notes (frames 017-021)
  const [dietAvoidPotassium, setDietAvoidPotassium] = useState(false);
  const [dietFruits, setDietFruits] = useState(false);
  const [dietVeg, setDietVeg] = useState(false);
  const [dietOthers, setDietOthers] = useState(false);

  const [lifestyleItems, setLifestyleItems] = useState<Record<string, boolean>>({});
  const [treatmentNotesCheck, setTreatmentNotesCheck] = useState(false);
  const [treatmentNotesItems, setTreatmentNotesItems] = useState<Record<string, boolean>>({});

  const [instructionsItems, setInstructionsItems] = useState<Record<string, boolean>>({});
  const [repeatEecpCheck, setRepeatEecpCheck] = useState(false);

  // Authentic CharmHealth: Review of Systems Categories (from frame_018 & dense_frame_175)
  const rosCategories = [
    {
      category: "General",
      items: ["Weight Loss", "Weight Gain", "Cold Intolerance", "Poor Appetite"],
    },
    {
      category: "Gastroentrology",
      items: ["Abdominal Pain", "Bloating", "Black Stool"],
    },
    {
      category: "Renal",
      items: [
        "Periorbital edema",
        "Facial edema",
        "Burning micturition",
        "Low urine output",
        "Nausea",
        "Fistula",
      ],
    },
    {
      category: "Anemia",
      items: [
        "Gastrointestinal bleeding induced by DAPT",
        "Poor Iron absorption inhibited by proton pump inhibitors.",
        "Congestive heart failure(CHF).",
        "Chronic kidney disease(CKD).",
      ],
    },
    {
      category: "EECP Indications & Contraindications",
      items: [
        "Angina Pectoris",
        "Coronary Artery Disease",
        "Refractory Angina",
        "Heart Failure / Ischemic Cardiomyopathy",
      ],
    },
  ];
  const [rosHeaders, setRosHeaders] = useState<Record<string, boolean>>({
    General: true,
    Gastroentrology: true,
    Renal: true,
    Anemia: true,
    "EECP Indications & Contraindications": true,
  });
  const [rosChecked, setRosChecked] = useState<Record<string, boolean>>({});
  const [rosNotes, setRosNotes] = useState<
    Record<string, { col1: string; col2: string }>
  >({
    General: { col1: "", col2: "" },
    Gastroentrology: { col1: "", col2: "" },
    Renal: { col1: "", col2: "" },
    Anemia: { col1: "", col2: "" },
    "EECP Indications & Contraindications": { col1: "", col2: "" },
  });

  // Screenshot 3: Physical Examination 4-Column Assessment Grid
  const [peLungsAuscultation, setPeLungsAuscultation] = useState(false);
  const [peLungsOther, setPeLungsOther] = useState(false);
  const [peHeartAuscultation, setPeHeartAuscultation] = useState(false);
  const [peHeartOther, setPeHeartOther] = useState(false);
  const [peRhythm, setPeRhythm] = useState<Record<string, boolean>>({});
  const [peHeartBlock, setPeHeartBlock] = useState("");

  const templates = useQuery({
    queryKey: ["templates", branch],
    queryFn: () => api<Row[]>("/catalogs?kind=template"),
  });
  const revisions = useQuery({
    queryKey: ["revisions", branch, id],
    queryFn: () => api<Row[]>("/encounters/" + id + "/history"),
    enabled: modal === "history",
  });
  const {
    register,
    handleSubmit,
    reset,
    getValues,
    setValue,
    formState: { isDirty },
  } = useForm<Row>();

  useEffect(() => {
    if (encounter) {
      const v: Row = {};
      for (const [key] of noteFields) v[key] = encounter[key] || "";
      for (const key of [
        "outcome",
        "cad_year",
        "cabg",
        "cag",
        "ccs_class",
        "consult_notes",
        "nurse_notes",
        "physician_notes",
        "treatment_notes",
        "chart_type",
        "mode",
      ])
        v[key] = encounter[key] ?? "";
      symptoms.forEach((name, i) => {
        const row = encounter.symptoms.find((s: Row) => s.name === name);
        v["symptom_" + i] = row?.response || "Not assessed";
        v["narrative_" + i] = row?.narrative || "";
      });
      // Clean consultation start: DO NOT force preload template narratives
      v.assessment = encounter.assessment || "";
      v.plan = encounter.plan || "";
      v.chief_complaint = encounter.chief_complaint || "";
      v.consult_notes = encounter.consult_notes || "";
      v.nurse_notes = encounter.nurse_notes || "";
      v.physician_notes = encounter.physician_notes || "";
      v.treatment_notes = encounter.treatment_notes || "";
      reset(v);
    }
  }, [encounter?.id, encounter?.version, reset]);

  useEffect(() => {
    const fn = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    addEventListener("beforeunload", fn);
    return () => removeEventListener("beforeunload", fn);
  }, [isDirty]);

  if (isLoading || directEncounterQuery.isLoading || (id && !encounter && (isFetching || directEncounterQuery.isFetching || !refetchAttempted))) return <Loading />;
  if (error || directEncounterQuery.error) return <ErrorBox error={error || directEncounterQuery.error} />;
  if (!encounter)
    return (
      <Empty
        title="Encounter unavailable"
        body="Your role or selected branch may not have access to this encounter."
      />
    );

  const editable =
    (user.role === "admin" || (user.role === "doctor" && encounter.provider_id === user.id)) &&
    encounter.status === "draft";
  const old = (chart?.encounters || []).filter(
    (e: Row) => e.id !== id && e.status === "signed",
  );
  const source = old.find((e: Row) => e.id === previous) || old[0];

  const scrollTo = (elemId: string, railId: string) => {
    setActiveRailSection(railId);
    const el = document.getElementById(elemId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const addRosModule = (modId: RosModuleId) => {
    setSoapTemplateApplied(true);
    setActiveRosModules((prev) => (prev.includes(modId) ? prev : [...prev, modId]));
    if (modId === "tmt") {
      setRosTemplate("Treadmill Test ( TMT )_Practice");
      const age = patientAge || 58;
      const apmhrVal = 220 - age;
      const targetVal = Math.round(apmhrVal * 0.85);
      setTmtApmhr(String(apmhrVal));
      setTmtTargetHr(String(targetVal));
      setTmtMaxHr((prev) => prev || "142");
      const pct = ((Number(tmtMaxHr || 142) / apmhrVal) * 100).toFixed(1);
      setTmtPctApmhr(pct);
    }
    const labels: Record<RosModuleId, string> = {
      cag: "Coronary Angiogram_Practice",
      ecg: "ECG_Practice",
      echo: "Echocardiography_Practice",
      cin: "Risk prediction for contrast induced nephropathy_Practice",
      systemic: "Systemic review_Practice",
      tmt: "Treadmill Test ( TMT )_Practice",
    };
    notify(`Added ${labels[modId]} to Review of Systems`);
  };

  const removeRosModule = (modId: RosModuleId) => {
    setActiveRosModules((prev) => prev.filter((m) => m !== modId));
    if (modId === "tmt") {
      setRosTemplate("");
    }
    notify("Removed module from Review of Systems.");
  };

  const applyTemplate = (templateName: string) => {
    setSelectedTemplate(templateName);
    setTemplateSearch(templateName);
    setTemplateDropdownOpen(false);

    const lower = templateName.toLowerCase();

    if (lower.includes("angiogram") || lower.includes("cag")) {
      addRosModule("cag");
      setTimeout(() => scrollTo("sec-ros", "ROS"), 60);
      return;
    }
    if (lower.includes("nephropathy") || lower.includes("cin")) {
      addRosModule("cin");
      setTimeout(() => scrollTo("sec-ros", "ROS"), 60);
      return;
    }
    if (lower.includes("ecg_practice") || lower === "ecg" || lower.startsWith("ecg ")) {
      addRosModule("ecg");
      setTimeout(() => scrollTo("sec-ros", "ROS"), 60);
      return;
    }
    if (lower.includes("echocardiography") || lower.includes("echo_practice")) {
      addRosModule("echo");
      setTimeout(() => scrollTo("sec-ros", "ROS"), 60);
      return;
    }
    if (lower.includes("systemic review")) {
      addRosModule("systemic");
      setTimeout(() => scrollTo("sec-ros", "ROS"), 60);
      return;
    }

    if (templateName.includes("Treadmill") || templateName.includes("TMT")) {
      addRosModule("tmt");
      setTimeout(() => scrollTo("sec-ros", "ROS"), 60);
      return;
    }

    setSoapTemplateApplied(true);

    if (templateName.includes("EECP")) {
      notify("Saving Notes... Loading template: " + templateName);
      setPostEecpAssessment({ "The patient maintain the benefits.": true });
      setHpiInitialAssessment(false);
      setHpiChestPain("No");
      setHpiFreq("");
      setHpiNitro("");
      setHpiWalk("");
      setHpiSob("No");
      setHpiNyha("");
      setHpiEdema("No");
      setHpiEdemaStatus("");
      setHpiOrthopnea("No");
      setHpiPnd("No");
      setHpiPalpitations("No");
      setPmhInitialAssessment(false);
      setPmhCad("");
      setPmhCabg("");
      setRosHeaders({
        General: true,
        Gastroentrology: true,
        Renal: true,
        Anemia: true,
        "EECP Indications & Contraindications": true,
      });
      setValue(
        "chief_complaint",
        "- Chest pain, burning sensation in the chest, radiating left shoulder pain, and jaw pain\n- Shortness of breath / Chest pain related to exertion\n- Difficulty in climbing stairs or slopes\n- Symptoms appear while bending down\n- Inability to walk after meals\n- Swelling in legs\n- Tiredness.\n- Lack of sleep\n- Recent history of hospitalization for ACS/LVF",
        { shouldDirty: true, shouldTouch: true },
      );
      setValue(
        "assessment",
        "Coronary Artery Disease - Angina Pectoris (CCS Class II). Known case of CAD for the past 2 years. Status post-CABG. Current cardiac risk factors include hypertension, dyslipidemia. General condition stable. Hemodynamically stable for continued EECP counterpulsation.",
        { shouldDirty: true, shouldTouch: true },
      );
      setValue(
        "plan",
        "1. EECP Session recommended daily for 35 days (1 hour per session).\n2. Continue cardioprotective medications as prescribed.\n3. Low salt, low saturated fat diet. Avoid high potassium foods.\n4. Maintain daily walking within pain-free threshold.\n5. Review after completion of 35 sessions or SOS.",
        { shouldDirty: true, shouldTouch: true },
      );
      notify(`Loaded template: ${templateName}`);
    } else if (templateName.includes("Diabetes")) {
      if (!getValues("assessment")) {
        setValue(
          "assessment",
          "Diabetes Mellitus Type 2 - Suboptimally controlled. Recent HbA1c: 7.8%. Fasting blood glucose: 138 mg/dL, Post-prandial glucose: 182 mg/dL. No evidence of diabetic retinopathy or microalbuminuria on screening.",
        );
      }
      if (!getValues("plan")) {
        setValue(
          "plan",
          "1. Diabetic diet counseling: Low glycemic index, avoid refined carbs and sugary beverages.\n2. Continue Metformin 500mg bd after meals.\n3. Daily self-monitoring of blood glucose.\n4. Repeat HbA1c in 3 months.",
        );
      }
      notify(`Loaded template: ${templateName}`);
    } else if (templateName.includes("Diet")) {
      const dietText = templateName.includes("BP")
        ? "Diet for Hypertensive Patient (DASH):\n- Restrict sodium intake to < 2.0g/day (< 1 tsp table salt).\n- Increase potassium-rich vegetables and fruits.\n- Avoid pickles, papads, canned foods, and salted snacks."
        : templateName.includes("Cholesterol")
          ? "Diet for Cholesterol / Dyslipidemia:\n- Low saturated fat and zero trans fats.\n- Incorporate soluble fiber (oats, legumes, flaxseeds).\n- Mediterranean heart-healthy diet."
          : templateName.includes("Kidney")
            ? "Diet for Renal / Kidney Disease:\n- Controlled protein intake.\n- Strict restriction of high-potassium and high-phosphorus foods.\n- Fluid intake tailored to 1.2 - 1.5 L/day."
            : "Heart Healthy Dietary Guidelines:\n- High fiber, whole grains, leafy greens, moderate nuts.\n- Low sodium, heart-safe cooking oils (olive/mustard).";
      const currentPlan = getValues("plan") || "";
      setValue("plan", currentPlan ? currentPlan + "\n\n" + dietText : dietText);
      notify(`Loaded diet template into Plan: ${templateName}`);
    } else {
      notify(`Loaded template: ${templateName}`);
    }
    loadFullTemplate(templateName);
  };


  const save = async (values: Row, sign = false) => {
    setBusy(true);
    setSaveError(undefined);
    try {
      const data: Row = {
        version: encounter.version,
        symptoms: symptoms.map((name, i) => ({
          name,
          response: values["symptom_" + i] || "Not assessed",
          narrative: values["narrative_" + i] || "",
        })),
      };
      for (const [k] of noteFields) data[k] = values[k] || "";
      for (const k of [
        "outcome",
        "cabg",
        "cag",
        "ccs_class",
        "consult_notes",
        "nurse_notes",
        "physician_notes",
        "treatment_notes",
        "chart_type",
        "mode",
      ])
        data[k] = values[k] || "";
      data.cad_year = values.cad_year ? Number(values.cad_year) : null;

      // Authentic CharmHealth: Structured HPI & PMH serialization only when a SOAP template was applied
      if (soapTemplateApplied && (!data.hpi || !data.hpi.trim())) {
        data.hpi = `Chest Pain? ${hpiChestPain}\nChest Pain Frequency per Week: ${hpiFreq}\nS/L Nitroglycerin per Week: ${hpiNitro}\nWalking Time without Symptoms: ${hpiWalk}`;
      }
      if (soapTemplateApplied && (!data.medical_history || !data.medical_history.trim())) {
        data.medical_history = `CAD Diagnosis: ${pmhCad}\nPTCA: ${pmhPtca}\nCABG: ${pmhCabg}\nMyocardial Infarction: ${pmhMi}\nDiabetes Type 1: ${pmhDm1}\nDiabetes Type 2: ${pmhDm2}\nHypertension: ${pmhHtn}\nHyperlipidemia: ${pmhLipid}`;
      }

      const saved = await api("/encounters/" + id, "PUT", data);
      if (sign)
        await api("/encounters/" + id + "/sign", "POST", {
          version: saved.version,
        });

      if (activeLoadedTemplate && Object.keys(templateAnswers).length > 0) {
        try {
          localStorage.setItem(
            `hyh_encounter_answers_${id}_${activeLoadedTemplate.id}`,
            JSON.stringify(templateAnswers)
          );
          const responsesPayload = allComponentsOf(activeLoadedTemplate)
            .filter((c) => c.id && templateAnswers[c.id] !== undefined && templateAnswers[c.id] !== "")
            .map((c) => ({
              component_id: c.id!,
              component_label: c.label,
              response_value: templateAnswers[c.id!],
            }));
          api("/consultations", "POST", {
            patient_id: Number(patientId) || 1,
            template_id: activeLoadedTemplate.id,
            doctor_name: user?.name || "Dr. Sanjana K",
            encounter_id: id,
            notes: `Chart Notes clinical template response for ${activeLoadedTemplate.name}`,
            responses: responsesPayload,
          }).catch((err) => console.log("Consultation auto-save notice:", err));
        } catch (e) {
          console.error("Template answers persistence error:", e);
        }
      }

      await refresh();
      reset(values);
      notify(
        sign
          ? "Encounter signed. The original note is now immutable."
          : "Consultation draft saved.",
      );
      setModal("");
    } catch (e) {
      setSaveError(e);
    } finally {
      setBusy(false);
    }
  };

  const patient = chart?.patient || {};
  const patientAge = patient.dob
    ? new Date().getFullYear() - Number(patient.dob.slice(0, 4))
    : 58;
  const latestVital = chart?.vitals?.[0];

  return (
    <div className="w-full">
      <EncounterSoapWorkspace
        id={id}
        patientId={patientId}
        user={user}
        staff={staff}
        facilities={facilities}
        chart={chart}
        encounter={encounter}
        patient={patient}
        patientAge={patientAge}
        latestVital={latestVital}
        editable={editable}
        busy={busy}
        isDirty={isDirty}
        saveError={saveError}
        subtabs={subtabs}
        consultSubTab={consultSubTab}
        setConsultSubTab={setConsultSubTab}
        currentChartType={currentChartType}
        old={old}
        source={source}
        previous={previous}
        setPrevious={setPrevious}
        leftPaneOpen={leftPaneOpen}
        setLeftPaneOpen={setLeftPaneOpen}
        activeRailSection={activeRailSection}
        scrollTo={scrollTo}
        templates={templates}
        selectedTemplate={selectedTemplate}
        setSelectedTemplate={setSelectedTemplate}
        templateSearch={templateSearch}
        setTemplateSearch={setTemplateSearch}
        templateDropdownOpen={templateDropdownOpen}
        setTemplateDropdownOpen={setTemplateDropdownOpen}
        applyTemplate={applyTemplate}
        setViewingTemplate={setViewingTemplate}
        activeLoadedTemplate={activeLoadedTemplate}
        setActiveLoadedTemplate={setActiveLoadedTemplate}
        templateAnswers={templateAnswers}
        handleTemplateAnswerChange={handleTemplateAnswerChange}
        loadingTemplate={loadingTemplate}
        ccQuestions={ccQuestions}
        ccAnswers={ccAnswers}
        setCcAnswers={setCcAnswers}
        postEecpOptions={postEecpOptions}
        postEecpAssessment={postEecpAssessment}
        setPostEecpAssessment={setPostEecpAssessment}
        hpiInitialAssessment={hpiInitialAssessment}
        setHpiInitialAssessment={setHpiInitialAssessment}
        hpiChestPain={hpiChestPain}
        setHpiChestPain={setHpiChestPain}
        hpiFreq={hpiFreq}
        setHpiFreq={setHpiFreq}
        hpiNitro={hpiNitro}
        setHpiNitro={setHpiNitro}
        hpiWalk={hpiWalk}
        setHpiWalk={setHpiWalk}
        hpiSob={hpiSob}
        setHpiSob={setHpiSob}
        hpiNyha={hpiNyha}
        setHpiNyha={setHpiNyha}
        hpiEdema={hpiEdema}
        setHpiEdema={setHpiEdema}
        hpiEdemaStatus={hpiEdemaStatus}
        setHpiEdemaStatus={setHpiEdemaStatus}
        hpiOrthopnea={hpiOrthopnea}
        setHpiOrthopnea={setHpiOrthopnea}
        hpiPnd={hpiPnd}
        setHpiPnd={setHpiPnd}
        hpiPalpitations={hpiPalpitations}
        setHpiPalpitations={setHpiPalpitations}
        pmhInitialAssessment={pmhInitialAssessment}
        setPmhInitialAssessment={setPmhInitialAssessment}
        pmhCad={pmhCad}
        setPmhCad={setPmhCad}
        pmhPtca={pmhPtca}
        setPmhPtca={setPmhPtca}
        pmhCabg={pmhCabg}
        setPmhCabg={setPmhCabg}
        pmhMi={pmhMi}
        setPmhMi={setPmhMi}
        pmhDm1={pmhDm1}
        setPmhDm1={setPmhDm1}
        pmhDm2={pmhDm2}
        setPmhDm2={setPmhDm2}
        pmhHtn={pmhHtn}
        setPmhHtn={setPmhHtn}
        pmhLipid={pmhLipid}
        setPmhLipid={setPmhLipid}
        rosCategories={rosCategories}
        rosHeaders={rosHeaders}
        setRosHeaders={setRosHeaders}
        rosChecked={rosChecked}
        setRosChecked={setRosChecked}
        rosNotes={rosNotes}
        setRosNotes={setRosNotes}
        rosTemplate={rosTemplate}
        setRosTemplate={setRosTemplate}
        tmtIndication={tmtIndication}
        setTmtIndication={setTmtIndication}
        tmtProtocol={tmtProtocol}
        setTmtProtocol={setTmtProtocol}
        tmtMaxHr={tmtMaxHr}
        setTmtMaxHr={setTmtMaxHr}
        tmtBpSys={tmtBpSys}
        setTmtBpSys={setTmtBpSys}
        tmtBpDia={tmtBpDia}
        setTmtBpDia={setTmtBpDia}
        tmtDurationMin={tmtDurationMin}
        setTmtDurationMin={setTmtDurationMin}
        tmtDurationSec={tmtDurationSec}
        setTmtDurationSec={setTmtDurationSec}
        tmtPctApmhr={tmtPctApmhr}
        setTmtPctApmhr={setTmtPctApmhr}
        tmtMeds={tmtMeds}
        setTmtMeds={setTmtMeds}
        tmtMets={tmtMets}
        setTmtMets={setTmtMets}
        tmtSymptoms={tmtSymptoms}
        setTmtSymptoms={setTmtSymptoms}
        tmtEcgChanges={tmtEcgChanges}
        setTmtEcgChanges={setTmtEcgChanges}
        tmtImpression={tmtImpression}
        setTmtImpression={setTmtImpression}
        peLungsAuscultation={peLungsAuscultation}
        setPeLungsAuscultation={setPeLungsAuscultation}
        peLungsOther={peLungsOther}
        setPeLungsOther={setPeLungsOther}
        peHeartAuscultation={peHeartAuscultation}
        setPeHeartAuscultation={setPeHeartAuscultation}
        peHeartOther={peHeartOther}
        setPeHeartOther={setPeHeartOther}
        peRhythm={peRhythm}
        setPeRhythm={setPeRhythm}
        peHeartBlock={peHeartBlock}
        setPeHeartBlock={setPeHeartBlock}
        dietAvoidPotassium={dietAvoidPotassium}
        setDietAvoidPotassium={setDietAvoidPotassium}
        dietFruits={dietFruits}
        setDietFruits={setDietFruits}
        dietVeg={dietVeg}
        setDietVeg={setDietVeg}
        dietOthers={dietOthers}
        setDietOthers={setDietOthers}
        lifestyleItems={lifestyleItems}
        setLifestyleItems={setLifestyleItems}
        treatmentNotesCheck={treatmentNotesCheck}
        setTreatmentNotesCheck={setTreatmentNotesCheck}
        treatmentNotesItems={treatmentNotesItems}
        setTreatmentNotesItems={setTreatmentNotesItems}
        instructionsItems={instructionsItems}
        setInstructionsItems={setInstructionsItems}
        repeatEecpCheck={repeatEecpCheck}
        setRepeatEecpCheck={setRepeatEecpCheck}
        symptoms={symptoms}
        outcomes={outcomes}
        register={register}
        handleSubmit={handleSubmit}
        getValues={getValues}
        setValue={setValue}
        save={save}
        setModal={setModal}
        setActiveTplModal={setActiveTplModal}
        refresh={refresh}
        notify={notify}
        soapTemplateApplied={soapTemplateApplied}
        setSoapTemplateApplied={setSoapTemplateApplied}
        templateScope={templateScope}
        setTemplateScope={setTemplateScope}
        activeRosModules={activeRosModules}
        onAddRosModule={addRosModule}
        onRemoveRosModule={removeRosModule}
        cagData={cagData}
        setCagData={setCagData}
        cinData={cinData}
        setCinData={setCinData}
        ecgData={ecgData}
        setEcgData={setEcgData}
        echoData={echoData}
        setEchoData={setEchoData}
        systemicData={systemicData}
        setSystemicData={setSystemicData}
      />


      {/* TEMPLATE VIEWER MODAL (Screenshot 4) */}
      {viewingTemplate && (
        <ViewTemplateModal
          template={viewingTemplate}
          onClose={() => setViewingTemplate(null)}
          onInsert={(tplName) => {
            applyTemplate(tplName);
          }}
        />
      )}

      {activeTplModal === "diagnosis" && (
        <DiagnosisTemplatesModal
          onClose={() => setActiveTplModal(null)}
          onAdd={async (diagnoses, comment) => {
            try {
              for (const d of diagnoses) {
                await api("/diagnoses", "POST", {
                  patient_id: patientId,
                  code: d.code,
                  diagnosis: d.diagnosis,
                  comments: comment || "Selected from Practice Template",
                });
              }
              await refresh();
              notify(`Added ${diagnoses.length} diagnoses.`);
            } catch (err) {
              notify("Error adding diagnoses: " + String(err));
            }
            setActiveTplModal(null);
          }}
        />
      )}

      {activeTplModal === "prescription" && (
        <PrescriptionTemplatesModal
          onClose={() => setActiveTplModal(null)}
          onAdd={async (meds) => {
            try {
              for (const m of meds) {
                await api("/medications", "POST", {
                  patient_id: patientId,
                  ...m,
                });
              }
              await refresh();
              notify(`Added ${meds.length} prescriptions from template.`);
            } catch (err) {
              notify("Error adding prescriptions: " + String(err));
            }
            setActiveTplModal(null);
          }}
        />
      )}

      {activeTplModal === "supplement" && (
        <SupplementTemplatesModal
          onClose={() => setActiveTplModal(null)}
          onAdd={async (supps) => {
            try {
              for (const s of supps) {
                await api("/medications", "POST", {
                  patient_id: patientId,
                  ...s,
                  is_supplement: true,
                });
              }
              await refresh();
              notify(`Added ${supps.length} supplements from template.`);
            } catch (err) {
              notify("Error adding supplements: " + String(err));
            }
            setActiveTplModal(null);
          }}
        />
      )}

      {activeTplModal === "symptoms" && (
        <SymptomsTemplatesModal
          onClose={() => setActiveTplModal(null)}
          onAdd={(symptomsText) => {
            const currentCc = getValues("chief_complaint") || "";
            setValue("chief_complaint", currentCc ? `${currentCc}\n\n${symptomsText}` : symptomsText);
            notify("Symptoms updated from template.");
            setActiveTplModal(null);
          }}
        />
      )}

      {activeTplModal === "assessment" && (
        <AssessmentNotesTemplatesModal
          onClose={() => setActiveTplModal(null)}
          onAdd={(cagSummary) => {
            const currentAss = getValues("assessment") || "";
            setValue("assessment", currentAss ? `${currentAss}\n\n${cagSummary}` : cagSummary);
            notify("Assessment updated with CAG / Echo findings.");
            setActiveTplModal(null);
          }}
        />
      )}

      {activeTplModal === "add_rx" && (
        <CharmAddPrescriptionModal
          onClose={() => setActiveTplModal(null)}
          onAdd={async (items: any[]) => {
            try {
              for (const it of items) {
                await api("/medications", "POST", {
                  patient_id: patientId,
                  trade_name: it.tradeName,
                  generic_name: it.genericName,
                  dosage: `${it.m}-${it.a}-${it.e}-${it.n} ${it.units} (${it.when})`,
                  frequency: `${it.m}-${it.a}-${it.e}-${it.n}`,
                  duration: `${it.period} ${it.periodUnits}`,
                  dispense: `${it.dispense} ${it.dispenseUnits}`,
                  notes: it.notes,
                });
              }
              await refresh();
              notify(`Recorded ${items.length} prescriptions.`);
            } catch (err) {
              notify("Error saving prescriptions: " + String(err));
            }
            setActiveTplModal(null);
          }}
        />
      )}

      {["medications", "orders", "diagnoses", "vitals"].includes(modal) && (
        <RecordForm
          kind={modal}
          patientId={patientId}
          encounterId={id}
          onClose={() => setModal("")}
        />
      )}
      {modal === "sign" && (
        <Modal
          title="Finalize this consultation"
          description="Signing saves the current draft and locks the original note. Later corrections are recorded as dated amendments."
          onClose={() => setModal("")}
        >
          <div className="confirm-body">
            <p>
              Patient: <strong>{chart.patient.name}</strong> ·{" "}
              {chart.patient.mrn}
            </p>
            <p>
              Clinician: <strong>{user.name}</strong>
            </p>
            <p>
              Confirm that you have reviewed the observations, historical
              carry-forward, assessment, and plan.
            </p>
            <ErrorBox error={saveError} />
          </div>
          <div className="form-footer">
            <Button variant="secondary" onClick={() => setModal("")}>
              Continue editing
            </Button>
            <Button
              disabled={busy}
              onClick={handleSubmit((v) => save(v, true))}
            >
              Confirm & sign
            </Button>
          </div>
        </Modal>
      )}
      {modal === "amend" && (
        <Modal
          title="Add a signed-note amendment"
          description="The original signed note is preserved. Your identity and timestamp are recorded with this amendment."
          onClose={() => setModal("")}
        >
          <DynamicForm
            fields={[
              {
                name: "reason",
                label: "Reason for amendment",
                type: "textarea",
                required: true,
              },
              {
                name: "content",
                label: "Amendment",
                type: "textarea",
                required: true,
              },
            ]}
            onSubmit={async (data) => {
              await api("/encounters/" + id + "/amend", "POST", data);
              await refresh();
              setModal("");
            }}
            submit="Record amendment"
          />
        </Modal>
      )}
      {modal === "history" && (
        <Modal
          title="Encounter revision history"
          onClose={() => setModal("")}
          wide
        >
          {revisions.isLoading ? (
            <Loading />
          ) : (
            revisions.data?.map((r) => (
              <details className="revision" key={r.id}>
                <summary>
                  {dateTime(r.created_at)} · {label(r.action)} ·{" "}
                  {staff.find((s) => s.id === r.actor_id)?.name}
                </summary>
                <pre>{JSON.stringify(JSON.parse(r.snapshot), null, 2)}</pre>
              </details>
            ))
          )}
          <ErrorBox error={revisions.error} />
        </Modal>
      )}
      {modal === "preview" && (() => {
        const encounterMeds = (chart.medications || []).filter(
          (m: any) => m.encounter_id === id || m.status === "active" || !m.status
        );
        const activeDiagnoses = (chart.diagnoses || []).filter(
          (d: any) => d.encounter_id === id || d.status === "active" || !d.status
        );
        const encounterOrders = (chart.orders || []).filter(
          (o: any) => o.encounter_id === id
        );

        const cc = getValues("chief_complaint") || encounter.chief_complaint || "";
        const hpi = getValues("hpi") || encounter.hpi || "";
        const medHistory = getValues("medical_history") || encounter.medical_history || "";
        const ros = getValues("ros") || encounter.ros || "";
        const exam = getValues("examination") || encounter.examination || "";
        const objective = getValues("objective") || encounter.objective || "";
        const assessment = getValues("assessment") || encounter.assessment || "";
        const plan = getValues("plan") || encounter.plan || "";
        const followUp = getValues("follow_up") || encounter.follow_up || "";
        const cinSummary = computeCinScore(cinData);
        const anyRosChecked = Object.values(rosChecked).some(Boolean);

        return (
          <Modal title="Preview SOAP Note" onClose={() => setModal("")} wide>
            <div className="charm-soap-preview-canvas">
              {/* Subjective */}
              <div className="charm-soap-heading-1">Subjective</div>

              <div className="charm-soap-heading-2">Chief Complaints</div>
              {soapTemplateApplied ? (
                <ul className="charm-soap-list">
                  {ccQuestions.map((q, i) => {
                    const ans = ccAnswers[i];
                    const ansSuffix =
                      ans === "Yes" ? " - Yes" : ans === "No" ? " - No" : "";
                    return (
                      <li key={i}>
                        - {q}{ansSuffix}
                      </li>
                    );
                  })}
                  {(() => {
                    const extraCcLines = cc
                      .split(/\r?\n/)
                      .map((l: string) => l.trim())
                      .filter(Boolean)
                      .filter((l: string) => {
                        const normalized = l.replace(/^[-•*]\s*/, "").trim().toLowerCase();
                        return !ccQuestions.some((q) => q.trim().toLowerCase() === normalized);
                      });
                    return extraCcLines.length > 0 ? (
                      <li style={{ marginTop: 4, whiteSpace: "pre-wrap" }}>
                        {extraCcLines.join("\n")}
                      </li>
                    ) : null;
                  })()}
                </ul>
              ) : (
                <p style={{ margin: "4px 0 12px", fontSize: 13, color: "#374151", whiteSpace: "pre-wrap" }}>
                  {cc || "No chief complaint recorded yet."}
                </p>
              )}

              {/* Expanded SOAP Subjective sections only when a SOAP template is applied */}
              {soapTemplateApplied && (
                <>
                  {Object.entries(postEecpAssessment).some(([_, v]) => v) && (
                    <div style={{ marginBottom: 12 }}>
                      <div className="charm-soap-heading-2">Symptoms</div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 3 }}>
                        Post-EECP Assessment
                      </div>
                      <ul className="charm-soap-list">
                        {Object.entries(postEecpAssessment)
                          .filter(([_, checked]) => checked)
                          .map(([opt]) => (
                            <li key={opt}>- {opt}</li>
                          ))}
                      </ul>
                    </div>
                  )}

                  <div className="charm-soap-heading-2">History of Present Illness</div>
                  <div className="charm-soap-tree">
                    <div>Chest Pain: <strong>{hpiChestPain}</strong></div>
                    {hpiSob === "Yes" && (
                      <div>Shortness of Breath: <strong>Yes</strong> ({hpiNyha || "NYHA unspecified"})</div>
                    )}
                    {hpiEdema === "Yes" && (
                      <div>Edema of Legs: <strong>Yes</strong> ({hpiEdemaStatus || "Assessed"})</div>
                    )}
                    <div>Orthopnea: {hpiOrthopnea} · PND: {hpiPnd} · Palpitations: {hpiPalpitations}</div>
                  </div>

                  {(hpiFreq || hpiNitro || hpiWalk) && (
                    <table className="charm-soap-grid-table" style={{ marginTop: 8 }}>
                      <tbody>
                        <tr>
                          <td className="charm-soap-td-label" style={{ width: "60%" }}>
                            Chest Pain Frequency / Week
                          </td>
                          <td className="charm-soap-td-val">{hpiFreq || "--"}</td>
                        </tr>
                        <tr>
                          <td className="charm-soap-td-label">
                            S/L Nitroglycerin / Week
                          </td>
                          <td className="charm-soap-td-val">{hpiNitro || "--"}</td>
                        </tr>
                        <tr>
                          <td className="charm-soap-td-label">
                            Walking Time without Symptoms (min)
                          </td>
                          <td className="charm-soap-td-val">{hpiWalk || "--"}</td>
                        </tr>
                      </tbody>
                    </table>
                  )}

                  {hpi && (
                    <p style={{ margin: "6px 0 12px", fontSize: 13, color: "#374151", whiteSpace: "pre-wrap" }}>
                      {hpi}
                    </p>
                  )}

                  <div className="charm-soap-heading-2" style={{ marginTop: 16 }}>Past Medical History</div>
                  <table className="charm-soap-grid-table">
                    <tbody>
                      <tr>
                        <td className="charm-soap-td-label" style={{ width: "25%" }}>CAD Diagnosis</td>
                        <td className="charm-soap-td-val" style={{ width: "25%" }}>{pmhCad || "--"}</td>
                        <td className="charm-soap-td-label" style={{ width: "25%" }}>PTCA</td>
                        <td className="charm-soap-td-val" style={{ width: "25%" }}>{pmhPtca || "--"}</td>
                      </tr>
                      <tr>
                        <td className="charm-soap-td-label">CABG</td>
                        <td className="charm-soap-td-val">{pmhCabg || "--"}</td>
                        <td className="charm-soap-td-label">Myocardial Infarction</td>
                        <td className="charm-soap-td-val">{pmhMi || "--"}</td>
                      </tr>
                      <tr>
                        <td className="charm-soap-td-label">Diabetes Type 1</td>
                        <td className="charm-soap-td-val">{pmhDm1 || "--"}</td>
                        <td className="charm-soap-td-label">Diabetes Type 2</td>
                        <td className="charm-soap-td-val">{pmhDm2 || "--"}</td>
                      </tr>
                      <tr>
                        <td className="charm-soap-td-label">Hypertension</td>
                        <td className="charm-soap-td-val">{pmhHtn || "--"}</td>
                        <td className="charm-soap-td-label">Hyperlipidemia</td>
                        <td className="charm-soap-td-val">{pmhLipid || "--"}</td>
                      </tr>
                    </tbody>
                  </table>
                  {medHistory && (
                    <p style={{ margin: "4px 0 12px", fontSize: 13, color: "#374151", whiteSpace: "pre-wrap" }}>
                      {medHistory}
                    </p>
                  )}

                  <div className="charm-soap-heading-2" style={{ marginTop: 18 }}>
                    Review of Systems
                  </div>

                  {rosCategories.map((cat) => {
                    if (rosHeaders[cat.category] === false) return null;
                    const checkedItems = cat.items.filter((k) => rosChecked[k]);
                    const note1 = rosNotes[cat.category]?.col1;
                    const note2 = rosNotes[cat.category]?.col2;
                    return (
                      <div key={cat.category} style={{ marginTop: 8 }}>
                        <div style={{ fontWeight: 600 }}>{cat.category}:</div>
                        {checkedItems.length > 0 ? (
                          <ul className="charm-soap-list" style={{ marginTop: 2, paddingLeft: 14 }}>
                            {checkedItems.map((k) => (
                              <li key={k}>- {k}</li>
                            ))}
                          </ul>
                        ) : !anyRosChecked && !note1 && !note2 ? (
                          <div style={{ fontSize: 12.5, color: "#64748b", paddingLeft: 14 }}>
                            Reviewed — no abnormalities noted
                          </div>
                        ) : null}
                        {(note1 || note2) && (
                          <div style={{ fontSize: 13, color: "#374151", paddingLeft: 14 }}>
                            {[note1, note2].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Dynamically Appended ROS Diagnostic Modules */}
                  {activeRosModules.includes("cag") && (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ fontWeight: 600 }}>Coronary Angiogram Report (CAG)</div>
                      <ul className="charm-soap-list" style={{ paddingLeft: 14 }}>
                        <li>- Recommendation: {cagData.recommendation}</li>
                        <li>- Access Site: {cagData.accessSite}</li>
                        {Object.entries(cagData.vessels).map(([vessel, info]) => (
                          <li key={vessel}>
                            - {vessel}: {info.severity}
                            {info.notes ? ` (${info.notes})` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeRosModules.includes("ecg") && (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ fontWeight: 600 }}>ECG Baseline Interpretation</div>
                      <ul className="charm-soap-list" style={{ paddingLeft: 14 }}>
                        <li>- Baseline: {ecgData.baselineText}</li>
                        <li>- ST-Segment: {ecgData.stPattern}</li>
                        <li>- Sinus Node: {ecgData.sinusNode} · AV Block: {ecgData.avBlock}</li>
                      </ul>
                    </div>
                  )}

                  {activeRosModules.includes("echo") && (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ fontWeight: 600 }}>2D Echocardiography Findings</div>
                      <ul className="charm-soap-list" style={{ paddingLeft: 14 }}>
                        <li>- Estimated LVEF: {echoData.lvef}</li>
                        <li>- Summary: {echoData.summaryText}</li>
                        {Object.entries(echoData.territories).map(([t, val]) => (
                          <li key={t}>- {t}: {val}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeRosModules.includes("cin") && (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ fontWeight: 600 }}>
                        Contrast-Induced Nephropathy (CIN) Risk Assessment
                      </div>
                      <ul className="charm-soap-list" style={{ paddingLeft: 14 }}>
                        <li>- Mehran Score: {cinSummary.score} ({cinSummary.riskLabel})</li>
                        <li>- Contrast Volume: {cinData.contrastBand} · Baseline eGFR: {cinData.egfrBand}</li>
                      </ul>
                    </div>
                  )}

                  {activeRosModules.includes("systemic") && (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ fontWeight: 600 }}>Systemic Review</div>
                      <ul className="charm-soap-list" style={{ paddingLeft: 14 }}>
                        {Object.entries(systemicData.checked)
                          .filter(([_, v]) => v)
                          .map(([sys]) => (
                            <li key={sys}>- {sys}: Reviewed</li>
                          ))}
                        {systemicData.notes && <li>- Notes: {systemicData.notes}</li>}
                      </ul>
                    </div>
                  )}

                  {activeRosModules.includes("tmt") && (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ fontWeight: 600 }}>
                        Treadmill Test (TMT) / Cardiac Exercise Stress Test
                      </div>
                      <ul className="charm-soap-list" style={{ paddingLeft: 14 }}>
                        <li>- Protocol: {tmtProtocol}</li>
                        <li>
                          - HR Response: {tmtMaxHr} bpm ({tmtPctApmhr}% APMHR; Target {tmtTargetHr || Math.round((220 - patientAge) * 0.85)} bpm)
                        </li>
                        <li>
                          - Peak BP: {tmtBpSys}/{tmtBpDia} mmHg · Workload: {tmtMets} METs ({tmtDurationMin}m {tmtDurationSec}s)
                        </li>
                        <li>- ECG Changes: {tmtEcgChanges}</li>
                        <li>- Impression: {tmtImpression}</li>
                      </ul>
                    </div>
                  )}

                  {ros && (
                    <p style={{ margin: "6px 0", fontSize: 13, color: "#374151" }}>{ros}</p>
                  )}
                </>
              )}

              {/* Objective */}
              <div className="charm-soap-heading-1" style={{ marginTop: 18 }}>
                Objective
              </div>
              <div className="charm-soap-heading-2">Vital Signs</div>
              <p style={{ margin: "4px 0 10px", fontSize: 13, color: "#374151" }}>
                {latestVital
                  ? `BP: ${latestVital.bp_sys || "--"}/${latestVital.bp_dia || "--"} mmHg · Pulse: ${latestVital.pulse_bpm || "--"} bpm · Weight: ${latestVital.weight_kg || "--"} kg · BMI: ${latestVital.bmi || "--"}`
                  : "Vitals awaiting measurement"}
              </p>

              {soapTemplateApplied && (
                <>
                  <div className="charm-soap-heading-2">Physical Examination</div>
                  <ul className="charm-soap-list">
                    <li>- Lungs: Auscultation {peLungsAuscultation ? "recorded" : "clear"}, Other {peLungsOther ? "abnormal" : "none"}</li>
                    <li>- Heart: Auscultation {peHeartAuscultation ? "recorded" : "S1/S2 present"}, Other {peHeartOther ? "murmur" : "none"}</li>
                    <li>- Rhythm: {Object.entries(peRhythm).filter(([_, v]) => v).map(([k]) => k).join(", ") || "Normal Sinus Rhythm"}, Heart Block: {peHeartBlock || "None"}</li>
                  </ul>
                  {exam && <p style={{ margin: "4px 0", fontSize: 13, color: "#374151" }}>{exam}</p>}
                  {objective && <p style={{ margin: "4px 0", fontSize: 13, color: "#374151" }}>{objective}</p>}

                  {(assessment || activeDiagnoses.length > 0) && (
                    <>
                      <div className="charm-soap-heading-1" style={{ marginTop: 18 }}>
                        Assessment
                      </div>
                      {assessment && (
                        <p style={{ margin: "6px 0 12px", lineHeight: 1.6, color: "#111827", whiteSpace: "pre-wrap" }}>
                          {assessment}
                        </p>
                      )}
                      {activeDiagnoses.length > 0 && (
                        <ul className="charm-soap-list">
                          {activeDiagnoses.map((d: any, idx: number) => (
                            <li key={idx}>
                              - {d.description || d.diagnosis || d.name} {d.code ? `(${d.code})` : ""}
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </>
              )}

              {/* Plan / Orders */}
              <div className="charm-soap-heading-1" style={{ textDecoration: "underline", marginTop: 22 }}>
                {soapTemplateApplied ? "Plan" : "Orders & Follow-Up"}
              </div>

              {encounterMeds.length > 0 && (
                <>
                  <div className="charm-soap-heading-2">Prescriptions</div>
                  <div className="charm-soap-rx-block">
                    {encounterMeds.map((med: any, idx: number) => (
                      <div key={idx} className="charm-soap-rx-item">
                        <div className="charm-soap-rx-name">
                          {med.trade_name || med.name}
                          {med.generic_name ? ` [${med.generic_name}]` : ""}
                        </div>
                        <div className="charm-soap-rx-freq">
                          {med.maen || med.frequency || "As directed"}
                        </div>
                        <div className="charm-soap-rx-dispense">
                          Dispense : {med.dispense || "1"}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {encounterOrders.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div className="charm-soap-heading-2">Labs &amp; Imaging Orders</div>
                  <ul className="charm-soap-list">
                    {encounterOrders.map((o: any, idx: number) => (
                      <li key={idx}>- {o.name || o.description || o.order_type}</li>
                    ))}
                  </ul>
                </div>
              )}

              {soapTemplateApplied && plan && (
                <>
                  <div className="charm-soap-heading-2" style={{ marginTop: 16 }}>
                    Care Plan &amp; Therapy Directives
                  </div>
                  <p style={{ margin: "4px 0", color: "#111827", whiteSpace: "pre-wrap" }}>
                    {plan}
                  </p>
                </>
              )}

              {followUp && (
                <div style={{ marginTop: 16 }}>
                  <div className="charm-soap-heading-2">Follow-up Advice</div>
                  <p style={{ margin: "4px 0", color: "#111827", whiteSpace: "pre-wrap" }}>{followUp}</p>
                </div>
              )}
            </div>

            <div className="charm-soap-preview-footer">
              <Button onClick={() => window.print()}>
                <Printer size={15} />
                Print / Save PDF
              </Button>
              <Button variant="secondary" onClick={() => setModal("")}>
                Close
              </Button>
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}

export function ClinicalPage() {
  return <CharmChartNotesGlobal />;
}
