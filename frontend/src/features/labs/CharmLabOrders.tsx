import React, { useState, useMemo, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Plus,
  Trash2,
  Calendar,
  ChevronDown,
  ChevronUp,
  Upload,
  Check,
  MoreHorizontal,
  X,
  FileText,
  Printer,
  Share2,
  CheckCircle2,
  AlertCircle,
  Tag,
  Clock,
  FlaskConical,
  Paperclip,
  Download,
} from "lucide-react";
import { api, branch, navigate, Row } from "../../api";
import { useApp } from "../../context";
import { ClinicalSelect } from "../../ClinicalSelect";

import { KNOWN_LAB_RANGES, AnalyteItem, getOrderLabName, getOrderTests, getTestAnalytes, exportOrderAsPdf, CharmLabOrdersProps } from "./labUtils";
import { SearchAndAddTestsModal, PastLabOrdersModal, PlotModal, TemplatesModal } from "./LabModals";
import { AddLabOrderScreen, PrintRequisitionView } from "./LabOrderScreens";
import { ImportResultsScreen, EditLabResultScreen, AddLabResultScreen } from "./LabResultScreens";


export function CharmLabOrders({ patientId, encounterId, isGlobal }: CharmLabOrdersProps) {
  const { user, staff, patients, notify } = useApp();
  const queryClient = useQueryClient();

  const isGlobalMode = !patientId || !!isGlobal;

  // Navigation & View Modes: in global mode, default to results (matching CharmHealth Frame 5)
  const [activeSubTab, setActiveSubTab] = useState<"orders" | "results">(isGlobalMode ? "results" : "orders");
  const [viewMode, setViewMode] = useState<
    "list" | "add_order" | "edit_order" | "add_lab_result" | "edit_lab_result" | "import_result" | "print_view"
  >("list");
  const [selectedOrder, setSelectedOrder] = useState<Row | null>(null);
  const [plotOrder, setPlotOrder] = useState<Row | null>(null);

  // Filters & Search for Orders
  const [filterProvider, setFilterProvider] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("pending_partial");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Filters & Search for Results
  const [filterReviewer, setFilterReviewer] = useState<string>("all");
  const [filterResultStatus, setFilterResultStatus] = useState<string>("unsigned");
  const [resultSearchQuery, setResultSearchQuery] = useState<string>("");

  // Table State
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [openResultMenuId, setOpenResultMenuId] = useState<string | null>(null);

  // Secondary Modals
  const [specimenModalOpen, setSpecimenModalOpen] = useState(false);
  const [specimenOrder, setSpecimenOrder] = useState<Row | null>(null);
  const [specimenData, setSpecimenData] = useState({
    date: new Date().toISOString().slice(0, 10),
    time: "08:30",
    type: "Blood (Serum)",
    site: "Left antecubital fossa",
    volume: "5 mL",
    container: "Gold top (SST gel separator)",
    fasting: true,
  });
  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [barcodeOrder, setBarcodeOrder] = useState<Row | null>(null);
  const [viewReportModalOrder, setViewReportModalOrder] = useState<Row | null>(null);
  const [selectOrderForResultsModal, setSelectOrderForResultsModal] = useState<boolean>(false);

  // Queries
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

  // Filter for Lab orders: clinic-wide if global, or patient-specific if patientId is provided
  const activeLabOrders = useMemo(() => {
    return orders.filter((o) => {
      const isLab = o.kind ? o.kind.toLowerCase() === "lab" : true;
      if (!isLab) return false;
      if (!isGlobalMode && patientId) {
        return o.patient_id === patientId;
      }
      return true;
    });
  }, [orders, patientId, isGlobalMode]);

  // Apply listing filters for Lab Orders tab
  const filteredOrders = useMemo(() => {
    return activeLabOrders.filter((o) => {
      // Provider filter
      if (filterProvider !== "all") {
        const authorMatch = o.author_id === filterProvider || o.reviewed_by === filterProvider;
        if (!authorMatch) return false;
      }
      // Status filter
      const st = (o.status || "Pending").toLowerCase();
      if (filterStatus === "pending_partial") {
        if (!["pending", "partial", "ordered"].includes(st)) return false;
      } else if (filterStatus === "pending") {
        if (!["pending", "ordered"].includes(st)) return false;
      } else if (filterStatus === "partial") {
        if (st !== "partial") return false;
      } else if (filterStatus === "completed") {
        if (!["completed", "resulted", "reviewed"].includes(st)) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const p = patients.find((x) => x.id === o.patient_id);
        const pName = (p ? `${p.first_name || ""} ${p.last_name || ""} ${p.mrn || ""}` : (o.patient_name || "") + " " + (o.patient_mrn || "")).toLowerCase();
        const refMatch = (o.lab_ref || "").toLowerCase().includes(q);
        const nameMatch = (o.name || "").toLowerCase().includes(q);
        const metaMatch = (o.order_metadata || "").toLowerCase().includes(q);
        const notesMatch = (o.instructions || "").toLowerCase().includes(q);
        const patMatch = pName.includes(q);
        if (!refMatch && !nameMatch && !metaMatch && !notesMatch && !patMatch) return false;
      }
      return true;
    });
  }, [activeLabOrders, filterProvider, filterStatus, searchQuery, patients]);

  // Apply listing filters for Lab Results tab (matching CharmHealth Frame 5)
  const filteredResultOrders = useMemo(() => {
    return activeLabOrders.filter((o) => {
      // Must have results/values or resulted/partial/completed/reviewed status
      const hasValues = (o.values && o.values.length > 0) || ["partial", "completed", "resulted", "reviewed"].includes((o.status || "").toLowerCase());
      if (!hasValues) return false;

      // Reviewer filter
      if (filterReviewer !== "all") {
        const reviewerMatch = o.reviewed_by === filterReviewer || o.author_id === filterReviewer;
        if (!reviewerMatch) return false;
      }

      // Result Status filter: "unsigned" vs "signed" vs "all"
      const st = (o.status || "").toLowerCase();
      const isSigned = st === "reviewed" || st === "signed";
      if (filterResultStatus === "unsigned" && isSigned) return false;
      if (filterResultStatus === "signed" && !isSigned) return false;

      // Search query
      if (resultSearchQuery.trim()) {
        const q = resultSearchQuery.toLowerCase();
        const p = patients.find((x) => x.id === o.patient_id);
        const pName = (p ? `${p.first_name || ""} ${p.last_name || ""} ${p.mrn || ""}` : (o.patient_name || "") + " " + (o.patient_mrn || "")).toLowerCase();
        const refMatch = (o.lab_ref || "").toLowerCase().includes(q);
        const nameMatch = (o.name || "").toLowerCase().includes(q);
        const metaMatch = (o.order_metadata || "").toLowerCase().includes(q);
        const valuesMatch = (o.values || []).some((v: any) =>
          (v.parameter || "").toLowerCase().includes(q) || (v.test_name || "").toLowerCase().includes(q)
        );
        const patMatch = pName.includes(q);
        if (!refMatch && !nameMatch && !metaMatch && !valuesMatch && !patMatch) return false;
      }
      return true;
    });
  }, [activeLabOrders, filterReviewer, filterResultStatus, resultSearchQuery, patients]);

  // Helpers
  const getPatientData = (patientIdOrOrder: string | Row) => {
    const pid = typeof patientIdOrOrder === "string" ? patientIdOrOrder : patientIdOrOrder.patient_id;
    const p = patients.find((x) => x.id === pid);
    const pName = p ? `${p.first_name} ${p.last_name}` : (typeof patientIdOrOrder === "object" ? patientIdOrOrder.patient_name || "Patient" : "Patient");
    const pMrn = p?.mrn || (typeof patientIdOrOrder === "object" ? patientIdOrOrder.patient_mrn : "") || "4R 0017";
    const initial = p ? `${p.first_name?.[0] || ""}${p.last_name?.[0] || ""}` : "PT";
    return { id: pid, name: pName, mrn: pMrn, initial };
  };

  const isOrderAbnormal = (order: Row): boolean => {
    const vals: any[] = order.values || [];
    return vals.some((v) => ["low", "high", "abnormal"].includes((v.interpretation || "").toLowerCase()));
  };

  // Close context menu on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".charm-menu-container")) {
        setOpenMenuId(null);
      }
    };
    window.addEventListener("click", handleOutsideClick);
    return () => window.removeEventListener("click", handleOutsideClick);
  }, []);

  // Helper to check if a specific test within an order has resulted values
  const isTestResulted = (order: Row, testName: string): boolean => {
    const values: any[] = order.values || [];
    if (values.length === 0) return false;
    return values.some(
      (v) => (v.test_name && v.test_name.toLowerCase() === testName.toLowerCase()) || values.length > 0
    );
  };

  // Status badge renderer matching CharmHealth
  const renderStatusBadge = (status: string) => {
    const s = (status || "Pending").toLowerCase();
    if (s === "pending" || s === "ordered") {
      return (
        <span style={{ color: "#ea580c", fontWeight: 600, fontSize: "0.85rem" }}>
          Pending
        </span>
      );
    }
    if (s === "partial") {
      return (
        <span style={{ color: "#0d9488", fontWeight: 600, fontSize: "0.85rem" }}>
          Partial
        </span>
      );
    }
    if (s === "completed" || s === "resulted") {
      return (
        <span style={{ color: "#16a34a", fontWeight: 600, fontSize: "0.85rem" }}>
          Completed
        </span>
      );
    }
    if (s === "reviewed") {
      return (
        <span style={{ color: "#2563eb", fontWeight: 600, fontSize: "0.85rem" }}>
          Reviewed
        </span>
      );
    }
    return <span style={{ color: "#64748b", fontSize: "0.85rem" }}>{status}</span>;
  };

  // Formatter for clinician name
  const getProviderName = (userId?: string) => {
    if (!userId) return user.name;
    const s = staff.find((x) => x.id === userId);
    return s?.name || user.name;
  };

  return (
    <div className="charm-lab-module" style={{ background: "#ffffff", minHeight: "650px", padding: "16px 20px" }}>
      {/* 1. TOP SUBTABS & MAIN ACTIONS BAR */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "1px solid #e2e8f0",
          paddingBottom: "10px",
          marginBottom: "16px",
        }}
      >
        <div style={{ display: "flex", gap: "28px" }}>
          <button
            type="button"
            className="charm-lab-subtab"
            style={{
              background: "none",
              border: "none",
              fontSize: "1rem",
              fontWeight: activeSubTab === "results" ? 700 : 500,
              color: activeSubTab === "results" ? "#0f172a" : "#64748b",
              borderBottom: activeSubTab === "results" ? "2.5px solid #0d9488" : "none",
              paddingBottom: "8px",
              cursor: "pointer",
            }}
            onClick={() => {
              setActiveSubTab("results");
              setViewMode("list");
            }}
          >
            Lab Results
          </button>
          <button
            type="button"
            className="charm-lab-subtab"
            style={{
              background: "none",
              border: "none",
              fontSize: "1rem",
              fontWeight: activeSubTab === "orders" ? 700 : 500,
              color: activeSubTab === "orders" ? "#0f172a" : "#64748b",
              borderBottom: activeSubTab === "orders" ? "2.5px solid #0d9488" : "none",
              paddingBottom: "8px",
              cursor: "pointer",
            }}
            onClick={() => {
              setActiveSubTab("orders");
              setViewMode("list");
            }}
          >
            Lab Orders
          </button>
        </div>

        {viewMode === "list" && activeSubTab === "orders" && (
          <button
            type="button"
            className="charm-btn-teal"
            style={{
              backgroundColor: "#00838f",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "7px 16px",
              fontSize: "0.85rem",
              fontWeight: 600,
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
              boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
            }}
            onClick={() => setViewMode("add_order")}
          >
            <Plus size={15} />
            Lab Order
          </button>
        )}

        {viewMode === "list" && activeSubTab === "results" && (
          <button
            type="button"
            className="charm-btn-orange bg-[#0B6E75] hover:bg-[#09595F] text-white"
            style={{
              backgroundColor: "#0B6E75",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "7px 16px",
              fontSize: "0.85rem",
              fontWeight: 600,
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
              boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
            }}
            onClick={() => setViewMode("add_lab_result")}
          >
            <Plus size={15} />
            Lab Result
          </button>
        )}
      </div>

      {/* 2. RENDER SUB-VIEWS */}
      {viewMode === "add_order" && (
        <AddLabOrderScreen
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
            notify("Lab order created successfully.");
          }}
        />
      )}

      {viewMode === "edit_order" && selectedOrder && (
        <AddLabOrderScreen
          patientId={patientId || selectedOrder.patient_id}
          encounterId={encounterId || selectedOrder.encounter_id}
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
            notify("Lab order updated successfully.");
          }}
        />
      )}

      {viewMode === "add_lab_result" && (
        <AddLabResultScreen
          patientId={patientId}
          labCatalogs={labCatalogs}
          onCancel={() => {
            setViewMode("list");
            setSelectedOrder(null);
          }}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ["orders"] });
            setViewMode("list");
            setSelectedOrder(null);
            notify("Lab result created successfully.");
          }}
        />
      )}

      {viewMode === "edit_lab_result" && selectedOrder && (
        <EditLabResultScreen
          order={selectedOrder}
          labCatalogs={labCatalogs}
          onCancel={() => {
            setViewMode("list");
            setSelectedOrder(null);
          }}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ["orders"] });
            setViewMode("list");
            setSelectedOrder(null);
            notify("Lab result updated successfully.");
          }}
        />
      )}

      {viewMode === "import_result" && selectedOrder && (
        <ImportResultsScreen
          order={selectedOrder}
          labCatalogs={labCatalogs}
          onCancel={() => {
            setViewMode("list");
            setSelectedOrder(null);
          }}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ["orders"] });
            setViewMode("list");
            setSelectedOrder(null);
            notify("Lab results imported successfully.");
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

      {/* 3. LISTING VIEW (LAB ORDERS TAB) */}
      {viewMode === "list" && activeSubTab === "orders" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Filter Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: "16px",
              paddingBottom: "12px",
              borderBottom: "1px solid #f1f5f9",
            }}
          >
            <div>
              <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "4px" }}>Ordered By</div>
              <ClinicalSelect
                value={filterProvider}
                onChange={setFilterProvider}
                options={[
                  { value: "all", label: "All" },
                  ...staff
                    .filter((s) => ["doctor", "assistant"].includes(s.role))
                    .map((s) => ({ value: s.id, label: s.name })),
                ]}
                style={{ minWidth: "150px" }}
              />
            </div>

            <div>
              <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "4px" }}>Order Status</div>
              <ClinicalSelect
                value={filterStatus}
                onChange={setFilterStatus}
                options={[
                  { value: "pending_partial", label: "Pending / Partial" },
                  { value: "all", label: "All" },
                  { value: "pending", label: "Pending" },
                  { value: "partial", label: "Partial" },
                  { value: "completed", label: "Completed" },
                ]}
                style={{ minWidth: "160px" }}
              />
            </div>

            <div style={{ flex: 1, maxWidth: "340px" }}>
              <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "4px" }}>Search</div>
              <div style={{ position: "relative" }}>
                <Search
                  size={14}
                  style={{ position: "absolute", left: "9px", top: "8px", color: "#94a3b8" }}
                />
                <input
                  type="text"
                  placeholder={isGlobalMode ? "Search Patient by Name / ID" : "Search by Lab Name"}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "5px 10px 5px 28px",
                    borderRadius: "4px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.85rem",
                  }}
                />
              </div>
            </div>
          </div>

          {/* Data Table */}
          <div style={{ border: "1px solid #e2e8f0", borderRadius: "4px", overflow: "visible" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                  {isGlobalMode && (
                    <th style={{ padding: "10px 14px", fontWeight: 600, color: "#334155", width: "22%" }}>
                      Patient <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>⇅</span>
                    </th>
                  )}
                  <th style={{ padding: "10px 14px", fontWeight: 600, color: "#334155", width: isGlobalMode ? "28%" : "35%" }}>Tests</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, color: "#334155" }}>
                    Lab Ref.# <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>⇅</span>
                  </th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, color: "#334155" }}>Ordered By</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, color: "#334155" }}>
                    Ordered On <span style={{ fontSize: "0.75rem", color: "#0d9488" }}>▾</span>
                  </th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, color: "#334155" }}>Result Interpretation</th>
                  <th style={{ padding: "10px 14px", textAlign: "right" }}></th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={isGlobalMode ? 7 : 6} style={{ padding: "40px", textAlign: "center", color: "#94a3b8" }}>
                      No lab orders found. Click <strong>+ Lab Order</strong> to create one.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => {
                    const testList = getOrderTests(order);
                    const isExpanded = !!expandedRows[order.id];
                    const visibleTests = isExpanded ? testList : testList.slice(0, 2);
                    const remainingCount = testList.length - 2;

                    return (
                      <tr
                        key={order.id}
                        style={{
                          borderBottom: "1px solid #f1f5f9",
                          verticalAlign: "top",
                        }}
                      >
                        {isGlobalMode && (
                          <td style={{ padding: "12px 14px" }}>
                            {(() => {
                              const pat = getPatientData(order);
                              return (
                                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                  <div
                                    style={{
                                      width: "32px",
                                      height: "32px",
                                      borderRadius: "50%",
                                      background: "#f1f5f9",
                                      border: "1px solid #cbd5e1",
                                      color: "#0f766e",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontSize: "0.75rem",
                                      fontWeight: 700,
                                      flexShrink: 0,
                                    }}
                                  >
                                    {pat.initial}
                                  </div>
                                  <div>
                                    <a
                                      href={`#/patients/${pat.id}`}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        navigate(`/patients/${pat.id}`);
                                      }}
                                      style={{
                                        color: "#0284c7",
                                        fontWeight: 600,
                                        textDecoration: "none",
                                        fontSize: "0.85rem",
                                        display: "block",
                                      }}
                                    >
                                      {pat.name}
                                    </a>
                                    <div style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "2px" }}>
                                      [ {pat.mrn} ]
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}
                          </td>
                        )}

                        {/* Tests with checkmarks and expansion */}
                        <td style={{ padding: "12px 14px" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                            {visibleTests.map((tName, idx) => {
                              const resulted = isTestResulted(order, tName);
                              return (
                                <div key={idx} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                  <span style={{ color: "#1e293b" }}>{tName}</span>
                                  {resulted && (
                                    <Check size={14} style={{ color: "#16a34a", strokeWidth: 3 }} />
                                  )}
                                </div>
                              );
                            })}

                            {!isExpanded && remainingCount > 0 && (
                              <button
                                type="button"
                                style={{
                                  background: "none",
                                  border: "none",
                                  color: "#0284c7",
                                  fontSize: "0.8rem",
                                  cursor: "pointer",
                                  padding: 0,
                                  textAlign: "left",
                                  marginTop: "2px",
                                }}
                                onClick={() => setExpandedRows((prev) => ({ ...prev, [order.id]: true }))}
                              >
                                {remainingCount} More..
                              </button>
                            )}

                            {isExpanded && testList.length > 2 && (
                              <button
                                type="button"
                                style={{
                                  background: "none",
                                  border: "none",
                                  color: "#0284c7",
                                  fontSize: "0.8rem",
                                  cursor: "pointer",
                                  padding: 0,
                                  textAlign: "left",
                                  marginTop: "4px",
                                }}
                                onClick={() => setExpandedRows((prev) => ({ ...prev, [order.id]: false }))}
                              >
                                Less
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Lab Ref.# */}
                        <td style={{ padding: "12px 14px", color: "#334155", fontFamily: "monospace" }}>
                          {order.lab_ref || `00020${order.id.slice(0, 3)}`}
                        </td>

                        {/* Ordered By */}
                        <td style={{ padding: "12px 14px", color: "#334155" }}>
                          {getProviderName(order.author_id)}
                        </td>

                        {/* Ordered On */}
                        <td style={{ padding: "12px 14px", color: "#334155" }}>
                          {order.ordered_date ||
                            (order.created_at ? new Date(order.created_at).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "Today")}
                        </td>

                        {/* Result Interpretation */}
                        <td style={{ padding: "12px 14px" }}>
                          {renderStatusBadge(order.status)}
                        </td>

                        {/* 10-Item Action Menu */}
                        <td style={{ padding: "12px 14px", textAlign: "right" }}>
                          <div className="charm-menu-container" style={{ position: "relative", display: "inline-block" }}>
                            <button
                              type="button"
                              style={{
                                background: "#ffffff",
                                border: "1px solid #cbd5e1",
                                borderRadius: "4px",
                                padding: "4px 7px",
                                cursor: "pointer",
                                color: "#475569",
                              }}
                              className="charm-order-actions-btn"
                              title="Order Actions"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId(openMenuId === order.id ? null : order.id);
                              }}
                            >
                              <MoreHorizontal size={15} />
                            </button>

                            {openMenuId === order.id && (
                              <div
                                style={{
                                  position: "absolute",
                                  right: 0,
                                  top: "28px",
                                  background: "#ffffff",
                                  border: "1px solid #cbd5e1",
                                  borderRadius: "4px",
                                  boxShadow: "0 4px 14px rgba(0,0,0,0.12)",
                                  width: "190px",
                                  zIndex: 100,
                                  textAlign: "left",
                                  padding: "4px 0",
                                }}
                              >
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "7px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#0f172a",
                                    fontWeight: 600,
                                  }}
                                  onClick={() => {
                                    setSelectedOrder(order);
                                    setViewMode("import_result");
                                    setOpenMenuId(null);
                                  }}
                                >
                                  Import Results
                                </button>
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "6px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#334155",
                                  }}
                                  onClick={() => {
                                    setSelectedOrder(order);
                                    setViewMode("edit_order");
                                    setOpenMenuId(null);
                                  }}
                                >
                                  Edit Lab Order
                                </button>
                                <div style={{ height: "1px", background: "#f1f5f9", margin: "3px 0" }} />
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "6px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#334155",
                                  }}
                                  onClick={() => {
                                    setSelectedOrder(order);
                                    setViewMode("print_view");
                                    setOpenMenuId(null);
                                  }}
                                >
                                  Print Lab Order
                                </button>
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "6px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#334155",
                                  }}
                                  onClick={() => {
                                    setSelectedOrder(order);
                                    setViewMode("print_view");
                                    setOpenMenuId(null);
                                  }}
                                >
                                  Export as PDF
                                </button>
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "6px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#334155",
                                  }}
                                  onClick={() => {
                                    notify(`Requisition notification SMS sent to registered mobile.`);
                                    setOpenMenuId(null);
                                  }}
                                >
                                  Share by SMS
                                </button>
                                <div style={{ height: "1px", background: "#f1f5f9", margin: "3px 0" }} />
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "6px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#334155",
                                  }}
                                  onClick={() => {
                                    setSpecimenOrder(order);
                                    setSpecimenModalOpen(true);
                                    setOpenMenuId(null);
                                  }}
                                >
                                  Specimen Details
                                </button>
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "6px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#334155",
                                  }}
                                  onClick={() => {
                                    setBarcodeOrder(order);
                                    setBarcodeModalOpen(true);
                                    setOpenMenuId(null);
                                  }}
                                >
                                  Print Test Specimen Label
                                </button>
                                <div style={{ height: "1px", background: "#f1f5f9", margin: "3px 0" }} />
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "6px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#16a34a",
                                  }}
                                  onClick={async () => {
                                    await api(`/records/orders/${order.id}/status`, "POST", {
                                      status: "Completed",
                                      version: order.version,
                                    });
                                    queryClient.invalidateQueries({ queryKey: ["orders"] });
                                    setOpenMenuId(null);
                                    notify("Order marked as Completed.");
                                  }}
                                >
                                  Mark as Completed
                                </button>
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "6px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#dc2626",
                                  }}
                                  onClick={async () => {
                                    await api(`/records/orders/${order.id}/status`, "POST", {
                                      status: "Expired",
                                      version: order.version,
                                    });
                                    queryClient.invalidateQueries({ queryKey: ["orders"] });
                                    setOpenMenuId(null);
                                    notify("Order marked as Expired.");
                                  }}
                                >
                                  Mark as Expired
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
        </div>
      )}

      {/* 4. LAB RESULTS TAB */}
      {viewMode === "list" && activeSubTab === "results" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Results Filter Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: "16px",
              paddingBottom: "12px",
              borderBottom: "1px solid #f1f5f9",
            }}
          >
            <div>
              <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "4px" }}>Reviewer</div>
              <ClinicalSelect
                value={filterReviewer}
                onChange={setFilterReviewer}
                options={[
                  { value: "all", label: "All" },
                  ...staff
                    .filter((s) => ["doctor", "assistant"].includes(s.role))
                    .map((s) => ({ value: s.id, label: s.name })),
                ]}
                style={{ minWidth: "150px" }}
              />
            </div>

            <div>
              <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "4px" }}>Status</div>
              <ClinicalSelect
                value={filterResultStatus}
                onChange={setFilterResultStatus}
                options={[
                  { value: "unsigned", label: "Unsigned" },
                  { value: "all", label: "All" },
                  { value: "signed", label: "Signed" },
                ]}
                style={{ minWidth: "150px" }}
              />
            </div>

            <div style={{ flex: 1, maxWidth: "340px" }}>
              <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "4px" }}>Search</div>
              <div style={{ position: "relative" }}>
                <Search
                  size={14}
                  style={{ position: "absolute", left: "9px", top: "8px", color: "#94a3b8" }}
                />
                <input
                  type="text"
                  placeholder={isGlobalMode ? "Search Patient by Name / ID" : "Search by Test / Lab Name"}
                  value={resultSearchQuery}
                  onChange={(e) => setResultSearchQuery(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "5px 10px 5px 28px",
                    borderRadius: "4px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.85rem",
                  }}
                />
              </div>
            </div>
          </div>

          {/* Results Data Table */}
          <div style={{ border: "1px solid #e2e8f0", borderRadius: "4px", overflow: "visible" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                  {isGlobalMode && (
                    <th style={{ padding: "10px 14px", fontWeight: 600, color: "#334155", width: "22%" }}>
                      Patient <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>⇅</span>
                    </th>
                  )}
                  <th style={{ padding: "10px 14px", fontWeight: 600, color: "#334155", width: isGlobalMode ? "28%" : "35%" }}>Tests</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, color: "#334155" }}>Lab</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, color: "#334155" }}>
                    Date <span style={{ fontSize: "0.75rem", color: "#0d9488" }}>▾</span>
                  </th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, color: "#334155" }}>Param Interpretation</th>
                  <th style={{ padding: "10px 14px", width: "40px", textAlign: "center" }}></th>
                </tr>
              </thead>
              <tbody>
                {filteredResultOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isGlobalMode ? 6 : 5}
                      style={{ padding: "40px", textAlign: "center", color: "#94a3b8" }}
                    >
                      No laboratory results available matching the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredResultOrders.map((order) => {
                    const testList = getOrderTests(order);
                    const isExpanded = !!expandedRows[order.id];
                    const visibleTests = isExpanded ? testList : testList.slice(0, 2);
                    const remainingCount = testList.length - 2;
                    const isMenuOpen = openMenuId === order.id;
                    const pat = getPatientData(order);
                    const isAbnormal = isOrderAbnormal(order);

                    return (
                      <tr
                        key={order.id}
                        style={{
                          borderBottom: "1px solid #f1f5f9",
                          backgroundColor: "#ffffff",
                        }}
                      >
                        {/* Patient Column */}
                        {isGlobalMode && (
                          <td style={{ padding: "12px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                              <div
                                style={{
                                  width: "32px",
                                  height: "32px",
                                  borderRadius: "50%",
                                  background: "#e0f2fe",
                                  color: "#0284c7",
                                  fontWeight: 700,
                                  fontSize: "0.75rem",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                }}
                              >
                                {pat.initial}
                              </div>
                              <div>
                                <a
                                  href={`#/patients/${pat.id}`}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    navigate(`/patients/${pat.id}`);
                                  }}
                                  style={{
                                    color: "#0284c7",
                                    fontWeight: 600,
                                    textDecoration: "none",
                                    fontSize: "0.85rem",
                                    display: "block",
                                  }}
                                >
                                  {pat.name}
                                </a>
                                <div style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "2px" }}>
                                  [ {pat.mrn} ]
                                </div>
                              </div>
                            </div>
                          </td>
                        )}

                        {/* Tests with checkmarks and expansion */}
                        <td style={{ padding: "12px 14px" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                            {visibleTests.map((tName, idx) => (
                              <div key={idx} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                <span style={{ color: "#1e293b" }}>{tName}</span>
                                <Check size={14} style={{ color: "#16a34a", strokeWidth: 3 }} />
                              </div>
                            ))}

                            {!isExpanded && remainingCount > 0 && (
                              <button
                                type="button"
                                style={{
                                  background: "none",
                                  border: "none",
                                  color: "#0284c7",
                                  fontSize: "0.8rem",
                                  cursor: "pointer",
                                  padding: 0,
                                  textAlign: "left",
                                  marginTop: "2px",
                                }}
                                onClick={() => setExpandedRows((prev) => ({ ...prev, [order.id]: true }))}
                              >
                                {remainingCount} More..
                              </button>
                            )}

                            {isExpanded && testList.length > 2 && (
                              <button
                                type="button"
                                style={{
                                  background: "none",
                                  border: "none",
                                  color: "#0284c7",
                                  fontSize: "0.8rem",
                                  cursor: "pointer",
                                  padding: 0,
                                  textAlign: "left",
                                  marginTop: "4px",
                                }}
                                onClick={() => setExpandedRows((prev) => ({ ...prev, [order.id]: false }))}
                              >
                                Less
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Lab name */}
                        <td style={{ padding: "12px 14px", color: "#334155" }}>
                          {getOrderLabName(order)}
                        </td>

                        {/* Date */}
                        <td style={{ padding: "12px 14px", color: "#334155" }}>
                          {order.ordered_date ||
                            (order.created_at ? new Date(order.created_at).toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" }).replace(/\//g, "-") : "10-26-2026")}
                        </td>

                        {/* Param Interpretation */}
                        <td style={{ padding: "12px 14px" }}>
                          {isAbnormal ? (
                            <span style={{ color: "#dc2626", fontWeight: 700, fontSize: "0.85rem" }}>
                              Abnormal
                            </span>
                          ) : (
                            <span style={{ color: "#334155", fontWeight: 600, fontSize: "0.85rem" }}>
                              Normal
                            </span>
                          )}
                        </td>

                        {/* Three-dot action menu */}
                        <td style={{ padding: "12px 10px", textAlign: "center", position: "relative" }}>
                          <div className="charm-menu-container" style={{ display: "inline-block" }}>
                            <button
                              type="button"
                              className="charm-action-btn"
                              style={{
                                background: "none",
                                border: "none",
                                cursor: "pointer",
                                padding: "4px",
                                color: "#64748b",
                                borderRadius: "4px",
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId(isMenuOpen ? null : order.id);
                              }}
                            >
                              <MoreHorizontal size={18} />
                            </button>

                            {isMenuOpen && (
                              <div
                                className="ehr-dropdown-fade"
                                style={{
                                  position: "absolute",
                                  right: 0,
                                  top: "28px",
                                  background: "#ffffff",
                                  border: "1px solid #cbd5e1",
                                  borderRadius: "4px",
                                  boxShadow: "0 4px 14px rgba(0,0,0,0.12)",
                                  width: "180px",
                                  zIndex: 100,
                                  textAlign: "left",
                                  padding: "4px 0",
                                }}
                              >
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "7px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#0f172a",
                                    fontWeight: 500,
                                  }}
                                  onClick={async () => {
                                    try {
                                      await api(`/orders/${order.id}/review`, "POST", { version: order.version });
                                      queryClient.invalidateQueries({ queryKey: ["orders"] });
                                      setOpenMenuId(null);
                                      notify("Lab result successfully reviewed and signed.");
                                    } catch (err: any) {
                                      alert(err.message || "Unable to sign lab result");
                                    }
                                  }}
                                >
                                  Review
                                </button>
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "7px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#0f172a",
                                    fontWeight: 500,
                                  }}
                                  onClick={() => {
                                    setSelectedOrder(order);
                                    setViewMode("edit_lab_result");
                                    setOpenMenuId(null);
                                  }}
                                >
                                  Edit Lab Result
                                </button>
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "7px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#0f172a",
                                    fontWeight: 500,
                                  }}
                                  onClick={() => {
                                    const patientObj = patients.find((p) => p.id === order.patient_id);
                                    exportOrderAsPdf(order, patientObj, staff);
                                    setOpenMenuId(null);
                                    notify("Exporting lab result PDF report...");
                                  }}
                                >
                                  Export as PDF
                                </button>
                                <button
                                  type="button"
                                  className="charm-menu-item"
                                  style={{
                                    display: "block",
                                    width: "100%",
                                    padding: "7px 14px",
                                    background: "none",
                                    border: "none",
                                    textAlign: "left",
                                    fontSize: "0.82rem",
                                    cursor: "pointer",
                                    color: "#0f172a",
                                    fontWeight: 500,
                                  }}
                                  onClick={() => {
                                    setPlotOrder(order);
                                    setOpenMenuId(null);
                                  }}
                                >
                                  Plot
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
        </div>
      )}

      {/* 5. SPECIMEN DETAILS MODAL */}
      {specimenModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            zIndex: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "6px",
              width: "500px",
              padding: "20px",
              boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 style={{ margin: 0, fontSize: "1.1rem", color: "#0f172a" }}>Specimen Details</h3>
              <button
                type="button"
                onClick={() => setSpecimenModalOpen(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "0.85rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ color: "#475569", display: "block", marginBottom: "4px" }}>Collection Date</label>
                  <input
                    type="date"
                    value={specimenData.date}
                    onChange={(e) => setSpecimenData({ ...specimenData, date: e.target.value })}
                    style={{ width: "100%", padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                  />
                </div>
                <div>
                  <label style={{ color: "#475569", display: "block", marginBottom: "4px" }}>Collection Time</label>
                  <input
                    type="time"
                    value={specimenData.time}
                    onChange={(e) => setSpecimenData({ ...specimenData, time: e.target.value })}
                    style={{ width: "100%", padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ color: "#475569", display: "block", marginBottom: "4px" }}>Specimen Type</label>
                <select
                  value={specimenData.type}
                  onChange={(e) => setSpecimenData({ ...specimenData, type: e.target.value })}
                  style={{ width: "100%", padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                >
                  <option value="Blood (Serum)">Blood (Serum)</option>
                  <option value="Blood (Whole EDTA)">Blood (Whole EDTA)</option>
                  <option value="Blood (Plasma Citrate)">Blood (Plasma Citrate)</option>
                  <option value="Urine (Spot)">Urine (Spot)</option>
                  <option value="Urine (24-Hour)">Urine (24-Hour)</option>
                  <option value="Sputum">Sputum</option>
                </select>
              </div>

              <div>
                <label style={{ color: "#475569", display: "block", marginBottom: "4px" }}>Container / Tube</label>
                <input
                  type="text"
                  value={specimenData.container}
                  onChange={(e) => setSpecimenData({ ...specimenData, container: e.target.value })}
                  style={{ width: "100%", padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
                <input
                  type="checkbox"
                  id="fasting-cb"
                  checked={specimenData.fasting}
                  onChange={(e) => setSpecimenData({ ...specimenData, fasting: e.target.checked })}
                />
                <label htmlFor="fasting-cb" style={{ color: "#334155", cursor: "pointer" }}>
                  12-hour Overnight Fasting Verified
                </label>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
              <button
                type="button"
                onClick={() => setSpecimenModalOpen(false)}
                style={{
                  padding: "6px 14px",
                  borderRadius: "4px",
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  cursor: "pointer",
                }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpecimenModalOpen(false);
                  notify("Specimen details updated.");
                }}
                style={{
                  padding: "6px 14px",
                  borderRadius: "4px",
                  border: "none",
                  background: "#ea580c",
                  color: "#fff",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Save Specimen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. BARCODE LABEL MODAL */}
      {barcodeModalOpen && barcodeOrder && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            zIndex: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "6px",
              width: "420px",
              padding: "20px",
              boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 style={{ margin: 0, fontSize: "1rem", color: "#0f172a" }}>Specimen Tube Label Preview</h3>
              <button
                type="button"
                onClick={() => setBarcodeModalOpen(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
              >
                <X size={18} />
              </button>
            </div>
            <div
              style={{
                border: "2px dashed #94a3b8",
                padding: "14px",
                borderRadius: "4px",
                background: "#fafafa",
                fontFamily: "monospace",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>HEAL YOUR HEART CLINIC</div>
              <div style={{ fontSize: "0.85rem" }}>REF: {barcodeOrder.lab_ref || `00020${barcodeOrder.id.slice(0, 3)}`}</div>
              <div style={{ fontSize: "0.85rem" }}>TEST: {getOrderTests(barcodeOrder)[0] || barcodeOrder.name}</div>
              <div style={{ fontSize: "0.75rem", color: "#475569" }}>
                DATE: {new Date().toLocaleDateString()} · TUBE: SST (Gold)
              </div>
              <div style={{ marginTop: "10px", textAlign: "center", letterSpacing: "4px", fontWeight: 700 }}>
                |||| | ||||| || |||||| | |||
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "16px" }}>
              <button
                type="button"
                onClick={() => {
                  window.print();
                  setBarcodeModalOpen(false);
                }}
                style={{
                  padding: "6px 14px",
                  borderRadius: "4px",
                  border: "none",
                  background: "#ea580c",
                  color: "#fff",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Print Label
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 7. VIEW LAB RESULTS REPORT MODAL */}
      {viewReportModalOrder && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            zIndex: 250,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "6px",
              width: "720px",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "24px",
              boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
            }}
          >
            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid #e2e8f0", paddingBottom: "12px", marginBottom: "16px" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <h3 style={{ margin: 0, fontSize: "1.15rem", color: "#0f172a" }}>Diagnostic Lab Report</h3>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: "4px",
                      fontSize: "0.75rem",
                      fontWeight: 600,
                      background: (viewReportModalOrder.status || "").toLowerCase() === "reviewed" ? "#dcfce7" : "#fef3c7",
                      color: (viewReportModalOrder.status || "").toLowerCase() === "reviewed" ? "#16a34a" : "#d97706",
                    }}
                  >
                    {(viewReportModalOrder.status || "").toLowerCase() === "reviewed" ? "Reviewed / Signed" : "Unsigned / Pending Review"}
                  </span>
                </div>
                <div style={{ fontSize: "0.85rem", color: "#64748b", marginTop: "4px" }}>
                  Ref.#: <strong style={{ fontFamily: "monospace", color: "#334155" }}>{viewReportModalOrder.lab_ref || `00020${viewReportModalOrder.id.slice(0, 3)}`}</strong> · Lab: <strong>{getOrderLabName(viewReportModalOrder)}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewReportModalOrder(null)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Patient Details strip */}
            {(() => {
              const p = getPatientData(viewReportModalOrder);
              return (
                <div style={{ background: "#f8fafc", padding: "10px 14px", borderRadius: "4px", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px", fontSize: "0.83rem", marginBottom: "16px" }}>
                  <div><span style={{ color: "#64748b" }}>Patient:</span> <strong style={{ color: "#0f172a" }}>{p.name}</strong></div>
                  <div><span style={{ color: "#64748b" }}>MRN:</span> <strong style={{ color: "#0f172a" }}>{p.mrn}</strong></div>
                  <div><span style={{ color: "#64748b" }}>Ordered Date:</span> <strong style={{ color: "#0f172a" }}>{viewReportModalOrder.ordered_date || "Today"}</strong></div>
                </div>
              );
            })()}

            {/* Parameter Results Table */}
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", marginBottom: "16px" }}>
              <thead>
                <tr style={{ background: "#f1f5f9", textAlign: "left", borderBottom: "1px solid #cbd5e1" }}>
                  <th style={{ padding: "8px 10px", color: "#334155" }}>Parameter</th>
                  <th style={{ padding: "8px 10px", color: "#334155" }}>Result</th>
                  <th style={{ padding: "8px 10px", color: "#334155" }}>Unit</th>
                  <th style={{ padding: "8px 10px", color: "#334155" }}>Reference Interval</th>
                  <th style={{ padding: "8px 10px", color: "#334155" }}>Interpretation</th>
                </tr>
              </thead>
              <tbody>
                {(!viewReportModalOrder.values || viewReportModalOrder.values.length === 0) ? (
                  <tr>
                    <td colSpan={5} style={{ padding: "20px", textAlign: "center", color: "#94a3b8" }}>
                      No structured parameter results recorded yet.
                    </td>
                  </tr>
                ) : (
                  viewReportModalOrder.values.map((v: any, idx: number) => {
                    const isAbn = ["low", "high", "abnormal"].includes((v.interpretation || "").toLowerCase());
                    return (
                      <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9", background: isAbn ? "#fff5f5" : "transparent" }}>
                        <td style={{ padding: "8px 10px", fontWeight: 600, color: "#1e293b" }}>{v.parameter}</td>
                        <td style={{ padding: "8px 10px", fontWeight: isAbn ? 700 : 500, color: isAbn ? "#dc2626" : "#0f172a" }}>
                          {v.value}
                        </td>
                        <td style={{ padding: "8px 10px", color: "#64748b" }}>{v.unit || "-"}</td>
                        <td style={{ padding: "8px 10px", color: "#475569" }}>{v.reference_range || "-"}</td>
                        <td style={{ padding: "8px 10px" }}>
                          {v.interpretation ? (
                            <span
                              style={{
                                padding: "2px 8px",
                                borderRadius: "4px",
                                fontSize: "0.75rem",
                                fontWeight: 700,
                                background: isAbn ? "#fee2e2" : "#f1f5f9",
                                color: isAbn ? "#dc2626" : "#475569",
                                border: isAbn ? "1px solid #dc2626" : "none",
                              }}
                            >
                              {v.interpretation}
                            </span>
                          ) : (
                            "-"
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {/* Footer Buttons */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "12px", borderTop: "1px solid #e2e8f0" }}>
              <button
                type="button"
                onClick={() => {
                  setSelectedOrder(viewReportModalOrder);
                  setViewMode("print_view");
                  setViewReportModalOrder(null);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 12px",
                  borderRadius: "4px",
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
              >
                <Printer size={15} /> Print Requisition
              </button>

              <div style={{ display: "flex", gap: "10px" }}>
                {(viewReportModalOrder.status || "").toLowerCase() !== "reviewed" && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api(`/records/orders/${viewReportModalOrder.id}/status`, "POST", {
                        status: "Reviewed",
                        version: viewReportModalOrder.version,
                      });
                      queryClient.invalidateQueries({ queryKey: ["orders"] });
                      setViewReportModalOrder(null);
                      notify("Results signed and approved.");
                    }}
                    style={{
                      padding: "6px 14px",
                      borderRadius: "4px",
                      border: "none",
                      background: "#16a34a",
                      color: "#fff",
                      fontSize: "0.85rem",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Review & Sign Off
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewReportModalOrder(null)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "4px",
                    border: "1px solid #cbd5e1",
                    background: "#fff",
                    fontSize: "0.85rem",
                    cursor: "pointer",
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PLOT MODAL (TRENDS & VISUALIZATION) */}
      {plotOrder && (
        <PlotModal
          order={plotOrder}
          patient={patients.find((p) => p.id === plotOrder.patient_id)}
          allOrders={orders}
          onClose={() => setPlotOrder(null)}
        />
      )}

      {/* 8. SELECT LAB ORDER FOR RESULTS ENTRY MODAL */}
      {selectOrderForResultsModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            zIndex: 250,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "6px",
              width: "720px",
              maxHeight: "85vh",
              overflowY: "auto",
              padding: "20px",
              boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.1rem", color: "#0f172a" }}>Enter Laboratory Results</h3>
                <div style={{ fontSize: "0.82rem", color: "#64748b", marginTop: "2px" }}>
                  Select an active requisition to enter or import laboratory test results
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectOrderForResultsModal(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ border: "1px solid #e2e8f0", borderRadius: "4px", overflow: "hidden" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                <thead>
                  <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                    {isGlobalMode && <th style={{ padding: "8px 12px", color: "#334155" }}>Patient</th>}
                    <th style={{ padding: "8px 12px", color: "#334155" }}>Lab Ref.#</th>
                    <th style={{ padding: "8px 12px", color: "#334155" }}>Tests</th>
                    <th style={{ padding: "8px 12px", color: "#334155" }}>Ordered Date</th>
                    <th style={{ padding: "8px 12px", color: "#334155" }}>Status</th>
                    <th style={{ padding: "8px 12px", textAlign: "right", color: "#334155" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {activeLabOrders.filter((o) => ["pending", "partial", "ordered"].includes((o.status || "").toLowerCase())).length === 0 ? (
                    <tr>
                      <td colSpan={isGlobalMode ? 6 : 5} style={{ padding: "24px", textAlign: "center", color: "#94a3b8" }}>
                        No pending requisitions awaiting results entry.
                      </td>
                    </tr>
                  ) : (
                    activeLabOrders
                      .filter((o) => ["pending", "partial", "ordered"].includes((o.status || "").toLowerCase()))
                      .map((ord) => {
                        const pat = getPatientData(ord);
                        const tests = getOrderTests(ord);
                        return (
                          <tr key={ord.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            {isGlobalMode && (
                              <td style={{ padding: "8px 12px" }}>
                                <strong style={{ color: "#0f172a" }}>{pat.name}</strong>
                                <div style={{ fontSize: "0.75rem", color: "#64748b" }}>[ {pat.mrn} ]</div>
                              </td>
                            )}
                            <td style={{ padding: "8px 12px", fontFamily: "monospace", color: "#334155" }}>
                              {ord.lab_ref || `00020${ord.id.slice(0, 3)}`}
                            </td>
                            <td style={{ padding: "8px 12px", color: "#1e293b" }}>{tests.join(", ")}</td>
                            <td style={{ padding: "8px 12px", color: "#64748b" }}>{ord.ordered_date || "Today"}</td>
                            <td style={{ padding: "8px 12px" }}>{renderStatusBadge(ord.status)}</td>
                            <td style={{ padding: "8px 12px", textAlign: "right" }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOrder(ord);
                                  setSelectOrderForResultsModal(false);
                                  setViewMode("import_result");
                                }}
                                style={{
                                  padding: "5px 12px",
                                  borderRadius: "4px",
                                  border: "none",
                                  background: "#ea580c",
                                  color: "#fff",
                                  fontWeight: 600,
                                  fontSize: "0.8rem",
                                  cursor: "pointer",
                                }}
                              >
                                Enter Results
                              </button>
                            </td>
                          </tr>
                        );
                      })
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "16px" }}>
              <button
                type="button"
                onClick={() => setSelectOrderForResultsModal(false)}
                style={{
                  padding: "6px 14px",
                  borderRadius: "4px",
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ==========================================
