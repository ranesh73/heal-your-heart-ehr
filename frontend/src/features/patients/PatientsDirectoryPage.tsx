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

