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
import { CharmChartNotesGlobal } from "../../charmChartNotesGlobal";
import { EncounterSoapWorkspace } from "../../EncounterSoapWorkspace";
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
} from "../../EncounterRosModules";
import { AnimatedArrowButton } from "../../AnimatedArrowButton";
import { AddPatientView } from "../../patientRegistration";
import { ImportPatientsModal } from "../../patientImport";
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
} from "../../api";
import { useApp, clinicalRoles, billingRoles } from "../../context";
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
} from "../../ui";
import { PatientForm, AppointmentForm, RecordForm, UploadForm } from "../../forms";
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
} from "../../clinicalWorkflows";
import { ClinicalFlowsheets } from "../../clinicalFlowsheets";
import {
  DischargeSummaryViewer,
  ClinicalSummaryViewer,
  PdfReportModal,
} from "../../DischargeSummaryViewer";
import { ClinicalTasksView, PatientWorkflowBanner } from "../../clinicalTasks";
import {
  PatientAlertsTab,
  PatientAlertBadgePopover,
  PatientChartAlertsPopup,
} from "../../patientAlerts";
import {
  PatientQuickNotesTab,
  QuickNoteFormModal,
  CalendarStickyNotePopover,
} from "../../patientQuickNotes";
import { PatientReferralsTab } from "../../referralsManagement";
import { PatientRecallsView } from "../../patientRecalls";
import {
  DiagnosisTemplatesModal,
  PrescriptionTemplatesModal,
  SupplementTemplatesModal,
  SymptomsTemplatesModal,
  AssessmentNotesTemplatesModal,
  AddPrescriptionModal as CharmAddPrescriptionModal,
} from "../../charmTemplates";
import { EECPPatient } from "../../eecp";
import { BillingTable, AppointmentTable } from "../../operations";
import { BillingGlobalWorkspace } from "../../BillingGlobalWorkspace";
import { LabsGlobalWorkspace } from "../../LabsGlobalWorkspace";
import { ImagesGlobalWorkspace } from "../../ImagesGlobalWorkspace";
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
} from "../../PatientChartSections";
import {
  QuickChartNotesCanvas,
  BriefChartNotesCanvas,
  ComprehensiveChartNotesCanvas,
  NurseInputView,
  QuestionnairesView,
  ProcedureCodesView,
} from "../../charmChartTypes";
import { ClinicalFormRenderer } from "../../templates/components/clinical/ClinicalFormRenderer";
import { ClinicalTemplate } from "../../templates/types";
import { allComponentsOf, computeVisibility, pruneHiddenAnswers } from "../../templates/components/clinical/conditionalLogic";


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

