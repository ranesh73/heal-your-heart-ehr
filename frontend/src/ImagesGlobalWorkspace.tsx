import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  Filter,
  MoreHorizontal,
  Paperclip,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api, branch, navigate, Row } from "./api";
import { useApp } from "./context";
import {
  formatImageDate,
  getImageModality,
  IMAGE_COMPACT_SELECT_STYLE,
  isImageAbnormal,
  parseImageStudies,
  SimpleImageOrderBuilder,
  SimpleImagePrintView,
  SimpleImageResultEntry,
  SimpleImageViewer,
} from "./ImagesSubScreens";

export interface ImagesGlobalWorkspaceProps {
  patientId?: string;
  encounterId?: string;
  isGlobal?: boolean;
}

const NUMERIC_STYLE: React.CSSProperties = {
  fontVariantNumeric: "tabular-nums lining-nums",
  fontFeatureSettings: '"zero" 0',
};

const MRN_STYLE: React.CSSProperties = {
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  fontVariantNumeric: "tabular-nums lining-nums",
  fontFeatureSettings: '"zero" 0',
};

function formatDemographics(p?: Row): string {
  if (!p) return "";
  const sex = p.gender || p.sex || "";
  const s = sex.toLowerCase().startsWith("m") ? "M" : sex.toLowerCase().startsWith("f") ? "F" : "";
  let age = "";
  if (p.dob) {
    const diff = Date.now() - new Date(p.dob).getTime();
    const yrs = Math.floor(diff / (365.25 * 24 * 3600 * 1000));
    if (yrs >= 0 && yrs < 130) age = `${yrs} y`;
  }
  if (s && age) return `${s}, ${age}`;
  return s || age || "";
}

interface ExtractedMetric {
  label: string;
  value: string;
  abnormal?: boolean;
}

function extractCardiacMetrics(order: Row): ExtractedMetric[] {
  const text = `${order.result || ""} ${order.notes_intra_office || ""}`;
  const metrics: ExtractedMetric[] = [];

  // LVEF match (e.g. LVEF 55%, EF: 60%, EF 58%)
  const efMatch = text.match(/\b(?:LVEF|EF)[\s:=]*([0-9]{2}(?:-[0-9]{2})?)\s*%/i);
  if (efMatch) {
    const num = parseInt(efMatch[1]);
    metrics.push({
      label: "LVEF",
      value: `${efMatch[1]}%`,
      abnormal: !isNaN(num) && num < 50,
    });
  }

  // Heart rate match (e.g. HR 72 bpm, Heart rate 76 bpm)
  const hrMatch = text.match(/\b(?:HR|Heart rate)[\s:=]*([0-9]{2,3})\s*(?:bpm)?/i);
  if (hrMatch) {
    const hr = parseInt(hrMatch[1]);
    metrics.push({
      label: "HR",
      value: `${hrMatch[1]} bpm`,
      abnormal: hr < 50 || hr > 100,
    });
  }

  // PR Interval match
  const prMatch = text.match(/\bPR[\s:=]*([0-9]{2,3})\s*ms/i);
  if (prMatch) {
    const pr = parseInt(prMatch[1]);
    metrics.push({ label: "PR", value: `${prMatch[1]} ms`, abnormal: pr > 200 });
  }

  // QTc match
  const qtcMatch = text.match(/\bQTc[\s:=]*([0-9]{2,3})\s*ms/i);
  if (qtcMatch) {
    const qtc = parseInt(qtcMatch[1]);
    metrics.push({ label: "QTc", value: `${qtcMatch[1]} ms`, abnormal: qtc > 450 });
  }

  // METs match
  const metsMatch = text.match(/\b([0-9]+(?:\.[0-9]+)?)\s*METs/i);
  if (metsMatch) {
    metrics.push({ label: "METs", value: `${metsMatch[1]} METs` });
  }

  // Carotid Stenosis match
  const stenMatch = text.match(/\b(>[0-9]{2}%|[0-9]{2}%|[0-9]{2}-[0-9]{2}%)\s*(?:ICA\s*)?stenosis/i);
  if (stenMatch) {
    metrics.push({ label: "Stenosis", value: stenMatch[1], abnormal: true });
  }

  return metrics;
}

function getModalityBadgeStyle(modality: string): { bg: string; text: string; border: string; label: string } {
  const m = modality.toUpperCase();
  if (m.includes("ECG") || m === "EKG") {
    return { bg: "bg-blue-50", text: "text-blue-800", border: "border-blue-200", label: "12-Lead ECG" };
  }
  if (m.includes("ECHO")) {
    return { bg: "bg-cyan-50", text: "text-cyan-800", border: "border-cyan-200", label: "2D Echo" };
  }
  if (m.includes("DOPPLER")) {
    return { bg: "bg-teal-50", text: "text-teal-800", border: "border-teal-200", label: "Carotid Doppler" };
  }
  if (m.includes("TMT") || m.includes("TREADMILL") || m.includes("STRESS")) {
    return { bg: "bg-amber-50", text: "text-amber-800", border: "border-amber-200", label: "TMT Stress" };
  }
  if (m.includes("CT")) {
    return { bg: "bg-slate-100", text: "text-slate-800", border: "border-slate-300", label: "Cardiac CT" };
  }
  if (m.includes("X-RAY") || m.includes("XRAY")) {
    return { bg: "bg-indigo-50", text: "text-indigo-800", border: "border-indigo-200", label: "Chest X-Ray" };
  }
  return { bg: "bg-slate-50", text: "text-slate-700", border: "border-slate-200", label: modality || "Imaging" };
}

export function ImagesGlobalWorkspace({
  patientId,
  encounterId,
  isGlobal,
}: ImagesGlobalWorkspaceProps = {}) {
  const { staff, patients, notify } = useApp();
  const queryClient = useQueryClient();

  const isGlobalMode = !patientId || !!isGlobal;

  const [activeTab, setActiveTab] = useState<"results" | "orders">(
    isGlobalMode ? "results" : "orders"
  );
  const [viewMode, setViewMode] = useState<
    "list" | "add_order" | "edit_order" | "add_result" | "edit_result" | "viewer" | "print_view"
  >("list");

  const [selectedOrder, setSelectedOrder] = useState<Row | null>(null);
  const [drawerOrder, setDrawerOrder] = useState<Row | null>(null);

  // Filters
  const [modalityFilter, setModalityFilter] = useState<string>("all");
  const [resultFilter, setResultFilter] = useState<"unsigned" | "abnormal" | "reviewed" | "all">("unsigned");
  const [orderFilter, setOrderFilter] = useState<"pending_partial" | "pending" | "completed" | "all">("pending_partial");
  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Menus & busy states
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);

  useEffect(() => {
    setViewMode("list");
    setDrawerOrder(null);
    setSelectedOrder(null);
    setOpenMenuId(null);
    setActiveTab(!patientId || !!isGlobal ? "results" : "orders");
  }, [patientId, isGlobal]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement)?.closest(".images-menu-wrap")) {
        setOpenMenuId(null);
      }
    };
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  const ordersQuery = useQuery({
    queryKey: ["orders", branch],
    queryFn: () => api<Row[]>("/records/orders"),
  });

  const testCatalogsQuery = useQuery({
    queryKey: ["catalogs", "image_test", branch],
    queryFn: () => api<Row[]>("/catalogs?kind=image_test"),
  });

  const templateCatalogsQuery = useQuery({
    queryKey: ["catalogs", "image_template", branch],
    queryFn: () => api<Row[]>("/catalogs?kind=image_template"),
  });

  const doctors = useMemo(() => (staff || []).filter((s) => s.role === "doctor"), [staff]);

  const patientMap = useMemo(() => {
    const map = new Map<string, Row>();
    (patients || []).forEach((p) => map.set(p.id, p));
    return map;
  }, [patients]);

  const currentPatient = useMemo(() => {
    if (!patientId) return null;
    return (patients || []).find((p) => p.id === patientId) || null;
  }, [patientId, patients]);

  const imageOrders = useMemo(() => {
    const rows = ordersQuery.data || [];
    return rows.filter((o) => {
      const k = (o.kind || "").toLowerCase();
      if (k !== "image" && k !== "imaging") return false;
      if (!isGlobalMode && patientId) {
        return o.patient_id === patientId;
      }
      return true;
    });
  }, [ordersQuery.data, isGlobalMode, patientId]);

  const pendingOrders = useMemo(() => {
    return imageOrders.filter((o) =>
      ["pending", "partial", "ordered"].includes((o.status || "pending").toLowerCase())
    );
  }, [imageOrders]);

  const resultedOrders = useMemo(() => {
    return imageOrders.filter((o) => {
      const st = (o.status || "").toLowerCase();
      return (
        !!o.result ||
        (Array.isArray(o.documents) && o.documents.length > 0) ||
        ["completed", "resulted", "reviewed", "signed"].includes(st)
      );
    });
  }, [imageOrders]);

  const resultCounts = useMemo(() => {
    let unsigned = 0;
    let abnormal = 0;
    let reviewed = 0;
    resultedOrders.forEach((o) => {
      const st = (o.status || "").toLowerCase();
      const isSigned = st === "reviewed" || st === "signed";
      if (!isSigned) unsigned += 1;
      if (isSigned) reviewed += 1;
      if (isImageAbnormal(o)) abnormal += 1;
    });
    return { unsigned, abnormal, reviewed, all: resultedOrders.length };
  }, [resultedOrders]);

  function resolvePatient(order: Row) {
    const pat = patientMap.get(order.patient_id);
    return {
      id: order.patient_id,
      name:
        order.patient_name ||
        (pat ? `${pat.first_name} ${pat.last_name}`.trim() : "Unknown Patient"),
      mrn: order.patient_mrn || pat?.mrn || "--",
      obj: pat,
    };
  }

  function resolveClinician(id?: string, fallbackName?: string) {
    if (fallbackName) return fallbackName;
    const found = (staff || []).find((s) => s.id === id);
    return found ? found.name : "Dr. Prem Sekar";
  }

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resultedOrders.filter((o) => {
      if (providerFilter !== "all" && o.reviewed_by !== providerFilter && o.author_id !== providerFilter) {
        return false;
      }
      const st = (o.status || "").toLowerCase();
      const isSigned = st === "reviewed" || st === "signed";
      if (resultFilter === "unsigned" && isSigned) return false;
      if (resultFilter === "reviewed" && !isSigned) return false;
      if (resultFilter === "abnormal" && !isImageAbnormal(o)) return false;

      if (modalityFilter !== "all") {
        const mod = getImageModality(o).toUpperCase();
        if (modalityFilter === "ECG" && !mod.includes("ECG")) return false;
        if (modalityFilter === "ECHO" && !mod.includes("ECHO")) return false;
        if (modalityFilter === "DOPPLER" && !mod.includes("DOPPLER")) return false;
        if (modalityFilter === "TMT" && !mod.includes("TMT") && !mod.includes("TREADMILL")) return false;
        if (modalityFilter === "XRAY" && !mod.includes("X-RAY") && !mod.includes("XRAY")) return false;
        if (modalityFilter === "CT" && !mod.includes("CT")) return false;
      }

      if (q) {
        const pat = resolvePatient(o);
        const hay = `${pat.name} ${pat.mrn} ${o.name || ""} ${o.result || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resultedOrders, providerFilter, resultFilter, modalityFilter, searchQuery, patientMap]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return imageOrders.filter((o) => {
      if (providerFilter !== "all" && o.author_id !== providerFilter) return false;
      const st = (o.status || "pending").toLowerCase();
      if (orderFilter === "pending_partial" && !["pending", "partial", "ordered"].includes(st)) {
        return false;
      }
      if (orderFilter === "pending" && !["pending", "ordered"].includes(st)) return false;
      if (orderFilter === "completed" && !["completed", "resulted", "reviewed", "signed"].includes(st)) {
        return false;
      }

      if (modalityFilter !== "all") {
        const mod = getImageModality(o).toUpperCase();
        if (modalityFilter === "ECG" && !mod.includes("ECG")) return false;
        if (modalityFilter === "ECHO" && !mod.includes("ECHO")) return false;
        if (modalityFilter === "DOPPLER" && !mod.includes("DOPPLER")) return false;
        if (modalityFilter === "TMT" && !mod.includes("TMT") && !mod.includes("TREADMILL")) return false;
        if (modalityFilter === "XRAY" && !mod.includes("X-RAY") && !mod.includes("XRAY")) return false;
        if (modalityFilter === "CT" && !mod.includes("CT")) return false;
      }

      if (q) {
        const pat = resolvePatient(o);
        const hay = `${pat.name} ${pat.mrn} ${o.name || ""} ${o.lab_ref || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [imageOrders, providerFilter, orderFilter, modalityFilter, searchQuery, patientMap]);

  async function handleQuickReview(order: Row) {
    setBusyReviewId(order.id);
    try {
      await api(`/orders/${order.id}/review`, "POST", {
        version: order.version,
        notes_lab_patient: order.notes_lab_patient || "",
        notes_intra_office: order.notes_intra_office || "",
      });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      notify("Diagnostic imaging report reviewed and signed.");
      if (drawerOrder?.id === order.id) {
        setDrawerOrder(null);
      }
    } catch (err: any) {
      notify(err?.message || "Failed to review image result.");
    } finally {
      setBusyReviewId(null);
    }
  }

  async function handleUpdateOrderStatus(order: Row, status: "Completed" | "Expired") {
    setOpenMenuId(null);
    try {
      await api(`/records/orders/${order.id}/status`, "POST", {
        version: order.version,
        status,
      });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      notify(`Order marked as ${status}.`);
    } catch (err: any) {
      notify(err?.message || "Failed to update order status.");
    }
  }

  async function handleDeleteOrder(order: Row) {
    setOpenMenuId(null);
    if (!window.confirm(`Delete diagnostic record "${order.name}"?`)) return;
    try {
      await api(`/records/orders/${order.id}`, "DELETE");
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      notify("Imaging record deleted.");
    } catch (err: any) {
      notify(err?.message || "Failed to delete record.");
    }
  }

  function invalidateOrders() {
    queryClient.invalidateQueries({ queryKey: ["orders"] });
  }

  if (viewMode !== "list") {
    return (
      <div className="max-w-[1440px] mx-auto bg-white border border-slate-200 rounded-[6px] p-5">
        {viewMode === "add_order" && (
          <SimpleImageOrderBuilder
            patientId={patientId}
            encounterId={encounterId}
            testCatalogs={testCatalogsQuery.data || []}
            templateCatalogs={templateCatalogsQuery.data || []}
            allOrders={imageOrders}
            initialOrder={null}
            onCancel={() => {
              setViewMode("list");
              setSelectedOrder(null);
            }}
            onSaved={() => {
              invalidateOrders();
              setViewMode("list");
              setSelectedOrder(null);
              setActiveTab("orders");
              notify("Diagnostic imaging order created.");
            }}
          />
        )}

        {viewMode === "edit_order" && selectedOrder && (
          <SimpleImageOrderBuilder
            patientId={selectedOrder.patient_id}
            encounterId={selectedOrder.encounter_id}
            testCatalogs={testCatalogsQuery.data || []}
            templateCatalogs={templateCatalogsQuery.data || []}
            allOrders={imageOrders}
            initialOrder={selectedOrder}
            onCancel={() => {
              setViewMode("list");
              setSelectedOrder(null);
            }}
            onSaved={() => {
              invalidateOrders();
              setViewMode("list");
              setSelectedOrder(null);
              notify("Diagnostic imaging order updated.");
            }}
          />
        )}

        {(viewMode === "add_result" || viewMode === "edit_result") && (
          <SimpleImageResultEntry
            order={viewMode === "edit_result" ? selectedOrder : null}
            patientId={patientId || selectedOrder?.patient_id}
            encounterId={encounterId}
            pendingOrders={pendingOrders}
            onCancel={() => {
              setViewMode("list");
              setSelectedOrder(null);
            }}
            onSaved={() => {
              invalidateOrders();
              setViewMode("list");
              setSelectedOrder(null);
              setActiveTab("results");
              notify("Diagnostic imaging result saved.");
            }}
          />
        )}

        {viewMode === "viewer" && selectedOrder && (
          <SimpleImageViewer
            record={selectedOrder}
            onClose={() => {
              setViewMode("list");
              setSelectedOrder(null);
            }}
            onReviewed={() => {
              invalidateOrders();
              setViewMode("list");
              setSelectedOrder(null);
            }}
            onEditResult={() => setViewMode("edit_result")}
          />
        )}

        {viewMode === "print_view" && selectedOrder && (
          <SimpleImagePrintView
            order={selectedOrder}
            onClose={() => {
              setViewMode("list");
              setSelectedOrder(null);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto bg-white border border-slate-200 rounded-[6px] overflow-visible">
      {/* Patient Mode Context Header (when embedded in patient chart) */}
      {!isGlobalMode && currentPatient && (
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-[12px] font-semibold text-slate-700">Patient Longitudinal Imaging</span>
            <span className="text-slate-300">·</span>
            <span className="text-[12px] text-slate-600 font-medium">
              {currentPatient.first_name} {currentPatient.last_name} ({formatDemographics(currentPatient)})
            </span>
            <span className="text-slate-300">·</span>
            <span style={MRN_STYLE} className="text-[11.5px] text-slate-500">
              {currentPatient.mrn}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedOrder(null);
                setViewMode("add_order");
              }}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11.5px] font-medium cursor-pointer"
            >
              <Plus size={13} />
              <span>Order Cardiac Imaging</span>
            </button>
          </div>
        </div>
      )}

      {/* Primary Workspace Header */}
      <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="text-[21px] font-semibold text-slate-900 tracking-normal leading-tight">
            {isGlobalMode ? "Diagnostic imaging & waveforms" : "Diagnostic imaging"}
          </h1>

          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-[4px] border border-slate-200/80">
            <button
              type="button"
              onClick={() => setActiveTab("results")}
              className={`px-3 py-1 rounded-[3px] text-[12px] font-medium transition-colors cursor-pointer ${
                activeTab === "results"
                  ? "bg-white text-slate-900 border border-slate-200/60 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Image results
              {resultCounts.unsigned > 0 && (
                <span style={NUMERIC_STYLE} className="ml-1.5 text-[11px] text-amber-800 font-semibold">
                  ({resultCounts.unsigned} unsigned)
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className={`px-3 py-1 rounded-[3px] text-[12px] font-medium transition-colors cursor-pointer ${
                activeTab === "orders"
                  ? "bg-white text-slate-900 border border-slate-200/60 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Image orders
              {pendingOrders.length > 0 && (
                <span style={NUMERIC_STYLE} className="ml-1.5 text-[11px] text-slate-500">
                  ({pendingOrders.length} pending)
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedOrder(null);
              setViewMode("add_order");
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
          >
            <Plus size={13.5} />
            <span>Image order</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedOrder(null);
              setViewMode("add_result");
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-[4px] bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer"
          >
            <Plus size={13.5} />
            <span>Log result</span>
          </button>
        </div>
      </div>

      {/* Modality Selector Bar */}
      <div className="px-5 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11.5px] font-semibold text-slate-500 mr-1">Modality:</span>
          {(
            [
              { id: "all", label: "All modalities" },
              { id: "ECG", label: "12-Lead ECG" },
              { id: "ECHO", label: "2D Echo" },
              { id: "DOPPLER", label: "Carotid Doppler" },
              { id: "TMT", label: "TMT Stress" },
              { id: "XRAY", label: "Chest X-Ray" },
              { id: "CT", label: "Cardiac CT" },
            ] as const
          ).map((mod) => (
            <button
              key={mod.id}
              type="button"
              onClick={() => setModalityFilter(mod.id)}
              className={`px-2.5 py-0.5 rounded-[4px] text-[11.5px] font-medium transition-colors cursor-pointer ${
                modalityFilter === mod.id
                  ? "bg-[#0B6E75] text-white"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              {mod.label}
            </button>
          ))}
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {activeTab === "results" ? (
            (
              [
                { id: "unsigned", label: "Unsigned", count: resultCounts.unsigned, tone: "text-amber-800" },
                { id: "abnormal", label: "Abnormal", count: resultCounts.abnormal, tone: "text-rose-700 font-semibold" },
                { id: "reviewed", label: "Reviewed", count: resultCounts.reviewed, tone: "text-emerald-700" },
                { id: "all", label: "All", count: resultCounts.all, tone: "text-slate-600" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setResultFilter(pill.id)}
                className={`px-2.5 py-0.5 rounded-[4px] text-[11.5px] font-medium transition-colors cursor-pointer border ${
                  resultFilter === pill.id
                    ? "bg-[#0B6E75]/10 text-[#0B6E75] border-[#0B6E75]/30 font-semibold"
                    : "bg-white text-slate-600 hover:bg-slate-50 border-slate-200"
                }`}
              >
                <span>{pill.label}</span>{" "}
                <span style={NUMERIC_STYLE} className={`text-[11px] ${pill.tone}`}>
                  ({pill.count})
                </span>
              </button>
            ))
          ) : (
            (
              [
                { id: "pending_partial", label: "Pending / partial" },
                { id: "pending", label: "Pending" },
                { id: "completed", label: "Completed" },
                { id: "all", label: "All" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setOrderFilter(pill.id)}
                className={`px-2.5 py-0.5 rounded-[4px] text-[11.5px] font-medium transition-colors cursor-pointer border ${
                  orderFilter === pill.id
                    ? "bg-[#0B6E75]/10 text-[#0B6E75] border-[#0B6E75]/30 font-semibold"
                    : "bg-white text-slate-600 hover:bg-slate-50 border-slate-200"
                }`}
              >
                {pill.label}
              </button>
            ))
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="px-5 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-white">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={13.5} className="absolute left-2.5 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isGlobalMode
                  ? activeTab === "orders"
                    ? "Search patient, MRN, ref..."
                    : "Search patient, MRN, study, or impression..."
                  : activeTab === "orders"
                  ? "Search ordered study or ref..."
                  : "Search study findings or impression..."
              }
              className="h-8 pl-8 pr-3 rounded-[4px] border border-slate-200 bg-white text-[12px] text-slate-800 placeholder:text-slate-400 w-64 focus:outline-none focus:border-[#0B6E75]"
            />
          </div>

          <select
            style={IMAGE_COMPACT_SELECT_STYLE}
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="rounded-[4px] border border-slate-200 bg-white text-slate-700 text-[12px] focus:outline-none focus:border-[#0B6E75]"
          >
            <option value="all">All clinicians</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="text-[12px] text-slate-500">
          Showing{" "}
          <span style={NUMERIC_STYLE} className="font-semibold text-slate-800">
            {activeTab === "results" ? filteredResults.length : filteredOrders.length}
          </span>{" "}
          records
        </div>
      </div>

      {/* TAB 1: IMAGE RESULTS TABLE */}
      {activeTab === "results" && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-slate-200 text-[12px] font-medium text-slate-500 bg-slate-50/50">
                {isGlobalMode && <th className="py-2.5 px-4 font-medium normal-case tracking-normal whitespace-nowrap">Patient</th>}
                <th className={`py-2.5 ${isGlobalMode ? "px-3" : "px-4"} font-medium normal-case tracking-normal`}>Modality &amp; study</th>
                <th className="py-2.5 px-3 font-medium normal-case tracking-normal">Telemetry &amp; findings</th>
                <th className="py-2.5 px-3 font-medium normal-case tracking-normal whitespace-nowrap">Study date</th>
                <th className="py-2.5 px-3 font-medium normal-case tracking-normal whitespace-nowrap">Status</th>
                <th className="py-2.5 px-4 text-right font-medium normal-case tracking-normal whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredResults.length === 0 ? (
                <tr>
                  <td
                    colSpan={isGlobalMode ? 6 : 5}
                    className="py-12 text-center text-slate-400 text-[12.5px]"
                  >
                    No diagnostic imaging results match the selected filter.
                  </td>
                </tr>
              ) : (
                filteredResults.map((order) => {
                  const pat = resolvePatient(order);
                  const modality = getImageModality(order);
                  const badgeStyle = getModalityBadgeStyle(modality);
                  const abnormal = isImageAbnormal(order);
                  const isSigned = ["reviewed", "signed"].includes(
                    (order.status || "").toLowerCase()
                  );
                  const docsCount = Array.isArray(order.documents) ? order.documents.length : 0;
                  const metrics = extractCardiacMetrics(order);

                  return (
                    <tr
                      key={order.id}
                      onClick={() => setDrawerOrder(order)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      {isGlobalMode && (
                        <td
                          className="py-2.5 px-4 align-top whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => navigate(`/patients/${pat.id}`)}
                            className="font-semibold text-slate-900 hover:text-[#0B6E75] hover:underline text-left cursor-pointer"
                          >
                            {pat.name}
                          </button>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                            <span style={MRN_STYLE}>{pat.mrn}</span>
                            {pat.obj && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span>{formatDemographics(pat.obj)}</span>
                              </>
                            )}
                          </div>
                        </td>
                      )}

                      <td className={`py-2.5 ${isGlobalMode ? "px-3" : "px-4"} align-top max-w-[240px]`}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold border whitespace-nowrap ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
                          >
                            {badgeStyle.label}
                          </span>
                          {docsCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] text-[#0B6E75] bg-[#0B6E75]/10 px-1.5 py-0.5 rounded-[4px] whitespace-nowrap">
                              <Paperclip size={11} />
                              <span style={NUMERIC_STYLE}>{docsCount}</span>
                            </span>
                          )}
                        </div>
                        <div className="font-medium text-slate-900 mt-1 leading-snug">{order.name}</div>
                        {order.notes_intra_office && (
                          <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                            {order.notes_intra_office}
                          </div>
                        )}
                      </td>

                      {/* Extracted Cardiac Telemetry Metrics & Primary Findings */}
                      <td className="py-2.5 px-3 align-top max-w-[260px]">
                        {metrics.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            {metrics.map((m, idx) => (
                              <span
                                key={idx}
                                style={NUMERIC_STYLE}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] text-[11px] font-semibold border ${
                                  m.abnormal
                                    ? "bg-rose-50 text-rose-800 border-rose-200"
                                    : "bg-slate-100 text-slate-800 border-slate-200"
                                }`}
                              >
                                <span className="text-[10px] text-slate-500 uppercase">{m.label}:</span>
                                <span>{m.value}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="text-[12px] text-slate-700 leading-snug line-clamp-2">
                          {order.result || "Structured report filed — click to inspect."}
                        </div>
                      </td>

                      <td
                        style={NUMERIC_STYLE}
                        className="py-3 px-4 align-top text-slate-600 whitespace-nowrap"
                      >
                        {formatImageDate(order.ordered_date || order.created_at)}
                      </td>

                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold border ${
                              abnormal
                                ? "bg-rose-50 text-rose-800 border-rose-200"
                                : "bg-slate-50 text-slate-700 border-slate-200"
                            }`}
                          >
                            {abnormal ? "Abnormal" : "Normal"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-[4px] text-[11px] font-medium border ${
                              isSigned
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold"
                                : "bg-amber-50 text-amber-900 border-amber-200"
                            }`}
                          >
                            {isSigned ? "Reviewed" : "Unsigned draft"}
                          </span>
                        </div>
                      </td>

                      <td
                        className="py-3 px-5 align-top text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5 images-menu-wrap relative">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrder(order);
                              setViewMode("viewer");
                            }}
                            className="h-7 px-2.5 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11.5px] font-medium cursor-pointer"
                          >
                            Open viewer
                          </button>

                          {!isSigned && (
                            <button
                              type="button"
                              disabled={busyReviewId === order.id}
                              onClick={() => handleQuickReview(order)}
                              className="h-7 px-2.5 rounded-[4px] bg-[#0B6E75] hover:bg-[#09595F] text-white text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {busyReviewId === order.id ? "Signing..." : "Review"}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId(openMenuId === order.id ? null : order.id)
                            }
                            aria-label="More result actions"
                            className="p-1 rounded-[4px] hover:bg-slate-100 text-slate-500 cursor-pointer"
                          >
                            <MoreHorizontal size={15} />
                          </button>

                          {openMenuId === order.id && (
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                whiteSpace: "normal",
                                minWidth: 185,
                              }}
                              className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-[4px] shadow-lg z-50 py-1 text-left text-[12px]"
                            >
                              <button
                                type="button"
                                style={{ display: "block", width: "100%" }}
                                onClick={() => {
                                  setSelectedOrder(order);
                                  setViewMode("viewer");
                                  setOpenMenuId(null);
                                }}
                                className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Open PACS report viewer
                              </button>
                              <button
                                type="button"
                                style={{ display: "block", width: "100%" }}
                                onClick={() => {
                                  setSelectedOrder(order);
                                  setViewMode("edit_result");
                                  setOpenMenuId(null);
                                }}
                                className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                {isSigned ? "Add clinical addendum" : "Edit findings & upload"}
                              </button>
                              <button
                                type="button"
                                style={{ display: "block", width: "100%" }}
                                onClick={() => {
                                  setSelectedOrder(order);
                                  setViewMode("print_view");
                                  setOpenMenuId(null);
                                }}
                                className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Print diagnostic summary
                              </button>
                              {!isSigned && (
                                <>
                                  <div className="my-1 border-t border-slate-100" />
                                  <button
                                    type="button"
                                    style={{ display: "block", width: "100%" }}
                                    onClick={() => handleDeleteOrder(order)}
                                    className="px-3 py-1.5 text-left text-rose-600 hover:bg-slate-50 cursor-pointer"
                                  >
                                    Delete imaging record
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: IMAGE ORDERS TABLE */}
      {activeTab === "orders" && (
        <div className="overflow-visible">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-slate-200 text-[12px] font-medium text-slate-500 bg-slate-50/50">
                {isGlobalMode && <th className="py-2.5 px-4 font-medium normal-case tracking-normal">Patient</th>}
                <th className={`py-2.5 ${isGlobalMode ? "px-3" : "px-4"} font-medium normal-case tracking-normal`}>Ordered imaging study</th>
                <th className="py-2.5 px-3 font-medium normal-case tracking-normal whitespace-nowrap">Ordering clinician &amp; date</th>
                <th className="py-2.5 px-3 font-medium normal-case tracking-normal">Status</th>
                <th className="py-2.5 px-4 text-right font-medium normal-case tracking-normal">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={isGlobalMode ? 5 : 4}
                    className="py-12 text-center text-slate-400 text-[12.5px]"
                  >
                    No imaging orders match the selected filter.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const pat = resolvePatient(order);
                  const modality = getImageModality(order);
                  const badgeStyle = getModalityBadgeStyle(modality);
                  const studies = parseImageStudies(order);
                  const st = (order.status || "Pending").toLowerCase();
                  const statusPill =
                    st === "completed" || st === "resulted"
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold"
                      : st === "partial"
                      ? "bg-[#0B6E75]/10 text-[#0B6E75] border-[#0B6E75]/30 font-semibold"
                      : st === "reviewed"
                      ? "bg-blue-50 text-blue-800 border-blue-200"
                      : st === "expired"
                      ? "bg-slate-100 text-slate-500 border-slate-200"
                      : "bg-amber-50 text-amber-900 border-amber-200";

                  return (
                    <tr key={order.id} className="hover:bg-slate-50/80 transition-colors">
                      {isGlobalMode && (
                        <td className="py-2.5 px-4 align-top">
                          <button
                            type="button"
                            onClick={() => navigate(`/patients/${pat.id}`)}
                            className="font-medium text-slate-900 hover:text-[#0B6E75] hover:underline text-left cursor-pointer"
                          >
                            {pat.name}
                          </button>
                          <div className="flex items-center gap-1.5 text-[11.5px] text-slate-500 mt-0.5">
                            <span style={MRN_STYLE}>{pat.mrn}</span>
                            {pat.obj && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span>{formatDemographics(pat.obj)}</span>
                              </>
                            )}
                          </div>
                        </td>
                      )}

                      <td className={`py-3 ${isGlobalMode ? "px-4" : "px-5"} align-top`}>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-[3px] text-[11px] font-semibold border ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
                          >
                            {badgeStyle.label}
                          </span>
                          <span className="font-medium text-slate-900">{order.name}</span>
                        </div>
                        {studies.length > 1 && (
                          <div className="text-[11.5px] text-slate-500 mt-0.5">
                            {studies.slice(0, 2).map((s) => s.test_name.split("[")[0].trim()).join(", ")}
                            {studies.length > 2 ? ` +${studies.length - 2} more` : ""}
                          </div>
                        )}
                        {order.instructions && (
                          <div className="text-[11.5px] text-slate-400 mt-0.5">
                            Instructions: {order.instructions}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="text-slate-800 font-medium">
                          {resolveClinician(order.author_id, order.ordered_by)}
                        </div>
                        <div style={NUMERIC_STYLE} className="text-[11.5px] text-slate-500 mt-0.5">
                          {formatImageDate(order.ordered_date || order.created_at)} ·{" "}
                          <span style={MRN_STYLE} className="text-slate-600">
                            #{order.lab_ref || `00009${order.id.slice(0, 3)}`}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-[4px] text-[11px] border capitalize ${statusPill}`}>
                          {order.status || "Pending"}
                        </span>
                      </td>

                      <td className="py-3 px-5 align-top text-right whitespace-nowrap">
                        {(() => {
                          const isDoneOrder = ["completed", "resulted", "reviewed", "signed"].includes(st);
                          const isSignedOrder = ["reviewed", "signed"].includes(st);
                          return (
                            <div className="inline-flex items-center gap-1.5 images-menu-wrap relative">
                              {isDoneOrder ? (
                                <button
                                  type="button"
                                  onClick={() => setDrawerOrder(order)}
                                  className="h-7 px-2.5 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11.5px] font-medium cursor-pointer"
                                >
                                  View report
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedOrder(order);
                                    setViewMode("edit_result");
                                  }}
                                  className="h-7 px-2.5 rounded-[4px] bg-[#0B6E75] hover:bg-[#09595F] text-white text-[11.5px] font-semibold cursor-pointer"
                                >
                                  {st === "partial" ? "Continue entry" : "Enter result"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMenuId(openMenuId === order.id ? null : order.id)
                                }
                                aria-label="More order actions"
                                className="p-1 rounded-[4px] hover:bg-slate-100 text-slate-500 cursor-pointer"
                              >
                                <MoreHorizontal size={15} />
                              </button>

                              {openMenuId === order.id && (
                                <div
                                  style={{
                                    display: "flex",
                                    flexDirection: "column",
                                    whiteSpace: "normal",
                                    minWidth: 185,
                                  }}
                                  className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-[4px] shadow-lg z-50 py-1 text-left text-[12px]"
                                >
                                  {isDoneOrder ? (
                                    <>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => {
                                          setDrawerOrder(order);
                                          setOpenMenuId(null);
                                        }}
                                        className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        View report &amp; scan
                                      </button>
                                      {!isSignedOrder && (
                                        <button
                                          type="button"
                                          style={{ display: "block", width: "100%" }}
                                          onClick={() => handleQuickReview(order)}
                                          className="px-3 py-1.5 text-left text-[#0B6E75] font-medium hover:bg-slate-50 cursor-pointer"
                                        >
                                          Review &amp; sign
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => {
                                          setSelectedOrder(order);
                                          setViewMode("edit_result");
                                          setOpenMenuId(null);
                                        }}
                                        className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        {isSignedOrder ? "Add addendum / amend" : "Edit result"}
                                      </button>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => {
                                          setSelectedOrder(order);
                                          setViewMode("print_view");
                                          setOpenMenuId(null);
                                        }}
                                        className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Print requisition / summary
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => {
                                          setSelectedOrder(order);
                                          setViewMode("edit_order");
                                          setOpenMenuId(null);
                                        }}
                                        className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Edit order
                                      </button>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => {
                                          setSelectedOrder(order);
                                          setViewMode("print_view");
                                          setOpenMenuId(null);
                                        }}
                                        className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Print requisition
                                      </button>
                                      <div className="my-1 border-t border-slate-100" />
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => handleUpdateOrderStatus(order, "Completed")}
                                        className="px-3 py-1.5 text-left text-emerald-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Mark completed
                                      </button>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => handleUpdateOrderStatus(order, "Expired")}
                                        className="px-3 py-1.5 text-left text-amber-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Mark expired
                                      </button>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => handleDeleteOrder(order)}
                                        className="px-3 py-1.5 text-left text-rose-600 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Delete order
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* CLEAN CARDIOLOGY PACS REPORT DRAWER */}
      {drawerOrder &&
        createPortal(
          <div
            data-testid="image-report-drawer"
            className="fixed inset-0 z-[1200] bg-slate-900/40 flex justify-end"
            onClick={() => setDrawerOrder(null)}
          >
            <div
              className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {(() => {
                const pat = resolvePatient(drawerOrder);
                const isSigned = ["reviewed", "signed"].includes(
                  (drawerOrder.status || "").toLowerCase()
                );
                const abnormal = isImageAbnormal(drawerOrder);
                const modality = getImageModality(drawerOrder);
                const badgeStyle = getModalityBadgeStyle(modality);
                const metrics = extractCardiacMetrics(drawerOrder);
                const docs: Row[] = drawerOrder.documents || [];

                return (
                  <>
                    <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-[3px] text-[11px] font-semibold border ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
                          >
                            {badgeStyle.label}
                          </span>
                          <h2 className="text-[16px] font-semibold text-slate-900">
                            {drawerOrder.name}
                          </h2>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-[4px] border ${
                              isSigned
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-amber-50 text-amber-900 border-amber-200"
                            }`}
                          >
                            {isSigned ? "Reviewed" : "Unsigned draft"}
                          </span>
                        </div>
                        <div className="text-[12px] text-slate-500 mt-1 flex items-center gap-2">
                          <span className="font-medium text-slate-800">{pat.name}</span>
                          <span className="text-slate-300">·</span>
                          <span style={MRN_STYLE}>{pat.mrn}</span>
                          {pat.obj && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span>{formatDemographics(pat.obj)}</span>
                            </>
                          )}
                          <span className="text-slate-300">·</span>
                          <span style={NUMERIC_STYLE}>
                            {formatImageDate(drawerOrder.ordered_date || drawerOrder.created_at)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDrawerOrder(null)}
                        className="p-1.5 rounded-[4px] text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-[12.5px]">
                      {/* Telemetry Measurements Strip */}
                      {metrics.length > 0 && (
                        <div className="p-3 bg-slate-900 text-slate-100 rounded-[6px] border border-slate-800">
                          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                            Cardiac Telemetry &amp; Hemodynamic Metrics
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {metrics.map((m, idx) => (
                              <div
                                key={idx}
                                className={`p-2 rounded-[4px] border ${
                                  m.abnormal
                                    ? "bg-rose-950/60 border-rose-800 text-rose-200"
                                    : "bg-slate-800/80 border-slate-700 text-slate-100"
                                }`}
                              >
                                <div className="text-[10px] text-slate-400 uppercase font-semibold">{m.label}</div>
                                <div style={NUMERIC_STYLE} className="text-[15px] font-bold mt-0.5">
                                  {m.value}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <div className="text-[11px] font-semibold text-slate-500 mb-1.5 flex items-center justify-between">
                          <span>Diagnostic impression</span>
                          <span
                            className={`px-2 py-0.5 rounded-[3px] text-[10.5px] font-semibold border ${
                              abnormal
                                ? "bg-rose-50 text-rose-800 border-rose-200"
                                : "bg-slate-50 text-slate-700 border-slate-200"
                            }`}
                          >
                            {abnormal ? "Abnormal" : "Normal"}
                          </span>
                        </div>
                        <div
                          className={`p-3.5 rounded-[4px] border leading-relaxed font-medium ${
                            abnormal
                              ? "bg-rose-50/50 border-rose-200 text-rose-950"
                              : "bg-slate-50 border-slate-200 text-slate-800"
                          }`}
                        >
                          {drawerOrder.result || "No diagnostic impression text recorded yet."}
                        </div>
                      </div>

                      {drawerOrder.notes_intra_office && (
                        <div>
                          <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                            Technical measurements &amp; clinical findings
                          </div>
                          <div className="p-3.5 rounded-[4px] border border-slate-200 bg-white text-slate-700 whitespace-pre-wrap text-[12px] leading-relaxed">
                            {drawerOrder.notes_intra_office}
                          </div>
                        </div>
                      )}

                      {drawerOrder.notes_lab_patient && (
                        <div>
                          <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                            Patient instructions &amp; follow-up
                          </div>
                          <div className="p-3 rounded-[4px] border border-slate-200 bg-white text-slate-700 text-[12px]">
                            {drawerOrder.notes_lab_patient}
                          </div>
                        </div>
                      )}

                      <div>
                        <div className="text-[11px] font-semibold text-slate-500 mb-1.5 flex items-center justify-between">
                          <span>Imaging scans &amp; report documents</span>
                          <span style={NUMERIC_STYLE} className="text-slate-400 text-[11px]">
                            {docs.length} attached
                          </span>
                        </div>
                        {docs.length === 0 ? (
                          <div className="text-[12px] text-slate-400 italic p-3 bg-slate-50 rounded-[4px] border border-slate-200/60">
                            No external PDF or DICOM scan attached to this record.
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {docs.map((d) => (
                              <div
                                key={d.id}
                                className="flex items-center justify-between px-3 py-2 rounded-[4px] border border-slate-200 bg-slate-50/60 text-[12px]"
                              >
                                <span className="flex items-center gap-2 font-medium text-slate-800 truncate">
                                  <FileText size={14} className="text-[#0B6E75] shrink-0" />
                                  <span className="truncate">{d.title || d.filename}</span>
                                </span>
                                {d.size > 0 ? (
                                  <a
                                    href={`/api/documents/${d.id}/download`}
                                    download={d.filename}
                                    className="text-[11.5px] text-[#0B6E75] font-semibold hover:underline shrink-0"
                                  >
                                    Download
                                  </a>
                                ) : (
                                  <span className="text-[11px] text-slate-400 shrink-0">
                                    Archived summary
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(drawerOrder);
                            setViewMode("viewer");
                            setDrawerOrder(null);
                          }}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11.5px] font-medium cursor-pointer"
                        >
                          <Eye size={13} />
                          <span>PACS viewer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(drawerOrder);
                            setViewMode("edit_result");
                            setDrawerOrder(null);
                          }}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11.5px] font-medium cursor-pointer"
                        >
                          <Upload size={13} />
                          <span>Edit / upload scan</span>
                        </button>
                      </div>

                      {!isSigned && (
                        <button
                          type="button"
                          disabled={busyReviewId === drawerOrder.id}
                          onClick={() => handleQuickReview(drawerOrder)}
                          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-[4px] bg-[#0B6E75] hover:bg-[#09595F] text-white text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Check size={14} />
                          <span>
                            {busyReviewId === drawerOrder.id ? "Signing..." : "Approve & sign"}
                          </span>
                        </button>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
