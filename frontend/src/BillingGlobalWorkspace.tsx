import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  Eye,
  FileText,
  IndianRupee,
  MoreHorizontal,
  Plus,
  Search,
  X,
} from "lucide-react";
import { api, branch, navigate, Row } from "./api";
import { useApp } from "./context";
import {
  BILLING_COMPACT_SELECT_STYLE,
  formatBillingDate,
  formatMoneyINR,
  getInvoiceStatusMeta,
  SimpleCollectPaymentScreen,
  SimpleInvoiceDetail,
  SimpleInvoiceEditor,
} from "./BillingSubScreens";

export interface BillingGlobalWorkspaceProps {
  patientId?: string;
  patient?: Row;
  onRefreshChart?: () => void;
  isGlobal?: boolean;
}

function matchesDateRange(dateStr?: string, range?: string): boolean {
  if (!range || range === "All" || !dateStr) return true;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return true;
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range === "Today") {
    return d >= startToday;
  }
  if (range === "This Week") {
    const startWeek = new Date(startToday);
    startWeek.setDate(startToday.getDate() - 7);
    return d >= startWeek;
  }
  if (range === "This Month") {
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    return d >= startMonth;
  }
  if (range === "Last 90 Days") {
    const past90 = new Date(startToday);
    past90.setDate(startToday.getDate() - 90);
    return d >= past90;
  }
  return true;
}

export function BillingGlobalWorkspace({
  patientId,
  patient,
  onRefreshChart,
  isGlobal,
}: BillingGlobalWorkspaceProps = {}) {
  const { patients, refresh, notify } = useApp();
  const queryClient = useQueryClient();

  const isGlobalMode = !patientId || !!isGlobal;

  const [activeTab, setActiveTab] = useState<"invoices" | "receipts" | "balance">("invoices");
  const [viewMode, setViewMode] = useState<
    "list" | "create_invoice" | "edit_invoice" | "detail" | "collect_payment"
  >("list");

  const [selectedInvoice, setSelectedInvoice] = useState<Row | null>(null);
  const [drawerInvoice, setDrawerInvoice] = useState<Row | null>(null);

  // Filters
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<
    "all" | "due" | "overdue" | "paid" | "draft"
  >("all");
  const [dateRangeFilter, setDateRangeFilter] = useState<string>("All");
  const [receiptStatusFilter, setReceiptStatusFilter] = useState<"all" | "active" | "void">("all");
  const [receiptModeFilter, setReceiptModeFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Track which patient is pre-selected for quick Collect Payment from Balance Summary
  const [collectTargetPatientId, setCollectTargetPatientId] = useState<string | undefined>(
    patientId
  );

  useEffect(() => {
    setViewMode("list");
    setDrawerInvoice(null);
    setSelectedInvoice(null);
    setOpenMenuId(null);
    setCollectTargetPatientId(patientId);
  }, [patientId, isGlobal]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement)?.closest(".billing-menu-wrap")) {
        setOpenMenuId(null);
      }
    };
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  const invoicesQuery = useQuery({
    queryKey: ["invoices", branch, patientId || "all"],
    queryFn: () => api<Row[]>(patientId ? `/invoices?patient_id=${patientId}` : "/invoices"),
  });

  const receiptsQuery = useQuery({
    queryKey: ["receipts", branch, patientId || "all"],
    queryFn: () => api<Row[]>(patientId ? `/receipts?patient_id=${patientId}` : "/receipts"),
  });

  const allInvoices = invoicesQuery.data || [];
  const allReceipts = receiptsQuery.data || [];

  const patientMap = useMemo(() => {
    const map = new Map<string, Row>();
    (patients || []).forEach((p) => map.set(p.id, p));
    return map;
  }, [patients]);

  function resolvePatient(row: Row) {
    const pat = patientMap.get(row.patient_id);
    return {
      id: row.patient_id,
      name:
        row.patient_name ||
        (pat ? `${pat.first_name} ${pat.last_name}`.trim() : "Unknown Patient"),
      mrn: row.patient_mrn || pat?.mrn || "--",
    };
  }

  function refreshAllBilling() {
    queryClient.invalidateQueries({ queryKey: ["invoices"] });
    queryClient.invalidateQueries({ queryKey: ["receipts"] });
    onRefreshChart?.();
    refresh?.();
  }

  const invoiceCounts = useMemo(() => {
    let due = 0;
    let overdue = 0;
    let paid = 0;
    let draft = 0;
    allInvoices.forEach((inv) => {
      const meta = getInvoiceStatusMeta(inv);
      if (meta.key === "due" || meta.key === "partial") due += 1;
      else if (meta.key === "overdue") {
        due += 1;
        overdue += 1;
      } else if (meta.key === "paid") paid += 1;
      else if (meta.key === "draft") draft += 1;
    });
    return { all: allInvoices.length, due, overdue, paid, draft };
  }, [allInvoices]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allInvoices.filter((inv) => {
      const meta = getInvoiceStatusMeta(inv);
      if (invoiceStatusFilter === "due" && !["due", "partial", "overdue"].includes(meta.key)) {
        return false;
      }
      if (invoiceStatusFilter === "overdue" && meta.key !== "overdue") return false;
      if (invoiceStatusFilter === "paid" && meta.key !== "paid") return false;
      if (invoiceStatusFilter === "draft" && meta.key !== "draft") return false;

      if (!matchesDateRange(inv.date || inv.created_at, dateRangeFilter)) return false;

      if (q) {
        const pat = resolvePatient(inv);
        const lineText = (inv.lines || []).map((l: Row) => `${l.code || ""} ${l.description || ""}`).join(" ");
        const hay = `${pat.name} ${pat.mrn} ${inv.number || ""} ${inv.consultant_name || ""} ${lineText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allInvoices, invoiceStatusFilter, dateRangeFilter, searchQuery, patientMap]);

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allReceipts.filter((rec) => {
      const isVoid = !!(rec.is_void || rec.is_voided);
      if (receiptStatusFilter === "active" && isVoid) return false;
      if (receiptStatusFilter === "void" && !isVoid) return false;
      const recMode = rec.mode || rec.payment_method || "Cash";
      if (receiptModeFilter !== "all" && recMode.toLowerCase() !== receiptModeFilter.toLowerCase()) {
        return false;
      }
      if (q) {
        const pat = resolvePatient(rec);
        const allocText = (rec.allocations || []).map((a: Row) => a.invoice_number || "").join(" ");
        const hay = `${rec.receipt_number || ""} ${pat.name} ${pat.mrn} ${rec.reference || ""} ${allocText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allReceipts, receiptStatusFilter, receiptModeFilter, searchQuery, patientMap]);

  const balanceMetrics = useMemo(() => {
    let outstandingPaise = 0;
    let overduePaise = 0;
    let collectedPaise = 0;

    const byPatient = new Map<
      string,
      { patientId: string; name: string; mrn: string; duePaise: number; openCount: number }
    >();

    const openList: Row[] = [];

    allInvoices.forEach((inv) => {
      const st = (inv.status || "").toLowerCase();
      if (st === "cancelled" || st === "draft") return;
      const bal = Number(inv.balance_paise || 0);
      if (bal > 0) {
        openList.push(inv);
        outstandingPaise += bal;
        if (inv.is_overdue) overduePaise += bal;

        const pat = resolvePatient(inv);
        const existing = byPatient.get(pat.id) || {
          patientId: pat.id,
          name: pat.name,
          mrn: pat.mrn,
          duePaise: 0,
          openCount: 0,
        };
        existing.duePaise += bal;
        existing.openCount += 1;
        byPatient.set(pat.id, existing);
      }
    });

    allReceipts.forEach((rec) => {
      if (rec.is_void || rec.is_voided) return;
      const amt =
        rec.amount_paise !== undefined
          ? Number(rec.amount_paise || 0)
          : Math.round(Number(rec.amount || 0) * 100);
      collectedPaise += amt;
    });

    return {
      outstandingPaise,
      overduePaise,
      collectedPaise,
      openList,
      patientDues: Array.from(byPatient.values()).sort((a, b) => b.duePaise - a.duePaise),
    };
  }, [allInvoices, allReceipts, patientMap]);

  async function handleVoidReceipt(rec: Row) {
    setOpenMenuId(null);
    if (!window.confirm(`Void payment receipt ${rec.receipt_number}?`)) return;
    try {
      await api(`/receipts/${rec.id}/void`, "POST");
      notify(`Receipt ${rec.receipt_number} voided.`);
      refreshAllBilling();
    } catch (err: any) {
      notify(err?.message || "Failed to void receipt.");
    }
  }

  async function handleCancelOrDeleteInvoice(inv: Row) {
    setOpenMenuId(null);
    const isDraft = (inv.status || "").toLowerCase() === "draft";
    if (!window.confirm(isDraft ? `Delete draft ${inv.number}?` : `Cancel invoice ${inv.number}?`)) {
      return;
    }
    try {
      if (isDraft) {
        await api(`/invoices/${inv.id}`, "DELETE");
        notify(`Draft ${inv.number} deleted.`);
      } else {
        await api(`/invoices/${inv.id}/cancel`, "POST", { version: inv.version || 1 });
        notify(`Invoice ${inv.number} cancelled.`);
      }
      refreshAllBilling();
    } catch (err: any) {
      notify(err?.message || "Action failed.");
    }
  }

  if (viewMode !== "list") {
    return (
      <div className="max-w-[1380px] mx-auto bg-white border border-slate-200 rounded-lg p-5">
        {(viewMode === "create_invoice" || viewMode === "edit_invoice") && (
          <SimpleInvoiceEditor
            patientId={patientId}
            patient={patient}
            initialInvoice={viewMode === "edit_invoice" ? selectedInvoice : null}
            onCancel={() => {
              setViewMode("list");
              setSelectedInvoice(null);
            }}
            onSaved={(saved) => {
              refreshAllBilling();
              setActiveTab("invoices");
              setSelectedInvoice(saved);
              setViewMode("detail");
            }}
          />
        )}

        {viewMode === "collect_payment" && (
          <SimpleCollectPaymentScreen
            patientId={isGlobalMode ? collectTargetPatientId : patientId}
            initialInvoice={selectedInvoice}
            allInvoices={allInvoices}
            onCancel={() => {
              setViewMode("list");
              setSelectedInvoice(null);
            }}
            onSaved={() => {
              refreshAllBilling();
              setSelectedInvoice(null);
              setViewMode("list");
            }}
          />
        )}

        {viewMode === "detail" && selectedInvoice && (
          <SimpleInvoiceDetail
            invoice={selectedInvoice}
            onBack={() => {
              setViewMode("list");
              setSelectedInvoice(null);
            }}
            onEdit={() => setViewMode("edit_invoice")}
            onRecordPayment={() => {
              setCollectTargetPatientId(selectedInvoice.patient_id);
              setViewMode("collect_payment");
            }}
            onRefresh={async () => {
              refreshAllBilling();
              try {
                const updated = await api<Row>(`/invoices/${selectedInvoice.id}`);
                setSelectedInvoice(updated);
              } catch {
                setViewMode("list");
              }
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
          <h1 className="text-[17px] font-semibold text-slate-900 tracking-tight">Billing</h1>
          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-md">
            <button
              type="button"
              onClick={() => setActiveTab("invoices")}
              className={`px-3 py-1 rounded text-[12.5px] font-medium transition-colors cursor-pointer ${
                activeTab === "invoices"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Invoices
              {invoiceCounts.due > 0 && (
                <span className="ml-1.5 text-[11.5px] text-amber-700 font-semibold">
                  ({invoiceCounts.due} due)
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("receipts")}
              className={`px-3 py-1 rounded text-[12.5px] font-medium transition-colors cursor-pointer ${
                activeTab === "receipts"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Receipts
              <span className="ml-1.5 text-[11.5px] text-slate-500">({allReceipts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("balance")}
              className={`px-3 py-1 rounded text-[12.5px] font-medium transition-colors cursor-pointer ${
                activeTab === "balance"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Balance Summary
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedInvoice(null);
              setCollectTargetPatientId(patientId);
              setViewMode("collect_payment");
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium cursor-pointer"
          >
            <IndianRupee size={13.5} />
            <span>Record Payment</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedInvoice(null);
              setViewMode("create_invoice");
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
          >
            <Plus size={14} />
            <span>New Invoice</span>
          </button>
        </div>
      </div>

      {/* Filter Bar for Invoices & Receipts */}
      {activeTab !== "balance" && (
        <div className="px-5 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
          {activeTab === "invoices" ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${invoiceCounts.all})` },
                  { id: "due", label: `Due (${invoiceCounts.due})` },
                  { id: "overdue", label: `Overdue (${invoiceCounts.overdue})` },
                  { id: "paid", label: `Paid (${invoiceCounts.paid})` },
                  { id: "draft", label: `Draft (${invoiceCounts.draft})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setInvoiceStatusFilter(pill.id)}
                  className={`px-2.5 py-1 rounded text-[12px] font-medium transition-colors cursor-pointer ${
                    invoiceStatusFilter === pill.id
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
                  { id: "all", label: "All Receipts" },
                  { id: "active", label: "Active" },
                  { id: "void", label: "Voided" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setReceiptStatusFilter(pill.id)}
                  className={`px-2.5 py-1 rounded text-[12px] font-medium transition-colors cursor-pointer ${
                    receiptStatusFilter === pill.id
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
                    ? activeTab === "invoices"
                      ? "Search patient, MRN, invoice #..."
                      : "Search receipt #, patient..."
                    : activeTab === "invoices"
                    ? "Search invoice # or item..."
                    : "Search receipt # or ref..."
                }
                className="h-8 pl-8 pr-3 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-800 placeholder:text-slate-400 w-56 focus:outline-none focus:border-[#0B6E75]"
              />
            </div>

            {activeTab === "invoices" ? (
              <select
                style={BILLING_COMPACT_SELECT_STYLE}
                value={dateRangeFilter}
                onChange={(e) => setDateRangeFilter(e.target.value)}
                className="rounded-md border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#0B6E75]"
              >
                <option value="All">All Dates</option>
                <option value="Today">Today</option>
                <option value="This Week">Last 7 Days</option>
                <option value="This Month">This Month</option>
                <option value="Last 90 Days">Last 90 Days</option>
              </select>
            ) : (
              <select
                style={BILLING_COMPACT_SELECT_STYLE}
                value={receiptModeFilter}
                onChange={(e) => setReceiptModeFilter(e.target.value)}
                className="rounded-md border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#0B6E75]"
              >
                <option value="all">All Methods</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: INVOICES TABLE */}
      {activeTab === "invoices" && (
        <div className="overflow-visible">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide bg-slate-50/40">
                {isGlobalMode && <th className="py-2.5 px-5">Patient</th>}
                <th className={`py-2.5 ${isGlobalMode ? "px-4" : "px-5"}`}>Invoice # &amp; Items</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Date &amp; Consultant</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Total / Due</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td
                    colSpan={isGlobalMode ? 6 : 5}
                    className="py-12 text-center text-slate-400 text-[13px]"
                  >
                    No invoices match the current filter.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const pat = resolvePatient(inv);
                  const meta = getInvoiceStatusMeta(inv);
                  const balPaise = Number(inv.balance_paise || 0);
                  const paidPaise = Number(inv.paid_paise || 0);
                  const invLines: Row[] = inv.lines || [];
                  const canPay =
                    meta.key !== "cancelled" && meta.key !== "draft" && balPaise > 0;
                  const canEdit = meta.key !== "paid" && meta.key !== "cancelled";
                  const canCancelOrDelete =
                    meta.key !== "cancelled" &&
                    (meta.key === "draft" ||
                      (paidPaise === 0 && Number(inv.credited_paise || 0) === 0));

                  return (
                    <tr
                      key={inv.id}
                      onClick={() => setDrawerInvoice(inv)}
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
                        <div className="font-mono font-semibold text-slate-900">{inv.number}</div>
                        <div className="text-[12px] text-slate-500 mt-0.5 line-clamp-1">
                          {invLines.length > 0
                            ? invLines
                                .slice(0, 2)
                                .map((l) => l.description)
                                .join(", ") +
                              (invLines.length > 2 ? ` +${invLines.length - 2} more` : "")
                            : "Clinical services"}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="text-slate-800 tabular-nums">
                          {formatBillingDate(inv.date || inv.created_at)}
                        </div>
                        <div className="text-[11.5px] text-slate-500 mt-0.5">
                          {inv.consultant_name || "--"}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top text-right tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatMoneyINR(inv.total_paise)}
                        </div>
                        <div className="text-[11.5px] mt-0.5">
                          {balPaise > 0 && meta.key !== "cancelled" ? (
                            <span className="text-amber-700 font-medium">
                              Due {formatMoneyINR(balPaise)}
                            </span>
                          ) : (
                            <span className="text-emerald-700">Settled</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${meta.toneClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>

                      <td
                        className="py-3 px-5 align-top text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2 billing-menu-wrap relative">
                          {canPay && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedInvoice(inv);
                                setCollectTargetPatientId(inv.patient_id);
                                setViewMode("collect_payment");
                              }}
                              className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                            >
                              Pay
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId(openMenuId === inv.id ? null : inv.id)
                            }
                            aria-label="More invoice actions"
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                          >
                            <MoreHorizontal size={16} />
                          </button>

                          {openMenuId === inv.id && (
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                whiteSpace: "normal",
                                minWidth: 176,
                              }}
                              className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg z-50 py-1 text-left text-[12.5px]"
                            >
                              <button
                                type="button"
                                style={{ display: "block", width: "100%" }}
                                onClick={() => {
                                  setSelectedInvoice(inv);
                                  setViewMode("detail");
                                  setOpenMenuId(null);
                                }}
                                className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                View Invoice
                              </button>
                              {canEdit && (
                                <button
                                  type="button"
                                  style={{ display: "block", width: "100%" }}
                                  onClick={() => {
                                    setSelectedInvoice(inv);
                                    setViewMode("edit_invoice");
                                    setOpenMenuId(null);
                                  }}
                                  className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  Edit Invoice
                                </button>
                              )}
                              <a
                                href={`/api/invoices/${inv.id}/pdf?template=standard`}
                                target="_blank"
                                rel="noreferrer"
                                style={{ display: "block", width: "100%" }}
                                onClick={() => setOpenMenuId(null)}
                                className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50"
                              >
                                Download PDF
                              </a>
                              {canCancelOrDelete && (
                                <>
                                  <div className="my-1 border-t border-slate-100" />
                                  <button
                                    type="button"
                                    style={{ display: "block", width: "100%" }}
                                    onClick={() => handleCancelOrDeleteInvoice(inv)}
                                    className="px-3 py-1.5 text-left text-rose-600 hover:bg-slate-50 cursor-pointer"
                                  >
                                    {meta.key === "draft" ? "Delete Draft" : "Cancel Invoice"}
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

      {/* TAB 2: RECEIPTS TABLE */}
      {activeTab === "receipts" && (
        <div className="overflow-visible">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide bg-slate-50/40">
                <th className="py-2.5 px-5">Receipt #</th>
                {isGlobalMode && <th className="py-2.5 px-4">Patient</th>}
                <th className="py-2.5 px-4">Date &amp; Method</th>
                <th className="py-2.5 px-4">Applied Invoices</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReceipts.length === 0 ? (
                <tr>
                  <td
                    colSpan={isGlobalMode ? 7 : 6}
                    className="py-12 text-center text-slate-400 text-[13px]"
                  >
                    No receipts match the current filter.
                  </td>
                </tr>
              ) : (
                filteredReceipts.map((rec) => {
                  const pat = resolvePatient(rec);
                  const isVoid = !!(rec.is_void || rec.is_voided);
                  const amtPaise =
                    rec.amount_paise !== undefined
                      ? Number(rec.amount_paise || 0)
                      : Math.round(Number(rec.amount || 0) * 100);
                  const unusedPaise = Number(rec.unused_paise || 0);
                  const allocLabels = (rec.allocations || [])
                    .map((a: Row) => a.invoice_number)
                    .filter(Boolean);
                  const recMode = rec.mode || rec.payment_method || "Cash";

                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-5 align-top font-mono font-semibold text-slate-900">
                        {rec.receipt_number}
                      </td>

                      {isGlobalMode && (
                        <td className="py-3 px-4 align-top">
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

                      <td className="py-3 px-4 align-top">
                        <div className="text-slate-800 tabular-nums">
                          {formatBillingDate(rec.receipt_date || rec.payment_date || rec.created_at)}
                        </div>
                        <div className="text-[11.5px] text-slate-500 mt-0.5">
                          {recMode}
                          {rec.reference ? ` · Ref: ${rec.reference}` : ""}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top text-slate-600 text-[12px]">
                        {allocLabels.length > 0 ? (
                          <span className="font-mono">{allocLabels.join(", ")}</span>
                        ) : rec.invoice_number ? (
                          <span className="font-mono">{rec.invoice_number}</span>
                        ) : (
                          <span className="text-slate-400">Unallocated / Advance</span>
                        )}
                        {unusedPaise > 0 && (
                          <div className="text-[11px] text-[#0B6E75] mt-0.5">
                            Credit balance: {formatMoneyINR(unusedPaise)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMoneyINR(amtPaise)}
                      </td>

                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            isVoid
                              ? "bg-rose-50 text-rose-600"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {isVoid ? "Voided" : "Recorded"}
                        </span>
                      </td>

                      <td className="py-3 px-5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2 billing-menu-wrap relative">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId(openMenuId === rec.id ? null : rec.id)
                            }
                            aria-label="More receipt actions"
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                          >
                            <MoreHorizontal size={16} />
                          </button>

                          {openMenuId === rec.id && (
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                whiteSpace: "normal",
                                minWidth: 168,
                              }}
                              className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg z-50 py-1 text-left text-[12.5px]"
                            >
                              <button
                                type="button"
                                style={{ display: "block", width: "100%" }}
                                onClick={() => {
                                  setOpenMenuId(null);
                                  window.print();
                                }}
                                className="px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Print Receipt
                              </button>
                              {!isVoid && (
                                <button
                                  type="button"
                                  style={{ display: "block", width: "100%" }}
                                  onClick={() => handleVoidReceipt(rec)}
                                  className="px-3 py-1.5 text-left text-rose-600 hover:bg-slate-50 cursor-pointer"
                                >
                                  Void Receipt
                                </button>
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

      {/* TAB 3: BALANCE SUMMARY */}
      {activeTab === "balance" && (
        <div className="p-5 space-y-5">
          {/* Quiet 3-metric Ledger Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="border border-slate-200 rounded-md p-4 bg-slate-50/50">
              <div className="text-[12px] text-slate-500 font-medium">Total Outstanding Due</div>
              <div className="text-[22px] font-bold text-amber-700 tabular-nums mt-1">
                {formatMoneyINR(balanceMetrics.outstandingPaise)}
              </div>
              <div className="text-[11.5px] text-slate-500 mt-0.5">
                {balanceMetrics.openList.length} open invoice(s)
              </div>
            </div>

            <div className="border border-slate-200 rounded-md p-4 bg-slate-50/50">
              <div className="text-[12px] text-slate-500 font-medium">Overdue Balance</div>
              <div className="text-[22px] font-bold text-rose-700 tabular-nums mt-1">
                {formatMoneyINR(balanceMetrics.overduePaise)}
              </div>
              <div className="text-[11.5px] text-slate-500 mt-0.5">Past 30-day due window</div>
            </div>

            <div className="border border-slate-200 rounded-md p-4 bg-slate-50/50">
              <div className="text-[12px] text-slate-500 font-medium">Total Collected</div>
              <div className="text-[22px] font-bold text-[#0B6E75] tabular-nums mt-1">
                {formatMoneyINR(balanceMetrics.collectedPaise)}
              </div>
              <div className="text-[11.5px] text-slate-500 mt-0.5">
                Active receipts ledger
              </div>
            </div>
          </div>

          {isGlobalMode && (
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 text-[13px] font-semibold text-slate-800">
                Patients with Balance Due ({balanceMetrics.patientDues.length})
              </div>
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase bg-slate-50/40">
                    <th className="py-2 px-4">Patient</th>
                    <th className="py-2 px-4">Open Invoices</th>
                    <th className="py-2 px-4 text-right">Balance Due</th>
                    <th className="py-2 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {balanceMetrics.patientDues.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        No outstanding patient balances.
                      </td>
                    </tr>
                  ) : (
                    balanceMetrics.patientDues.map((entry) => (
                      <tr key={entry.patientId} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => navigate(`/patients/${entry.patientId}`)}
                            className="font-medium text-slate-900 hover:text-[#0B6E75] hover:underline cursor-pointer"
                          >
                            {entry.name}
                          </button>
                          <div className="text-[11.5px] text-slate-500 font-mono">{entry.mrn}</div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{entry.openCount}</td>
                        <td className="py-2.5 px-4 text-right font-semibold text-amber-700 tabular-nums">
                          {formatMoneyINR(entry.duePaise)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInvoice(null);
                              setCollectTargetPatientId(entry.patientId);
                              setViewMode("collect_payment");
                            }}
                            className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                          >
                            Collect Payment
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className="border border-slate-200 rounded-md overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-slate-800">
                Open Invoices ({balanceMetrics.openList.length})
              </span>
              {balanceMetrics.openList.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedInvoice(balanceMetrics.openList[0]);
                    setCollectTargetPatientId(balanceMetrics.openList[0].patient_id);
                    setViewMode("collect_payment");
                  }}
                  className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                >
                  Collect Payment →
                </button>
              )}
            </div>
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase bg-slate-50/40">
                  <th className="py-2 px-4">Invoice #</th>
                  {isGlobalMode && <th className="py-2 px-4">Patient</th>}
                  <th className="py-2 px-4">Date</th>
                  <th className="py-2 px-4 text-right">Total</th>
                  <th className="py-2 px-4 text-right">Balance Due</th>
                  <th className="py-2 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {balanceMetrics.openList.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isGlobalMode ? 6 : 5}
                      className="py-8 text-center text-slate-400"
                    >
                      All invoices are settled.
                    </td>
                  </tr>
                ) : (
                  balanceMetrics.openList.map((inv) => {
                    const pat = resolvePatient(inv);
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                          {inv.number}
                        </td>
                        {isGlobalMode && (
                          <td className="py-2.5 px-4 text-slate-700">{pat.name}</td>
                        )}
                        <td className="py-2.5 px-4 text-slate-600 tabular-nums">
                          {formatBillingDate(inv.date || inv.created_at)}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-slate-700">
                          {formatMoneyINR(inv.total_paise)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold text-amber-700 tabular-nums">
                          {formatMoneyINR(inv.balance_paise)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setCollectTargetPatientId(inv.patient_id);
                              setViewMode("collect_payment");
                            }}
                            className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
                          >
                            Pay Due
                          </button>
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

      {/* SLIDE-OVER INVOICE QUICK-INSPECT DRAWER */}
      {drawerInvoice &&
        createPortal(
          <div
            data-testid="billing-invoice-drawer"
            className="fixed inset-0 z-[1200] bg-slate-900/35 flex justify-end"
            onClick={() => setDrawerInvoice(null)}
          >
            <div
              className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {(() => {
                const pat = resolvePatient(drawerInvoice);
                const meta = getInvoiceStatusMeta(drawerInvoice);
                const lines: Row[] = drawerInvoice.lines || [];
                const balPaise = Number(drawerInvoice.balance_paise || 0);
                const canPay =
                  meta.key !== "cancelled" && meta.key !== "draft" && balPaise > 0;

                return (
                  <>
                    <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <h2 className="text-[16px] font-semibold font-mono text-slate-900">
                            {drawerInvoice.number}
                          </h2>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${meta.toneClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="text-[12.5px] text-slate-500 mt-1 tabular-nums">
                          {pat.name} · {pat.mrn} ·{" "}
                          {formatBillingDate(drawerInvoice.date || drawerInvoice.created_at)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDrawerInvoice(null)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-[13px]">
                      <table className="w-full text-left border-collapse text-[12.5px]">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                            <th className="py-2 pr-3">Item</th>
                            <th className="py-2 px-2 text-right">Qty</th>
                            <th className="py-2 pl-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {lines.map((l: Row, idx: number) => {
                            const unit = l.unit_paise ?? l.unit_price_paise ?? 0;
                            const amt = l.total_paise ?? Number(l.quantity || 1) * unit;
                            return (
                              <tr key={l.id || idx}>
                                <td className="py-2.5 pr-3 font-medium text-slate-800">
                                  {l.description}
                                  {l.code && (
                                    <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                                      [{l.code}]
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-2 text-right tabular-nums text-slate-600">
                                  {l.quantity}
                                </td>
                                <td className="py-2.5 pl-2 text-right font-semibold tabular-nums text-slate-900">
                                  {formatMoneyINR(amt)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>

                      <div className="border-t border-slate-200 pt-3 space-y-1.5 tabular-nums text-[13px]">
                        <div className="flex justify-between text-slate-600">
                          <span>Invoice Total</span>
                          <span className="font-medium text-slate-900">
                            {formatMoneyINR(drawerInvoice.total_paise)}
                          </span>
                        </div>
                        <div className="flex justify-between text-emerald-700">
                          <span>Paid</span>
                          <span>{formatMoneyINR(drawerInvoice.paid_paise || 0)}</span>
                        </div>
                        <div className="flex justify-between pt-1.5 border-t border-slate-100 font-bold text-[14.5px]">
                          <span>Balance Due</span>
                          <span className={balPaise > 0 ? "text-amber-700" : "text-emerald-700"}>
                            {formatMoneyINR(balPaise)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedInvoice(drawerInvoice);
                            setViewMode("detail");
                            setDrawerInvoice(null);
                          }}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
                        >
                          <Eye size={13} />
                          <span>Full Invoice</span>
                        </button>
                        <a
                          href={`/api/invoices/${drawerInvoice.id}/pdf?template=standard`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium"
                        >
                          <Download size={13} />
                          <span>PDF</span>
                        </a>
                      </div>

                      {canPay && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedInvoice(drawerInvoice);
                            setCollectTargetPatientId(drawerInvoice.patient_id);
                            setViewMode("collect_payment");
                            setDrawerInvoice(null);
                          }}
                          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer"
                        >
                          <IndianRupee size={13} />
                          <span>Record Payment</span>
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
