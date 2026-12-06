import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Download,
  FileText,
  MoreHorizontal,
  Plus,
  Printer,
  Search,
  TrendingUp,
  X,
} from "lucide-react";
import { api, branch, navigate, Row } from "./api";
import { useApp } from "./context";
import {
  PlotModal,
  PrintRequisitionView,
  exportOrderAsPdf,
  getOrderLabName,
  getOrderTests,
} from "./charmLabOrders";
import { SimpleLabOrderBuilder, SimpleLabResultEntry } from "./LabsSubScreens";

const COMPACT_SELECT_STYLE: React.CSSProperties = {
  height: 32,
  minHeight: 32,
  padding: "4px 10px",
  fontSize: 12.5,
  lineHeight: "1.3",
  borderRadius: "4px",
};

// Strict tabular numerals and unslashed zero formatting
const NUM_STYLE: React.CSSProperties = {
  fontVariantNumeric: "tabular-nums lining-nums",
  fontFeatureSettings: '"zero" 0',
};

// Clean monospace for accession and MRNs with unslashed zero
const MRN_STYLE: React.CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  fontVariantNumeric: "tabular-nums lining-nums",
  fontFeatureSettings: '"zero" 0',
};

function formatDemographics(p?: Row): string {
  if (!p) return "";
  const s = p.sex ? (p.sex.trim().toUpperCase().startsWith("M") ? "M" : "F") : "—";
  let age = 55;
  if (p.dob) {
    const yr = parseInt(p.dob.slice(0, 4));
    if (!isNaN(yr) && yr > 1900) {
      age = new Date().getFullYear() - yr;
    }
  } else if (p.age) {
    age = p.age;
  }
  return `${s}, ${age} y`;
}

function formatLabDate(raw?: string): string {
  if (!raw) return "--";
  const d = new Date(raw);
  if (!isNaN(d.getTime())) {
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  return raw;
}

function getAbnormalValues(order: Row): Array<{ parameter: string; value: string; unit?: string; interpretation?: string }> {
  const vals: any[] = order.values || [];
  return vals.filter((v) =>
    ["low", "high", "abnormal"].includes((v.interpretation || "").toLowerCase())
  );
}

export interface LabsGlobalWorkspaceProps {
  patientId?: string;
  encounterId?: string;
  isGlobal?: boolean;
}

export function LabsGlobalWorkspace({
  patientId,
  encounterId,
  isGlobal,
}: LabsGlobalWorkspaceProps = {}) {
  const { user, staff, patients, notify } = useApp();
  const queryClient = useQueryClient();

  const isGlobalMode = !patientId || !!isGlobal;

  const [activeTab, setActiveTab] = useState<"results" | "orders">(
    isGlobalMode ? "results" : "orders"
  );
  const [viewMode, setViewMode] = useState<
    "list" | "add_order" | "edit_order" | "add_lab_result" | "edit_lab_result" | "import_result" | "print_view"
  >("list");

  useEffect(() => {
    setViewMode("list");
    setDrawerOrder(null);
    setSelectedOrder(null);
    setActiveTab(!patientId || !!isGlobal ? "results" : "orders");
  }, [patientId, isGlobal]);
  const [selectedOrder, setSelectedOrder] = useState<Row | null>(null);
  const [drawerOrder, setDrawerOrder] = useState<Row | null>(null);
  const [plotOrder, setPlotOrder] = useState<Row | null>(null);

  // Filters
  const [resultFilter, setResultFilter] = useState<"unsigned" | "abnormal" | "reviewed" | "all">("unsigned");
  const [orderFilter, setOrderFilter] = useState<"pending_partial" | "pending" | "partial" | "completed" | "all">("pending_partial");
  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Menus & Row expansion
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);

  // Specimen & Barcode Modals
  const [specimenOrder, setSpecimenOrder] = useState<Row | null>(null);
  const [specimenData, setSpecimenData] = useState({
    date: new Date().toISOString().slice(0, 10),
    time: "08:30",
    type: "Blood (Serum)",
    container: "Gold top (SST gel separator)",
    fasting: true,
  });
  const [barcodeOrder, setBarcodeOrder] = useState<Row | null>(null);

  const ordersQuery = useQuery({
    queryKey: ["orders", branch],
    queryFn: () => api<Row[]>("/records/orders"),
  });

  const labCatalogsQuery = useQuery({
    queryKey: ["catalogs", "lab_test", branch],
    queryFn: () => api<Row[]>("/catalogs?kind=lab_test"),
  });

  const labTemplatesQuery = useQuery({
    queryKey: ["catalogs", "lab_template", branch],
    queryFn: () => api<Row[]>("/catalogs?kind=lab_template"),
  });

  const orders = ordersQuery.data || [];
  const labCatalogs = labCatalogsQuery.data || [];
  const labTemplates = labTemplatesQuery.data || [];

  const allLabOrders = useMemo(
    () =>
      orders.filter((o) => {
        const isLab = o.kind ? o.kind.toLowerCase() === "lab" : true;
        if (!isLab) return false;
        if (!isGlobalMode && patientId) {
          return o.patient_id === patientId;
        }
        return true;
      }),
    [orders, patientId, isGlobalMode]
  );

  const resultOrdersAll = useMemo(
    () =>
      allLabOrders.filter(
        (o) =>
          (o.values && o.values.length > 0) ||
          ["partial", "completed", "resulted", "reviewed", "signed"].includes((o.status || "").toLowerCase())
      ),
    [allLabOrders]
  );

  const resultCounts = useMemo(() => {
    let unsigned = 0;
    let abnormal = 0;
    let reviewed = 0;
    resultOrdersAll.forEach((o) => {
      const isSigned = ["reviewed", "signed"].includes((o.status || "").toLowerCase());
      if (isSigned) reviewed++;
      else unsigned++;
      if (getAbnormalValues(o).length > 0) abnormal++;
    });
    return { unsigned, abnormal, reviewed, all: resultOrdersAll.length };
  }, [resultOrdersAll]);

  const pendingLabOrders = useMemo(
    () =>
      allLabOrders.filter((o) =>
        ["pending", "partial", "ordered"].includes((o.status || "Pending").toLowerCase())
      ),
    [allLabOrders]
  );

  const pendingOrderCount = pendingLabOrders.length;

  const resolvePatient = (order: Row) => {
    const p = patients.find((x) => x.id === order.patient_id);
    const name = p
      ? `${p.first_name || ""} ${p.last_name || ""}`.trim()
      : order.patient_name || "Patient";
    const mrn = p?.mrn || order.patient_mrn || "MRN";
    return { id: order.patient_id, name, mrn, obj: p };
  };

  const resolveClinician = (userId?: string) => {
    if (!userId) return user?.name || "Clinician";
    return staff.find((s) => s.id === userId)?.name || user?.name || "Clinician";
  };

  const matchesSearchAndProvider = (order: Row, q: string) => {
    if (providerFilter !== "all") {
      if (order.author_id !== providerFilter && order.reviewed_by !== providerFilter) {
        return false;
      }
    }
    if (!q.trim()) return true;
    const ql = q.toLowerCase();
    const pat = resolvePatient(order);
    const valsMatch = (order.values || []).some(
      (v: any) =>
        (v.parameter || "").toLowerCase().includes(ql) ||
        (v.test_name || "").toLowerCase().includes(ql)
    );
    return (
      pat.name.toLowerCase().includes(ql) ||
      pat.mrn.toLowerCase().includes(ql) ||
      (order.lab_ref || "").toLowerCase().includes(ql) ||
      (order.name || "").toLowerCase().includes(ql) ||
      (order.order_metadata || "").toLowerCase().includes(ql) ||
      valsMatch
    );
  };

  const filteredResults = useMemo(() => {
    return resultOrdersAll.filter((o) => {
      const st = (o.status || "").toLowerCase();
      const isSigned = st === "reviewed" || st === "signed";
      if (resultFilter === "unsigned" && isSigned) return false;
      if (resultFilter === "reviewed" && !isSigned) return false;
      if (resultFilter === "abnormal" && getAbnormalValues(o).length === 0) return false;
      return matchesSearchAndProvider(o, searchQuery);
    });
  }, [resultOrdersAll, resultFilter, providerFilter, searchQuery, patients]);

  const filteredOrders = useMemo(() => {
    return allLabOrders.filter((o) => {
      const st = (o.status || "Pending").toLowerCase();
      if (orderFilter === "pending_partial" && !["pending", "partial", "ordered"].includes(st)) return false;
      if (orderFilter === "pending" && !["pending", "ordered"].includes(st)) return false;
      if (orderFilter === "partial" && st !== "partial") return false;
      if (orderFilter === "completed" && !["completed", "resulted", "reviewed", "signed"].includes(st)) return false;
      return matchesSearchAndProvider(o, searchQuery);
    });
  }, [allLabOrders, orderFilter, providerFilter, searchQuery, patients]);

  useEffect(() => {
    const closeMenu = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".labs-menu-wrap")) {
        setOpenMenuId(null);
      }
    };
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, []);

  const handleReviewOrder = async (order: Row) => {
    setBusyReviewId(order.id);
    try {
      await api(`/orders/${order.id}/review`, "POST", { version: order.version });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      if (drawerOrder?.id === order.id) {
        setDrawerOrder((prev) => (prev ? { ...prev, status: "Reviewed" } : null));
      }
      setOpenMenuId(null);
      notify("Lab result reviewed and signed.");
    } catch (err: any) {
      notify(err?.message || "Unable to sign lab result.");
    } finally {
      setBusyReviewId(null);
    }
  };

  const handleUpdateStatus = async (order: Row, status: string) => {
    try {
      await api(`/records/orders/${order.id}/status`, "POST", {
        status,
        version: order.version,
      });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      setOpenMenuId(null);
      notify(`Order marked as ${status}.`);
    } catch (err: any) {
      notify(err?.message || "Unable to update order status.");
    }
  };

  if (viewMode !== "list") {
    return (
      <div className="max-w-[1380px] mx-auto bg-white border border-slate-200 rounded-[6px] p-5">
        {viewMode === "add_order" && (
          <SimpleLabOrderBuilder
            patientId={patientId}
            encounterId={encounterId}
            labCatalogs={labCatalogs}
            labTemplates={labTemplates}
            allOrders={orders}
            initialOrder={null}
            onCancel={() => {
              setViewMode("list");
              setSelectedOrder(null);
            }}
            onSaved={() => {
              queryClient.invalidateQueries({ queryKey: ["orders"] });
              setViewMode("list");
              setSelectedOrder(null);
              setActiveTab("orders");
              notify("Lab order created.");
            }}
          />
        )}

        {viewMode === "edit_order" && selectedOrder && (
          <SimpleLabOrderBuilder
            patientId={selectedOrder.patient_id}
            encounterId={selectedOrder.encounter_id}
            labCatalogs={labCatalogs}
            labTemplates={labTemplates}
            allOrders={orders}
            initialOrder={selectedOrder}
            onCancel={() => {
              setViewMode("list");
              setSelectedOrder(null);
            }}
            onSaved={() => {
              queryClient.invalidateQueries({ queryKey: ["orders"] });
              setViewMode("list");
              setSelectedOrder(null);
              notify("Lab order updated.");
            }}
          />
        )}

        {viewMode === "add_lab_result" && (
          <SimpleLabResultEntry
            order={null}
            patientId={patientId}
            labCatalogs={labCatalogs}
            pendingOrders={pendingLabOrders}
            onCancel={() => {
              setViewMode("list");
              setSelectedOrder(null);
            }}
            onSaved={() => {
              queryClient.invalidateQueries({ queryKey: ["orders"] });
              setViewMode("list");
              setSelectedOrder(null);
              setActiveTab("results");
              notify("Lab result saved.");
            }}
          />
        )}

        {viewMode === "edit_lab_result" && selectedOrder && (
          <SimpleLabResultEntry
            order={selectedOrder}
            patientId={selectedOrder.patient_id || patientId}
            labCatalogs={labCatalogs}
            onCancel={() => {
              setViewMode("list");
              setSelectedOrder(null);
            }}
            onSaved={() => {
              queryClient.invalidateQueries({ queryKey: ["orders"] });
              setViewMode("list");
              setSelectedOrder(null);
              notify("Lab result updated.");
            }}
          />
        )}

        {viewMode === "import_result" && selectedOrder && (
          <SimpleLabResultEntry
            order={selectedOrder}
            patientId={selectedOrder.patient_id || patientId}
            labCatalogs={labCatalogs}
            onCancel={() => {
              setViewMode("list");
              setSelectedOrder(null);
            }}
            onSaved={() => {
              queryClient.invalidateQueries({ queryKey: ["orders"] });
              setViewMode("list");
              setSelectedOrder(null);
              setActiveTab("results");
              notify("Lab results imported.");
            }}
          />
        )}

        {viewMode === "print_view" && selectedOrder && (
          <PrintRequisitionView
            order={selectedOrder}
            patientId={patientId}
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
    <div className="max-w-[1380px] mx-auto bg-white border border-slate-200 rounded-[6px]">
      {/* HEADER */}
      <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="text-[21px] font-semibold text-slate-900 tracking-normal leading-tight">
            {isGlobalMode ? "Laboratory & diagnostic orders" : "Laboratory records"}
          </h1>

          <div
            role="tablist"
            aria-label="Laboratory view selection"
            className="inline-flex items-center gap-1 bg-slate-100/90 p-0.5 rounded-[4px] border border-slate-200/60"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "results"}
              onClick={() => setActiveTab("results")}
              style={{ borderRadius: "4px" }}
              className={`h-7 px-3 text-[12px] font-medium transition-colors cursor-pointer ${
                activeTab === "results"
                  ? "bg-white text-slate-900 font-semibold shadow-2xs border border-slate-200/80"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>Lab results</span>
              <span style={NUM_STYLE} className="ml-1 text-[11px] text-slate-500">
                ({resultCounts.unsigned} unsigned)
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "orders"}
              onClick={() => setActiveTab("orders")}
              style={{ borderRadius: "4px" }}
              className={`h-7 px-3 text-[12px] font-medium transition-colors cursor-pointer ${
                activeTab === "orders"
                  ? "bg-white text-slate-900 font-semibold shadow-2xs border border-slate-200/80"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>Lab orders</span>
              <span style={NUM_STYLE} className="ml-1 text-[11px] text-slate-500">
                ({pendingOrderCount} pending)
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode("add_order")}
            style={{ borderRadius: "4px" }}
            className="inline-flex items-center gap-1.5 h-8 px-3 border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-medium transition-colors cursor-pointer"
          >
            <Plus size={13} className="text-slate-500" />
            <span>Lab order</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("add_lab_result")}
            style={{ borderRadius: "4px" }}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold transition-colors cursor-pointer"
          >
            <Plus size={13} />
            <span>Enter result</span>
          </button>
        </div>
      </div>

      {/* FILTER TOOLBAR */}
      <div className="px-5 py-2 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {activeTab === "results"
            ? (
                [
                  { id: "unsigned", label: "Unsigned", count: resultCounts.unsigned },
                  { id: "abnormal", label: "Abnormal", count: resultCounts.abnormal },
                  { id: "reviewed", label: "Reviewed", count: resultCounts.reviewed },
                  { id: "all", label: "All results", count: resultCounts.all },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setResultFilter(chip.id)}
                  style={{ borderRadius: "4px" }}
                  className={`h-7 px-2.5 text-[11.5px] transition-colors cursor-pointer ${
                    resultFilter === chip.id
                      ? "bg-white text-[#0B6E75] font-semibold border border-[#0B6E75]/40 shadow-2xs"
                      : "text-slate-600 hover:bg-slate-100 border border-transparent"
                  }`}
                >
                  <span>{chip.label}</span>
                  <span style={NUM_STYLE} className="ml-1 text-[11px] opacity-75">
                    ({chip.count})
                  </span>
                </button>
              ))
            : (
                [
                  { id: "pending_partial", label: "Pending / Partial" },
                  { id: "pending", label: "Pending" },
                  { id: "partial", label: "Partial" },
                  { id: "completed", label: "Completed" },
                  { id: "all", label: "All orders" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setOrderFilter(chip.id)}
                  style={{ borderRadius: "4px" }}
                  className={`h-7 px-2.5 text-[11.5px] transition-colors cursor-pointer ${
                    orderFilter === chip.id
                      ? "bg-white text-[#0B6E75] font-semibold border border-[#0B6E75]/40 shadow-2xs"
                      : "text-slate-600 hover:bg-slate-100 border border-transparent"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              placeholder={isGlobalMode ? "Search patient, MRN, or test…" : "Search test, panel, or ref #…"}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ ...NUM_STYLE, borderRadius: "4px" }}
              className="w-full h-8 pl-8 pr-3 border border-slate-200 bg-white text-[12px] text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
            />
          </div>

          <select
            aria-label="Filter by clinician"
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            style={{ ...COMPACT_SELECT_STYLE, minWidth: 150 }}
            className="border border-slate-200 bg-white text-slate-700 text-[12px]"
          >
            <option value="all">All Clinicians</option>
            {staff
              .filter((s) => ["doctor", "assistant"].includes(s.role))
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* RESULTS TABLE */}
      {activeTab === "results" && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-slate-200 text-[12px] font-medium text-slate-500 bg-slate-50/50">
                {isGlobalMode && <th className="py-2.5 px-4 font-medium normal-case tracking-normal">Patient</th>}
                <th className="py-2.5 px-4 font-medium normal-case tracking-normal">Panel &amp; flagged values</th>
                <th className="py-2.5 px-3 font-medium normal-case tracking-normal whitespace-nowrap">Specimen date</th>
                <th className="py-2.5 px-3 font-medium normal-case tracking-normal">Interpretation</th>
                <th className="py-2.5 px-4 font-medium normal-case tracking-normal text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredResults.length === 0 ? (
                <tr>
                  <td colSpan={isGlobalMode ? 5 : 4} className="py-12 text-center text-slate-400 text-[12.5px]">
                    No lab results match the current filter.
                  </td>
                </tr>
              ) : (
                filteredResults.map((order) => {
                  const pat = resolvePatient(order);
                  const testList = getOrderTests(order);
                  const abnormalVals = getAbnormalValues(order);
                  const isSigned = ["reviewed", "signed"].includes((order.status || "").toLowerCase());
                  const dateLabel = formatLabDate(order.ordered_date || order.created_at);

                  return (
                    <tr
                      key={order.id}
                      onClick={() => setDrawerOrder(order)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                      {isGlobalMode && (
                        <td className="py-2.5 px-4 align-top">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/patients/${pat.id}`);
                            }}
                            className="font-semibold text-slate-900 hover:text-[#0B6E75] text-left cursor-pointer"
                          >
                            {pat.name}
                          </button>
                          <div className="text-[11.5px] text-slate-500 mt-0.5">
                            {formatDemographics(pat.obj)}
                          </div>
                          <div style={MRN_STYLE} className="text-[11px] text-slate-500 mt-0.5">
                            {pat.mrn}
                          </div>
                        </td>
                      )}

                      <td className="py-2.5 px-4 align-top">
                        <div className="font-semibold text-slate-900">
                          {getOrderLabName(order)}
                        </div>
                        <div className="text-[11.5px] text-slate-500 mt-0.5">
                          {testList.slice(0, 2).join(", ")}
                          {testList.length > 2 ? ` +${testList.length - 2} more` : ""}
                        </div>
                        {abnormalVals.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {abnormalVals.map((v, idx) => (
                              <span
                                key={idx}
                                style={{ ...NUM_STYLE, borderRadius: "4px" }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-rose-50 text-rose-800 border border-rose-200 whitespace-nowrap"
                              >
                                <span className="font-semibold">{v.parameter}:</span>
                                <span>{v.value} {v.unit || ""}</span>
                                <span className="text-rose-600 text-[10.5px]">
                                  ({v.interpretation})
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td style={NUM_STYLE} className="py-2.5 px-3 align-top text-slate-600 whitespace-nowrap text-[12px]">
                        {dateLabel}
                      </td>

                      <td className="py-2.5 px-3 align-top whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            style={{ borderRadius: "4px" }}
                            className={`inline-block px-2 py-0.5 text-[11px] font-semibold border ${
                              abnormalVals.length > 0
                                ? "bg-rose-50 text-rose-800 border-rose-200"
                                : "bg-slate-50 text-slate-700 border-slate-200"
                            }`}
                          >
                            {abnormalVals.length > 0 ? "Abnormal" : "Normal"}
                          </span>
                          <span
                            style={{ borderRadius: "4px" }}
                            className={`inline-block px-2 py-0.5 text-[11px] font-semibold border ${
                              isSigned
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {isSigned ? "Reviewed" : "Unsigned"}
                          </span>
                        </div>
                      </td>

                      <td
                        className="py-2.5 px-4 align-top text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5 labs-menu-wrap relative">
                          <button
                            type="button"
                            onClick={() => setDrawerOrder(order)}
                            style={{ borderRadius: "4px" }}
                            className="h-6 px-2 text-[11.5px] font-medium border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            Open report
                          </button>
                          {!isSigned && (
                            <button
                              type="button"
                              disabled={busyReviewId === order.id}
                              onClick={() => handleReviewOrder(order)}
                              style={{ borderRadius: "4px" }}
                              className="h-6 px-2 text-[11.5px] font-medium border border-[#0B6E75]/30 text-[#0B6E75] bg-teal-50/50 hover:bg-teal-50 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {busyReviewId === order.id ? "Signing..." : "Sign"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId(openMenuId === order.id ? null : order.id)
                            }
                            aria-label="More result actions"
                            style={{ borderRadius: "4px" }}
                            className="p-1 hover:bg-slate-100 text-slate-500 cursor-pointer"
                          >
                            <MoreHorizontal size={15} />
                          </button>

                          {openMenuId === order.id && (
                            <div
                              style={{ display: "flex", flexDirection: "column", whiteSpace: "normal", minWidth: 160, borderRadius: "6px" }}
                              className="absolute right-0 top-full mt-1 bg-white border border-slate-200 shadow-md z-50 py-1 text-left text-[12px]"
                            >
                              <button
                                type="button"
                                style={{ display: "block", width: "100%" }}
                                onClick={() => {
                                  setDrawerOrder(order);
                                  setOpenMenuId(null);
                                }}
                                className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                View Report
                              </button>
                              <button
                                type="button"
                                style={{ display: "block", width: "100%" }}
                                onClick={() => {
                                  setSelectedOrder(order);
                                  setViewMode("edit_lab_result");
                                  setOpenMenuId(null);
                                }}
                                className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                {isSigned ? "Amend Results" : "Edit Values"}
                              </button>
                              <button
                                type="button"
                                style={{ display: "block", width: "100%" }}
                                onClick={() => {
                                  setPlotOrder(order);
                                  setOpenMenuId(null);
                                }}
                                className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Plot Trend
                              </button>
                              <button
                                type="button"
                                style={{ display: "block", width: "100%" }}
                                onClick={() => {
                                  exportOrderAsPdf(order, pat.obj, staff);
                                  setOpenMenuId(null);
                                  notify("Exported PDF report.");
                                }}
                                className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Export PDF
                              </button>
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

      {/* ORDERS TABLE */}
      {activeTab === "orders" && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-slate-200 text-[12px] font-medium text-slate-500 bg-slate-50/50">
                {isGlobalMode && <th className="py-2.5 px-4 font-medium normal-case tracking-normal">Patient</th>}
                <th className="py-2.5 px-4 font-medium normal-case tracking-normal">Ordered tests &amp; panel</th>
                <th className="py-2.5 px-3 font-medium normal-case tracking-normal whitespace-nowrap">Prescribing clinician &amp; accession</th>
                <th className="py-2.5 px-3 font-medium normal-case tracking-normal">Status</th>
                <th className="py-2.5 px-4 font-medium normal-case tracking-normal text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={isGlobalMode ? 5 : 4} className="py-12 text-center text-slate-400 text-[12.5px]">
                    No lab orders match the current filter.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const pat = resolvePatient(order);
                  const testList = getOrderTests(order);
                  const expanded = !!expandedRows[order.id];
                  const visibleTests = expanded ? testList : testList.slice(0, 2);
                  const st = (order.status || "Pending").toLowerCase();
                  const isDoneOrder = ["completed", "resulted", "reviewed", "signed"].includes(st);
                  const isSignedOrder = ["reviewed", "signed"].includes(st);

                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                      {isGlobalMode && (
                        <td className="py-2.5 px-4 align-top">
                          <button
                            type="button"
                            onClick={() => navigate(`/patients/${pat.id}`)}
                            className="font-semibold text-slate-900 hover:text-[#0B6E75] text-left cursor-pointer"
                          >
                            {pat.name}
                          </button>
                          <div className="text-[11.5px] text-slate-500 mt-0.5">
                            {formatDemographics(pat.obj)}
                          </div>
                          <div style={MRN_STYLE} className="text-[11px] text-slate-500 mt-0.5">
                            {pat.mrn}
                          </div>
                        </td>
                      )}

                      <td className="py-2.5 px-4 align-top">
                        <div className="font-semibold text-slate-900">
                          {getOrderLabName(order)}
                        </div>
                        <div className="space-y-0.5 text-slate-700 mt-1">
                          {visibleTests.map((t, idx) => (
                            <div key={idx} className="flex items-center gap-1.5 text-[12px]">
                              <span>{t}</span>
                              {(order.values || []).length > 0 && (
                                <Check size={11} className="text-emerald-600" />
                              )}
                            </div>
                          ))}
                        </div>
                        {testList.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRows((p) => ({ ...p, [order.id]: !p[order.id] }))
                            }
                            className="text-[11.5px] text-[#0B6E75] hover:underline mt-0.5 cursor-pointer font-medium"
                          >
                            {expanded ? "Show less" : `+${testList.length - 2} more tests`}
                          </button>
                        )}
                      </td>

                      <td className="py-2.5 px-3 align-top">
                        <div className="text-slate-800 font-medium">{resolveClinician(order.author_id)}</div>
                        <div style={NUM_STYLE} className="text-[11.5px] text-slate-500 mt-0.5">
                          {formatLabDate(order.ordered_date || order.created_at)}
                        </div>
                        <div style={MRN_STYLE} className="text-[11px] text-slate-500 mt-0.5">
                          Ref #{order.lab_ref || `00020${order.id.slice(0, 3)}`}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top whitespace-nowrap">
                        <span
                          style={{ borderRadius: "4px" }}
                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold border ${
                            st === "completed" || st === "resulted"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : st === "partial"
                              ? "bg-teal-50 text-teal-800 border-teal-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {order.status || "Pending"}
                        </span>
                      </td>

                      <td className="py-2.5 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 labs-menu-wrap relative">
                          {isDoneOrder ? (
                            <button
                              type="button"
                              onClick={() => setDrawerOrder(order)}
                              style={{ borderRadius: "4px" }}
                              className="h-6 px-2 text-[11.5px] font-medium border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                              View report
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOrder(order);
                                setViewMode("import_result");
                              }}
                              style={{ borderRadius: "4px" }}
                              className="h-6 px-2 text-[11.5px] font-medium border border-[#0B6E75]/30 text-[#0B6E75] bg-teal-50/50 hover:bg-teal-50 transition-colors cursor-pointer"
                            >
                              {st === "partial" ? "Continue entry" : "Enter results"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId(openMenuId === order.id ? null : order.id)
                            }
                            aria-label="More order actions"
                            style={{ borderRadius: "4px" }}
                            className="p-1 hover:bg-slate-100 text-slate-500 cursor-pointer"
                          >
                            <MoreHorizontal size={15} />
                          </button>

                              {openMenuId === order.id && (
                                <div
                                  style={{ display: "flex", flexDirection: "column", whiteSpace: "normal", minWidth: 185 }}
                                  className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg z-50 py-1 text-left text-[12.5px]"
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
                                        View Report
                                      </button>
                                      {!isSignedOrder && (
                                        <button
                                          type="button"
                                          style={{ display: "block", width: "100%" }}
                                          onClick={() => handleReviewOrder(order)}
                                          className="px-3 py-1.5 text-left text-[#0B6E75] font-medium hover:bg-slate-50 cursor-pointer"
                                        >
                                          Review &amp; Sign
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => {
                                          setSelectedOrder(order);
                                          setViewMode("edit_lab_result");
                                          setOpenMenuId(null);
                                        }}
                                        className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        {isSignedOrder ? "Amend Results" : "Edit Results"}
                                      </button>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => {
                                          exportOrderAsPdf(order, pat.obj, staff);
                                          setOpenMenuId(null);
                                          notify("Exported PDF report.");
                                        }}
                                        className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Export PDF
                                      </button>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => {
                                          setSpecimenOrder(order);
                                          setOpenMenuId(null);
                                        }}
                                        className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Specimen Details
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
                                        Edit Order
                                      </button>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => {
                                          setSpecimenOrder(order);
                                          setOpenMenuId(null);
                                        }}
                                        className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Specimen Details
                                      </button>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => {
                                          setBarcodeOrder(order);
                                          setOpenMenuId(null);
                                        }}
                                        className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Specimen Label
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
                                        Print Requisition
                                      </button>
                                      <div className="my-1 border-t border-slate-100" />
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => handleUpdateStatus(order, "Completed")}
                                        className="px-3 py-1.5 text-left text-emerald-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Mark Completed
                                      </button>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => handleUpdateStatus(order, "Expired")}
                                        className="px-3 py-1.5 text-left text-rose-600 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Mark Expired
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

      {/* CLEAN SLIDE-OVER LAB REPORT DRAWER */}
      {drawerOrder && createPortal(
        <div
          data-testid="lab-report-drawer"
          className="fixed inset-0 z-[1200] bg-slate-900/35 flex justify-end"
          onClick={() => setDrawerOrder(null)}
        >
          <div
            className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const pat = resolvePatient(drawerOrder);
              const isSigned = ["reviewed", "signed"].includes(
                (drawerOrder.status || "").toLowerCase()
              );
              const values: any[] = drawerOrder.values || [];
              return (
                <>
                  <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h2 className="text-[15px] font-semibold text-slate-900">
                          {getOrderLabName(drawerOrder)}
                        </h2>
                        <span
                          style={{ borderRadius: "4px" }}
                          className={`text-[11px] font-semibold px-2 py-0.5 border ${
                            isSigned
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {isSigned ? "Reviewed" : "Unsigned draft"}
                        </span>
                      </div>
                      <div className="text-[12px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-medium text-slate-800">{pat.name}</span>
                        <span>·</span>
                        <span>{formatDemographics(pat.obj)}</span>
                        <span>·</span>
                        <span style={MRN_STYLE}>{pat.mrn}</span>
                        <span>·</span>
                        <span style={NUM_STYLE}>{formatLabDate(drawerOrder.ordered_date || drawerOrder.created_at)}</span>
                        <span>·</span>
                        <span style={MRN_STYLE}>
                          Ref #{drawerOrder.lab_ref || `00020${drawerOrder.id.slice(0, 3)}`}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerOrder(null)}
                      style={{ borderRadius: "4px" }}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
                    <table className="w-full text-left border-collapse text-[12.5px]">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11.5px] font-medium text-slate-500 bg-slate-50/50">
                          <th className="py-2 pr-3 font-medium normal-case tracking-normal">Parameter</th>
                          <th className="py-2 px-2 font-medium normal-case tracking-normal">Result</th>
                          <th className="py-2 px-2 font-medium normal-case tracking-normal">Reference range</th>
                          <th className="py-2 pl-2 font-medium normal-case tracking-normal text-right">Flag</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {values.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-10 text-center text-slate-400 text-[12.5px]">
                              No structured parameters entered yet.
                            </td>
                          </tr>
                        ) : (
                          values.map((v, idx) => {
                            const abn = ["low", "high", "abnormal"].includes(
                              (v.interpretation || "").toLowerCase()
                            );
                            return (
                              <tr key={idx} className={abn ? "bg-rose-50/40" : "hover:bg-slate-50/60"}>
                                <td className="py-2.5 pr-3 font-medium text-slate-800">
                                  {v.parameter || v.test_name}
                                </td>
                                <td
                                  style={NUM_STYLE}
                                  className={`py-2.5 px-2 font-medium ${
                                    abn ? "text-rose-700 font-semibold" : "text-slate-900"
                                  }`}
                                >
                                  {v.value} {v.unit || ""}
                                </td>
                                <td style={NUM_STYLE} className="py-2.5 px-2 text-slate-500">
                                  {v.reference_range || "--"}
                                </td>
                                <td className="py-2.5 pl-2 text-right">
                                  <span
                                    style={{ borderRadius: "4px" }}
                                    className={`inline-block px-1.5 py-0.5 text-[11px] font-semibold border ${
                                      abn
                                        ? "bg-rose-50 text-rose-800 border-rose-200"
                                        : "bg-slate-50 text-slate-600 border-slate-200"
                                    }`}
                                  >
                                    {v.interpretation || "Normal"}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOrder(drawerOrder);
                          setViewMode("edit_lab_result");
                          setDrawerOrder(null);
                        }}
                        style={{ borderRadius: "4px" }}
                        className="inline-flex items-center gap-1.5 h-8 px-3 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium transition-colors cursor-pointer"
                      >
                        <FileText size={13} className="text-slate-500" />
                        <span>Edit values</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPlotOrder(drawerOrder);
                          setDrawerOrder(null);
                        }}
                        style={{ borderRadius: "4px" }}
                        className="inline-flex items-center gap-1.5 h-8 px-3 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium transition-colors cursor-pointer"
                      >
                        <TrendingUp size={13} className="text-slate-500" />
                        <span>Trend</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => exportOrderAsPdf(drawerOrder, pat.obj, staff)}
                        style={{ borderRadius: "4px" }}
                        className="inline-flex items-center gap-1.5 h-8 px-3 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium transition-colors cursor-pointer"
                      >
                        <Download size={13} className="text-slate-500" />
                        <span>Export PDF</span>
                      </button>
                    </div>

                    {!isSigned && (
                      <button
                        type="button"
                        disabled={busyReviewId === drawerOrder.id}
                        onClick={() => handleReviewOrder(drawerOrder)}
                        style={{ borderRadius: "4px" }}
                        className="h-8 px-4 bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {busyReviewId === drawerOrder.id ? "Signing..." : "Approve & sign"}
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

      {/* SPECIMEN DETAILS MODAL */}
      {specimenOrder && createPortal(
        <div className="fixed inset-0 z-[1200] bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-[6px] border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-[15px] font-semibold text-slate-900">Specimen Details</h3>
              <button
                type="button"
                onClick={() => setSpecimenOrder(null)}
                style={{ borderRadius: "4px" }}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-[12.5px]">
              <div>
                <label className="text-[11.5px] font-medium text-slate-500 block mb-1">Collection date</label>
                <input
                  type="date"
                  value={specimenData.date}
                  onChange={(e) => setSpecimenData({ ...specimenData, date: e.target.value })}
                  style={{ ...NUM_STYLE, borderRadius: "4px" }}
                  className="w-full h-8 px-2 border border-slate-200 text-[12px]"
                />
              </div>
              <div>
                <label className="text-[11.5px] font-medium text-slate-500 block mb-1">Collection time</label>
                <input
                  type="time"
                  value={specimenData.time}
                  onChange={(e) => setSpecimenData({ ...specimenData, time: e.target.value })}
                  style={{ ...NUM_STYLE, borderRadius: "4px" }}
                  className="w-full h-8 px-2 border border-slate-200 text-[12px]"
                />
              </div>
            </div>
            <div className="text-[12.5px]">
              <label className="text-[11.5px] font-medium text-slate-500 block mb-1">Specimen type</label>
              <select
                style={COMPACT_SELECT_STYLE}
                value={specimenData.type}
                onChange={(e) => setSpecimenData({ ...specimenData, type: e.target.value })}
                className="w-full border border-slate-200 bg-white text-[12px]"
              >
                <option value="Blood (Serum)">Blood (Serum)</option>
                <option value="Blood (Whole EDTA)">Blood (Whole EDTA)</option>
                <option value="Blood (Plasma Citrate)">Blood (Plasma Citrate)</option>
                <option value="Urine (Spot)">Urine (Spot)</option>
              </select>
            </div>
            <div className="text-[12.5px]">
              <label className="text-[11.5px] font-medium text-slate-500 block mb-1">Tube / Container</label>
              <input
                type="text"
                value={specimenData.container}
                onChange={(e) => setSpecimenData({ ...specimenData, container: e.target.value })}
                style={{ borderRadius: "4px" }}
                className="w-full h-8 px-2.5 border border-slate-200 text-[12px]"
              />
            </div>
            <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                className="rounded text-[#0B6E75]"
                checked={specimenData.fasting}
                onChange={(e) => setSpecimenData({ ...specimenData, fasting: e.target.checked })}
              />
              <span>12-hour overnight fasting verified</span>
            </label>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSpecimenOrder(null)}
                style={{ borderRadius: "4px" }}
                className="h-8 px-3 border border-slate-200 text-[12px] text-slate-700 bg-white hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpecimenOrder(null);
                  notify("Specimen details saved.");
                }}
                style={{ borderRadius: "4px" }}
                className="h-8 px-3.5 bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer"
              >
                Save details
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* BARCODE LABEL MODAL */}
      {barcodeOrder && createPortal(
        <div className="fixed inset-0 z-[1200] bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-[6px] border border-slate-200 shadow-xl w-full max-w-sm p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-[15px] font-semibold text-slate-900">Specimen Label</h3>
              <button
                type="button"
                onClick={() => setBarcodeOrder(null)}
                style={{ borderRadius: "4px" }}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="border border-slate-300 rounded-[4px] p-3.5 bg-slate-50/70 font-mono text-[11.5px] space-y-1">
              <div className="font-bold text-slate-900">HEAL YOUR HEART CLINIC</div>
              <div style={MRN_STYLE}>REF: {barcodeOrder.lab_ref || `00020${barcodeOrder.id.slice(0, 3)}`}</div>
              <div className="truncate">TEST: {getOrderTests(barcodeOrder)[0] || barcodeOrder.name}</div>
              <div className="pt-2 text-center tracking-[4px] font-bold text-slate-800 text-[13px]">
                |||| | ||||| || |||||| | |||
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setBarcodeOrder(null)}
                style={{ borderRadius: "4px" }}
                className="h-8 px-3 border border-slate-200 text-[12px] text-slate-700 bg-white hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  window.print();
                  setBarcodeOrder(null);
                }}
                style={{ borderRadius: "4px" }}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer"
              >
                <Printer size={13} />
                <span>Print label</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* TREND PLOT MODAL */}
      {plotOrder && createPortal(
        <PlotModal
          order={plotOrder}
          patient={patients.find((p) => p.id === plotOrder.patient_id)}
          allOrders={orders}
          onClose={() => setPlotOrder(null)}
        />,
        document.body
      )}
    </div>
  );
}
