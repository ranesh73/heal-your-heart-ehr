import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Search,
  Check,
  Clock,
  X,
  Trash2,
  Shield,
} from "lucide-react";
import { api, navigate, Row } from "./api";
import { useApp } from "./context";
import { InjectionAutocomplete } from "./InjectionAutocomplete";

// ─── Shared style tokens ────────────────────────────────────────────────────
const NUMERIC: React.CSSProperties = {
  fontVariantNumeric: "tabular-nums lining-nums",
  fontFeatureSettings: '"tnum" 1, "lnum" 1',
};
const MONO: React.CSSProperties = {
  fontFamily: "'IBM Plex Mono', 'Fira Code', 'Courier New', monospace",
  fontVariantNumeric: "tabular-nums lining-nums",
};

// Route → compact pill label
function routeLabel(route: string): { label: string; color: string; bg: string; border: string } {
  const r = (route || "").toLowerCase();
  if (r.includes("intravenous") || r.includes("iv")) {
    return { label: "IV Infusion", color: "#1e3a5f", bg: "#eff6ff", border: "#bfdbfe" };
  }
  if (r.includes("subcutaneous") || r.includes("sc")) {
    return { label: "SC", color: "#134e4a", bg: "#f0fdfa", border: "#99f6e4" };
  }
  if (r.includes("intramuscular") || r.includes("im")) {
    return { label: "IM", color: "#451a03", bg: "#fffbeb", border: "#fde68a" };
  }
  return { label: route, color: "#334155", bg: "#f1f5f9", border: "#cbd5e1" };
}

// ─── Cardiology Formulary Presets ───────────────────────────────────────────
const INJECTION_PRESETS = [
  {
    name: "Lasix 20 mg ( 10 mg x 2 ml )",
    dose: "2.0 ml",
    route: "Intravenous",
    site: "Basilic Vein - RH",
    frequency: "Once",
    period: 2,
    period_unit: "Day(s)",
    nurse_notes: "Start Immediate",
    comments: "Post Blood pressure and pulse rate monitor",
  },
  {
    name: "Orofer FCM 1K Injection 20 ml",
    dose: "1.0 gm",
    route: "Intravenous",
    site: "Cephalic Vein - RH",
    frequency: "Once a week",
    period: 2,
    period_unit: "Week(s)",
    nurse_notes:
      "Ferric Carboxymaltose: Dosage 50 mg / ml : 20 ml Vial Dilute it in 100 ml normal saline. Infusion slowly for 30 minutes. Flush with 0.9 ml saline before and after infusion.",
    comments: "Follow up for black stool. Dizziness and injection site reaction.",
  },
  {
    name: "Heparin Sodium 5,000 IU/mL",
    dose: "5,000 IU",
    route: "Subcutaneous",
    site: "Abdomen lower left",
    frequency: "Once",
    period: 1,
    period_unit: "Day(s)",
    nurse_notes: "Rotate injection site daily",
    comments: "Monitor aPTT levels closely",
  },
  {
    name: "Fondaflo 2.5 Injection",
    dose: "2.5 mg / 0.5 ml",
    route: "Subcutaneous",
    site: "Abdomen lower right",
    frequency: "Once a day",
    period: 5,
    period_unit: "Day(s)",
    nurse_notes: "Do not expel air bubble before injection",
    comments: "DVT and acute coronary syndrome management",
  },
  {
    name: "Clexane (Enoxaparin) 40 mg/0.4 mL",
    dose: "40 mg",
    route: "Subcutaneous",
    site: "Abdomen lower left",
    frequency: "Once a day",
    period: 7,
    period_unit: "Day(s)",
    nurse_notes: "Alternate between left and right anterolateral abdominal wall",
    comments: "Post-intervention anticoagulation prophylaxis",
  },
];

const VACCINE_PRESETS = [
  {
    name: "Influenza Vaccine (Quadrivalent)",
    cvx: "141",
    dose: "0.5 mL",
    route: "Intramuscular",
    site: "Right Deltoid",
    series: 1,
    notes: "Annual cardiovascular influenza prophylaxis",
  },
  {
    name: "Pneumococcal Conjugate (PCV13)",
    cvx: "133",
    dose: "0.5 mL",
    route: "Intramuscular",
    site: "Left Deltoid",
    series: 1,
    notes: "Recommended for high-risk CAD / HF patients",
  },
  {
    name: "Pneumococcal Polysaccharide (PPSV23)",
    cvx: "33",
    dose: "0.5 mL",
    route: "Intramuscular",
    site: "Left Deltoid",
    series: 1,
    notes: "Sequential booster 1 year post-PCV13",
  },
  {
    name: "Hepatitis B (Recombinant)",
    cvx: "43",
    dose: "1.0 mL",
    route: "Intramuscular",
    site: "Right Deltoid",
    series: 1,
    notes: "Routine vaccination for dialysis and high-risk patients",
  },
];

// ─── Status pill ─────────────────────────────────────────────────────────────
function StatusPill({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const isAdministered = s === "administered" || s === "completed";
  const isOrdered = s === "ordered" || s === "pending";
  const isCancelled = s === "cancelled";

  if (isAdministered)
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          background: "#ecfdf5",
          color: "#059669",
          border: "1px solid #a7f3d0",
          borderRadius: 4,
          padding: "2px 8px",
          fontSize: 11,
          fontWeight: 600,
          ...NUMERIC,
        }}
      >
        <Check size={10} strokeWidth={2.5} />
        Administered
      </span>
    );

  if (isOrdered)
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          background: "#fffbeb",
          color: "#b45309",
          border: "1px solid #fde68a",
          borderRadius: 4,
          padding: "2px 8px",
          fontSize: 11,
          fontWeight: 600,
        }}
      >
        <Clock size={10} strokeWidth={2.5} />
        Ordered
      </span>
    );

  if (isCancelled)
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          background: "#f8fafc",
          color: "#64748b",
          border: "1px solid #cbd5e1",
          borderRadius: 4,
          padding: "2px 8px",
          fontSize: 11,
          fontWeight: 500,
        }}
      >
        Cancelled
      </span>
    );

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        background: "#f1f5f9",
        color: "#64748b",
        border: "1px solid #e2e8f0",
        borderRadius: 4,
        padding: "2px 8px",
        fontSize: 11,
        fontWeight: 500,
      }}
    >
      {status}
    </span>
  );
}

// ─── Route pill ───────────────────────────────────────────────────────────────
function RoutePill({ route }: { route: string }) {
  const { label, color, bg, border } = routeLabel(route);
  return (
    <span
      style={{
        display: "inline-block",
        background: bg,
        color,
        border: `1px solid ${border}`,
        borderRadius: 4,
        padding: "1px 7px",
        fontSize: 11,
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </span>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export function CharmInjectionsGlobal() {
  const { user, staff, patients, notify } = useApp();

  const [activeTab, setActiveTab] = useState<"injections" | "vaccines">("injections");
  const [orderedByFilter, setOrderedByFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [patientSearch, setPatientSearch] = useState<string>("");

  const [injections, setInjections] = useState<Row[]>([]);
  const [vaccines, setVaccines] = useState<Row[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [addInjectionModal, setAddInjectionModal] = useState<boolean>(false);
  const [addVaccineModal, setAddVaccineModal] = useState<boolean>(false);
  const [administerModal, setAdministerModal] = useState<{
    open: boolean;
    item: Row | null;
    type: "injection" | "vaccine";
  }>({ open: false, item: null, type: "injection" });

  const loadRecords = async () => {
    setLoading(true);
    try {
      const [ordersRes, injRes, vacRes] = await Promise.all([
        api<Row[]>("/injections/orders"),
        api<Row[]>("/records/injections"),
        api<Row[]>("/records/vaccines"),
      ]);
      const combinedInjections = [
        ...(ordersRes || []).map((o) => ({
          ...o,
          id: o.id,
          is_order: true,
          patient_id: o.patient_id,
          name: o.medication_name_snapshot || o.name,
          dose: o.dosage,
          dosage: o.dosage,
          status: o.status || "ordered",
          created_at: o.ordered_at || o.created_at,
          ordered_at: o.ordered_at || o.created_at,
          ordered_by_name: o.ordered_by_name,
          nurse_notes: o.nurse_note || o.nurse_notes,
        })),
        ...(injRes || []).filter((r) => !ordersRes?.some((o) => o.id === r.order_id || o.id === r.id)),
      ];
      setInjections(combinedInjections);
      setVaccines(vacRes || []);
    } catch (err) {
      console.error("Failed to load injection/vaccine records:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
  }, []);

  const filteredInjections = useMemo(() => {
    return injections.filter((inj) => {
      if (statusFilter === "pending_partial") {
        if (inj.status === "administered" || inj.status === "completed" || inj.status === "cancelled") return false;
      } else if (statusFilter === "administered") {
        if (inj.status !== "administered" && inj.status !== "completed") return false;
      } else if (statusFilter === "ordered") {
        if (inj.status !== "ordered" && inj.status !== "pending") return false;
      } else if (statusFilter === "cancelled") {
        if (inj.status !== "cancelled") return false;
      }

      if (orderedByFilter !== "ALL") {
        const orderAuthor = inj.author_id || inj.administered_by;
        if (orderAuthor !== orderedByFilter) {
          const staffObj = staff.find((s) => s.id === orderedByFilter);
          if (staffObj && inj.ordered_by_name !== staffObj.name && inj.ordered_by_name !== `Dr. ${staffObj.name}`) {
            return false;
          }
        }
      }

      if (patientSearch.trim()) {
        const query = patientSearch.toLowerCase().trim();
        const pName = (inj.patient_name || "").toLowerCase();
        const pMrn = (inj.patient_mrn || "").toLowerCase();
        const drug = (inj.medication_name_snapshot || inj.name || inj.drug_name || "").toLowerCase();
        const lot = (inj.lot_number || "").toLowerCase();
        const site = (inj.site || "").toLowerCase();
        const doc = (inj.ordered_by_name || "").toLowerCase();
        if (!pName.includes(query) && !pMrn.includes(query) && !drug.includes(query) && !lot.includes(query) && !site.includes(query) && !doc.includes(query)) {
          return false;
        }
      }

      return true;
    });
  }, [injections, statusFilter, orderedByFilter, patientSearch, staff]);

  const filteredVaccines = useMemo(() => {
    return vaccines.filter((vac) => {
      if (statusFilter === "pending_partial") {
        if (vac.status === "administered" || vac.status === "completed" || vac.status === "cancelled") return false;
      } else if (statusFilter === "administered") {
        if (vac.status !== "administered" && vac.status !== "completed") return false;
      } else if (statusFilter === "ordered") {
        if (vac.status !== "ordered" && vac.status !== "pending") return false;
      } else if (statusFilter === "cancelled") {
        if (vac.status !== "cancelled") return false;
      }

      if (orderedByFilter !== "ALL") {
        const orderAuthor = vac.ordered_by || vac.author_id || vac.administered_by;
        if (orderAuthor !== orderedByFilter) {
          const staffObj = staff.find((s) => s.id === orderedByFilter);
          if (staffObj && vac.ordered_by_name !== staffObj.name && vac.ordered_by_name !== `Dr. ${staffObj.name}`) {
            return false;
          }
        }
      }

      if (patientSearch.trim()) {
        const query = patientSearch.toLowerCase().trim();
        const pName = (vac.patient_name || "").toLowerCase();
        const pMrn = (vac.patient_mrn || "").toLowerCase();
        const vName = (vac.vaccine_name || "").toLowerCase();
        if (!pName.includes(query) && !pMrn.includes(query) && !vName.includes(query)) return false;
      }

      return true;
    });
  }, [vaccines, statusFilter, orderedByFilter, patientSearch, staff]);

  const formatDate = (isoStr?: string) => {
    if (!isoStr) return "Nov 07, 2026";
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      return d.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
    } catch {
      return isoStr;
    }
  };

  const handleDelete = async (id: string, type: "injection" | "vaccine") => {
    if (!confirm(`Are you sure you want to delete this ${type} order?`)) return;
    try {
      const item = injections.find((i) => i.id === id);
      if (type === "injection" && item?.is_order) {
        await api(`/injections/orders/${id}`, "DELETE");
      } else {
        await api(`/records/${type === "injection" ? "injections" : "vaccines"}/${id}`, "DELETE");
      }
      notify(`${type === "injection" ? "Injection" : "Vaccine"} order deleted successfully.`);
      loadRecords();
    } catch (err) {
      console.error(err);
      notify("Failed to delete order.");
    }
  };

  // ─── Shared table styles ────────────────────────────────────────────────
  const TH: React.CSSProperties = {
    padding: "8px 16px",
    fontSize: 12,
    fontWeight: 500,
    color: "#64748b",
    textAlign: "left",
    background: "#f8fafc",
    whiteSpace: "nowrap",
    textTransform: "none",
    letterSpacing: "0",
  };
  const TD: React.CSSProperties = { padding: "10px 16px", verticalAlign: "top" };

  return (
    <div className="max-w-[1380px] mx-auto px-6 py-5">
      <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
        {/* Header Bar with Title, Segmented Tabs & Primary Action */}
        <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="text-[21px] font-semibold text-slate-900 tracking-normal m-0">
              Injections &amp; infusions
            </h1>

            <div
              role="tablist"
              aria-label="Injection workspace"
              className="inline-flex items-center gap-1 bg-slate-100/90 p-0.5 rounded-[4px] border border-slate-200/60"
            >
              {(["injections", "vaccines"] as const).map((tab) => {
                const isActive = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab)}
                    className={`h-7 px-3 rounded-[4px] text-[12px] transition-colors cursor-pointer ${
                      isActive
                        ? "bg-white text-slate-900 font-semibold border border-slate-200/80 shadow-2xs"
                        : "text-slate-600 font-medium hover:text-slate-900"
                    }`}
                  >
                    {tab === "injections" ? "Injection orders" : "Vaccine orders"}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => (activeTab === "injections" ? setAddInjectionModal(true) : setAddVaccineModal(true))}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-[4px] bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} strokeWidth={2.5} />
            <span>{activeTab === "injections" ? "Injection order" : "Vaccine order"}</span>
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1 min-w-[160px]">
            <label className="text-[11.5px] font-medium text-slate-500">Ordered by</label>
            <select
              value={orderedByFilter}
              onChange={(e) => setOrderedByFilter(e.target.value)}
              className="h-[34px] px-2.5 rounded-[4px] border border-slate-300 bg-white text-[12.5px] text-slate-800 cursor-pointer"
            >
              <option value="ALL">All providers</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name.startsWith("Dr.") ? s.name : `Dr. ${s.name}`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1 min-w-[144px]">
            <label className="text-[11.5px] font-medium text-slate-500">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-[34px] px-2.5 rounded-[4px] border border-slate-300 bg-white text-[12.5px] text-slate-800 cursor-pointer"
            >
              <option value="ALL">All</option>
              <option value="pending_partial">Pending / Partial</option>
              <option value="ordered">Ordered</option>
              <option value="administered">Administered</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="flex flex-col gap-1 flex-1 min-w-[200px] max-w-[320px]">
            <label className="text-[11.5px] font-medium text-slate-500">Search</label>
            <div className="relative">
              <Search
                size={14}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                placeholder="Patient, drug, lot, site…"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                className="h-[34px] w-full pl-8 pr-3 rounded-[4px] border border-slate-300 bg-white text-[12.5px] text-slate-800 placeholder:text-slate-400"
              />
            </div>
          </div>
        </div>

        {/* Table Panel */}
        <div className="overflow-x-auto">
        {activeTab === "injections" ? (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                <th style={{ ...TH, width: "20%" }}>Patient</th>
                <th style={{ ...TH, width: "30%" }}>Drug &amp; formulation</th>
                <th style={{ ...TH, width: "13%" }}>Route &amp; site</th>
                <th style={{ ...TH, width: "13%" }}>Ordered</th>
                <th style={{ ...TH, width: "14%" }}>Ordered by</th>
                <th style={{ ...TH, width: "10%" }}>Status</th>
                <th style={{ ...TH, width: "8%", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ padding: "32px 16px", textAlign: "center", color: "#94a3b8", fontSize: 13 }}>
                    Loading…
                  </td>
                </tr>
              ) : filteredInjections.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: "40px 16px", textAlign: "center", color: "#64748b", fontSize: 13 }}>
                    No injection orders match the current filters.
                  </td>
                </tr>
              ) : (
                filteredInjections.map((inj) => {
                  const isOrdered = inj.status === "ordered" || inj.status === "pending";
                  return (
                    <tr
                      key={inj.id}
                      style={{ borderBottom: "1px solid #f1f5f9" }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "#f8fafc")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "#ffffff")}
                    >
                      {/* Patient */}
                      <td style={TD}>
                        <button
                          type="button"
                          onClick={() => navigate(`/patients/${inj.patient_id}`)}
                          style={{
                            background: "transparent",
                            border: "none",
                            color: "#0B6E75",
                            fontWeight: 600,
                            padding: 0,
                            cursor: "pointer",
                            fontSize: 13,
                            textAlign: "left",
                          }}
                        >
                          {inj.patient_name || "Unknown patient"}
                        </button>
                        {inj.patient_mrn && (
                          <div
                            style={{
                              fontSize: 11,
                              color: "#64748b",
                              marginTop: 2,
                              whiteSpace: "nowrap",
                              ...MONO,
                            }}
                          >
                            {inj.patient_mrn}
                          </div>
                        )}
                      </td>

                      {/* Drug & formulation */}
                      <td style={TD}>
                        <div style={{ fontWeight: 600, color: "#0f172a" }}>{inj.name}</div>
                        <div style={{ fontSize: 12, color: "#475569", marginTop: 2, ...NUMERIC }}>
                          {[inj.dose, inj.frequency].filter(Boolean).join(" · ")}
                        </div>
                        {inj.nurse_notes && (
                          <div style={{ fontSize: 11, color: "#0369a1", marginTop: 3, maxWidth: 320 }}>
                            {inj.nurse_notes}
                          </div>
                        )}
                      </td>

                      {/* Route & site */}
                      <td style={TD}>
                        {inj.route && <RoutePill route={inj.route} />}
                        {inj.site && (
                          <div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>{inj.site}</div>
                        )}
                      </td>

                      {/* Ordered */}
                      <td style={{ ...TD, ...NUMERIC, color: "#334155", whiteSpace: "nowrap" }}>
                        {formatDate(inj.created_at || inj.administered_at)}
                      </td>

                      {/* Ordered by */}
                      <td style={{ ...TD, color: "#334155" }}>
                        {inj.ordered_by_name || inj.administered_by_name || "Dr. Ramasamy S"}
                      </td>

                      {/* Status */}
                      <td style={TD}>
                        <StatusPill status={inj.status} />
                      </td>

                      {/* Actions */}
                      <td style={{ ...TD, textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                          {isOrdered && (
                            <button
                              type="button"
                              onClick={() => setAdministerModal({ open: true, item: inj, type: "injection" })}
                              style={{
                                background: "transparent",
                                color: "#0B6E75",
                                border: "1px solid #0B6E75",
                                borderRadius: 4,
                                padding: "3px 8px",
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: "pointer",
                                whiteSpace: "nowrap",
                              }}
                            >
                              Administer
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(inj.id, "injection")}
                            style={{
                              background: "transparent",
                              border: "none",
                              color: "#94a3b8",
                              cursor: "pointer",
                              padding: 4,
                              display: "flex",
                            }}
                            title="Delete order"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        ) : (
          /* ── Vaccine table ── */
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                <th style={{ ...TH, width: "20%" }}>Patient</th>
                <th style={{ ...TH, width: "30%" }}>Vaccine</th>
                <th style={{ ...TH, width: "13%" }}>Route &amp; site</th>
                <th style={{ ...TH, width: "13%" }}>Ordered</th>
                <th style={{ ...TH, width: "14%" }}>Ordered by</th>
                <th style={{ ...TH, width: "10%" }}>Status</th>
                <th style={{ ...TH, width: "8%", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ padding: "32px 16px", textAlign: "center", color: "#94a3b8", fontSize: 13 }}>
                    Loading…
                  </td>
                </tr>
              ) : filteredVaccines.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: "40px 16px", textAlign: "center", color: "#64748b", fontSize: 13 }}>
                    No vaccine orders match the current filters.
                  </td>
                </tr>
              ) : (
                filteredVaccines.map((vac) => {
                  const isOrdered = vac.status === "ordered" || vac.status === "pending";
                  return (
                    <tr
                      key={vac.id}
                      style={{ borderBottom: "1px solid #f1f5f9" }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "#f8fafc")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "#ffffff")}
                    >
                      <td style={TD}>
                        <button
                          type="button"
                          onClick={() => navigate(`/patients/${vac.patient_id}`)}
                          style={{
                            background: "transparent",
                            border: "none",
                            color: "#0B6E75",
                            fontWeight: 600,
                            padding: 0,
                            cursor: "pointer",
                            fontSize: 13,
                            textAlign: "left",
                          }}
                        >
                          {vac.patient_name || "Unknown patient"}
                        </button>
                        {vac.patient_mrn && (
                          <div style={{ fontSize: 11, color: "#64748b", marginTop: 2, whiteSpace: "nowrap", ...MONO }}>
                            {vac.patient_mrn}
                          </div>
                        )}
                      </td>
                      <td style={TD}>
                        <div style={{ fontWeight: 600, color: "#0f172a" }}>{vac.vaccine_name || vac.name}</div>
                        <div style={{ fontSize: 12, color: "#475569", marginTop: 2, ...NUMERIC }}>
                          {[vac.dose, vac.series_number ? `Dose #${vac.series_number}` : null].filter(Boolean).join(" · ")}
                        </div>
                        {vac.notes && (
                          <div style={{ fontSize: 11, color: "#0369a1", marginTop: 3 }}>{vac.notes}</div>
                        )}
                      </td>
                      <td style={TD}>
                        {vac.route && <RoutePill route={vac.route} />}
                        {vac.site && <div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>{vac.site}</div>}
                      </td>
                      <td style={{ ...TD, ...NUMERIC, color: "#334155", whiteSpace: "nowrap" }}>
                        {formatDate(vac.created_at || vac.administered_at)}
                      </td>
                      <td style={{ ...TD, color: "#334155" }}>
                        {vac.ordered_by_name || vac.administered_by_name || "Dr. Ramasamy S"}
                      </td>
                      <td style={TD}>
                        <StatusPill status={vac.status} />
                      </td>
                      <td style={{ ...TD, textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                          {isOrdered && (
                            <button
                              type="button"
                              onClick={() => setAdministerModal({ open: true, item: vac, type: "vaccine" })}
                              style={{
                                background: "transparent",
                                color: "#0B6E75",
                                border: "1px solid #0B6E75",
                                borderRadius: 4,
                                padding: "3px 8px",
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              Administer
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(vac.id, "vaccine")}
                            style={{
                              background: "transparent",
                              border: "none",
                              color: "#94a3b8",
                              cursor: "pointer",
                              padding: 4,
                              display: "flex",
                            }}
                            title="Delete order"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
        </div>
      </div>

      {/* ── Modals ── */}
      {addInjectionModal && (
        <AddInjectionOrderModal
          patients={patients}
          staff={staff}
          user={user}
          onClose={() => setAddInjectionModal(false)}
          onSuccess={() => {
            setAddInjectionModal(false);
            notify("Injection order created successfully.");
            loadRecords();
          }}
        />
      )}

      {addVaccineModal && (
        <AddVaccineOrderModal
          patients={patients}
          staff={staff}
          user={user}
          onClose={() => setAddVaccineModal(false)}
          onSuccess={() => {
            setAddVaccineModal(false);
            notify("Vaccine order created successfully.");
            loadRecords();
          }}
        />
      )}

      {administerModal.open && administerModal.item && (
        <AdministerRecordModal
          item={administerModal.item}
          type={administerModal.type}
          staff={staff}
          user={user}
          onClose={() => setAdministerModal({ open: false, item: null, type: "injection" })}
          onSuccess={() => {
            setAdministerModal({ open: false, item: null, type: "injection" });
            notify("Administration recorded successfully.");
            loadRecords();
          }}
        />
      )}
    </div>
  );
}

// =============================================================================
// MODAL SHELL — shared backdrop + card
// =============================================================================
function ModalShell({
  title,
  maxWidth = 680,
  onClose,
  children,
}: {
  title: string;
  maxWidth?: number;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.45)",
        backdropFilter: "blur(2px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: 16,
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: 6,
          width: "100%",
          maxWidth,
          border: "1px solid #e2e8f0",
          overflow: "hidden",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "12px 20px",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: "#0B6E75",
            color: "#ffffff",
          }}
        >
          <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#ffffff", cursor: "pointer", padding: 4, display: "flex" }}
          >
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Shared form field styles
const LABEL: React.CSSProperties = { display: "block", fontSize: 12, fontWeight: 500, color: "#334155", marginBottom: 4 };
const INPUT: React.CSSProperties = {
  width: "100%",
  height: 34,
  padding: "0 10px",
  borderRadius: 4,
  border: "1px solid #cbd5e1",
  fontSize: 13,
  color: "#1e293b",
  background: "#ffffff",
  boxSizing: "border-box",
};
const SELECT: React.CSSProperties = { ...INPUT };

// =============================================================================
// ADD INJECTION ORDER MODAL
// =============================================================================
function AddInjectionOrderModal({
  patients,
  staff,
  user,
  onClose,
  onSuccess,
}: {
  patients: Row[];
  staff: Row[];
  user: Row;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [patientId, setPatientId] = useState<string>(patients[0]?.id || "");
  const [catalogueId, setCatalogueId] = useState<string | null>(null);
  const [drugName, setDrugName] = useState<string>("Lasix 20 mg ( 10 mg x 2 ml )");
  const [dose, setDose] = useState<string>("2.0 ml");
  const [route, setRoute] = useState<string>("Intravenous");
  const [site, setSite] = useState<string>("Basilic Vein - RH");
  const [frequency, setFrequency] = useState<string>("Once");
  const [period, setPeriod] = useState<number>(2);
  const [nurseNotes, setNurseNotes] = useState<string>("Start Immediate");
  const [comments, setComments] = useState<string>("Post Blood pressure and pulse rate monitor");
  const [status, setStatus] = useState<string>("ordered");
  const [submitting, setSubmitting] = useState<boolean>(false);

  const applyPreset = async (preset: (typeof INJECTION_PRESETS)[0]) => {
    setDrugName(preset.name);
    setDose(preset.dose);
    setRoute(preset.route);
    setSite(preset.site);
    setFrequency(preset.frequency);
    setPeriod(preset.period);
    setNurseNotes(preset.nurse_notes);
    setComments(preset.comments);
    try {
      const prefix = preset.name.split(" ")[0];
      const data = await api<Row[]>(`/injections/catalog?q=${encodeURIComponent(prefix)}`);
      const match = (data || []).find(
        (c) => c.name.toLowerCase() === preset.name.toLowerCase() || c.name.toLowerCase().startsWith(prefix.toLowerCase())
      );
      setCatalogueId(match ? match.id : null);
    } catch {
      setCatalogueId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId) { alert("Please select a patient."); return; }
    if (!drugName.trim()) { alert("Please enter drug name."); return; }
    setSubmitting(true);
    try {
      try {
        await api("/injections/orders", "POST", {
          patient_id: patientId,
          catalogue_id: catalogueId || null,
          medication_name_snapshot: drugName.trim(),
          dosage: dose.trim(),
          route: route.trim(),
          site: site.trim(),
          frequency: frequency.trim(),
          nurse_note: nurseNotes.trim(),
          comments: comments.trim(),
          status: status || "ordered",
        });
      } catch {
        await api("/records/injections", "POST", {
          patient_id: patientId,
          catalogue_id: catalogueId || null,
          name: drugName.trim(),
          dose: dose.trim(),
          route: route.trim(),
          site: site.trim(),
          frequency: frequency.trim(),
          period: period || 1,
          period_unit: "Day(s)",
          nurse_notes: nurseNotes.trim(),
          comments: comments.trim(),
          status: status || "ordered",
        });
      }
      onSuccess();
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Failed to create injection order.");
    } finally {
      setSubmitting(false);
    }
  };

  const { label: routeLbl } = routeLabel(route);

  return (
    <ModalShell title="Add injection order" maxWidth={680} onClose={onClose}>
      <form onSubmit={handleSave} style={{ padding: "16px 20px", overflowY: "auto", flex: 1 }}>
        {/* Formulary presets */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 500, color: "#64748b", marginBottom: 8 }}>
            Formulary quick-select
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {INJECTION_PRESETS.map((p) => {
              const { label: rLabel, color, bg, border } = routeLabel(p.route);
              const active = drugName === p.name;
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => applyPreset(p)}
                  style={{
                    background: active ? "#e0f7fa" : "#f1f5f9",
                    color: active ? "#0B6E75" : "#334155",
                    border: active ? "1px solid #0B6E75" : "1px solid #cbd5e1",
                    borderRadius: 4,
                    padding: "4px 10px",
                    fontSize: 12,
                    fontWeight: active ? 600 : 500,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span>{p.name.split(" ")[0]}</span>
                  <span
                    style={{
                      background: bg,
                      color,
                      border: `1px solid ${border}`,
                      borderRadius: 3,
                      padding: "0 5px",
                      fontSize: 10,
                      fontWeight: 600,
                    }}
                  >
                    {rLabel}
                  </span>
                  <span style={{ color: "#64748b", fontSize: 11, fontVariantNumeric: "tabular-nums" }}>{p.dose}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div style={{ gridColumn: "span 2" }}>
            <label style={LABEL}>Patient *</label>
            <select value={patientId} onChange={(e) => setPatientId(e.target.value)} required style={SELECT}>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.mrn ? `[${p.mrn}]` : ""}
                </option>
              ))}
            </select>
          </div>

          <div style={{ gridColumn: "span 2" }}>
            <label style={LABEL}>Drug name *</label>
            <InjectionAutocomplete
              value={drugName}
              catalogueId={catalogueId}
              onChangeText={(text) => { setDrugName(text); setCatalogueId(null); }}
              onSelect={(item) => { setDrugName(item.name); setCatalogueId(item.id); }}
              required
              placeholder="Search formulary (Lasix, Clexane, Orofer FCM, Heparin…)"
            />
          </div>

          <div>
            <label style={LABEL}>Dosage</label>
            <input type="text" value={dose} onChange={(e) => setDose(e.target.value)} placeholder="e.g. 2.0 ml" style={{ ...INPUT, fontVariantNumeric: "tabular-nums" }} />
          </div>

          <div>
            <label style={LABEL}>Route</label>
            <select value={route} onChange={(e) => setRoute(e.target.value)} style={SELECT}>
              <option value="Intravenous">Intravenous (IV)</option>
              <option value="Subcutaneous">Subcutaneous (SC)</option>
              <option value="Intramuscular">Intramuscular (IM)</option>
            </select>
          </div>

          <div>
            <label style={LABEL}>Injection site</label>
            <input type="text" value={site} onChange={(e) => setSite(e.target.value)} placeholder="e.g. Basilic Vein - RH" style={INPUT} />
          </div>

          <div>
            <label style={LABEL}>Frequency</label>
            <input type="text" value={frequency} onChange={(e) => setFrequency(e.target.value)} placeholder="e.g. Once" style={INPUT} />
          </div>

          <div style={{ gridColumn: "span 2" }}>
            <label style={LABEL}>Note to nurse</label>
            <input type="text" value={nurseNotes} onChange={(e) => setNurseNotes(e.target.value)} placeholder="e.g. Start Immediate" style={INPUT} />
          </div>

          <div style={{ gridColumn: "span 2" }}>
            <label style={LABEL}>Comments</label>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={2}
              placeholder="Follow-up instructions or administration precautions"
              style={{ ...INPUT, height: "auto", padding: "7px 10px", resize: "vertical" }}
            />
          </div>

          <div>
            <label style={LABEL}>Order status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} style={SELECT}>
              <option value="ordered">Ordered (pending)</option>
              <option value="administered">Administered immediately</option>
            </select>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            marginTop: 20,
            paddingTop: 12,
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            style={{ background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: 4, padding: "7px 16px", fontSize: 13, fontWeight: 500, color: "#475569", cursor: "pointer" }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            style={{ backgroundColor: "#0B6E75", color: "#ffffff", border: "none", borderRadius: 4, padding: "7px 18px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
          >
            {submitting ? "Saving…" : "Save order"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// =============================================================================
// ADD VACCINE ORDER MODAL
// =============================================================================
function AddVaccineOrderModal({
  patients,
  staff,
  user,
  onClose,
  onSuccess,
}: {
  patients: Row[];
  staff: Row[];
  user: Row;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [patientId, setPatientId] = useState<string>(patients[0]?.id || "");
  const [vaccineName, setVaccineName] = useState<string>("Influenza Vaccine (Quadrivalent)");
  const [cvxCode, setCvxCode] = useState<string>("141");
  const [dose, setDose] = useState<string>("0.5 mL");
  const [route, setRoute] = useState<string>("Intramuscular");
  const [site, setSite] = useState<string>("Right Deltoid");
  const [seriesNumber, setSeriesNumber] = useState<number>(1);
  const [notes, setNotes] = useState<string>("Annual cardiovascular influenza prophylaxis");
  const [status, setStatus] = useState<string>("ordered");
  const [submitting, setSubmitting] = useState<boolean>(false);

  const applyPreset = (p: (typeof VACCINE_PRESETS)[0]) => {
    setVaccineName(p.name);
    setCvxCode(p.cvx);
    setDose(p.dose);
    setRoute(p.route);
    setSite(p.site);
    setSeriesNumber(p.series);
    setNotes(p.notes);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId) { alert("Please select a patient."); return; }
    if (!vaccineName.trim()) { alert("Please enter vaccine name."); return; }
    setSubmitting(true);
    try {
      await api("/records/vaccines", "POST", {
        patient_id: patientId,
        vaccine_name: vaccineName.trim(),
        cvx_code: cvxCode.trim(),
        dose: dose.trim(),
        route: route.trim(),
        site: site.trim(),
        series_number: seriesNumber || 1,
        notes: notes.trim(),
        status,
      });
      onSuccess();
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Failed to create vaccine order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title="Add vaccine order" maxWidth={680} onClose={onClose}>
      <form onSubmit={handleSave} style={{ padding: "16px 20px", overflowY: "auto", flex: 1 }}>
        {/* Immunization presets */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 500, color: "#64748b", marginBottom: 8 }}>
            Common immunizations
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {VACCINE_PRESETS.map((p) => {
              const active = vaccineName === p.name;
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => applyPreset(p)}
                  style={{
                    background: active ? "#e0f7fa" : "#f1f5f9",
                    color: active ? "#0B6E75" : "#334155",
                    border: active ? "1px solid #0B6E75" : "1px solid #cbd5e1",
                    borderRadius: 4,
                    padding: "4px 10px",
                    fontSize: 12,
                    fontWeight: active ? 600 : 500,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Shield size={11} strokeWidth={2} />
                  <span>{p.name.split(" ")[0]}</span>
                  <span style={{ color: "#64748b", fontSize: 11, fontVariantNumeric: "tabular-nums" }}>{p.dose}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div style={{ gridColumn: "span 2" }}>
            <label style={LABEL}>Patient *</label>
            <select value={patientId} onChange={(e) => setPatientId(e.target.value)} required style={SELECT}>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.mrn ? `[${p.mrn}]` : ""}
                </option>
              ))}
            </select>
          </div>

          <div style={{ gridColumn: "span 2" }}>
            <label style={LABEL}>Vaccine name *</label>
            <input
              type="text"
              value={vaccineName}
              onChange={(e) => setVaccineName(e.target.value)}
              required
              placeholder="e.g. Influenza Vaccine (Quadrivalent)"
              style={INPUT}
            />
          </div>

          <div>
            <label style={LABEL}>CVX code</label>
            <input type="text" value={cvxCode} onChange={(e) => setCvxCode(e.target.value)} placeholder="e.g. 141" style={{ ...INPUT, ...MONO }} />
          </div>

          <div>
            <label style={LABEL}>Dose</label>
            <input type="text" value={dose} onChange={(e) => setDose(e.target.value)} placeholder="e.g. 0.5 mL" style={{ ...INPUT, fontVariantNumeric: "tabular-nums" }} />
          </div>

          <div>
            <label style={LABEL}>Route</label>
            <select value={route} onChange={(e) => setRoute(e.target.value)} style={SELECT}>
              <option value="Intramuscular">Intramuscular (IM)</option>
              <option value="Subcutaneous">Subcutaneous (SC)</option>
            </select>
          </div>

          <div>
            <label style={LABEL}>Injection site</label>
            <input type="text" value={site} onChange={(e) => setSite(e.target.value)} placeholder="e.g. Right Deltoid" style={INPUT} />
          </div>

          <div>
            <label style={LABEL}>Series / Dose #</label>
            <input
              type="number"
              min={1}
              max={5}
              value={seriesNumber}
              onChange={(e) => setSeriesNumber(parseInt(e.target.value) || 1)}
              style={{ ...INPUT, fontVariantNumeric: "tabular-nums" }}
            />
          </div>

          <div>
            <label style={LABEL}>Order status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} style={SELECT}>
              <option value="ordered">Ordered (pending)</option>
              <option value="administered">Administered immediately</option>
            </select>
          </div>

          <div style={{ gridColumn: "span 2" }}>
            <label style={LABEL}>Clinical notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Vaccination precautions or protocol justification"
              style={{ ...INPUT, height: "auto", padding: "7px 10px", resize: "vertical" }}
            />
          </div>
        </div>

        <div style={{ marginTop: 20, paddingTop: 12, borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" onClick={onClose} disabled={submitting} style={{ background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: 4, padding: "7px 16px", fontSize: 13, fontWeight: 500, color: "#475569", cursor: "pointer" }}>
            Cancel
          </button>
          <button type="submit" disabled={submitting} style={{ backgroundColor: "#0B6E75", color: "#ffffff", border: "none", borderRadius: 4, padding: "7px 18px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
            {submitting ? "Saving…" : "Save order"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// =============================================================================
// RECORD ADMINISTRATION MODAL
// =============================================================================
function AdministerRecordModal({
  item,
  type,
  staff,
  user,
  onClose,
  onSuccess,
}: {
  item: Row;
  type: "injection" | "vaccine";
  staff: Row[];
  user: Row;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [lotNumber, setLotNumber] = useState<string>("LOT-" + Math.floor(100000 + Math.random() * 900000));
  const [expiryDate, setExpiryDate] = useState<string>("");
  const [adminSite, setAdminSite] = useState<string>(item.site || "");
  const [adminBy, setAdminBy] = useState<string>(user?.id || staff[0]?.id || "");
  const [submitting, setSubmitting] = useState<boolean>(false);

  const { label: rLabel } = routeLabel(item.route || "");

  const handleAdminister = async () => {
    setSubmitting(true);
    try {
      if (item.is_order) {
        await api("/records/injections", "POST", {
          patient_id: item.patient_id,
          catalogue_id: item.catalogue_id || null,
          order_id: item.id,
          name: item.name || item.medication_name_snapshot,
          dose: item.dose || item.dosage || "",
          dosage: item.dosage || item.dose || "",
          route: item.route || "Subcutaneous (SC)",
          site: adminSite || item.site || "Deltoid - Left",
          lot_number: lotNumber,
          expiration_date: expiryDate || null,
          administered_by: adminBy,
          administered_at: new Date().toISOString(),
          nurse_notes: item.nurse_notes || item.nurse_note || "",
          comments: item.comments || "",
          status: "administered",
        });
        await api(`/injections/orders/${item.id}`, "PATCH", { status: "completed" });
      } else {
        await api(`/records/${type === "injection" ? "injections" : "vaccines"}/${item.id}/status`, "PATCH", {
          status: "administered",
        });
      }
      onSuccess();
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Failed to update administration status.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title="Record administration" maxWidth={480} onClose={onClose}>
      <div style={{ padding: "16px 20px" }}>
        {/* Drug summary */}
        <div
          style={{
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: 4,
            padding: "10px 14px",
            marginBottom: 16,
          }}
        >
          <div style={{ fontWeight: 600, color: "#0f172a", fontSize: 14 }}>{item.name || item.vaccine_name}</div>
          <div style={{ fontSize: 12, color: "#475569", marginTop: 4, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {item.dose && <span style={NUMERIC}>{item.dose}</span>}
            {item.route && (
              <>
                <span style={{ color: "#cbd5e1" }}>·</span>
                <RoutePill route={item.route} />
              </>
            )}
            {item.site && (
              <>
                <span style={{ color: "#cbd5e1" }}>·</span>
                <span>{item.site}</span>
              </>
            )}
          </div>
          <div style={{ fontSize: 12, color: "#334155", marginTop: 6 }}>
            Patient: <strong>{item.patient_name || "Patient"}</strong>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Lot number */}
          <div>
            <label style={LABEL}>Lot number</label>
            <input
              type="text"
              value={lotNumber}
              onChange={(e) => setLotNumber(e.target.value)}
              style={{ ...INPUT, ...MONO }}
            />
          </div>

          {/* Expiry date */}
          <div>
            <label style={LABEL}>Expiry date</label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              style={INPUT}
            />
          </div>

          {/* Administration site */}
          <div>
            <label style={LABEL}>Administration site</label>
            <input
              type="text"
              value={adminSite}
              onChange={(e) => setAdminSite(e.target.value)}
              placeholder="e.g. Abdomen lower left"
              style={INPUT}
            />
          </div>

          {/* Administered by */}
          <div>
            <label style={LABEL}>Administered by</label>
            <select value={adminBy} onChange={(e) => setAdminBy(e.target.value)} style={SELECT}>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.role})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginTop: 20, paddingTop: 12, borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" onClick={onClose} disabled={submitting} style={{ background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: 4, padding: "7px 16px", fontSize: 13, fontWeight: 500, color: "#475569", cursor: "pointer" }}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleAdminister}
            disabled={submitting}
            style={{ backgroundColor: "#0B6E75", color: "#ffffff", border: "none", borderRadius: 4, padding: "7px 18px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
          >
            {submitting ? "Recording…" : "Confirm administration"}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
