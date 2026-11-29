import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Eye,
  FileText,
  MoreHorizontal,
  Paperclip,
  Plus,
  Printer,
  Search,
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
    return found ? found.name : "Doctor";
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
      if (q) {
        const pat = resolvePatient(o);
        const hay = `${pat.name} ${pat.mrn} ${o.name || ""} ${o.result || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resultedOrders, providerFilter, resultFilter, searchQuery, patientMap]);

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
      if (q) {
        const pat = resolvePatient(o);
        const hay = `${pat.name} ${pat.mrn} ${o.name || ""} ${o.lab_ref || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [imageOrders, providerFilter, orderFilter, searchQuery, patientMap]);

  async function handleQuickReview(order: Row) {
    setBusyReviewId(order.id);
    try {
      await api(`/orders/${order.id}/review`, "POST", {
        version: order.version,
        notes_lab_patient: order.notes_lab_patient || "",
        notes_intra_office: order.notes_intra_office || "",
      });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      notify("Image report reviewed and signed.");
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
    if (!window.confirm(`Delete "${order.name}"?`)) return;
    try {
      await api(`/records/orders/${order.id}`, "DELETE");
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      notify("Image record deleted.");
    } catch (err: any) {
      notify(err?.message || "Failed to delete image record.");
    }
  }

  function invalidateOrders() {
    queryClient.invalidateQueries({ queryKey: ["orders"] });
  }

  if (viewMode !== "list") {
    return (
      <div className="max-w-[1380px] mx-auto bg-white border border-slate-200 rounded-lg p-5">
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
              notify("Image order created.");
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
              notify("Image order updated.");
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
              notify("Image result saved.");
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
    <div className="max-w-[1380px] mx-auto bg-white border border-slate-200 rounded-lg overflow-visible">
      {/* Header + Inline Tabs + Action Buttons */}
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-5">
          <h1 className="text-[17px] font-semibold text-slate-900 tracking-tight">Images</h1>
          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-md">
            <button
              type="button"
              onClick={() => setActiveTab("results")}
              className={`px-3 py-1 rounded text-[12.5px] font-medium transition-colors cursor-pointer ${
                activeTab === "results"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Image Results
              {resultCounts.unsigned > 0 && (
                <span className="ml-1.5 text-[11.5px] text-amber-700 font-semibold">
                  ({resultCounts.unsigned} unsigned)
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className={`px-3 py-1 rounded text-[12.5px] font-medium transition-colors cursor-pointer ${
                activeTab === "orders"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Image Orders
              {pendingOrders.length > 0 && (
                <span className="ml-1.5 text-[11.5px] text-slate-500">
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
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium cursor-pointer"
          >
            <Plus size={14} />
            <span>Image Order</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedOrder(null);
              setViewMode("add_result");
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
          >
            <Plus size={14} />
            <span>Log Result</span>
          </button>
        </div>
      </div>

      {/* Filter Row */}
      <div className="px-5 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
        {activeTab === "results" ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "unsigned", label: `Unsigned (${resultCounts.unsigned})` },
                { id: "abnormal", label: `Abnormal (${resultCounts.abnormal})` },
                { id: "reviewed", label: `Reviewed (${resultCounts.reviewed})` },
                { id: "all", label: `All (${resultCounts.all})` },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setResultFilter(pill.id)}
                className={`px-2.5 py-1 rounded text-[12px] font-medium transition-colors cursor-pointer ${
                  resultFilter === pill.id
                    ? "bg-[#0B6E75]/10 text-[#0B6E75] border border-[#0B6E75]/30"
                    : "text-slate-600 hover:bg-slate-100 border border-transparent"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "pending_partial", label: "Pending / Partial" },
                { id: "pending", label: "Pending" },
                { id: "completed", label: "Completed" },
                { id: "all", label: "All" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setOrderFilter(pill.id)}
                className={`px-2.5 py-1 rounded text-[12px] font-medium transition-colors cursor-pointer ${
                  orderFilter === pill.id
                    ? "bg-[#0B6E75]/10 text-[#0B6E75] border border-[#0B6E75]/30"
                    : "text-slate-600 hover:bg-slate-100 border border-transparent"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        )}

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
                    ? "Search patient, MRN, ref #..."
                    : "Search patient, MRN, or study..."
                  : activeTab === "orders"
                  ? "Search study or ref #..."
                  : "Search study or impression..."
              }
              className="h-8 pl-8 pr-3 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-800 placeholder:text-slate-400 w-56 focus:outline-none focus:border-[#0B6E75]"
            />
          </div>

          <select
            style={IMAGE_COMPACT_SELECT_STYLE}
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#0B6E75]"
          >
            <option value="all">All Clinicians</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* TAB 1: IMAGE RESULTS TABLE */}
      {activeTab === "results" && (
        <div className="overflow-visible">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide bg-slate-50/40">
                {isGlobalMode && <th className="py-2.5 px-5">Patient</th>}
                <th className={`py-2.5 ${isGlobalMode ? "px-4" : "px-5"}`}>
                  Study &amp; Key Impression
                </th>
                <th className="py-2.5 px-4 whitespace-nowrap">Date</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredResults.length === 0 ? (
                <tr>
                  <td
                    colSpan={isGlobalMode ? 5 : 4}
                    className="py-12 text-center text-slate-400 text-[13px]"
                  >
                    No image results match the current filter.
                  </td>
                </tr>
              ) : (
                filteredResults.map((order) => {
                  const pat = resolvePatient(order);
                  const modality = getImageModality(order);
                  const abnormal = isImageAbnormal(order);
                  const isSigned = ["reviewed", "signed"].includes(
                    (order.status || "").toLowerCase()
                  );
                  const docsCount = Array.isArray(order.documents) ? order.documents.length : 0;

                  return (
                    <tr
                      key={order.id}
                      onClick={() => setDrawerOrder(order)}
                      className="hover:bg-slate-50/70 cursor-pointer transition-colors"
                    >
                      {isGlobalMode && (
                        <td
                          className="py-3 px-5 align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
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
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10.5px] font-semibold">
                            {modality}
                          </span>
                          <span className="font-medium text-slate-900">{order.name}</span>
                          {docsCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] text-[#0B6E75]">
                              <Paperclip size={11} />
                              <span>{docsCount}</span>
                            </span>
                          )}
                        </div>
                        {order.result && (
                          <div className="text-[12px] text-slate-500 mt-0.5 line-clamp-1">
                            {order.result}
                          </div>
                        )}
                        {order.notes_lab_patient && (
                          <div className="text-[11.5px] text-slate-400 mt-0.5 line-clamp-1">
                            Note: {order.notes_lab_patient}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top text-slate-600 whitespace-nowrap tabular-nums">
                        {formatImageDate(order.ordered_date || order.created_at)}
                      </td>

                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[12px] font-semibold ${
                              abnormal ? "text-rose-600" : "text-slate-700"
                            }`}
                          >
                            {abnormal ? "Abnormal" : "Normal"}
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
                        <div className="inline-flex items-center gap-2 images-menu-wrap relative">
                          {!isSigned && (
                            <button
                              type="button"
                              disabled={busyReviewId === order.id}
                              onClick={() => handleQuickReview(order)}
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
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                whiteSpace: "normal",
                                minWidth: 180,
                              }}
                              className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg z-50 py-1 text-left text-[12.5px]"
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
                                View Report &amp; Scan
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
                                {isSigned ? "Add Addendum / Amend" : "Edit Result / Upload"}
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
                                Print Summary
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
                                    Delete Result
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
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide bg-slate-50/40">
                {isGlobalMode && <th className="py-2.5 px-5">Patient</th>}
                <th className={`py-2.5 ${isGlobalMode ? "px-4" : "px-5"}`}>Ordered Studies</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Ordered By &amp; Date</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={isGlobalMode ? 5 : 4}
                    className="py-12 text-center text-slate-400 text-[13px]"
                  >
                    No image orders match the current filter.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const pat = resolvePatient(order);
                  const modality = getImageModality(order);
                  const studies = parseImageStudies(order);
                  const st = (order.status || "Pending").toLowerCase();
                  const statusTone =
                    st === "completed" || st === "resulted"
                      ? "text-emerald-700"
                      : st === "partial"
                      ? "text-[#0B6E75]"
                      : st === "reviewed"
                      ? "text-blue-700"
                      : st === "expired"
                      ? "text-slate-400"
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
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10.5px] font-semibold">
                            {modality}
                          </span>
                          <span className="font-medium text-slate-800">{order.name}</span>
                        </div>
                        {studies.length > 1 && (
                          <div className="text-[11.5px] text-slate-500 mt-0.5">
                            {studies.slice(0, 2).map((s) => s.test_name.split("[")[0].trim()).join(", ")}
                            {studies.length > 2 ? ` +${studies.length - 2} more` : ""}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="text-slate-800">
                          {resolveClinician(order.author_id, order.ordered_by)}
                        </div>
                        <div className="text-[11.5px] text-slate-500 tabular-nums mt-0.5">
                          {formatImageDate(order.ordered_date || order.created_at)} ·{" "}
                          <span className="font-mono">
                            #{order.lab_ref || `00009${order.id.slice(0, 3)}`}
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
                            <div className="inline-flex items-center gap-2.5 images-menu-wrap relative">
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
                                    setViewMode("edit_result");
                                  }}
                                  className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                                >
                                  {st === "partial" ? "Continue Entry" : "Enter Result"}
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
                                  style={{
                                    display: "flex",
                                    flexDirection: "column",
                                    whiteSpace: "normal",
                                    minWidth: 185,
                                  }}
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
                                        View Report &amp; Scan
                                      </button>
                                      {!isSignedOrder && (
                                        <button
                                          type="button"
                                          style={{ display: "block", width: "100%" }}
                                          onClick={() => handleQuickReview(order)}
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
                                          setViewMode("edit_result");
                                          setOpenMenuId(null);
                                        }}
                                        className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        {isSignedOrder ? "Add Addendum / Amend" : "Edit Result"}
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
                                        Print Requisition / Summary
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
                                        onClick={() => handleUpdateOrderStatus(order, "Completed")}
                                        className="px-3 py-1.5 text-left text-emerald-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Mark Completed
                                      </button>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => handleUpdateOrderStatus(order, "Expired")}
                                        className="px-3 py-1.5 text-left text-amber-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Mark Expired
                                      </button>
                                      <button
                                        type="button"
                                        style={{ display: "block", width: "100%" }}
                                        onClick={() => handleDeleteOrder(order)}
                                        className="px-3 py-1.5 text-left text-rose-600 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Delete Order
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

      {/* CLEAN SLIDE-OVER IMAGE REPORT DRAWER */}
      {drawerOrder &&
        createPortal(
          <div
            data-testid="image-report-drawer"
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
                const abnormal = isImageAbnormal(drawerOrder);
                const docs: Row[] = drawerOrder.documents || [];

                return (
                  <>
                    <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-[15.5px] font-semibold text-slate-900">
                            {drawerOrder.name}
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
                          {formatImageDate(drawerOrder.ordered_date || drawerOrder.created_at)}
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

                    <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-[13px]">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                          Diagnostic Impression ({abnormal ? "Abnormal" : "Normal"})
                        </div>
                        <div
                          className={`p-3 rounded-md border leading-relaxed font-medium ${
                            abnormal
                              ? "bg-rose-50/50 border-rose-200 text-rose-950"
                              : "bg-slate-50 border-slate-200 text-slate-800"
                          }`}
                        >
                          {drawerOrder.result || "No impression text recorded yet."}
                        </div>
                      </div>

                      {drawerOrder.notes_intra_office && (
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                            Technical Findings &amp; Internal Notes
                          </div>
                          <div className="p-3 rounded-md border border-slate-200 bg-white text-slate-700 whitespace-pre-wrap text-[12.5px]">
                            {drawerOrder.notes_intra_office}
                          </div>
                        </div>
                      )}

                      {drawerOrder.notes_lab_patient && (
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                            Note to Patient
                          </div>
                          <div className="p-3 rounded-md border border-slate-200 bg-white text-slate-700 text-[12.5px]">
                            {drawerOrder.notes_lab_patient}
                          </div>
                        </div>
                      )}

                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                          Attachments ({docs.length})
                        </div>
                        {docs.length === 0 ? (
                          <div className="text-[12.5px] text-slate-400">
                            No scan PDF or image file attached.
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {docs.map((d) => (
                              <div
                                key={d.id}
                                className="flex items-center justify-between px-3 py-2 rounded border border-slate-200 bg-slate-50/60 text-[12.5px]"
                              >
                                <span className="flex items-center gap-2 font-medium text-slate-800 truncate">
                                  <FileText size={14} className="text-[#0B6E75] shrink-0" />
                                  <span className="truncate">{d.title || d.filename}</span>
                                </span>
                                {d.size > 0 ? (
                                  <a
                                    href={`/api/documents/${d.id}/download`}
                                    download={d.filename}
                                    className="text-[12px] text-[#0B6E75] font-medium hover:underline shrink-0"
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

                    <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(drawerOrder);
                            setViewMode("viewer");
                            setDrawerOrder(null);
                          }}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
                        >
                          <Eye size={13} />
                          <span>Full Report Viewer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(drawerOrder);
                            setViewMode("edit_result");
                            setDrawerOrder(null);
                          }}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
                        >
                          <Upload size={13} />
                          <span>Edit / Upload</span>
                        </button>
                      </div>

                      {!isSigned && (
                        <button
                          type="button"
                          disabled={busyReviewId === drawerOrder.id}
                          onClick={() => handleQuickReview(drawerOrder)}
                          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Check size={14} />
                          <span>
                            {busyReviewId === drawerOrder.id ? "Signing..." : "Approve & Sign"}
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
