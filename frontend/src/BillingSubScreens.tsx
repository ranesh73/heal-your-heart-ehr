import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Check,
  Download,
  Eye,
  FileText,
  IndianRupee,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { api, Row } from "./api";
import { useApp } from "./context";

export const BILLING_COMPACT_SELECT_STYLE: React.CSSProperties = {
  height: 32,
  minHeight: 32,
  padding: "4px 10px",
  fontSize: 12.5,
  lineHeight: "1.3",
};

export function formatMoneyINR(paise: number | undefined | null): string {
  const safe = Number(paise || 0);
  const absVal = Math.abs(safe) / 100;
  const formatted = absVal.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${safe < 0 ? "-" : ""}Rs. ${formatted}`;
}

export function formatBillingDate(raw?: string): string {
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

export function getInvoiceStatusMeta(inv: Row): {
  key: "paid" | "partial" | "overdue" | "due" | "draft" | "cancelled";
  label: string;
  toneClass: string;
} {
  const st = (inv.status || "").toLowerCase();
  const bal = Number(inv.balance_paise ?? 0);
  const paid = Number(inv.paid_paise ?? 0) + Number(inv.credited_paise ?? 0);

  if (st === "cancelled") {
    return { key: "cancelled", label: "Cancelled", toneClass: "bg-slate-100 text-slate-500" };
  }
  if (st === "draft") {
    return { key: "draft", label: "Draft", toneClass: "bg-slate-100 text-slate-700" };
  }
  if (st === "paid" || bal <= 0) {
    return { key: "paid", label: "Paid", toneClass: "bg-emerald-50 text-emerald-700" };
  }
  if (inv.is_overdue) {
    return { key: "overdue", label: "Overdue", toneClass: "bg-rose-50 text-rose-700" };
  }
  if (paid > 0 || st === "partial") {
    return { key: "partial", label: "Partial", toneClass: "bg-amber-50 text-amber-800" };
  }
  return { key: "due", label: "Due", toneClass: "bg-amber-50 text-amber-800" };
}

interface EditableLine {
  id: string;
  code: string;
  description: string;
  quantity: number;
  unitRupees: number;
}

const QUICK_CARDIOLOGY_SERVICES = [
  { code: "99245", description: "Cardiac Consultation", unitRupees: 1000 },
  { code: "93306", description: "2D Echocardiography with Color Doppler", unitRupees: 2500 },
  { code: "93000", description: "12-Lead Resting ECG", unitRupees: 500 },
  { code: "93015", description: "Treadmill Stress Test (TMT)", unitRupees: 2200 },
  { code: "LAB-CD", description: "Lipid Profile & Fasting Blood Sugar", unitRupees: 850 },
  { code: "EECP-35", description: "EECP Therapy Course (35 Sessions)", unitRupees: 120000 },
];

/* ============================================================================
   1. SIMPLE INVOICE EDITOR (Create & Edit)
   ============================================================================ */
export function SimpleInvoiceEditor({
  patientId,
  patient,
  initialInvoice = null,
  onCancel,
  onSaved,
}: {
  patientId?: string;
  patient?: Row;
  initialInvoice?: Row | null;
  onCancel: () => void;
  onSaved: (saved: Row) => void;
}) {
  const { user, staff, patients, notify } = useApp();
  const isEdit = !!initialInvoice;

  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialInvoice?.patient_id || patientId || (patients && patients[0]?.id) || ""
  );
  const [doctorId, setDoctorId] = useState<string>(
    initialInvoice?.author_id ||
      (staff || []).find((s) => s.role === "doctor")?.id ||
      user?.id ||
      ""
  );
  const [encounterId, setEncounterId] = useState<string>(initialInvoice?.encounter_id || "");
  const [encounters, setEncounters] = useState<Row[]>([]);
  const [discountRupees, setDiscountRupees] = useState<number>(
    initialInvoice ? Math.round((initialInvoice.discount_paise || 0) / 100) : 0
  );
  const [notes, setNotes] = useState<string>(initialInvoice?.notes || "");
  const [terms, setTerms] = useState<string>(
    initialInvoice?.terms || "Payment is due upon receipt."
  );

  const [lines, setLines] = useState<EditableLine[]>(() => {
    if (initialInvoice && Array.isArray(initialInvoice.lines) && initialInvoice.lines.length > 0) {
      return initialInvoice.lines.map((l: Row, idx: number) => ({
        id: l.id || `line-${idx}`,
        code: l.code || "",
        description: l.description || "",
        quantity: Number(l.quantity || 1),
        unitRupees: Math.round(((l.unit_paise ?? l.unit_price_paise ?? 0) / 100) * 100) / 100,
      }));
    }
    return [
      {
        id: `line-${Date.now()}`,
        code: "",
        description: "",
        quantity: 1,
        unitRupees: 0,
      },
    ];
  });

  // Optional immediate payment on invoice creation
  const [collectNow, setCollectNow] = useState<boolean>(false);
  const [payMode, setPayMode] = useState<string>("UPI");
  const [payAmountRupees, setPayAmountRupees] = useState<number>(0);
  const [payReference, setPayReference] = useState<string>("");

  // Catalog autocomplete
  const [activeRowIndex, setActiveRowIndex] = useState<number | null>(null);
  const [searchResults, setSearchResults] = useState<Row[]>([]);
  const [previewOpen, setPreviewOpen] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const doctors = useMemo(() => (staff || []).filter((s) => s.role === "doctor"), [staff]);

  const activePatient = useMemo(() => {
    if (patient && patient.id === selectedPatientId) return patient;
    return (patients || []).find((p) => p.id === selectedPatientId) || null;
  }, [patient, patients, selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId) {
      setEncounters([]);
      return;
    }
    api<Row[]>(`/patients/${selectedPatientId}/encounters`)
      .then((rows) => setEncounters(rows || []))
      .catch(() => setEncounters([]));
  }, [selectedPatientId]);

  const subtotalRupees = useMemo(
    () =>
      lines.reduce(
        (sum, l) => sum + Math.max(0, Number(l.quantity || 1)) * Math.max(0, Number(l.unitRupees || 0)),
        0
      ),
    [lines]
  );

  const grandTotalRupees = useMemo(
    () => Math.max(0, subtotalRupees - Math.max(0, Number(discountRupees || 0))),
    [subtotalRupees, discountRupees]
  );

  useEffect(() => {
    if (collectNow) {
      setPayAmountRupees(grandTotalRupees);
    }
  }, [collectNow, grandTotalRupees]);

  function addBlankRow() {
    setLines((prev) => [
      ...prev,
      {
        id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        code: "",
        description: "",
        quantity: 1,
        unitRupees: 0,
      },
    ]);
  }

  function addPresetService(svc: { code: string; description: string; unitRupees: number }) {
    setLines((prev) => {
      // Replace first empty row if untouched
      if (prev.length === 1 && !prev[0].description.trim() && prev[0].unitRupees === 0) {
        return [
          {
            id: prev[0].id,
            code: svc.code,
            description: svc.description,
            quantity: 1,
            unitRupees: svc.unitRupees,
          },
        ];
      }
      return [
        ...prev,
        {
          id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          code: svc.code,
          description: svc.description,
          quantity: 1,
          unitRupees: svc.unitRupees,
        },
      ];
    });
  }

  function updateLineField(idx: number, field: keyof EditableLine, val: any) {
    setLines((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (field === "quantity") return { ...row, quantity: Math.max(1, parseInt(val, 10) || 1) };
        if (field === "unitRupees") return { ...row, unitRupees: Math.max(0, parseFloat(val) || 0) };
        return { ...row, [field]: val };
      })
    );
  }

  async function handleDescriptionInput(idx: number, query: string) {
    updateLineField(idx, "description", query);
    if (!query || query.trim().length < 2) {
      setSearchResults([]);
      setActiveRowIndex(null);
      return;
    }
    setActiveRowIndex(idx);
    try {
      const [procs, prods] = await Promise.all([
        api<Row[]>(`/billing/procedure-codes/search?q=${encodeURIComponent(query)}`).catch(() => []),
        api<Row[]>(`/billing/products/search?q=${encodeURIComponent(query)}`).catch(() => []),
      ]);
      const combined: Row[] = [
        ...(procs || []).map((x) => ({
          key: `proc-${x.id || x.code}`,
          code: x.code || "",
          name: x.name || x.description || "",
          price: Number(x.price ?? (x.price_paise ? x.price_paise / 100 : 0)),
          tag: "Service / CPT",
        })),
        ...(prods || []).map((x) => ({
          key: `prod-${x.id}`,
          code: x.sku || "",
          name: x.name || "",
          price: Number(x.price ?? (x.price_paise ? x.price_paise / 100 : 0)),
          tag: "Medication / Item",
        })),
      ];
      setSearchResults(combined.slice(0, 10));
    } catch {
      setSearchResults([]);
    }
  }

  function applySearchSelection(idx: number, item: Row) {
    setLines((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              code: item.code || row.code,
              description: item.name,
              unitRupees: Number(item.price || 0),
            }
          : row
      )
    );
    setSearchResults([]);
    setActiveRowIndex(null);
  }

  async function handleSubmit(asDraft: boolean) {
    if (!selectedPatientId) {
      notify("Please select a patient.");
      return;
    }
    const validLines = lines.filter((l) => l.description.trim().length > 0);
    if (validLines.length === 0) {
      notify("Add at least one billable service, lab, or item.");
      return;
    }
    const discountPaise = Math.round(Math.max(0, discountRupees) * 100);
    const subtotalPaise = validLines.reduce(
      (s, l) => s + l.quantity * Math.round(l.unitRupees * 100),
      0
    );
    if (discountPaise > subtotalPaise) {
      notify("Discount cannot exceed invoice subtotal.");
      return;
    }

    const payload: Record<string, any> = {
      patient_id: selectedPatientId,
      encounter_id: encounterId || null,
      doctor_id: doctorId || null,
      status: asDraft ? "draft" : "unpaid",
      lines: validLines.map((l) => ({
        code: l.code.trim(),
        description: l.description.trim(),
        quantity: l.quantity,
        unit_paise: Math.round(l.unitRupees * 100),
      })),
      discount_paise: discountPaise,
      notes: notes.trim(),
      terms: terms.trim(),
    };

    if (!asDraft && collectNow && payAmountRupees > 0) {
      payload.payment = {
        amount_paise: Math.min(Math.round(payAmountRupees * 100), subtotalPaise - discountPaise),
        mode: payMode || "UPI",
        reference: payReference.trim(),
      };
    }

    setSaving(true);
    try {
      const saved =
        isEdit && initialInvoice
          ? await api<Row>(`/invoices/${initialInvoice.id}`, "PUT", payload)
          : await api<Row>("/invoices", "POST", payload);
      notify(asDraft ? "Invoice saved as draft." : `Invoice ${saved.number} saved.`);
      onSaved(saved);
    } catch (err: any) {
      notify(err?.message || "Failed to save invoice.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-slate-600 hover:text-[#0B6E75] cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>
          <span className="text-slate-300">|</span>
          <h2 className="text-[16px] font-semibold text-slate-900">
            {isEdit ? `Edit Invoice · ${initialInvoice?.number}` : "New Invoice"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium cursor-pointer"
          >
            <Eye size={13.5} />
            <span>Preview</span>
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(true)}
            className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium cursor-pointer disabled:opacity-50"
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(false)}
            className="h-8 px-4 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? "Saving..." : isEdit ? "Update Invoice" : "Approve Invoice"}
          </button>
        </div>
      </div>

      {/* Patient / Consultant / Linked Visit */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50/70 border border-slate-200 rounded-md p-3">
        <div>
          <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
            Patient <span className="text-rose-500">*</span>
          </label>
          {patientId || isEdit ? (
            <div className="h-8 flex items-center text-[13px] font-semibold text-slate-900">
              {activePatient
                ? `${activePatient.first_name || ""} ${activePatient.last_name || ""}`.trim() +
                  (activePatient.mrn ? ` (${activePatient.mrn})` : "")
                : initialInvoice?.patient_name || "Selected Patient"}
            </div>
          ) : (
            <select
              style={BILLING_COMPACT_SELECT_STYLE}
              value={selectedPatientId}
              onChange={(e) => {
                setSelectedPatientId(e.target.value);
                setEncounterId("");
              }}
              className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
            >
              {(patients || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.first_name} {p.last_name} ({p.mrn})
                </option>
              ))}
            </select>
          )}
          {activePatient && (
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              {activePatient.sex || "--"} · {activePatient.phone || "No phone"}
            </div>
          )}
        </div>

        <div>
          <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
            Consulting Clinician
          </label>
          <select
            style={BILLING_COMPACT_SELECT_STYLE}
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
          >
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
            Linked Visit (Optional)
          </label>
          <select
            style={BILLING_COMPACT_SELECT_STYLE}
            value={encounterId}
            onChange={(e) => setEncounterId(e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
          >
            <option value="">Standalone invoice</option>
            {encounters.map((enc) => (
              <option key={enc.id} value={enc.id}>
                {formatBillingDate(enc.created_at)} · {enc.chief_complaint || "Consultation"}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Quick Cardiology Services Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11.5px] font-medium text-slate-500 mr-1">Quick Add:</span>
        {QUICK_CARDIOLOGY_SERVICES.map((svc) => (
          <button
            key={svc.code}
            type="button"
            onClick={() => addPresetService(svc)}
            className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:border-[#0B6E75] hover:text-[#0B6E75] text-[12px] text-slate-700 cursor-pointer transition-colors"
          >
            + {svc.description} ({formatMoneyINR(svc.unitRupees * 100)})
          </button>
        ))}
      </div>

      {/* Line Items Table */}
      <div className="border border-slate-200 rounded-md overflow-visible bg-white">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide">
              <th className="py-2 px-3 w-28">Code</th>
              <th className="py-2 px-3">Service / Item Description</th>
              <th className="py-2 px-3 w-20 text-right">Qty</th>
              <th className="py-2 px-3 w-32 text-right">Rate (Rs.)</th>
              <th className="py-2 px-3 w-32 text-right">Amount</th>
              <th className="py-2 px-3 w-12 text-center"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.map((line, idx) => {
              const rowTotal = line.quantity * line.unitRupees;
              return (
                <tr key={line.id}>
                  <td className="py-2 px-3 align-top">
                    <input
                      type="text"
                      value={line.code}
                      onChange={(e) => updateLineField(idx, "code", e.target.value)}
                      placeholder="CPT/Code"
                      className="w-full h-8 px-2 rounded border border-slate-200 text-[12px] font-mono text-slate-700 focus:outline-none focus:border-[#0B6E75]"
                    />
                  </td>
                  <td className="py-2 px-3 align-top relative">
                    <input
                      type="text"
                      value={line.description}
                      onChange={(e) => handleDescriptionInput(idx, e.target.value)}
                      placeholder="Type to search procedure code, lab, or medication..."
                      className="w-full h-8 px-2.5 rounded border border-slate-200 text-[12.5px] text-slate-900 focus:outline-none focus:border-[#0B6E75]"
                    />
                    {activeRowIndex === idx && searchResults.length > 0 && (
                      <div className="absolute left-3 right-3 top-11 bg-white border border-slate-200 rounded-md shadow-lg z-50 max-h-56 overflow-y-auto divide-y divide-slate-100">
                        {searchResults.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => applySearchSelection(idx, item)}
                            className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-medium text-slate-900 truncate">
                                {item.name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {item.tag} {item.code ? `· ${item.code}` : ""}
                              </div>
                            </div>
                            <span className="text-[12px] font-semibold text-[#0B6E75] shrink-0 tabular-nums">
                              Rs. {Number(item.price || 0).toFixed(2)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3 align-top">
                    <input
                      type="number"
                      min={1}
                      value={line.quantity}
                      onChange={(e) => updateLineField(idx, "quantity", e.target.value)}
                      className="w-full h-8 px-2 rounded border border-slate-200 text-[12.5px] text-right tabular-nums text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                    />
                  </td>
                  <td className="py-2 px-3 align-top">
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={line.unitRupees}
                      onChange={(e) => updateLineField(idx, "unitRupees", e.target.value)}
                      className="w-full h-8 px-2 rounded border border-slate-200 text-[12.5px] text-right tabular-nums text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                    />
                  </td>
                  <td className="py-2 px-3 align-top text-right font-semibold text-slate-900 tabular-nums pt-3.5">
                    {formatMoneyINR(rowTotal * 100)}
                  </td>
                  <td className="py-2 px-3 align-top text-center pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        lines.length === 1
                          ? setLines([{ id: line.id, code: "", description: "", quantity: 1, unitRupees: 0 }])
                          : setLines((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove line"
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="px-3 py-2 border-t border-slate-100 bg-slate-50/40">
          <button
            type="button"
            onClick={addBlankRow}
            className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
          >
            <Plus size={14} />
            <span>Add Line Item</span>
          </button>
        </div>
      </div>

      {/* Bottom Summary & Payment Collection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-3">
          <div>
            <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
              Invoice Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Billing remarks or package instructions..."
              className="w-full p-2 rounded-md border border-slate-200 text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
            />
          </div>
          <div>
            <label className="text-[11.5px] font-medium text-slate-600 block mb-1">Terms</label>
            <input
              type="text"
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px] text-slate-700 focus:outline-none focus:border-[#0B6E75]"
            />
          </div>
        </div>

        <div className="lg:col-span-5 border border-slate-200 rounded-md p-4 bg-slate-50/50 space-y-3 text-[13px]">
          <div className="flex items-center justify-between text-slate-600">
            <span>Subtotal</span>
            <span className="font-medium tabular-nums text-slate-900">
              {formatMoneyINR(subtotalRupees * 100)}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span>Discount (Rs.)</span>
            <input
              type="number"
              min={0}
              value={discountRupees}
              onChange={(e) => setDiscountRupees(Math.max(0, parseFloat(e.target.value) || 0))}
              className="w-28 h-7 px-2 rounded border border-slate-200 bg-white text-right text-[12.5px] tabular-nums"
            />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-[15px] font-semibold text-slate-900">
            <span>Total</span>
            <span className="text-[#0B6E75] tabular-nums">
              {formatMoneyINR(grandTotalRupees * 100)}
            </span>
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-2.5">
            <label className="flex items-center gap-2 text-[12.5px] font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={collectNow}
                onChange={(e) => setCollectNow(e.target.checked)}
                className="rounded text-[#0B6E75]"
              />
              <span>Record payment upon approval</span>
            </label>

            {collectNow && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-0.5">Method</label>
                  <select
                    style={BILLING_COMPACT_SELECT_STYLE}
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white text-slate-800"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-0.5">Amount (Rs.)</label>
                  <input
                    type="number"
                    min={0}
                    max={grandTotalRupees}
                    value={payAmountRupees}
                    onChange={(e) =>
                      setPayAmountRupees(Math.max(0, parseFloat(e.target.value) || 0))
                    }
                    className="w-full h-8 px-2 rounded border border-slate-200 bg-white text-right text-[12.5px] tabular-nums"
                  />
                </div>
                <div className="col-span-2">
                  <input
                    type="text"
                    value={payReference}
                    onChange={(e) => setPayReference(e.target.value)}
                    placeholder="UPI Ref / Transaction ID (optional)"
                    className="w-full h-8 px-2.5 rounded border border-slate-200 bg-white text-[12px]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live Preview Modal */}
      {previewOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[1200] bg-slate-900/40 flex items-center justify-center p-4"
            onClick={() => setPreviewOpen(false)}
          >
            <div
              className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-[16px] font-bold text-slate-900">
                    HEAL YOUR HEART — INVOICE PREVIEW
                  </h3>
                  <p className="text-[12px] text-slate-500">
                    {activePatient
                      ? `${activePatient.first_name} ${activePatient.last_name} (${activePatient.mrn})`
                      : "Selected Patient"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-[11px] uppercase">
                    <th className="py-2">Description</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Rate</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines
                    .filter((l) => l.description.trim())
                    .map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 font-medium text-slate-800">{l.description}</td>
                        <td className="py-2 text-right tabular-nums">{l.quantity}</td>
                        <td className="py-2 text-right tabular-nums">
                          {formatMoneyINR(l.unitRupees * 100)}
                        </td>
                        <td className="py-2 text-right font-semibold tabular-nums">
                          {formatMoneyINR(l.quantity * l.unitRupees * 100)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>

              <div className="border-t border-slate-200 pt-3 text-right space-y-1 text-[13px]">
                <div className="text-slate-600">
                  Subtotal: <span className="font-medium">{formatMoneyINR(subtotalRupees * 100)}</span>
                </div>
                {discountRupees > 0 && (
                  <div className="text-slate-600">
                    Discount: <span>-{formatMoneyINR(discountRupees * 100)}</span>
                  </div>
                )}
                <div className="text-[15px] font-bold text-[#0B6E75]">
                  Total: {formatMoneyINR(grandTotalRupees * 100)}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

/* ============================================================================
   2. SIMPLE PAYMENT COLLECTION SCREEN (Single / Multi-Invoice + Advance)
   ============================================================================ */
export function SimpleCollectPaymentScreen({
  patientId,
  initialInvoice = null,
  allInvoices = [],
  onCancel,
  onSaved,
}: {
  patientId?: string;
  initialInvoice?: Row | null;
  allInvoices: Row[];
  onCancel: () => void;
  onSaved: (receiptNo?: string) => void;
}) {
  const { patients, notify } = useApp();

  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialInvoice?.patient_id || patientId || (patients && patients[0]?.id) || ""
  );
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [mode, setMode] = useState<string>("UPI");
  const [reference, setReference] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  const openInvoices = useMemo(() => {
    return (allInvoices || []).filter(
      (inv) =>
        inv.patient_id === selectedPatientId &&
        (inv.status || "").toLowerCase() !== "cancelled" &&
        (inv.status || "").toLowerCase() !== "draft" &&
        Number(inv.balance_paise || 0) > 0
    );
  }, [allInvoices, selectedPatientId]);

  const [allocations, setAllocations] = useState<
    Record<string, { applied: number; writeOff: number; reason: string }>
  >(() => {
    if (initialInvoice && Number(initialInvoice.balance_paise || 0) > 0) {
      return {
        [initialInvoice.id]: {
          applied: Math.round((initialInvoice.balance_paise || 0) / 100),
          writeOff: 0,
          reason: "",
        },
      };
    }
    return {};
  });

  const [advanceRupees, setAdvanceRupees] = useState<number>(0);
  const [saving, setSaving] = useState<boolean>(false);

  const totalAppliedRupees = useMemo(
    () =>
      openInvoices.reduce((s, inv) => s + Number(allocations[inv.id]?.applied || 0), 0),
    [openInvoices, allocations]
  );

  const totalReceivedRupees = totalAppliedRupees + Math.max(0, Number(advanceRupees || 0));

  function payFullDue(inv: Row) {
    const due = Math.round((inv.balance_paise || 0) / 100);
    setAllocations((prev) => ({
      ...prev,
      [inv.id]: {
        applied: due,
        writeOff: prev[inv.id]?.writeOff || 0,
        reason: prev[inv.id]?.reason || "",
      },
    }));
  }

  async function handleSave() {
    if (!selectedPatientId) {
      notify("Select a patient first.");
      return;
    }
    if (totalReceivedRupees <= 0) {
      notify("Enter a payment amount greater than zero.");
      return;
    }

    const allocPayload: any[] = [];
    for (const inv of openInvoices) {
      const entry = allocations[inv.id];
      if (!entry) continue;
      const applied = Number(entry.applied || 0);
      const writeOff = Number(entry.writeOff || 0);
      const due = Number(inv.balance_paise || 0) / 100;
      if (applied > due + 0.01) {
        notify(`Payment for ${inv.number} exceeds due balance.`);
        return;
      }
      if (writeOff > 0 && !entry.reason.trim()) {
        notify(`Enter a write-off reason for ${inv.number}.`);
        return;
      }
      if (applied > 0 || writeOff > 0) {
        allocPayload.push({
          invoice_id: inv.id,
          amount_paise: Math.round(applied * 100),
          write_off_paise: Math.round(writeOff * 100),
          write_off_reason: entry.reason.trim(),
          comments: "",
        });
      }
    }

    setSaving(true);
    try {
      const res = await api<Row>("/billing/payments", "POST", {
        patient_id: selectedPatientId,
        amount_paise: Math.round(totalReceivedRupees * 100),
        payment_date: paymentDate,
        mode,
        reference: reference.trim(),
        other_reference: "",
        description: notes.trim() || (allocPayload.length === 0 ? "Advance payment" : ""),
        allocations: allocPayload,
      });
      const recNo = res?.receipt?.receipt_number;
      notify(`Payment of ${formatMoneyINR(totalReceivedRupees * 100)} recorded (${recNo || "Receipt"}).`);
      onSaved(recNo);
    } catch (err: any) {
      notify(err?.message || "Failed to record payment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-slate-600 hover:text-[#0B6E75] cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>
          <span className="text-slate-300">|</span>
          <h2 className="text-[16px] font-semibold text-slate-900">Record Payment</h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="h-8 px-4 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? "Recording..." : `Record ${formatMoneyINR(totalReceivedRupees * 100)}`}
          </button>
        </div>
      </div>

      {/* Payment Header */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50/70 border border-slate-200 rounded-md p-3">
        <div>
          <label className="text-[11.5px] font-medium text-slate-600 block mb-1">Patient</label>
          {patientId || initialInvoice ? (
            <div className="h-8 flex items-center text-[13px] font-semibold text-slate-900">
              {(() => {
                const p = (patients || []).find((x) => x.id === selectedPatientId);
                return p
                  ? `${p.first_name} ${p.last_name} (${p.mrn})`
                  : initialInvoice?.patient_name || "Patient";
              })()}
            </div>
          ) : (
            <select
              style={BILLING_COMPACT_SELECT_STYLE}
              value={selectedPatientId}
              onChange={(e) => {
                setSelectedPatientId(e.target.value);
                setAllocations({});
              }}
              className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
            >
              {(patients || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.first_name} {p.last_name} ({p.mrn})
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label className="text-[11.5px] font-medium text-slate-600 block mb-1">Method</label>
          <select
            style={BILLING_COMPACT_SELECT_STYLE}
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
          >
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Card">Card</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Cheque">Cheque</option>
          </select>
        </div>

        <div>
          <label className="text-[11.5px] font-medium text-slate-600 block mb-1">Date</label>
          <input
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            className="w-full h-8 px-2.5 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-800"
          />
        </div>

        <div>
          <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
            Reference #
          </label>
          <input
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="UPI Ref / TXN ID"
            className="w-full h-8 px-2.5 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-800"
          />
        </div>
      </div>

      {/* Open Invoices Allocation Table */}
      <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
        <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
          <span className="text-[12.5px] font-semibold text-slate-800">
            Outstanding Invoices ({openInvoices.length})
          </span>
          {openInvoices.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const all: Record<string, any> = {};
                openInvoices.forEach((inv) => {
                  all[inv.id] = {
                    applied: Math.round((inv.balance_paise || 0) / 100),
                    writeOff: 0,
                    reason: "",
                  };
                });
                setAllocations(all);
              }}
              className="text-[12px] font-semibold text-[#0B6E75] hover:underline cursor-pointer"
            >
              Pay All Open Dues
            </button>
          )}
        </div>

        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase bg-slate-50/40">
              <th className="py-2 px-4">Invoice #</th>
              <th className="py-2 px-3">Date</th>
              <th className="py-2 px-3 text-right">Total</th>
              <th className="py-2 px-3 text-right">Due Balance</th>
              <th className="py-2 px-3 w-48">Apply Payment (Rs.)</th>
              <th className="py-2 px-4 w-56">Write-off (Optional)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {openInvoices.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400 text-[12.5px]">
                  No unpaid invoices for this patient. Enter an unallocated advance amount below if needed.
                </td>
              </tr>
            ) : (
              openInvoices.map((inv) => {
                const entry = allocations[inv.id] || { applied: 0, writeOff: 0, reason: "" };
                const dueRupees = Math.round((inv.balance_paise || 0) / 100);
                return (
                  <tr key={inv.id}>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                      {inv.number}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 tabular-nums">
                      {formatBillingDate(inv.date || inv.created_at)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                      {formatMoneyINR(inv.total_paise)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-amber-700">
                      {formatMoneyINR(inv.balance_paise)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={dueRupees}
                          value={entry.applied}
                          onChange={(e) =>
                            setAllocations((prev) => ({
                              ...prev,
                              [inv.id]: {
                                ...entry,
                                applied: Math.max(0, parseFloat(e.target.value) || 0),
                              },
                            }))
                          }
                          className="w-24 h-7 px-2 rounded border border-slate-200 text-right text-[12.5px] tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => payFullDue(inv)}
                          className="h-7 px-2 rounded bg-[#0B6E75]/10 text-[#0B6E75] text-[11px] font-semibold cursor-pointer hover:bg-[#0B6E75] hover:text-white"
                        >
                          Full
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          value={entry.writeOff}
                          onChange={(e) =>
                            setAllocations((prev) => ({
                              ...prev,
                              [inv.id]: {
                                ...entry,
                                writeOff: Math.max(0, parseFloat(e.target.value) || 0),
                              },
                            }))
                          }
                          placeholder="0"
                          className="w-20 h-7 px-2 rounded border border-slate-200 text-right text-[12.5px] tabular-nums"
                        />
                        {entry.writeOff > 0 && (
                          <input
                            type="text"
                            value={entry.reason}
                            onChange={(e) =>
                              setAllocations((prev) => ({
                                ...prev,
                                [inv.id]: { ...entry, reason: e.target.value },
                              }))
                            }
                            placeholder="Reason..."
                            className="flex-1 h-7 px-2 rounded border border-slate-200 text-[11.5px]"
                          />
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

      {/* Advance Payment + Remarks */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/50 border border-slate-200 rounded-md p-3.5 text-[12.5px]">
        <div>
          <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
            Unallocated / Advance Deposit (Rs.)
          </label>
          <input
            type="number"
            min={0}
            value={advanceRupees}
            onChange={(e) => setAdvanceRupees(Math.max(0, parseFloat(e.target.value) || 0))}
            className="w-40 h-8 px-2.5 rounded border border-slate-200 bg-white text-right tabular-nums"
          />
          <div className="text-[11px] text-slate-400 mt-1">
            Stored on receipt as patient credit balance if no invoice is selected.
          </div>
        </div>
        <div>
          <label className="text-[11.5px] font-medium text-slate-600 block mb-1">Remarks</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Receipt remarks..."
            className="w-full h-8 px-2.5 rounded border border-slate-200 bg-white"
          />
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   3. SIMPLE INVOICE DETAIL VIEW
   ============================================================================ */
export function SimpleInvoiceDetail({
  invoice,
  onBack,
  onEdit,
  onRecordPayment,
  onRefresh,
}: {
  invoice: Row;
  onBack: () => void;
  onEdit: () => void;
  onRecordPayment: () => void;
  onRefresh: () => void;
}) {
  const { notify } = useApp();
  const statusMeta = getInvoiceStatusMeta(invoice);
  const balPaise = Number(invoice.balance_paise || 0);
  const canPay =
    statusMeta.key !== "cancelled" && statusMeta.key !== "draft" && balPaise > 0;
  const canEdit = statusMeta.key !== "paid" && statusMeta.key !== "cancelled";
  const canCancel =
    statusMeta.key !== "cancelled" &&
    Number(invoice.paid_paise || 0) === 0 &&
    Number(invoice.credited_paise || 0) === 0;

  async function handleCancel() {
    if (!window.confirm(`Cancel invoice ${invoice.number}?`)) return;
    try {
      await api(`/invoices/${invoice.id}/cancel`, "POST", { version: invoice.version || 1 });
      notify(`Invoice ${invoice.number} cancelled.`);
      onRefresh();
    } catch (err: any) {
      notify(err?.message || "Failed to cancel invoice.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 print:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-slate-600 hover:text-[#0B6E75] cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>
          <span className="text-slate-300">|</span>
          <span className="text-[15px] font-semibold text-slate-900 font-mono">
            {invoice.number}
          </span>
          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusMeta.toneClass}`}>
            {statusMeta.label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/invoices/${invoice.id}/pdf?template=standard`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium"
          >
            <Download size={13.5} />
            <span>Open PDF</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
          >
            <Printer size={13.5} />
            <span>Print</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
            >
              Edit
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              onClick={handleCancel}
              className="h-8 px-3 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-[12px] font-medium cursor-pointer"
            >
              Cancel Invoice
            </button>
          )}
          {canPay && (
            <button
              type="button"
              onClick={onRecordPayment}
              className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer"
            >
              <IndianRupee size={13} />
              <span>Record Payment</span>
            </button>
          )}
        </div>
      </div>

      {/* Printable Invoice Card */}
      <div className="border border-slate-200 rounded-md p-6 bg-white space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h3 className="text-[17px] font-bold text-slate-900">
              {invoice.facility_name || "Heal Your Heart Clinic"}
            </h3>
            <div className="text-[12.5px] text-slate-500 mt-1">
              Patient: <strong className="text-slate-900">{invoice.patient_name}</strong> ·{" "}
              <span className="font-mono">{invoice.patient_mrn}</span>
            </div>
            <div className="text-[12px] text-slate-500 mt-0.5">
              Consultant: {invoice.consultant_name || "--"}
            </div>
          </div>

          <div className="text-right text-[12.5px] space-y-0.5 tabular-nums">
            <div className="font-mono font-bold text-slate-900">{invoice.number}</div>
            <div className="text-slate-500">
              Invoice Date: {formatBillingDate(invoice.date || invoice.created_at)}
            </div>
            <div className="text-slate-500">
              Due Date: {formatBillingDate(invoice.due_date)}
            </div>
          </div>
        </div>

        <table className="w-full text-left border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase bg-slate-50/50">
              <th className="py-2 px-3">Code</th>
              <th className="py-2 px-3">Description</th>
              <th className="py-2 px-3 text-right">Qty</th>
              <th className="py-2 px-3 text-right">Unit Price</th>
              <th className="py-2 px-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(invoice.lines || []).map((l: Row, idx: number) => {
              const unit = l.unit_paise ?? l.unit_price_paise ?? 0;
              const lineTotal = l.total_paise ?? Number(l.quantity || 1) * unit;
              return (
                <tr key={l.id || idx}>
                  <td className="py-2.5 px-3 font-mono text-slate-500">{l.code || "--"}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-800">{l.description}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{l.quantity}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{formatMoneyINR(unit)}</td>
                  <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-slate-900">
                    {formatMoneyINR(lineTotal)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="flex flex-col md:flex-row justify-between gap-4 pt-3 border-t border-slate-200">
          <div className="text-[12.5px] text-slate-500 max-w-md space-y-1">
            {invoice.notes && (
              <div>
                <strong className="text-slate-700">Notes:</strong> {invoice.notes}
              </div>
            )}
            {invoice.terms && (
              <div>
                <strong className="text-slate-700">Terms:</strong> {invoice.terms}
              </div>
            )}
          </div>

          <div className="w-full md:w-72 space-y-1.5 text-[13px] tabular-nums">
            {Number(invoice.discount_paise || 0) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span>-{formatMoneyINR(invoice.discount_paise)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-700 font-medium">
              <span>Invoice Total</span>
              <span>{formatMoneyINR(invoice.total_paise)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Paid</span>
              <span>{formatMoneyINR(invoice.paid_paise || 0)}</span>
            </div>
            {Number(invoice.credited_paise || 0) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Credits / Write-off</span>
                <span>{formatMoneyINR(invoice.credited_paise)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1.5 border-t border-slate-200 text-[15px] font-bold text-slate-900">
              <span>Balance Due</span>
              <span className={balPaise > 0 ? "text-amber-700" : "text-emerald-700"}>
                {formatMoneyINR(balPaise)}
              </span>
            </div>
          </div>
        </div>

        {(invoice.payments || []).length > 0 && (
          <div className="pt-3 border-t border-slate-100">
            <div className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-500 mb-2">
              Payment History
            </div>
            <div className="space-y-1.5">
              {(invoice.payments || []).map((p: Row) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-[12.5px] px-3 py-1.5 rounded bg-slate-50 border border-slate-200"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-medium text-slate-800">
                      {p.receipt_number}
                    </span>
                    <span className="text-slate-500">· {p.mode}</span>
                    {p.is_void && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 text-[10.5px] font-semibold">
                        Void
                      </span>
                    )}
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatMoneyINR(p.amount_paise)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
