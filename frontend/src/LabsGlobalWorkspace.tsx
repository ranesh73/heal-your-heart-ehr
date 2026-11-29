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
};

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
      <div className="max-w-[1380px] mx-auto bg-white border border-slate-200 rounded-lg p-5">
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
    <div className="max-w-[1380px] mx-auto bg-white border border-slate-200 rounded-lg">
      {/* HEADER */}
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-5">
          <h1 className="text-[16px] font-semibold text-slate-900">{isGlobalMode ? "Labs" : "Lab Records"}</h1>
          <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
            <button
              type="button"
              onClick={() => setActiveTab("results")}
              className={`px-3 py-1 rounded text-[12.5px] cursor-pointer transition-colors ${
                activeTab === "results"
                  ? "bg-white text-slate-900 font-semibold shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Lab Results ({resultCounts.unsigned} unsigned)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className={`px-3 py-1 rounded text-[12.5px] cursor-pointer transition-colors ${
                activeTab === "orders"
                  ? "bg-white text-slate-900 font-semibold shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Lab Orders ({pendingOrderCount} pending)
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode("add_order")}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[12.5px] font-medium cursor-pointer"
          >
            <Plus size={14} />
            <span>Lab Order</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("add_lab_result")}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
          >
            <Plus size={14} />
            <span>Enter Result</span>
          </button>
        </div>
      </div>

      {/* FILTER BAR */}
      <div className="px-5 py-2.5 bg-slate-50/50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {activeTab === "results"
            ? (
                [
                  { id: "unsigned", label: `Unsigned (${resultCounts.unsigned})` },
                  { id: "abnormal", label: `Abnormal (${resultCounts.abnormal})` },
                  { id: "reviewed", label: `Reviewed (${resultCounts.reviewed})` },
                  { id: "all", label: `All (${resultCounts.all})` },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setResultFilter(chip.id)}
                  className={`px-2.5 py-1 rounded-md text-[12px] cursor-pointer transition-colors ${
                    resultFilter === chip.id
                      ? "bg-[#EFF8F7] text-[#0B6E75] font-semibold border border-[#0B6E75]/30"
                      : "text-slate-600 hover:bg-slate-100 border border-transparent"
                  }`}
                >
                  {chip.label}
                </button>
              ))
            : (
                [
                  { id: "pending_partial", label: "Pending / Partial" },
                  { id: "pending", label: "Pending" },
                  { id: "partial", label: "Partial" },
                  { id: "completed", label: "Completed" },
                  { id: "all", label: "All" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setOrderFilter(chip.id)}
                  className={`px-2.5 py-1 rounded-md text-[12px] cursor-pointer transition-colors ${
                    orderFilter === chip.id
                      ? "bg-[#EFF8F7] text-[#0B6E75] font-semibold border border-[#0B6E75]/30"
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
              placeholder={isGlobalMode ? "Search patient, MRN, or test..." : "Search test, panel, or ref #..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-8 pr-3 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
            />
          </div>

          <select
            aria-label="Filter by clinician"
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            style={{ ...COMPACT_SELECT_STYLE, minWidth: 150 }}
            className="rounded-md border border-slate-200 bg-white text-slate-700"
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
        <div className="overflow-visible">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide bg-slate-50/40">
                {isGlobalMode && <th className="py-2.5 px-5">Patient</th>}
                <th className={`py-2.5 ${isGlobalMode ? "px-4" : "px-5"}`}>Panel &amp; Flagged Values</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Date</th>
                <th className="py-2.5 px-4">Interpretation</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredResults.length === 0 ? (
                <tr>
                  <td colSpan={isGlobalMode ? 5 : 4} className="py-12 text-center text-slate-400 text-[13px]">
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
                        <td className="py-3 px-5 align-top">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/patients/${pat.id}`);
                            }}
                            className="font-medium text-slate-900 hover:text-[#0B6E75] hover:underline text-left cursor-pointer"
                          >
                            {pat.name}
                          </button>
                          <div className="text-[11.5px] text-slate-500 tabular-nums mt-0.5">
                            {pat.mrn}
                          </div>
                        </td>
                      )}

                      <td className={`py-3 ${isGlobalMode ? "px-4" : "px-5"} align-top`}>
                        <div className="font-medium text-slate-800">
                          {getOrderLabName(order)}
                        </div>
                        <div className="text-[12px] text-slate-500 mt-0.5">
                          {testList.slice(0, 2).join(", ")}
                          {testList.length > 2 ? ` +${testList.length - 2} more` : ""}
                        </div>
                        {abnormalVals.length > 0 && (
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[11.5px] text-rose-700 font-medium">
                            {abnormalVals.slice(0, 3).map((v, idx) => (
                              <span key={idx}>
                                {v.parameter}: {v.value}
                                {v.unit ? ` ${v.unit}` : ""} ({v.interpretation})
                              </span>
                            ))}
                            {abnormalVals.length > 3 && (
                              <span className="text-rose-500">+{abnormalVals.length - 3} more</span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top text-slate-600 whitespace-nowrap tabular-nums">
                        {dateLabel}
                      </td>

                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[12px] font-semibold ${
                              abnormalVals.length > 0 ? "text-rose-600" : "text-slate-700"
                            }`}
                          >
                            {abnormalVals.length > 0 ? "Abnormal" : "Normal"}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={`text-[11.5px] ${
                              isSigned ? "text-emerald-700 font-medium" : "text-amber-700"
                            }`}
                          >
                            {isSigned ? "Reviewed" : "Unsigned"}
                          </span>
                        </div>
                      </td>

                      <td
                        className="py-3 px-5 align-top text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2 labs-menu-wrap relative">
                          {!isSigned && (
                            <button
                              type="button"
                              disabled={busyReviewId === order.id}
                              onClick={() => handleReviewOrder(order)}
                              className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer disabled:opacity-50"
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
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                          >
                            <MoreHorizontal size={16} />
                          </button>

                          {openMenuId === order.id && (
                            <div
                              style={{ display: "flex", flexDirection: "column", whiteSpace: "normal", minWidth: 176 }}
                              className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg z-50 py-1 text-left text-[12.5px]"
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
        <div className="overflow-visible">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide bg-slate-50/40">
                {isGlobalMode && <th className="py-2.5 px-5">Patient</th>}
                <th className={`py-2.5 ${isGlobalMode ? "px-4" : "px-5"}`}>Ordered Tests</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Ordered By &amp; Date</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={isGlobalMode ? 5 : 4} className="py-12 text-center text-slate-400 text-[13px]">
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
                  const statusTone =
                    st === "completed" || st === "resulted"
                      ? "text-emerald-700"
                      : st === "partial"
                      ? "text-[#0B6E75]"
                      : st === "reviewed"
                      ? "text-blue-700"
                      : "text-amber-700";

                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                      {isGlobalMode && (
                        <td className="py-3 px-5 align-top">
                          <button
                            type="button"
                            onClick={() => navigate(`/patients/${pat.id}`)}
                            className="font-medium text-slate-900 hover:text-[#0B6E75] hover:underline text-left cursor-pointer"
                          >
                            {pat.name}
                          </button>
                          <div className="text-[11.5px] text-slate-500 tabular-nums mt-0.5">
                            {pat.mrn}
                          </div>
                        </td>
                      )}

                      <td className={`py-3 ${isGlobalMode ? "px-4" : "px-5"} align-top`}>
                        <div className="space-y-0.5 text-slate-800">
                          {visibleTests.map((t, idx) => (
                            <div key={idx} className="flex items-center gap-1.5">
                              <span>{t}</span>
                              {(order.values || []).length > 0 && (
                                <Check size={12} className="text-emerald-600" />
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
                            className="text-[11.5px] text-[#0B6E75] hover:underline mt-0.5 cursor-pointer"
                          >
                            {expanded ? "Show less" : `+${testList.length - 2} more`}
                          </button>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="text-slate-800">{resolveClinician(order.author_id)}</div>
                        <div className="text-[11.5px] text-slate-500 tabular-nums mt-0.5">
                          {formatLabDate(order.ordered_date || order.created_at)} ·{" "}
                          <span className="font-mono">
                            #{order.lab_ref || `00020${order.id.slice(0, 3)}`}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <span className={`text-[12px] font-semibold capitalize ${statusTone}`}>
                          {order.status || "Pending"}
                        </span>
                      </td>

                      <td className="py-3 px-5 align-top text-right whitespace-nowrap">
                        {(() => {
                          const isDoneOrder = ["completed", "resulted", "reviewed", "signed"].includes(st);
                          const isSignedOrder = ["reviewed", "signed"].includes(st);
                          return (
                            <div className="inline-flex items-center gap-2.5 labs-menu-wrap relative">
                              {isDoneOrder ? (
                                <button
                                  type="button"
                                  onClick={() => setDrawerOrder(order)}
                                  className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                                >
                                  View Report
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedOrder(order);
                                    setViewMode("import_result");
                                  }}
                                  className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                                >
                                  {st === "partial" ? "Continue Entry" : "Enter Results"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMenuId(openMenuId === order.id ? null : order.id)
                                }
                                aria-label="More order actions"
                                className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                              >
                                <MoreHorizontal size={16} />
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
                        <h2 className="text-[15.5px] font-semibold text-slate-900">
                          {getOrderLabName(drawerOrder)}
                        </h2>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            isSigned
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {isSigned ? "Reviewed" : "Unsigned"}
                        </span>
                      </div>
                      <div className="text-[12.5px] text-slate-500 mt-1 tabular-nums">
                        {pat.name} · {pat.mrn} ·{" "}
                        {formatLabDate(drawerOrder.ordered_date || drawerOrder.created_at)} · Ref #
                        {drawerOrder.lab_ref || `00020${drawerOrder.id.slice(0, 3)}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerOrder(null)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
                    <table className="w-full text-left border-collapse text-[12.5px]">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                          <th className="py-2 pr-3">Parameter</th>
                          <th className="py-2 px-2">Result</th>
                          <th className="py-2 px-2">Reference</th>
                          <th className="py-2 pl-2 text-right">Flag</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {values.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-10 text-center text-slate-400">
                              No structured parameters entered yet.
                            </td>
                          </tr>
                        ) : (
                          values.map((v, idx) => {
                            const abn = ["low", "high", "abnormal"].includes(
                              (v.interpretation || "").toLowerCase()
                            );
                            return (
                              <tr key={idx} className={abn ? "bg-rose-50/40" : ""}>
                                <td className="py-2.5 pr-3 font-medium text-slate-800">
                                  {v.parameter || v.test_name}
                                </td>
                                <td
                                  className={`py-2.5 px-2 tabular-nums ${
                                    abn ? "text-rose-700 font-semibold" : "text-slate-900"
                                  }`}
                                >
                                  {v.value} {v.unit || ""}
                                </td>
                                <td className="py-2.5 px-2 text-slate-500 tabular-nums">
                                  {v.reference_range || "--"}
                                </td>
                                <td
                                  className={`py-2.5 pl-2 text-right font-semibold ${
                                    abn ? "text-rose-600" : "text-slate-500 font-normal"
                                  }`}
                                >
                                  {v.interpretation || "Normal"}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOrder(drawerOrder);
                          setViewMode("edit_lab_result");
                          setDrawerOrder(null);
                        }}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
                      >
                        <FileText size={13} />
                        <span>Edit Values</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPlotOrder(drawerOrder);
                          setDrawerOrder(null);
                        }}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
                      >
                        <TrendingUp size={13} />
                        <span>Trend</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => exportOrderAsPdf(drawerOrder, pat.obj, staff)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
                      >
                        <Download size={13} />
                        <span>PDF</span>
                      </button>
                    </div>

                    {!isSigned && (
                      <button
                        type="button"
                        disabled={busyReviewId === drawerOrder.id}
                        onClick={() => handleReviewOrder(drawerOrder)}
                        className="h-8 px-4 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {busyReviewId === drawerOrder.id ? "Signing..." : "Approve & Sign"}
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
          <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-slate-900">Specimen Details</h3>
              <button
                type="button"
                onClick={() => setSpecimenOrder(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-[12.5px]">
              <div>
                <label className="text-[11.5px] text-slate-500 block mb-1">Date</label>
                <input
                  type="date"
                  value={specimenData.date}
                  onChange={(e) => setSpecimenData({ ...specimenData, date: e.target.value })}
                  className="w-full h-8 px-2 rounded-md border border-slate-200"
                />
              </div>
              <div>
                <label className="text-[11.5px] text-slate-500 block mb-1">Time</label>
                <input
                  type="time"
                  value={specimenData.time}
                  onChange={(e) => setSpecimenData({ ...specimenData, time: e.target.value })}
                  className="w-full h-8 px-2 rounded-md border border-slate-200"
                />
              </div>
            </div>
            <div className="text-[12.5px]">
              <label className="text-[11.5px] text-slate-500 block mb-1">Specimen Type</label>
              <select
                style={COMPACT_SELECT_STYLE}
                value={specimenData.type}
                onChange={(e) => setSpecimenData({ ...specimenData, type: e.target.value })}
                className="w-full rounded-md border border-slate-200 bg-white"
              >
                <option value="Blood (Serum)">Blood (Serum)</option>
                <option value="Blood (Whole EDTA)">Blood (Whole EDTA)</option>
                <option value="Blood (Plasma Citrate)">Blood (Plasma Citrate)</option>
                <option value="Urine (Spot)">Urine (Spot)</option>
              </select>
            </div>
            <div className="text-[12.5px]">
              <label className="text-[11.5px] text-slate-500 block mb-1">Tube / Container</label>
              <input
                type="text"
                value={specimenData.container}
                onChange={(e) => setSpecimenData({ ...specimenData, container: e.target.value })}
                className="w-full h-8 px-2.5 rounded-md border border-slate-200"
              />
            </div>
            <label className="flex items-center gap-2 text-[12.5px] text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                className="rounded text-[#0B6E75]"
                checked={specimenData.fasting}
                onChange={(e) => setSpecimenData({ ...specimenData, fasting: e.target.checked })}
              />
              <span>12-hour overnight fasting verified</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSpecimenOrder(null)}
                className="h-8 px-3 rounded-md border border-slate-200 text-[12.5px] text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpecimenOrder(null);
                  notify("Specimen details saved.");
                }}
                className="h-8 px-3.5 rounded-md bg-[#0B6E75] text-white text-[12.5px] font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* BARCODE LABEL MODAL */}
      {barcodeOrder && createPortal(
        <div className="fixed inset-0 z-[1200] bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-slate-900">Specimen Label</h3>
              <button
                type="button"
                onClick={() => setBarcodeOrder(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="border border-dashed border-slate-300 rounded-md p-3.5 bg-slate-50 font-mono text-[12px] space-y-1">
              <div className="font-bold text-slate-900">HEAL YOUR HEART CLINIC</div>
              <div>REF: {barcodeOrder.lab_ref || `00020${barcodeOrder.id.slice(0, 3)}`}</div>
              <div>TEST: {getOrderTests(barcodeOrder)[0] || barcodeOrder.name}</div>
              <div className="pt-2 text-center tracking-[4px] font-bold">
                |||| | ||||| || |||||| | |||
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBarcodeOrder(null)}
                className="h-8 px-3 rounded-md border border-slate-200 text-[12px] text-slate-700 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  window.print();
                  setBarcodeOrder(null);
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] text-white text-[12px] font-semibold cursor-pointer"
              >
                <Printer size={13} />
                <span>Print Label</span>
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
