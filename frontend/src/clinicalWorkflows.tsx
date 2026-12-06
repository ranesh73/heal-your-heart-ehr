import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  api,
  Row,
  dateTime,
  day,
  today,
  branch,
} from "./api";
import { useApp } from "./context";
import { Modal, Button, Badge } from "./ui";
import {
  Pill,
  Syringe,
  ShieldAlert,
  Activity,
  LineChart,
  Search,
  Plus,
  Trash2,
  Edit2,
  Printer,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Clock,
  TrendingUp,
  FileText,
  X,
  Check,
  Eye,
  ShieldCheck,
  Scale,
  HeartPulse,
  Sparkles,
  History,
  ClipboardList,
  ClipboardCheck,
} from "lucide-react";
import { InjectionAutocomplete } from "./InjectionAutocomplete";
import { CatalogAutocomplete } from "./CatalogAutocomplete";

export function formatDoctorName(name?: string): string {
  if (!name) return "";
  const trimmed = name.trim();
  if (trimmed.startsWith("Dr.") || trimmed.startsWith("Dr ")) {
    return trimmed;
  }
  return `Dr. ${trimmed}`;
}

// ============================================================================
// 1. MEDICATIONS & SUPPLEMENTS WORKFLOW (CharmHealth Frame 38 & 42)
// ============================================================================

interface PrescriptionDraftItem {
  drug_name: string;
  trade_name?: string;
  dosage: string;
  dose_unit: string;
  route: string;
  morning: string;
  afternoon: string;
  evening: string;
  night: string;
  timing_when: string;
  period_count: number;
  period_unit: string;
  dispense_count: number;
  dispense_unit: string;
  refills: number;
  daw: boolean;
  start_date: string;
  end_date: string;
  instructions: string;
  is_supplement: boolean;
  default_dosage: boolean;
}

const defaultDraftItem = (isSupplement = false): PrescriptionDraftItem => {
  const d = new Date();
  const start = d.toISOString().slice(0, 10);
  const endD = new Date(d.getTime() + 30 * 24 * 60 * 60 * 1000);
  const end = endD.toISOString().slice(0, 10);
  return {
    drug_name: "",
    dosage: "1",
    dose_unit: "Tablet",
    route: "Oral",
    morning: "1",
    afternoon: "0",
    evening: "1",
    night: "0",
    timing_when: "After food",
    period_count: 30,
    period_unit: "Days",
    dispense_count: 60,
    dispense_unit: "Tablets",
    refills: 0,
    daw: false,
    start_date: start,
    end_date: end,
    instructions: "",
    is_supplement: isSupplement,
    default_dosage: true,
  };
};

export function AddPrescriptionModal({
  patientId,
  isSupplementDefault = false,
  onClose,
  onSaved,
}: {
  patientId: string;
  isSupplementDefault?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { staff, user, notify } = useApp();
  const [items, setItems] = useState<PrescriptionDraftItem[]>([
    defaultDraftItem(isSupplementDefault),
  ]);
  const [providerId, setProviderId] = useState(
    user?.role === "doctor"
      ? user.id
      : staff.find((s) => s.role === "doctor")?.id || user.id
  );
  const [pharmacyNotes, setPharmacyNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCardioHemodynamics, setShowCardioHemodynamics] = useState(false);
  const [activeSearchIdx, setActiveSearchIdx] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Catalogs query
  const { data: catalogs = [] } = useQuery<Row[]>({
    queryKey: ["catalogs", "medication", searchQuery],
    queryFn: () =>
      api<Row[]>(
        `/catalogs?kind=medication${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ""
        }`
      ),
    staleTime: 60000,
  });

  const updateItem = (index: number, updates: Partial<PrescriptionDraftItem>) => {
    setItems((prev) => {
      const copy = [...prev];
      const next = { ...copy[index], ...updates };
      // auto-update dispense count if morning/afternoon/evening/night or period changed
      if (
        updates.morning !== undefined ||
        updates.afternoon !== undefined ||
        updates.evening !== undefined ||
        updates.night !== undefined ||
        updates.period_count !== undefined
      ) {
        const m = parseFloat(next.morning) || 0;
        const a = parseFloat(next.afternoon) || 0;
        const e = parseFloat(next.evening) || 0;
        const n = parseFloat(next.night) || 0;
        const dailyTotal = m + a + e + n;
        const days =
          next.period_unit === "Weeks"
            ? next.period_count * 7
            : next.period_unit === "Months"
              ? next.period_count * 30
              : next.period_count;
        next.dispense_count = Math.ceil(dailyTotal * days) || 30;
      }
      copy[index] = next;
      return copy;
    });
  };

  const removeItem = (index: number) => {
    if (items.length === 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const addItem = (asSupplement = false) => {
    setItems((prev) => [...prev, defaultDraftItem(asSupplement)]);
  };

  const handleSave = async (printAfter = false) => {
    setError(null);
    for (let i = 0; i < items.length; i++) {
      if (!items[i].drug_name.trim()) {
        setError(`Please enter or select a drug name for item #${i + 1}`);
        return;
      }
    }
    setSaving(true);
    try {
      for (const it of items) {
        const maen = `${it.morning || "0"}-${it.afternoon || "0"}-${it.evening || "0"
          }-${it.night || "0"}`;
        const directions = `${it.dosage} ${it.dose_unit} ${it.route} (${maen}) ${it.timing_when
          }${it.instructions ? ". " + it.instructions : ""}`;
        await api("/records/medications", "POST", {
          patient_id: patientId,
          drug_name: it.drug_name,
          trade_name: it.trade_name || it.drug_name,
          dosage: `${it.dosage} ${it.dose_unit}`,
          route: it.route,
          morning: it.morning,
          afternoon: it.afternoon,
          evening: it.evening,
          night: it.night,
          maen,
          timing_when: it.timing_when,
          dose_unit: it.dose_unit,
          dispense_unit: it.dispense_unit,
          period: `${it.period_count} ${it.period_unit}`,
          dispense: `${it.dispense_count} ${it.dispense_unit}`,
          refills: it.refills,
          daw: it.daw,
          start_date: it.start_date,
          end_date: it.end_date,
          directions,
          instructions: it.instructions,
          is_supplement: it.is_supplement,
          provider_id: providerId,
          status: "active",
        });
      }
      notify(`Successfully prescribed ${items.length} item(s)`);
      onSaved();
      if (printAfter) {
        window.print();
      }
      onClose();
    } catch (e: any) {
      setError(e.message || "Failed to save prescription");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={
        isSupplementDefault
          ? "Prescribe Dietary Supplements"
          : "Add Prescriptions"
      }
      description="Prescribe medications and supplements with discrete M-A-E-N timing, DAW controls, and pharmacy instructions."
      onClose={onClose}
      wide
      className="charm-clinical-modal"
    >
      <div className="charm-modal-scroll-body">
        <div className="charm-rx-modal">
        {error && (
          <div className="charm-alert charm-alert-danger">
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <div className="charm-rx-header-row">
          <div className="charm-form-group">
            <label>Prescribing Clinician</label>
            <select
              value={providerId}
              onChange={(e) => setProviderId(e.target.value)}
              className="charm-select"
            >
              {staff
                .filter((s) => s.role === "doctor" || s.id === user.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatDoctorName(s.name)} ({s.specialty || "Cardiologist"})
                  </option>
                ))}
            </select>
          </div>
          <div className="charm-form-group">
            <label>Pharmacy Notes / Intra-Office Instructions</label>
            <input
              type="text"
              placeholder="e.g. Dispense 1-month supply. Brand Telma required."
              value={pharmacyNotes}
              onChange={(e) => setPharmacyNotes(e.target.value)}
              className="charm-input"
            />
          </div>
        </div>

        <div className="charm-rx-items-list">
          {items.map((item, idx) => (
            <div key={idx} className="charm-rx-card">
              <div className="charm-rx-card-head">
                <span className="charm-rx-num">#{idx + 1}</span>
                <span className="charm-rx-card-title">
                  {item.is_supplement ? "Dietary Supplement" : "Prescription Medication"}
                </span>
                <label className="charm-toggle-label">
                  <input
                    type="checkbox"
                    checked={item.is_supplement}
                    onChange={(e) =>
                      updateItem(idx, { is_supplement: e.target.checked })
                    }
                  />
                  Supplement
                </label>
                <div style={{ flex: 1 }} />
                <button
                  type="button"
                  className="charm-btn-icon-danger"
                  onClick={() => removeItem(idx)}
                  disabled={items.length === 1}
                  title="Remove this medication"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              {/* Drug Autocomplete Search */}
              <div className="charm-rx-drug-row">
                <div style={{ flex: 2 }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 4 }}>
                    Drug Name / Formulation *
                  </label>
                  <CatalogAutocomplete
                    value={item.drug_name}
                    type="medicine"
                    placeholder="Search master formulary (e.g. Telma, Rosuva gold, Isosorbide, Diamicron)..."
                    onChangeText={(text) => updateItem(idx, { drug_name: text })}
                    onSelect={(cat) => {
                      updateItem(idx, {
                        drug_name: cat.name,
                        trade_name: cat.trade_name || cat.name,
                        route: cat.route || item.route || "Oral",
                        instructions: cat.details?.instructions || item.instructions,
                      });
                    }}
                    required
                  />
                </div>

                <div className="charm-form-group" style={{ flex: 1 }}>
                  <label>Dose Qty</label>
                  <input
                    type="text"
                    value={item.dosage}
                    onChange={(e) => updateItem(idx, { dosage: e.target.value })}
                    className="charm-input"
                    placeholder="e.g. 1, 500, 20"
                  />
                </div>

                <div className="charm-form-group" style={{ flex: 1 }}>
                  <label>Dose Unit</label>
                  <select
                    value={item.dose_unit}
                    onChange={(e) =>
                      updateItem(idx, {
                        dose_unit: e.target.value,
                        dispense_unit: e.target.value + "s",
                      })
                    }
                    className="charm-select"
                  >
                    <option value="Tablet">Tablet</option>
                    <option value="Capsule">Capsule</option>
                    <option value="mg">mg</option>
                    <option value="ml">ml</option>
                    <option value="Puff">Puff</option>
                    <option value="Drop">Drop</option>
                    <option value="Sachet">Sachet</option>
                  </select>
                </div>

                <div className="charm-form-group" style={{ flex: 1 }}>
                  <label>Route</label>
                  <select
                    value={item.route}
                    onChange={(e) => updateItem(idx, { route: e.target.value })}
                    className="charm-select"
                  >
                    <option value="Oral">Oral</option>
                    <option value="Sublingual">Sublingual</option>
                    <option value="Inhalation">Inhalation</option>
                    <option value="Topical">Topical</option>
                    <option value="Subcutaneous">Subcutaneous</option>
                    <option value="Intravenous">Intravenous</option>
                  </select>
                </div>
              </div>

              {/* Discrete M-A-E-N Frequency & Timing */}
              <div className="charm-rx-maen-row">
                <div className="charm-maen-box">
                  <span className="charm-maen-title">Timing (M - A - E - N):</span>
                  <div className="charm-maen-inputs">
                    <div className="charm-maen-col">
                      <small>M (Morn)</small>
                      <input
                        type="text"
                        value={item.morning}
                        onChange={(e) => updateItem(idx, { morning: e.target.value })}
                        className="charm-maen-input"
                      />
                    </div>
                    <span className="charm-maen-sep">-</span>
                    <div className="charm-maen-col">
                      <small>A (Noon)</small>
                      <input
                        type="text"
                        value={item.afternoon}
                        onChange={(e) =>
                          updateItem(idx, { afternoon: e.target.value })
                        }
                        className="charm-maen-input"
                      />
                    </div>
                    <span className="charm-maen-sep">-</span>
                    <div className="charm-maen-col">
                      <small>E (Eve)</small>
                      <input
                        type="text"
                        value={item.evening}
                        onChange={(e) => updateItem(idx, { evening: e.target.value })}
                        className="charm-maen-input"
                      />
                    </div>
                    <span className="charm-maen-sep">-</span>
                    <div className="charm-maen-col">
                      <small>N (Night)</small>
                      <input
                        type="text"
                        value={item.night}
                        onChange={(e) => updateItem(idx, { night: e.target.value })}
                        className="charm-maen-input"
                      />
                    </div>
                  </div>
                  <div className="charm-maen-presets">
                    <button
                      type="button"
                      className="charm-pill-btn"
                      onClick={() =>
                        updateItem(idx, {
                          morning: "1",
                          afternoon: "0",
                          evening: "0",
                          night: "0",
                        })
                      }
                    >
                      OD (1-0-0-0)
                    </button>
                    <button
                      type="button"
                      className="charm-pill-btn"
                      onClick={() =>
                        updateItem(idx, {
                          morning: "1",
                          afternoon: "0",
                          evening: "1",
                          night: "0",
                        })
                      }
                    >
                      BD (1-0-1-0)
                    </button>
                    <button
                      type="button"
                      className="charm-pill-btn"
                      onClick={() =>
                        updateItem(idx, {
                          morning: "1",
                          afternoon: "1",
                          evening: "1",
                          night: "0",
                        })
                      }
                    >
                      TDS (1-1-1-0)
                    </button>
                    <button
                      type="button"
                      className="charm-pill-btn"
                      onClick={() =>
                        updateItem(idx, {
                          morning: "0",
                          afternoon: "0",
                          evening: "0",
                          night: "1",
                        })
                      }
                    >
                      HS (0-0-0-1)
                    </button>
                  </div>
                </div>

                <div className="charm-form-group" style={{ flex: 1.2 }}>
                  <label>When</label>
                  <select
                    value={item.timing_when}
                    onChange={(e) =>
                      updateItem(idx, { timing_when: e.target.value })
                    }
                    className="charm-select"
                  >
                    <option value="After food">After food (Post-prandial)</option>
                    <option value="Before food">Before food (Pre-prandial)</option>
                    <option value="With food">With food</option>
                    <option value="At bedtime">At bedtime (Bedtime)</option>
                    <option value="Empty stomach">Empty stomach</option>
                    <option value="As needed (PRN)">As needed (PRN)</option>
                  </select>
                </div>
              </div>

              {/* Period, Dispense, Refill & DAW */}
              <div className="charm-rx-dispense-row">
                <div className="charm-form-group" style={{ flex: 1 }}>
                  <label>Period (Duration)</label>
                  <div className="charm-input-group">
                    <input
                      type="number"
                      min={1}
                      value={item.period_count}
                      onChange={(e) =>
                        updateItem(idx, {
                          period_count: parseInt(e.target.value) || 1,
                        })
                      }
                      className="charm-input"
                    />
                    <select
                      value={item.period_unit}
                      onChange={(e) =>
                        updateItem(idx, { period_unit: e.target.value })
                      }
                      className="charm-select"
                    >
                      <option value="Days">Days</option>
                      <option value="Weeks">Weeks</option>
                      <option value="Months">Months</option>
                    </select>
                  </div>
                </div>

                <div className="charm-form-group" style={{ flex: 1 }}>
                  <label>Dispense Qty</label>
                  <div className="charm-input-group">
                    <input
                      type="number"
                      min={1}
                      value={item.dispense_count}
                      onChange={(e) =>
                        updateItem(idx, {
                          dispense_count: parseInt(e.target.value) || 1,
                        })
                      }
                      className="charm-input"
                    />
                    <input
                      type="text"
                      value={item.dispense_unit}
                      onChange={(e) =>
                        updateItem(idx, { dispense_unit: e.target.value })
                      }
                      className="charm-input"
                      placeholder="Units"
                    />
                  </div>
                </div>

                <div className="charm-form-group" style={{ flex: 0.8 }}>
                  <label>Refills</label>
                  <select
                    value={item.refills}
                    onChange={(e) =>
                      updateItem(idx, { refills: parseInt(e.target.value) || 0 })
                    }
                    className="charm-select"
                  >
                    <option value={0}>0 (No refills)</option>
                    <option value={1}>1 Refill</option>
                    <option value={2}>2 Refills</option>
                    <option value={3}>3 Refills</option>
                    <option value={5}>5 Refills</option>
                  </select>
                </div>

                <div className="charm-form-group" style={{ flex: 1 }}>
                  <label>Start Date</label>
                  <input
                    type="date"
                    value={item.start_date}
                    onChange={(e) => updateItem(idx, { start_date: e.target.value })}
                    className="charm-input"
                  />
                </div>

                <div className="charm-form-group" style={{ flex: 1 }}>
                  <label>End Date</label>
                  <input
                    type="date"
                    value={item.end_date}
                    onChange={(e) => updateItem(idx, { end_date: e.target.value })}
                    className="charm-input"
                  />
                </div>

                <div
                  className="charm-form-group"
                  style={{
                    flex: 1.2,
                    display: "flex",
                    alignItems: "center",
                    paddingTop: 18,
                  }}
                >
                  <label className="charm-checkbox-label">
                    <input
                      type="checkbox"
                      checked={item.daw}
                      onChange={(e) => updateItem(idx, { daw: e.target.checked })}
                    />
                    <span>
                      <strong>DAW</strong> (Dispense As Written)
                    </span>
                  </label>
                </div>
              </div>

              {/* Patient Instructions */}
              <div className="charm-rx-instructions-row">
                <label>Patient Instructions / Special Directions</label>
                <input
                  type="text"
                  placeholder="e.g. Take with a full glass of warm water. Monitor blood pressure weekly."
                  value={item.instructions}
                  onChange={(e) => updateItem(idx, { instructions: e.target.value })}
                  className="charm-input"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="charm-rx-add-more-row">
          <button
            type="button"
            className="charm-link-btn"
            onClick={() => addItem(false)}
          >
            <Plus size={15} /> Add Another Medication
          </button>
          <button
            type="button"
            className="charm-link-btn"
            onClick={() => addItem(true)}
          >
            <Plus size={15} /> Add Dietary Supplement
          </button>
        </div>
        </div>
      </div>

      <div className="charm-modal-footer">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button
          variant="secondary"
          onClick={() => handleSave(true)}
          disabled={saving}
        >
          <Printer size={15} style={{ marginRight: 6 }} /> Save &amp; Print Rx
        </Button>
        <Button
          variant="primary"
          onClick={() => handleSave(false)}
          disabled={saving}
        >
          {saving ? "Saving Prescriptions..." : "Save Prescriptions"}
        </Button>
      </div>
    </Modal>
  );
}

export function DiscontinueModal({
  medication,
  onClose,
  onSaved,
}: {
  medication: Row;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useApp();
  const [reason, setReason] = useState("Course Completed");
  const [stopDate, setStopDate] = useState(today());
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    setSaving(true);
    try {
      await api(`/records/medications/${medication.id}/status`, "POST", {
        status: "discontinued",
        version: medication.version,
      });
      // also update note with discontinue reason
      await api(`/records/medications/${medication.id}`, "PUT", {
        end_date: stopDate,
        instructions: medication.instructions
          ? `${medication.instructions} [Discontinued on ${stopDate}: ${reason}. ${notes}]`
          : `Discontinued on ${stopDate}: ${reason}. ${notes}`,
      });
      notify("Medication marked as discontinued");
      onSaved();
      onClose();
    } catch (e: any) {
      alert(e.message || "Failed to discontinue medication");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={`Discontinue Medication: ${medication.drug_name || medication.trade_name || "Medication"}`}
      description="Mark this medication as discontinued in the patient's active chart. Full history is preserved."
      onClose={onClose}
    >
      <div className="charm-form-grid" style={{ padding: 18 }}>
        <div className="charm-form-group">
          <label>Discontinuation Date</label>
          <input
            type="date"
            value={stopDate}
            onChange={(e) => setStopDate(e.target.value)}
            className="charm-input"
          />
        </div>
        <div className="charm-form-group">
          <label>Discontinuation Reason</label>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="charm-select"
          >
            <option value="Course Completed">Course Completed</option>
            <option value="Adverse Reaction / Intolerance">
              Adverse Reaction / Intolerance
            </option>
            <option value="Ineffective Therapy">Ineffective Therapy</option>
            <option value="Switched Medication">Switched Medication</option>
            <option value="Cost / Insurance Issue">Cost / Insurance Issue</option>
            <option value="Patient Non-Compliant">Patient Non-Compliant</option>
            <option value="Other">Other</option>
          </select>
        </div>
        <div className="charm-form-group" style={{ gridColumn: "1 / -1" }}>
          <label>Clinical Notes</label>
          <textarea
            rows={3}
            placeholder="Document rationale, substitute drug prescribed, or adverse signs..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="charm-input"
          />
        </div>
      </div>
      <div className="charm-modal-footer">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="danger" onClick={handleSubmit} disabled={saving}>
          {saving ? "Discontinuing..." : "Confirm Discontinue"}
        </Button>
      </div>
    </Modal>
  );
}

export function PrintPrescriptionModal({
  patient,
  medications,
  onClose,
}: {
  patient: Row;
  medications: Row[];
  onClose: () => void;
}) {
  const { staff, user } = useApp();
  const activeMedications = medications.filter((m) => m.status === "active");

  return (
    <Modal
      title="Print Prescription Slip"
      description="Preview and print official clinic prescription sheet."
      onClose={onClose}
      wide
    >
      <div className="charm-print-container" id="charm-printable-rx">
        <div className="charm-rx-paper">
          <div className="charm-rx-paper-header">
            <div>
              <h2 style={{ margin: 0, color: "#006699", fontSize: 20 }}>
                HEAL YOUR HEART
              </h2>
              <p
                style={{
                  margin: "2px 0 0",
                  fontSize: 12,
                  color: "#64748b",
                  textTransform: "uppercase",
                  letterSpacing: 1,
                }}
              >
                Vaso-Meditech Advanced EECP Heart Treatment Centre
              </p>
              <small style={{ color: "#475569" }}>
                Licensed Cardiology & Non-Invasive EECP Day-Care Clinic · Chennai
              </small>
            </div>
            <div style={{ textAlign: "right", fontSize: 12, color: "#475569" }}>
              <strong>Date:</strong> {day(today())}
              <br />
              <strong>Rx ID:</strong> RX-{patient.mrn || "HEAL"}-
              {new Date().getTime().toString().slice(-4)}
            </div>
          </div>

          <div className="charm-rx-patient-box">
            <div className="charm-rx-pat-col">
              <strong>Patient:</strong> {patient.name}
            </div>
            <div className="charm-rx-pat-col">
              <strong>MRN:</strong> {patient.mrn || "—"}
            </div>
            <div className="charm-rx-pat-col">
              <strong>Age / Sex:</strong> {patient.age || "—"} yrs /{" "}
              {patient.sex || "—"}
            </div>
            <div className="charm-rx-pat-col">
              <strong>Phone:</strong> {patient.phone || "—"}
            </div>
          </div>

          <div className="charm-rx-body">
            <div className="charm-rx-symbol">℞</div>
            <table className="charm-rx-table">
              <thead>
                <tr>
                  <th style={{ width: "35%" }}>Drug Name & Strength</th>
                  <th style={{ width: "20%" }}>Dosage / Timing (M-A-E-N)</th>
                  <th style={{ width: "20%" }}>When & Route</th>
                  <th style={{ width: "15%" }}>Duration / Qty</th>
                  <th style={{ width: "10%" }}>DAW</th>
                </tr>
              </thead>
              <tbody>
                {activeMedications.map((m, idx) => (
                  <tr key={m.id || idx}>
                    <td>
                      <strong>{m.drug_name || m.trade_name || "Medication"}</strong>
                      {(m.dosage || m.dose) && (
                        <span style={{ fontSize: 11, color: "#475569", marginLeft: 6 }}>
                          · {m.dosage || m.dose}
                        </span>
                      )}
                      {m.instructions && (
                        <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>
                          {m.instructions}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className="charm-badge charm-badge-maen">
                        {m.maen ||
                          `${m.morning || 0}-${m.afternoon || 0}-${m.evening || 0
                          }-${m.night || 0}`}
                      </span>
                      <div style={{ fontSize: 11, marginTop: 2 }}>{m.dosage}</div>
                    </td>
                    <td>
                      {m.timing_when || "After food"}
                      <div style={{ fontSize: 11, color: "#64748b" }}>
                        {m.route || "Oral"}
                      </div>
                    </td>
                    <td>
                      {m.period || "30 Days"}
                      <div style={{ fontSize: 11, color: "#64748b" }}>
                        Disp: {m.dispense || "30"}
                      </div>
                    </td>
                    <td>
                      {m.daw ? (
                        <span style={{ color: "#b91c1c", fontWeight: 700 }}>
                          DAW
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="charm-rx-footer-box">
            <div style={{ fontSize: 11, color: "#64748b" }}>
              * Please take medications exactly as prescribed. Do not stop abruptly.
              <br />* For emergencies or adverse symptoms, call clinic emergency
              hotline.
            </div>
            <div className="charm-rx-sig-box">
              <div style={{ borderBottom: "1px solid #94a3b8", width: 180, marginBottom: 4 }} />
              <strong>{formatDoctorName(user.name)}</strong>
              <div style={{ fontSize: 11, color: "#64748b" }}>
                Cardiologist / EECP Specialist
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="charm-modal-footer">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button variant="primary" onClick={() => window.print()}>
          <Printer size={15} style={{ marginRight: 6 }} /> Print Prescription
        </Button>
      </div>
    </Modal>
  );
}

export function MedicationsSection({
  patient,
  medications = [],
  writable,
  onRefresh,
}: {
  patient: Row;
  medications: Row[];
  writable: boolean;
  onRefresh: () => void;
}) {
  const [subTab, setSubTab] = useState<"Medications" | "Supplements">("Medications");
  const [statusFilter, setStatusFilter] = useState<"active" | "discontinued" | "all">("active");
  const [modal, setModal] = useState<"" | "add" | "supplement" | "discontinue" | "print">("");
  const [selectedMed, setSelectedMed] = useState<Row | null>(null);

  const filteredMeds = useMemo(() => {
    return medications.filter((m) => {
      // supplement filter
      const isSupp = !!m.is_supplement;
      if (subTab === "Supplements" && !isSupp) return false;
      if (subTab === "Medications" && isSupp) return false;
      // status filter
      if (statusFilter === "active" && m.status !== "active") return false;
      if (statusFilter === "discontinued" && m.status !== "discontinued") return false;
      return true;
    });
  }, [medications, subTab, statusFilter]);

  const activeCount = medications.filter((m) => m.status === "active" && !m.is_supplement).length;
  const suppCount = medications.filter((m) => m.status === "active" && m.is_supplement).length;

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Header Bar */}
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[16px] font-semibold text-slate-900">Medications</h2>
          <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-[12.5px]">
            <button
              type="button"
              onClick={() => setSubTab("Medications")}
              className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                subTab === "Medications"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Medications ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("Supplements")}
              className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                subTab === "Supplements"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Supplements ({suppCount})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            style={{ height: 32, minHeight: 32, padding: "4px 28px 4px 10px", fontSize: 12.5, lineHeight: "1.3" }}
            className="rounded-md border border-slate-200 bg-white text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
          >
            <option value="active">Active {subTab}</option>
            <option value="discontinued">Discontinued</option>
            <option value="all">All Records</option>
          </select>

          <button
            type="button"
            onClick={() => setModal("print")}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium cursor-pointer"
          >
            <Printer size={13.5} />
            <span>Print Rx</span>
          </button>

          {writable && (
            <>
              <button
                type="button"
                onClick={() => setModal("supplement")}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium cursor-pointer"
              >
                <span>+ Supplement</span>
              </button>
              <button
                type="button"
                onClick={() => setModal("add")}
                aria-label="+ Medication"
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
              >
                <Plus size={14} />
                <span>Medication</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Unified Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-slate-200 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide bg-slate-50/40">
              <th className="py-2.5 px-5">Drug Details</th>
              <th className="py-2.5 px-4">Timing &amp; Directions</th>
              <th className="py-2.5 px-4">Period &amp; Dispense</th>
              <th className="py-2.5 px-4">Dates</th>
              <th className="py-2.5 px-4">Prescribed By</th>
              <th className="py-2.5 px-4">Status</th>
              {writable && <th className="py-2.5 px-5 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredMeds.length === 0 ? (
              <tr>
                <td colSpan={writable ? 7 : 6} className="py-12 text-center text-slate-400 text-[13px]">
                  {statusFilter === "active"
                    ? `No active ${subTab.toLowerCase()} recorded for this patient.`
                    : `No ${statusFilter} ${subTab.toLowerCase()} records.`}
                </td>
              </tr>
            ) : (
              filteredMeds.map((med) => (
                <tr key={med.id} className={`hover:bg-slate-50/70 transition-colors ${med.status === "discontinued" ? "opacity-65" : ""}`}>
                  <td className="py-3 px-5 align-top">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-900">
                        {med.drug_name || med.trade_name || med.name || "Prescribed Medication"}
                      </span>
                      {med.daw && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                          DAW
                        </span>
                      )}
                      {med.is_supplement && (
                        <span className="px-1.5 py-0.5 rounded bg-[#0B6E75]/10 text-[#0B6E75] text-[10px] font-semibold">
                          Supplement
                        </span>
                      )}
                    </div>
                    {med.generic_name && (
                      <div className="text-[12px] text-slate-500 mt-0.5">{med.generic_name}</div>
                    )}
                    <div className="text-[11.5px] text-slate-500 mt-0.5">
                      {(med.dosage || med.dose) ? `${med.dosage || med.dose} · ` : ""}Route: {med.route || "Oral"}
                    </div>
                    {med.instructions && (
                      <div className="text-[11.5px] text-[#0B6E75] mt-1">
                        {med.instructions}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 align-top">
                    <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[12px] font-semibold tabular-nums">
                      {med.maen || `${med.morning || 0}-${med.afternoon || 0}-${med.evening || 0}-${med.night || 0}`}
                    </span>
                    <div className="text-[11.5px] text-slate-500 mt-1">
                      {med.timing_when || "After food"}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top">
                    <div className="font-medium text-slate-800">
                      {med.period || (med.duration_days ? `${med.duration_days} Days` : "30 Days")}
                    </div>
                    <div className="text-[11.5px] text-slate-500 mt-0.5">
                      Disp: {med.dispense || (med.quantity ? `${med.quantity} ${med.dispense_unit || "Tablets"}` : "—")} · Refills: {med.refills ?? 0}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap text-[12px]">
                    <div className="text-slate-700">Start: {med.start_date ? day(med.start_date) : "—"}</div>
                    <div className="text-slate-400 mt-0.5">End: {med.end_date ? day(med.end_date) : "—"}</div>
                  </td>
                  <td className="py-3 px-4 align-top">
                    <div className="text-slate-800">
                      {med.provider_name ? formatDoctorName(med.provider_name) : "Cardiology Team"}
                    </div>
                    <div className="text-[11.5px] text-slate-400 tabular-nums mt-0.5">
                      {med.created_at ? day(med.created_at) : "—"}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                        (med.status || "active") === "active"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {med.status || "active"}
                    </span>
                  </td>
                  {writable && (
                    <td className="py-3 px-5 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2.5 text-[12px]">
                        {med.status === "active" && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMed(med);
                              setModal("discontinue");
                            }}
                            className="font-medium text-amber-700 hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 rounded px-1"
                          >
                            Stop
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (confirm(`Delete ${med.drug_name || med.trade_name || "Medication"}?`)) {
                              await api(`/records/medications/${med.id}`, "DELETE");
                              onRefresh();
                            }
                          }}
                          className="font-medium text-rose-600 hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-rose-500 rounded px-1"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modal === "add" && (
        <AddPrescriptionModal
          patientId={patient.id}
          isSupplementDefault={false}
          onClose={() => setModal("")}
          onSaved={onRefresh}
        />
      )}

      {modal === "supplement" && (
        <AddPrescriptionModal
          patientId={patient.id}
          isSupplementDefault={true}
          onClose={() => setModal("")}
          onSaved={onRefresh}
        />
      )}

      {modal === "discontinue" && selectedMed && (
        <DiscontinueModal
          medication={selectedMed}
          onClose={() => {
            setModal("");
            setSelectedMed(null);
          }}
          onSaved={onRefresh}
        />
      )}

      {modal === "print" && (
        <PrintPrescriptionModal
          patient={patient}
          medications={medications}
          onClose={() => setModal("")}
        />
      )}
    </div>
  );
}

// ============================================================================
// 2. INJECTIONS ADMINISTRATION WORKFLOW (CharmHealth Frame 60)
// ============================================================================

export function AddInjectionModal({
  patientId,
  initialOrder = null,
  onClose,
  onSaved,
}: {
  patientId: string;
  initialOrder?: Row | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { staff, user, notify } = useApp();
  const [name, setName] = useState(initialOrder?.medication_name_snapshot || initialOrder?.name || "");
  const [catalogueId, setCatalogueId] = useState<string | null>(initialOrder?.catalogue_id || null);
  const [dosage, setDosage] = useState(initialOrder?.dosage || initialOrder?.dose || "");
  const [route, setRoute] = useState(initialOrder?.route || "Subcutaneous (SC)");
  const [site, setSite] = useState(initialOrder?.site || "Deltoid - Left");
  const [lotNumber, setLotNumber] = useState("");
  const [expirationDate, setExpirationDate] = useState("");
  const [frequency, setFrequency] = useState(initialOrder?.frequency || "Once / Stat");
  const [period, setPeriod] = useState("1 Day");
  const [administeredBy, setAdministeredBy] = useState(user.id);
  const [administeredAt, setAdministeredAt] = useState(
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16)
  );
  const [nurseNotes, setNurseNotes] = useState(initialOrder?.nurse_note || initialOrder?.nurse_notes || "");
  const [comments, setComments] = useState(initialOrder?.comments || "");
  const [status, setStatus] = useState("administered");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCardioHemodynamics, setShowCardioHemodynamics] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please specify the injection or product name.");
      return;
    }
    if (!dosage.trim()) {
      setError("Please specify dosage & strength.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api("/records/injections", "POST", {
        patient_id: patientId,
        catalogue_id: catalogueId || null,
        order_id: initialOrder?.id || null,
        name: name.trim(),
        dosage: dosage.trim(),
        dose: dosage.trim(),
        route,
        site,
        lot_number: lotNumber.trim(),
        expiration_date: expirationDate || null,
        frequency,
        period: period.trim(),
        administered_by: administeredBy,
        administered_at: administeredAt ? administeredAt + ":00+05:30" : null,
        nurse_notes: nurseNotes.trim(),
        comments: comments.trim(),
        status,
      });

      if (initialOrder?.id) {
        try {
          await api(`/injections/orders/${initialOrder.id}`, "PATCH", { status: "completed" });
        } catch (err) {
          console.error("Order status update notice:", err);
        }
      }

      notify("Injection administration recorded successfully.");
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e.message || "Failed to record injection");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={initialOrder ? `Administer Order: ${initialOrder.medication_name_snapshot || initialOrder.name}` : "Add Injection"}
      description="Record injection administration with master catalogue link, batch/lot tracking, anatomical site, and nurse notes."
      onClose={onClose}
      wide
      className="charm-clinical-modal charm-modal-container"
    >
      <form onSubmit={handleSave} className="charm-modal-form">
        <div className="charm-modal-scroll-body">
          {error && (
            <div className="charm-alert charm-alert-danger" style={{ marginBottom: 14 }}>
              <AlertCircle size={16} /> {error}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* SECTION A – INJECTION DETAILS */}
            <div style={{ background: "#ffffff", padding: "14px 16px", borderRadius: 6, border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#00838f", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>
                <Syringe size={16} /> Section A — Injection Details
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
                {/* Medication / Product Name */}
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 5 }}>
                    Medication / Product Name <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <InjectionAutocomplete
                    value={name}
                    catalogueId={catalogueId}
                    onChangeText={(text) => {
                      setName(text);
                      setCatalogueId(null);
                    }}
                    onSelect={(item) => {
                      setName(item.name);
                      setCatalogueId(item.id);
                    }}
                    placeholder="Search central catalogue (e.g. Deform 20ml, Lasix, Fondaflo, Clexane)..."
                    required
                  />
                </div>

                {/* Dosage & Strength */}
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 5 }}>
                    Dosage & Strength <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 20 mg / 2 ml, 2.5 mg / 0.5 ml"
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                    required
                    className="charm-input"
                    style={{ width: "100%", height: 36 }}
                  />
                </div>

                {/* Route */}
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 5 }}>
                    Route <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <select
                    value={route}
                    onChange={(e) => setRoute(e.target.value)}
                    required
                    className="charm-select"
                    style={{ width: "100%", height: 36 }}
                  >
                    <option value="Subcutaneous (SC)">Subcutaneous (SC)</option>
                    <option value="Intramuscular (IM)">Intramuscular (IM)</option>
                    <option value="Intravenous (IV)">Intravenous (IV)</option>
                    <option value="Intradermal (ID)">Intradermal (ID)</option>
                    <option value="IV Infusion">IV Infusion</option>
                  </select>
                </div>

                {/* Administration Site */}
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 5 }}>
                    Administration Site <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <select
                    value={site}
                    onChange={(e) => setSite(e.target.value)}
                    required
                    className="charm-select"
                    style={{ width: "100%", height: 36 }}
                  >
                    <option value="Deltoid - Left">Deltoid - Left</option>
                    <option value="Deltoid - Right">Deltoid - Right</option>
                    <option value="Gluteal - Left">Gluteal - Left</option>
                    <option value="Gluteal - Right">Gluteal - Right</option>
                    <option value="Abdomen - Upper Left">Abdomen - Upper Left</option>
                    <option value="Abdomen - Upper Right">Abdomen - Upper Right</option>
                    <option value="Abdomen - Lower Left">Abdomen - Lower Left</option>
                    <option value="Abdomen - Lower Right">Abdomen - Lower Right</option>
                    <option value="Vastus Lateralis - Left">Vastus Lateralis - Left</option>
                    <option value="Vastus Lateralis - Right">Vastus Lateralis - Right</option>
                    <option value="Basilic Vein - RH">Basilic Vein - RH</option>
                    <option value="Cephalic Vein - RH">Cephalic Vein - RH</option>
                  </select>
                </div>
              </div>
            </div>

            {/* SECTION B – BATCH AND EXPIRY DETAILS */}
            <div style={{ background: "#ffffff", padding: "14px 16px", borderRadius: 6, border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#00838f", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>
                <ShieldCheck size={16} /> Section B — Batch & Expiry Tracking
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 5 }}>
                    Batch / Lot Number
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. LOT-2026-882A"
                    value={lotNumber}
                    onChange={(e) => setLotNumber(e.target.value)}
                    className="charm-input"
                    style={{ width: "100%", height: 36 }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 5 }}>
                    Expiration Date
                  </label>
                  <input
                    type="date"
                    value={expirationDate}
                    onChange={(e) => setExpirationDate(e.target.value)}
                    className="charm-input"
                    style={{ width: "100%", height: 36 }}
                  />
                </div>
              </div>
            </div>

            {/* SECTION C – ADMINISTRATION DETAILS */}
            <div style={{ background: "#ffffff", padding: "14px 16px", borderRadius: 6, border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#00838f", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>
                <Clock size={16} /> Section C — Administration Details
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 5 }}>
                    Administered Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={administeredAt}
                    onChange={(e) => setAdministeredAt(e.target.value)}
                    className="charm-input"
                    style={{ width: "100%", height: 36 }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 5 }}>
                    Administered By
                  </label>
                  <select
                    value={administeredBy}
                    onChange={(e) => setAdministeredBy(e.target.value)}
                    className="charm-select"
                    style={{ width: "100%", height: 36 }}
                  >
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 5 }}>
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="charm-select"
                    style={{ width: "100%", height: 36 }}
                  >
                    <option value="administered">Administered (Given)</option>
                    <option value="ordered">Ordered (Pending)</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 5 }}>
                    Frequency
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value)}
                    className="charm-select"
                    style={{ width: "100%", height: 36 }}
                  >
                    <option value="Once / Stat">Once / Stat</option>
                    <option value="Daily">Daily</option>
                    <option value="Twice daily">Twice daily</option>
                    <option value="Weekly">Weekly</option>
                    <option value="PRN (As Needed)">PRN (As Needed)</option>
                  </select>
                </div>

                <div style={{ gridColumn: "span 2" }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 5 }}>
                    Period / Duration
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 1 Day, 5 Days"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    className="charm-input"
                    style={{ width: "100%", height: 36 }}
                  />
                </div>
              </div>
            </div>

            {/* SECTION D – NURSE NOTES AND OBSERVATIONS */}
            <div style={{ background: "#ffffff", padding: "14px 16px", borderRadius: 6, border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#00838f", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                <FileText size={16} /> Section D — Nurse Notes & Injection Reaction Observations
              </div>
              <div>
                <textarea
                  rows={3}
                  placeholder="Enter administration observations, tolerance, anatomical site response, vitals post-injection, and reaction observations..."
                  value={nurseNotes}
                  onChange={(e) => setNurseNotes(e.target.value)}
                  className="charm-input"
                  style={{ width: "100%", minHeight: 70, padding: 10, fontSize: 13, boxSizing: "border-box" }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="charm-modal-footer">
          <Button variant="secondary" onClick={onClose} disabled={saving} type="button">
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={saving}>
            <Syringe size={15} style={{ marginRight: 6 }} />
            {saving ? "Saving Injection..." : "Save Injection"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function AddPatientInjectionOrderModal({
  patientId,
  onClose,
  onSaved,
}: {
  patientId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useApp();
  const [drugName, setDrugName] = useState("Lasix 20 mg ( 10 mg x 2 ml )");
  const [catalogueId, setCatalogueId] = useState<string | null>(null);
  const [dose, setDose] = useState("2.0 ml");
  const [route, setRoute] = useState("Intravenous");
  const [site, setSite] = useState("Basilic Vein - RH");
  const [frequency, setFrequency] = useState("Once");
  const [nurseNotes, setNurseNotes] = useState("Start Immediate");
  const [comments, setComments] = useState("Post BP and vitals monitor");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const presets = [
    { name: "Lasix 20 mg ( 10 mg x 2 ml )", dose: "2.0 ml", route: "Intravenous", site: "Basilic Vein - RH", freq: "Once" },
    { name: "Orofer FCM 1K Injection 20 ml", dose: "1.0 gm", route: "Intravenous", site: "Cephalic Vein - RH", freq: "Once a week" },
    { name: "Heparin Sodium 5000 IU / 5 ml", dose: "5000 IU", route: "Intravenous", site: "IV Line", freq: "Every 6 hours" },
    { name: "Fondaflo 2.5 mg / 0.5 ml", dose: "2.5 mg", route: "Subcutaneous (SC)", site: "Abdomen - Lower Left", freq: "Daily" },
    { name: "Clexane 40 mg / 0.4 ml", dose: "40 mg", route: "Subcutaneous (SC)", site: "Abdomen - Lower Right", freq: "Daily" },
  ];

  const handleApplyPreset = async (p: typeof presets[0]) => {
    setDrugName(p.name);
    setDose(p.dose);
    setRoute(p.route);
    setSite(p.site);
    setFrequency(p.freq);
    try {
      const prefix = p.name.split(" ")[0];
      const data = await api<Row[]>(`/injections/catalog?q=${encodeURIComponent(prefix)}`);
      const match = (data || []).find((c) => c.name.toLowerCase() === p.name.toLowerCase() || c.name.toLowerCase().startsWith(prefix.toLowerCase()));
      if (match) setCatalogueId(match.id);
      else setCatalogueId(null);
    } catch {
      setCatalogueId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drugName.trim()) {
      setError("Please select or enter the injection name.");
      return;
    }
    setSubmitting(true);
    setError(null);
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
        status: "ordered",
      });
      notify("Injection order placed successfully.");
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to create injection order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Add Injection Order"
      description="Create a physician injection order linked to the master formulary catalogue."
      onClose={onClose}
      wide
      className="charm-clinical-modal charm-modal-container"
    >
      <form onSubmit={handleSave} className="charm-modal-form">
        <div className="charm-modal-scroll-body">
          {error && (
            <div className="charm-alert charm-alert-danger" style={{ marginBottom: 14 }}>
              <AlertCircle size={16} /> {error}
            </div>
          )}

          {/* Quick formulary buttons */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
              <Sparkles size={14} color="#0284c7" /> Quick Formulary Presets
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {presets.map((p) => {
                const active = drugName === p.name;
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => handleApplyPreset(p)}
                    style={{
                      background: active ? "#e0f2fe" : "#ffffff",
                      color: active ? "#0369a1" : "#334155",
                      border: active ? "1px solid #0284c7" : "1px solid #cbd5e1",
                      borderRadius: 6,
                      padding: "5px 12px",
                      fontSize: 12,
                      fontWeight: active ? 700 : 500,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      boxShadow: active ? "0 1px 2px rgba(2, 132, 199, 0.15)" : "0 1px 2px rgba(0,0,0,0.03)",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {active && <Check size={13} color="#0284c7" />}
                    {p.name.split(" ")[0]} ({p.dose})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="charm-form-grid">
            <div className="charm-form-group" style={{ gridColumn: "1 / -1" }}>
              <label>Medication / Product Name *</label>
              <InjectionAutocomplete
                value={drugName}
                catalogueId={catalogueId}
                onChangeText={(text) => {
                  setDrugName(text);
                  setCatalogueId(null);
                }}
                onSelect={(item) => {
                  setDrugName(item.name);
                  setCatalogueId(item.id);
                }}
                required
                placeholder="Search or select injection from central catalogue..."
              />
            </div>

            <div className="charm-form-group">
              <label>Dosage & Strength *</label>
              <input
                type="text"
                value={dose}
                onChange={(e) => setDose(e.target.value)}
                required
                className="charm-input"
              />
            </div>

            <div className="charm-form-group">
              <label>Route *</label>
              <select
                value={route}
                onChange={(e) => setRoute(e.target.value)}
                className="charm-select"
              >
                <option value="Intravenous">Intravenous</option>
                <option value="Subcutaneous (SC)">Subcutaneous (SC)</option>
                <option value="Intramuscular (IM)">Intramuscular (IM)</option>
                <option value="IV Infusion">IV Infusion</option>
              </select>
            </div>

            <div className="charm-form-group">
              <label>Administration Site</label>
              <input
                type="text"
                value={site}
                onChange={(e) => setSite(e.target.value)}
                className="charm-input"
              />
            </div>

            <div className="charm-form-group">
              <label>Frequency</label>
              <input
                type="text"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="charm-input"
              />
            </div>

            <div className="charm-form-group" style={{ gridColumn: "1 / -1" }}>
              <label>Note to Nurse</label>
              <input
                type="text"
                value={nurseNotes}
                onChange={(e) => setNurseNotes(e.target.value)}
                placeholder="e.g. Start Immediate, monitor vitals"
                className="charm-input"
              />
            </div>

            <div className="charm-form-group" style={{ gridColumn: "1 / -1" }}>
              <label>Comments / Precaution</label>
              <textarea
                rows={2}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                className="charm-input"
              />
            </div>
          </div>
        </div>

        <div className="charm-modal-footer">
          <Button variant="secondary" onClick={onClose} disabled={submitting} type="button">
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={submitting}>
            <ClipboardCheck size={16} style={{ marginRight: 6 }} />
            {submitting ? "Placing Order..." : "Place Injection Order"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ViewInjectionDetailsModal({
  item,
  onClose,
}: {
  item: Row;
  onClose: () => void;
}) {
  return (
    <Modal
      title="Injection Administration Details"
      description="Comprehensive clinical and audit record for this injection."
      onClose={onClose}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ background: "#f8fafc", padding: "14px 16px", borderRadius: 6, border: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#00838f" }}>
            {item.name || item.product_name || "Injection"}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
            <span style={{ fontSize: 13, color: "#334155", fontWeight: 600 }}>
              Dosage: {item.dosage || item.dose || "—"}
            </span>
            {item.catalogue_id && (
              <span style={{ fontSize: 11, background: "#e0f2fe", color: "#0369a1", padding: "2px 6px", borderRadius: 4, fontWeight: 500 }}>
                Master Formulary Linked
              </span>
            )}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, fontSize: 13 }}>
          <div>
            <span style={{ color: "#64748b", display: "block", fontSize: 11, fontWeight: 600 }}>PARENTERAL ROUTE</span>
            <strong>{item.route || "—"}</strong>
          </div>
          <div>
            <span style={{ color: "#64748b", display: "block", fontSize: 11, fontWeight: 600 }}>ADMINISTRATION SITE</span>
            <strong>{item.site || "—"}</strong>
          </div>
          <div>
            <span style={{ color: "#64748b", display: "block", fontSize: 11, fontWeight: 600 }}>BATCH / LOT NUMBER</span>
            <strong>{item.lot_number || "—"}</strong>
          </div>
          <div>
            <span style={{ color: "#64748b", display: "block", fontSize: 11, fontWeight: 600 }}>EXPIRATION DATE</span>
            <strong>{item.expiration_date ? day(item.expiration_date) : "—"}</strong>
          </div>
          <div>
            <span style={{ color: "#64748b", display: "block", fontSize: 11, fontWeight: 600 }}>ADMINISTERED AT</span>
            <strong>{item.administered_at ? dateTime(item.administered_at) : item.created_at ? dateTime(item.created_at) : "—"}</strong>
          </div>
          <div>
            <span style={{ color: "#64748b", display: "block", fontSize: 11, fontWeight: 600 }}>ADMINISTERED BY</span>
            <strong>{item.administered_by_name ? formatDoctorName(item.administered_by_name) : "Clinical Staff"}</strong>
          </div>
          <div>
            <span style={{ color: "#64748b", display: "block", fontSize: 11, fontWeight: 600 }}>STATUS</span>
            <Badge value={item.status || "administered"} />
          </div>
          <div>
            <span style={{ color: "#64748b", display: "block", fontSize: 11, fontWeight: 600 }}>FREQUENCY & DURATION</span>
            <strong>{item.frequency || "Once"} {item.period ? `(${item.period})` : ""}</strong>
          </div>
        </div>

        <div style={{ background: "#ffffff", padding: "12px 14px", borderRadius: 6, border: "1px solid #e2e8f0" }}>
          <span style={{ color: "#64748b", display: "block", fontSize: 11, fontWeight: 600, marginBottom: 4 }}>
            NURSE OBSERVATIONS & REACTION NOTES
          </span>
          <p style={{ margin: 0, fontSize: 13, color: "#1e293b", whiteSpace: "pre-wrap" }}>
            {item.nurse_notes || item.nurse_note || item.comments || "No adverse reaction or immediate observations noted. Patient tolerated administration well."}
          </p>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function InjectionsSection({
  patient,
  injections = [],
  writable,
  onRefresh,
}: {
  patient: Row;
  injections: Row[];
  writable: boolean;
  onRefresh: () => void;
}) {
  const [subTab, setSubTab] = useState<"Injections" | "Injection Orders">("Injections");
  const [modal, setModal] = useState<"" | "add" | "order" | "administer_order">("");
  const [selectedOrder, setSelectedOrder] = useState<Row | null>(null);
  const [viewItem, setViewItem] = useState<Row | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const { data: patientOrders = [], refetch: refetchOrders } = useQuery<Row[]>({
    queryKey: ["injections", "orders", patient.id],
    queryFn: () => api<Row[]>(`/injections/orders?patient_id=${patient.id}`),
  });

  const refreshAll = () => {
    onRefresh();
    refetchOrders();
  };

  const filteredInjections = useMemo(() => {
    return (injections || []).filter((inj) => {
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase().trim();
      return (
        (inj.name || "").toLowerCase().includes(q) ||
        (inj.lot_number || "").toLowerCase().includes(q) ||
        (inj.route || "").toLowerCase().includes(q) ||
        (inj.site || "").toLowerCase().includes(q)
      );
    });
  }, [injections, searchTerm]);

  const filteredOrders = useMemo(() => {
    return (patientOrders || []).filter((ord) => {
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase().trim();
      return (
        (ord.medication_name_snapshot || ord.name || "").toLowerCase().includes(q) ||
        (ord.ordered_by_name || "").toLowerCase().includes(q) ||
        (ord.status || "").toLowerCase().includes(q)
      );
    });
  }, [patientOrders, searchTerm]);

  const routePill = (route: string) => {
    const r = (route || "").toLowerCase();
    if (r.includes("intravenous")) return { label: "IV Infusion", cls: "bg-blue-50 text-blue-900 border-blue-200" };
    if (r.includes("subcutaneous")) return { label: "SC", cls: "bg-teal-50 text-teal-900 border-teal-200" };
    return { label: "IM", cls: "bg-amber-50 text-amber-900 border-amber-200" };
  };

  return (
    <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[15px] font-semibold text-slate-900 tracking-[0]">Injections &amp; infusions</h2>
          <div className="inline-flex rounded bg-slate-100 p-0.5 text-[12px]">
            <button
              type="button"
              onClick={() => setSubTab("Injections")}
              className={`px-2.5 py-1 rounded font-medium transition-colors cursor-pointer ${
                subTab === "Injections"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Administered ({injections.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("Injection Orders")}
              className={`px-2.5 py-1 rounded font-medium transition-colors cursor-pointer ${
                subTab === "Injection Orders"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Active orders ({patientOrders.length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {writable && (
            <>
              <button
                type="button"
                onClick={() => setModal("order")}
                className="inline-flex items-center gap-1.5 h-7 px-3 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
              >
                <Plus size={13} strokeWidth={2.5} />
                <span>Injection order</span>
              </button>
              <button
                type="button"
                onClick={() => { setSelectedOrder(null); setModal("add"); }}
                className="inline-flex items-center gap-1.5 h-7 px-3 rounded-[4px] bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer"
              >
                <Plus size={13} strokeWidth={2.5} />
                <span>Administer</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="px-5 py-2 border-b border-slate-100 bg-slate-50/50">
        <div className="relative max-w-xs">
          <Search size={13} className="absolute left-2.5 top-[9px] text-slate-400" />
          <input
            type="text"
            placeholder={subTab === "Injections" ? "Search by name, lot, route…" : "Search by drug, doctor…"}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-8 w-full pl-8 pr-3 rounded-[4px] border border-slate-200 bg-white text-[12.5px] text-slate-800 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0B6E75]"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        {subTab === "Injections" ? (
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/40">
                <th className="py-2 px-5 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal">Injection &amp; dose</th>
                <th className="py-2 px-4 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal">Route &amp; site</th>
                <th className="py-2 px-4 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal">Lot / Exp</th>
                <th className="py-2 px-4 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal">Administered</th>
                <th className="py-2 px-4 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal">Status</th>
                <th className="py-2 px-5 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInjections.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400 text-[13px]">
                    No injections recorded for this patient.
                  </td>
                </tr>
              ) : (
                filteredInjections.map((inj) => {
                  const { label: rLabel, cls: rCls } = routePill(inj.route || "");
                  return (
                    <tr key={inj.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-5 align-top">
                        <div className="font-medium text-slate-900">{inj.name || inj.product_name || "Injection"}</div>
                        <div className="text-[11.5px] text-slate-500 mt-0.5 tabular-nums">
                          {inj.dosage || inj.dose || "—"}{inj.catalogue_id ? " · Formulary" : ""}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 align-top">
                        {inj.route && (
                          <span className={`inline-block text-[11px] font-semibold px-1.5 py-px rounded-[4px] border ${rCls}`}>{rLabel}</span>
                        )}
                        <div className="text-[11.5px] text-slate-500 mt-1">{inj.site || "—"}</div>
                      </td>
                      <td className="py-2.5 px-4 align-top whitespace-nowrap">
                        <div className="text-slate-700 font-mono text-[12px] tabular-nums">{inj.lot_number || "—"}</div>
                        <div className="text-[11.5px] text-slate-400 mt-0.5">Exp: {inj.expiration_date ? day(inj.expiration_date) : "—"}</div>
                      </td>
                      <td className="py-2.5 px-4 align-top whitespace-nowrap">
                        <div className="font-medium text-slate-800 tabular-nums text-[13px]">
                          {inj.administered_at ? dateTime(inj.administered_at) : inj.created_at ? dateTime(inj.created_at) : "—"}
                        </div>
                        <div className="text-[11.5px] text-slate-500 mt-0.5">
                          {inj.administered_by_name ? formatDoctorName(inj.administered_by_name) : "Clinical staff"}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 align-top whitespace-nowrap">
                        <span className="inline-block px-2 py-px rounded-[4px] bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold capitalize">
                          {inj.status || "Administered"}
                        </span>
                      </td>
                      <td className="py-2.5 px-5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2 text-[12px]">
                          <button
                            type="button"
                            onClick={() => setViewItem(inj)}
                            className="inline-flex items-center px-2 py-px border border-slate-200 rounded-[4px] text-slate-600 hover:bg-slate-50 text-[11.5px] font-medium cursor-pointer"
                          >
                            Open chart
                          </button>
                          {writable && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (confirm(`Delete injection record for ${inj.name}?`)) {
                                  await api(`/records/injections/${inj.id}`, "DELETE");
                                  refreshAll();
                                }
                              }}
                              className="font-medium text-rose-600 hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/40">
                <th className="py-2 px-5 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal">Ordered on</th>
                <th className="py-2 px-4 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal">Medication / Injection</th>
                <th className="py-2 px-4 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal">Dosage &amp; route</th>
                <th className="py-2 px-4 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal">Frequency</th>
                <th className="py-2 px-4 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal">Ordered by</th>
                <th className="py-2 px-4 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal">Status</th>
                <th className="py-2 px-5 text-[11.5px] font-medium text-slate-500 normal-case tracking-normal text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 text-[13px]">
                    No active injection orders for this patient.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => {
                  const isPending = ord.status === "ordered" || ord.status === "pending";
                  const { label: rLabel, cls: rCls } = routePill(ord.route || "");
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-5 align-top whitespace-nowrap text-slate-700 tabular-nums">
                        {ord.ordered_at ? dateTime(ord.ordered_at) : ord.created_at ? dateTime(ord.created_at) : "—"}
                      </td>
                      <td className="py-2.5 px-4 align-top font-medium text-slate-900">
                        {ord.medication_name_snapshot || ord.name}
                      </td>
                      <td className="py-2.5 px-4 align-top">
                        <div className="text-slate-800 tabular-nums">{ord.dosage}</div>
                        <div className="text-[11.5px] text-slate-500 mt-0.5 flex items-center gap-1 flex-wrap">
                          {ord.route && (
                            <span className={`inline-block text-[10.5px] font-semibold px-1.5 py-px rounded-[4px] border ${rCls}`}>{rLabel}</span>
                          )}
                          {ord.site && <span>{ord.site}</span>}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 align-top text-slate-700">{ord.frequency || "Once"}</td>
                      <td className="py-2.5 px-4 align-top text-slate-700">{ord.ordered_by_name || "Doctor"}</td>
                      <td className="py-2.5 px-4 align-top whitespace-nowrap">
                        <span className={`inline-block px-2 py-px rounded-[4px] border text-[11px] font-semibold capitalize ${
                          isPending ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}>
                          {ord.status || "ordered"}
                        </span>
                      </td>
                      <td className="py-2.5 px-5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2 text-[12px]">
                          {isPending && writable && (
                            <button
                              type="button"
                              onClick={() => { setSelectedOrder(ord); setModal("administer_order"); }}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[4px] bg-[#0B6E75] text-white text-[11.5px] font-semibold cursor-pointer hover:bg-[#09595F]"
                            >
                              Administer
                            </button>
                          )}
                          {writable && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (confirm(`Cancel injection order for ${ord.medication_name_snapshot || ord.name}?`)) {
                                  await api(`/injections/orders/${ord.id}`, "DELETE");
                                  refreshAll();
                                }
                              }}
                              className="font-medium text-rose-600 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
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

      {(modal === "add" || modal === "administer_order") && (
        <AddInjectionModal
          patientId={patient.id}
          initialOrder={selectedOrder}
          onClose={() => { setModal(""); setSelectedOrder(null); }}
          onSaved={refreshAll}
        />
      )}

      {modal === "order" && (
        <AddPatientInjectionOrderModal
          patientId={patient.id}
          onClose={() => setModal("")}
          onSaved={refreshAll}
        />
      )}

      {viewItem && (
        <ViewInjectionDetailsModal
          item={viewItem}
          onClose={() => setViewItem(null)}
        />
      )}
    </div>
  );
}

// ============================================================================
// 3. VACCINES & IMMUNIZATIONS WORKFLOW (CharmHealth Frame 74 & 84)
// ============================================================================

export function AddVaccineModal({
  patientId,
  initialMode = "administered",
  onClose,
  onSaved,
}: {
  patientId: string;
  initialMode?: "administered" | "historical" | "ordered";
  onClose: () => void;
  onSaved: () => void;
}) {
  const { staff, user, notify } = useApp();
  const [name, setName] = useState("");
  const [cvxCode, setCvxCode] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [lotNumber, setLotNumber] = useState("");
  const [expirationDate, setExpirationDate] = useState("");
  const [doseInSeries, setDoseInSeries] = useState("Annual Booster");
  const [dosage, setDosage] = useState("0.5 ml");
  const [route, setRoute] = useState("Intramuscular (IM)");
  const [site, setSite] = useState("Deltoid - Left");
  const [administeredBy, setAdministeredBy] = useState(user.id);
  const [orderedBy, setOrderedBy] = useState(
    staff.find((s) => s.role === "doctor")?.id || user.id
  );
  const [administeredAt, setAdministeredAt] = useState(
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16)
  );
  const [visGivenDate, setVisGivenDate] = useState(today());
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<string>(initialMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCardioHemodynamics, setShowCardioHemodynamics] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);

  // Vaccines catalog
  const { data: catalogs = [] } = useQuery<Row[]>({
    queryKey: ["catalogs", "vaccine", searchQuery],
    queryFn: () =>
      api<Row[]>(
        `/catalogs?kind=vaccine${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ""
        }`
      ),
    staleTime: 60000,
  });

  const handleSave = async () => {
    if (!name.trim()) {
      setError("Please select or enter the vaccine name.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api("/records/vaccines", "POST", {
        patient_id: patientId,
        name,
        cvx_code: cvxCode,
        manufacturer,
        lot_number: lotNumber,
        expiration_date: expirationDate || null,
        dose_in_series: doseInSeries,
        dosage,
        route,
        site,
        administered_by: administeredBy,
        ordered_by: orderedBy,
        administered_at: administeredAt ? administeredAt + ":00+05:30" : null,
        vis_given_date: visGivenDate || null,
        notes,
        status,
      });
      notify("Vaccination record successfully stored.");
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e.message || "Failed to record vaccine");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={
        status === "historical"
          ? "Add Historical Vaccine"
          : status === "ordered"
            ? "Order Vaccine"
            : "Add Vaccine"
      }
      description="Record CDC/CVX-coded immunizations with lot numbers, VIS documentation, and dose series."
      onClose={onClose}
      wide
      className="charm-clinical-modal charm-modal-container"
    >
      <div className="charm-modal-form">
        <div className="charm-modal-scroll-body">
          {error && (
            <div className="charm-alert charm-alert-danger" style={{ marginBottom: 14 }}>
              <AlertCircle size={16} /> {error}
            </div>
          )}

          <div className="charm-mode-selector" style={{ marginBottom: 16 }}>
            <button
              type="button"
              className={`charm-mode-pill ${status === "administered" ? "active" : ""}`}
              onClick={() => setStatus("administered")}
            >
              <Syringe size={14} /> Administer Now
            </button>
            <button
              type="button"
              className={`charm-mode-pill ${status === "historical" ? "active" : ""}`}
              onClick={() => setStatus("historical")}
            >
              <History size={14} /> Historical Record
            </button>
            <button
              type="button"
              className={`charm-mode-pill ${status === "ordered" ? "active" : ""}`}
              onClick={() => setStatus("ordered")}
            >
              <ClipboardList size={14} /> Order Vaccine
            </button>
          </div>

          <div className="charm-form-grid">
            {/* Autocomplete Vaccine */}
            <div className="charm-form-group charm-autocomplete-wrap" style={{ gridColumn: "1 / -1" }}>
              <label>Vaccine Name / CVX *</label>
              <div className="charm-input-search-box">
                <Search size={15} className="charm-search-icon" />
                <input
                  type="text"
                  placeholder="Search or enter vaccine name (e.g. Influenza quadrivalent, PCV20, PPSV23, Tdap)..."
                  value={name}
                  onFocus={() => {
                    setShowDropdown(true);
                    setSearchQuery(name);
                  }}
                  onChange={(e) => {
                    setName(e.target.value);
                    setSearchQuery(e.target.value);
                  }}
                  className="charm-input"
                />
              </div>
              {showDropdown && catalogs.length > 0 && (
                <div className="charm-autocomplete-dropdown">
                  {catalogs.map((cat) => (
                    <div
                      key={cat.id}
                      className="charm-autocomplete-item"
                      onMouseDown={() => {
                        setName(cat.name);
                        if (cat.code) setCvxCode(cat.code);
                        if (cat.notes) setManufacturer(cat.notes);
                        setShowDropdown(false);
                      }}
                    >
                      <strong>{cat.name}</strong>
                      <span className="charm-autocomplete-sub">
                        {cat.code ? `[CVX: ${cat.code}] ` : ""}
                        {cat.notes || "Adult Immunization"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="charm-form-group">
              <label>CVX Code</label>
              <input
                type="text"
                placeholder="e.g. 150, 216, 33"
                value={cvxCode}
                onChange={(e) => setCvxCode(e.target.value)}
                className="charm-input"
              />
            </div>

            <div className="charm-form-group">
              <label>Manufacturer</label>
              <input
                type="text"
                placeholder="e.g. Sanofi Pasteur, Pfizer, GSK"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                className="charm-input"
              />
            </div>

            <div className="charm-form-group">
              <label>Lot / Batch Number</label>
              <input
                type="text"
                placeholder="e.g. UJ8902A"
                value={lotNumber}
                onChange={(e) => setLotNumber(e.target.value)}
                className="charm-input"
              />
            </div>

            <div className="charm-form-group">
              <label>Expiration Date</label>
              <input
                type="date"
                value={expirationDate}
                onChange={(e) => setExpirationDate(e.target.value)}
                className="charm-input"
              />
            </div>

            <div className="charm-form-group">
              <label>Dose in Series</label>
              <select
                value={doseInSeries}
                onChange={(e) => setDoseInSeries(e.target.value)}
                className="charm-select"
              >
                <option value="Single Dose (1 of 1)">Single Dose (1 of 1)</option>
                <option value="Dose 1 of 2">Dose 1 of 2</option>
                <option value="Dose 2 of 2">Dose 2 of 2</option>
                <option value="Annual Booster">Annual Booster</option>
                <option value="Booster 1">Booster 1</option>
              </select>
            </div>

            <div className="charm-form-group">
              <label>Dose Amount</label>
              <input
                type="text"
                placeholder="e.g. 0.5 ml"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                className="charm-input"
              />
            </div>

            <div className="charm-form-group">
              <label>Route</label>
              <select
                value={route}
                onChange={(e) => setRoute(e.target.value)}
                className="charm-select"
              >
                <option value="Intramuscular (IM)">Intramuscular (IM)</option>
                <option value="Subcutaneous (SC)">Subcutaneous (SC)</option>
                <option value="Intranasal">Intranasal</option>
                <option value="Oral">Oral</option>
              </select>
            </div>

            <div className="charm-form-group">
              <label>Administration Site</label>
              <select
                value={site}
                onChange={(e) => setSite(e.target.value)}
                className="charm-select"
              >
                <option value="Deltoid - Left">Deltoid - Left</option>
                <option value="Deltoid - Right">Deltoid - Right</option>
                <option value="Anterolateral Thigh - Left">
                  Anterolateral Thigh - Left
                </option>
                <option value="Anterolateral Thigh - Right">
                  Anterolateral Thigh - Right
                </option>
                <option value="Nasal Mucosa">Nasal Mucosa</option>
              </select>
            </div>

            {status === "administered" && (
              <>
                <div className="charm-form-group">
                  <label>Administered Date & Time</label>
                  <input
                    type="datetime-local"
                    value={administeredAt}
                    onChange={(e) => setAdministeredAt(e.target.value)}
                    className="charm-input"
                  />
                </div>

                <div className="charm-form-group">
                  <label>Administered By</label>
                  <select
                    value={administeredBy}
                    onChange={(e) => setAdministeredBy(e.target.value)}
                    className="charm-select"
                  >
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {formatDoctorName(s.name)} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {status === "historical" && (
              <div className="charm-form-group">
                <label>Date Administered (Historical)</label>
                <input
                  type="date"
                  value={administeredAt?.slice(0, 10) || ""}
                  onChange={(e) => setAdministeredAt(e.target.value)}
                  className="charm-input"
                />
              </div>
            )}

            <div className="charm-form-group">
              <label>Ordered By (Clinician) {status === "ordered" && <span style={{ color: "#ef4444" }}>*</span>}</label>
              <select
                value={orderedBy}
                onChange={(e) => setOrderedBy(e.target.value)}
                className="charm-select"
              >
                {staff
                  .filter((s) => s.role === "doctor" || s.id === user.id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatDoctorName(s.name)}
                    </option>
                  ))}
              </select>
            </div>

            {status === "administered" && (
              <div className="charm-form-group">
                <label>VIS Date Provided</label>
                <input
                  type="date"
                  value={visGivenDate}
                  onChange={(e) => setVisGivenDate(e.target.value)}
                  className="charm-input"
                />
              </div>
            )}

            <div className="charm-form-group" style={{ gridColumn: "1 / -1" }}>
              <label>
                {status === "ordered"
                  ? "Order Instructions / Clinical Indications for Nurse"
                  : "Adverse Reaction / Clinical Notes"}
              </label>
              <textarea
                rows={2}
                placeholder={
                  status === "ordered"
                    ? "e.g. Administer prior to cardiology discharge. Check vitals post-vaccination."
                    : "e.g. VIS information sheet handed to patient. No immediate acute allergic symptoms observed during 15-min waiting window."
                }
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="charm-input"
              />
            </div>
          </div>
        </div>

        <div className="charm-modal-footer">
          <Button variant="secondary" onClick={onClose} disabled={saving} type="button">
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={saving}>
            <ShieldCheck size={16} style={{ marginRight: 6 }} />
            {saving
              ? "Saving Vaccine..."
              : status === "ordered"
                ? "Place Vaccine Order"
                : status === "historical"
                  ? "Save Historical Record"
                  : "Record Vaccine"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function VaccinesSection({
  patient,
  vaccines = [],
  writable,
  onRefresh,
}: {
  patient: Row;
  vaccines: Row[];
  writable: boolean;
  onRefresh: () => void;
}) {
  const [subTab, setSubTab] = useState<"Vaccine" | "Vaccine Orders">("Vaccine");
  const [modal, setModal] = useState<"" | "administered" | "historical" | "ordered">("");
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);

  const filtered = useMemo(() => {
    if (subTab === "Vaccine Orders") {
      return vaccines.filter((v) => v.status === "ordered");
    }
    return vaccines;
  }, [vaccines, subTab]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg">
      {/* Header Bar */}
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[16px] font-semibold text-slate-900">Vaccines</h2>
          <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-[12.5px]">
            <button
              type="button"
              onClick={() => setSubTab("Vaccine")}
              className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                subTab === "Vaccine"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Vaccines ({vaccines.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("Vaccine Orders")}
              className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                subTab === "Vaccine Orders"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Vaccine Orders ({vaccines.filter((v) => v.status === "ordered").length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              alert("Recommended Cardiology Immunizations:\n1. Influenza Quadrivalent (Annual)\n2. Pneumococcal (PCV20 / PPSV23)\n3. COVID-19 Booster\n4. Tdap (Every 10 years)")
            }
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium cursor-pointer"
          >
            Vaccine Chart
          </button>

          {writable && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setPlusMenuOpen(!plusMenuOpen)}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
              >
                <Plus size={14} />
                <span>Vaccine ▾</span>
              </button>
              {plusMenuOpen && (
                <div
                  className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg z-50 py-1 min-w-[200px] text-left text-[12.5px]"
                  onMouseLeave={() => setPlusMenuOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setModal("administered");
                    }}
                    className="block w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Add Current Vaccine
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setModal("historical");
                    }}
                    className="block w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Add Historical Vaccine
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setModal("ordered");
                    }}
                    className="block w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Add Vaccine Order
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Unified Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-slate-200 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide bg-slate-50/40">
              <th className="py-2.5 px-5">Vaccine &amp; CVX</th>
              <th className="py-2.5 px-4">Administered Date / By</th>
              <th className="py-2.5 px-4">Dose &amp; Route</th>
              <th className="py-2.5 px-4">Lot / Exp</th>
              <th className="py-2.5 px-4">Status</th>
              {writable && <th className="py-2.5 px-5 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={writable ? 6 : 5} className="py-12 text-center text-slate-400 text-[13px]">
                  No vaccines recorded for this patient.
                </td>
              </tr>
            ) : (
              filtered.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-5 align-top">
                    <div className="font-medium text-slate-900">
                      {v.name || v.vaccine_name || "Vaccine"}
                    </div>
                    <div className="text-[11.5px] text-slate-500 mt-0.5">
                      {v.cvx_code ? `CVX: ${v.cvx_code} · ` : ""}
                      {v.manufacturer || "Adult Immunization"}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap">
                    <div className="font-medium text-slate-800 tabular-nums">
                      {v.administered_at
                        ? dateTime(v.administered_at)
                        : v.created_at
                          ? dateTime(v.created_at)
                          : "—"}
                    </div>
                    <div className="text-[11.5px] text-slate-500 mt-0.5">
                      {v.administered_by_name ? formatDoctorName(v.administered_by_name) : "Clinical Team"}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top">
                    <div className="text-slate-800">{v.dose_in_series || "Single Dose"} ({v.dosage || v.dose || "0.5 ml"})</div>
                    <div className="text-[11.5px] text-slate-500 mt-0.5">
                      {v.route || "IM"}{v.site ? ` · ${v.site}` : ""}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap">
                    <div className="text-slate-700 font-mono text-[12px]">Lot: {v.lot_number || "—"}</div>
                    <div className="text-[11.5px] text-slate-400 mt-0.5">
                      Exp: {v.expiration_date ? day(v.expiration_date) : "—"}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap">
                    <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold capitalize">
                      {v.status || "administered"}
                    </span>
                  </td>
                  {writable && (
                    <td className="py-3 px-5 align-top text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={async () => {
                          if (confirm(`Delete vaccine record for ${v.name}?`)) {
                            await api(`/records/vaccines/${v.id}`, "DELETE");
                            onRefresh();
                          }
                        }}
                        className="text-[12px] font-medium text-rose-600 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modal && (
        <AddVaccineModal
          patientId={patient.id}
          initialMode={modal}
          onClose={() => setModal("")}
          onSaved={onRefresh}
        />
      )}
    </div>
  );
}

// ============================================================================
// 4. VITALS OBSERVATIONS WORKFLOW (CharmHealth Frame 54)
// ============================================================================

export function AddVitalsModal({
  patientId,
  encounterId,
  onClose,
  onSaved,
}: {
  patientId: string;
  encounterId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useApp();
  const [observedAt, setObservedAt] = useState(
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16)
  );

  // Height & Weight units
  const [heightUnit, setHeightUnit] = useState<"cm" | "ft_in">("cm");
  const [heightCm, setHeightCm] = useState<string>("172");
  const [heightFt, setHeightFt] = useState<string>("5");
  const [heightIn, setHeightIn] = useState<string>("8");

  const [weightUnit, setWeightUnit] = useState<"kg" | "lbs">("kg");
  const [weightKg, setWeightKg] = useState<string>("74");
  const [weightLbs, setWeightLbs] = useState<string>("163");

  // Blood Pressure
  const [bpSys, setBpSys] = useState<string>("124");
  const [bpDia, setBpDia] = useState<string>("78");
  const [bpPosition, setBpPosition] = useState<string>("Sitting");
  const [bpSite, setBpSite] = useState<string>("Left Arm");

  // Pulse & Respiration
  const [pulse, setPulse] = useState<string>("72");
  const [pulseRhythm, setPulseRhythm] = useState<string>("Regular");
  const [respiration, setRespiration] = useState<string>("16");
  const [respirationPattern, setRespirationPattern] = useState<string>("Normal");

  // SpO2 & Temp
  const [spo2, setSpo2] = useState<string>("98");
  const [tempUnit, setTempUnit] = useState<"F" | "C">("F");
  const [tempVal, setTempVal] = useState<string>("98.4");
  const [tempSite, setTempSite] = useState<string>("Oral");
  const [painScore, setPainScore] = useState<number>(0);

  // Specialized EECP & Cardiology Vitals
  const [centralSys, setCentralSys] = useState<string>("118");
  const [centralDia, setCentralDia] = useState<string>("76");
  const [crPwv, setCrPwv] = useState<string>("7.8");
  const [cfPwv, setCfPwv] = useState<string>("8.2");
  const [vascularAge, setVascularAge] = useState<string>("54");
  const [aix, setAix] = useState<string>("24");
  const [bloodSugar, setBloodSugar] = useState<string>("110");
  const [bloodSugarContext, setBloodSugarContext] = useState<string>("Fasting");
  const [notes, setNotes] = useState<string>("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCardioHemodynamics, setShowCardioHemodynamics] = useState(false);

  // Compute Height in CM
  const calculatedHeightCm = useMemo(() => {
    if (heightUnit === "cm") {
      return parseFloat(heightCm) || 0;
    }
    const ft = parseFloat(heightFt) || 0;
    const inch = parseFloat(heightIn) || 0;
    return Math.round((ft * 12 + inch) * 2.54);
  }, [heightUnit, heightCm, heightFt, heightIn]);

  // Compute Weight in KG
  const calculatedWeightKg = useMemo(() => {
    if (weightUnit === "kg") {
      return parseFloat(weightKg) || 0;
    }
    const lbs = parseFloat(weightLbs) || 0;
    return Math.round((lbs * 0.453592) * 10) / 10;
  }, [weightUnit, weightKg, weightLbs]);

  // Dynamic Live BMI Calculation
  const computedBmi = useMemo(() => {
    if (calculatedHeightCm > 0 && calculatedWeightKg > 0) {
      const hM = calculatedHeightCm / 100;
      const b = calculatedWeightKg / (hM * hM);
      return Math.round(b * 10) / 10;
    }
    return 0;
  }, [calculatedHeightCm, calculatedWeightKg]);

  const bmiClassification = useMemo(() => {
    if (!computedBmi) return null;
    if (computedBmi < 18.5) return { label: "Underweight", color: "#d97706" };
    if (computedBmi < 25) return { label: "Normal Weight", color: "#16a34a" };
    if (computedBmi < 30) return { label: "Overweight", color: "#ea580c" };
    return { label: "Obese (Class I/II)", color: "#dc2626" };
  }, [computedBmi]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload: Row = {
        patient_id: patientId,
        observed_at: observedAt ? observedAt + ":00+05:30" : null,
        height_cm: calculatedHeightCm || null,
        weight_kg: calculatedWeightKg || null,
        bmi: computedBmi || null,
        bp_sys: parseInt(bpSys) || null,
        bp_dia: parseInt(bpDia) || null,
        pulse_bpm: parseInt(pulse) || null,
        spo2_pct: parseInt(spo2) || null,
        temp_f:
          tempUnit === "F"
            ? parseFloat(tempVal) || null
            : Math.round(((parseFloat(tempVal) * 9) / 5 + 32) * 10) / 10 || null,
        pain_scale: painScore,
        resp_rate: parseInt(respiration) || null,
        central_bp_sys: parseInt(centralSys) || null,
        central_bp_dia: parseInt(centralDia) || null,
        cr_pwv: parseFloat(crPwv) || null,
        cf_pwv: parseFloat(cfPwv) || null,
        vascular_age: parseInt(vascularAge) || null,
        augmentation_index: parseFloat(aix) || null,
        blood_sugar: parseInt(bloodSugar) || null,
        blood_sugar_context: bloodSugarContext,
        notes: notes
          ? `${notes} [BP: ${bpPosition}, ${bpSite}; Pulse: ${pulseRhythm}; Temp: ${tempSite}]`
          : `BP: ${bpPosition}, ${bpSite}; Pulse: ${pulseRhythm}; Temp: ${tempSite}`,
      };
      if (encounterId) payload.encounter_id = encounterId;

      await api("/records/vitals", "POST", payload);
      notify("Vitals observations saved successfully.");
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e.message || "Failed to save vitals");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Add Vitals Observation"
      description="Record multi-metric vitals with live dynamic BMI auto-calculation and cardiology hemodynamics."
      onClose={onClose}
      wide
      className="charm-clinical-modal charm-modal-container"
    >
      <div className="charm-modal-form">
        <div className="charm-modal-scroll-body">
          {error && (
            <div className="charm-alert charm-alert-danger" style={{ marginBottom: 14 }}>
              <AlertCircle size={16} /> {error}
            </div>
          )}

          {/* Observation Timestamp & Dynamic BMI Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "#f8fafc",
              padding: "10px 14px",
              borderRadius: "6px",
              border: "1px solid #e2e8f0",
              marginBottom: "14px",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Calendar size={15} color="#006699" />
              <label style={{ fontSize: "12px", fontWeight: 600, color: "#334155" }}>
                Observation Timestamp <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <input
                type="datetime-local"
                value={observedAt}
                onChange={(e) => setObservedAt(e.target.value)}
                className="charm-input"
                style={{ width: "205px", height: "34px", fontSize: "12px" }}
              />
            </div>

            {/* Dynamic Live BMI Badge */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                background: "#ffffff",
                padding: "6px 14px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                boxShadow: "0 1px 2px rgba(0, 0, 0, 0.04)",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                <span style={{ fontSize: "10px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  Calculated BMI
                </span>
                <span style={{ fontSize: "17px", fontWeight: 800, color: "#0f172a", lineHeight: 1.1 }}>
                  {computedBmi > 0 ? computedBmi.toFixed(1) : "—"}{" "}
                  <small style={{ fontSize: "11px", fontWeight: 500, color: "#64748b" }}>kg/m²</small>
                </span>
              </div>
              {bmiClassification && (
                <span
                  style={{
                    backgroundColor: bmiClassification.color,
                    color: "#ffffff",
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "3px 10px",
                    borderRadius: "12px",
                    letterSpacing: "0.3px",
                  }}
                >
                  {bmiClassification.label}
                </span>
              )}
            </div>
          </div>

          {/* Core Vitals Grid */}
          <div style={{ display: "flex", flexDirection: "column", gap: "14px", marginBottom: "14px" }}>
            {/* Card 1: Height & Weight */}
            <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "14px 16px" }}>
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
                <Scale size={16} color="#00838f" /> Height & Weight
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                {/* Height */}
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                    <label style={{ fontSize: "12px", fontWeight: 600, color: "#475569" }}>Height</label>
                    <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "2px", borderRadius: "5px", border: "1px solid #e2e8f0" }}>
                      <button
                        type="button"
                        style={{
                          padding: "2px 8px",
                          fontSize: "11px",
                          fontWeight: 600,
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer",
                          background: heightUnit === "cm" ? "#006699" : "transparent",
                          color: heightUnit === "cm" ? "#ffffff" : "#64748b",
                          boxShadow: heightUnit === "cm" ? "0 1px 2px rgba(0,0,0,0.1)" : "none",
                          transition: "all 0.15s ease",
                        }}
                        onClick={() => setHeightUnit("cm")}
                      >
                        cm
                      </button>
                      <button
                        type="button"
                        style={{
                          padding: "2px 8px",
                          fontSize: "11px",
                          fontWeight: 600,
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer",
                          background: heightUnit === "ft_in" ? "#006699" : "transparent",
                          color: heightUnit === "ft_in" ? "#ffffff" : "#64748b",
                          boxShadow: heightUnit === "ft_in" ? "0 1px 2px rgba(0,0,0,0.1)" : "none",
                          transition: "all 0.15s ease",
                        }}
                        onClick={() => setHeightUnit("ft_in")}
                      >
                        ft / in
                      </button>
                    </div>
                  </div>
                  {heightUnit === "cm" ? (
                    <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                      <input
                        type="number"
                        value={heightCm}
                        onChange={(e) => setHeightCm(e.target.value)}
                        className="charm-input"
                        placeholder="Height in cm"
                        style={{ width: "100%", height: "36px", paddingRight: "36px" }}
                      />
                      <span style={{ position: "absolute", right: "10px", fontSize: "11.5px", fontWeight: 600, color: "#94a3b8", pointerEvents: "none" }}>
                        cm
                      </span>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: "8px" }}>
                      <div style={{ position: "relative", display: "flex", alignItems: "center", flex: 1 }}>
                        <input
                          type="number"
                          value={heightFt}
                          onChange={(e) => setHeightFt(e.target.value)}
                          className="charm-input"
                          placeholder="ft"
                          style={{ width: "100%", height: "36px", paddingRight: "26px" }}
                        />
                        <span style={{ position: "absolute", right: "8px", fontSize: "11px", fontWeight: 600, color: "#94a3b8", pointerEvents: "none" }}>
                          ft
                        </span>
                      </div>
                      <div style={{ position: "relative", display: "flex", alignItems: "center", flex: 1 }}>
                        <input
                          type="number"
                          value={heightIn}
                          onChange={(e) => setHeightIn(e.target.value)}
                          className="charm-input"
                          placeholder="in"
                          style={{ width: "100%", height: "36px", paddingRight: "26px" }}
                        />
                        <span style={{ position: "absolute", right: "8px", fontSize: "11px", fontWeight: 600, color: "#94a3b8", pointerEvents: "none" }}>
                          in
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Weight */}
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                    <label style={{ fontSize: "12px", fontWeight: 600, color: "#475569" }}>Weight</label>
                    <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "2px", borderRadius: "5px", border: "1px solid #e2e8f0" }}>
                      <button
                        type="button"
                        style={{
                          padding: "2px 8px",
                          fontSize: "11px",
                          fontWeight: 600,
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer",
                          background: weightUnit === "kg" ? "#006699" : "transparent",
                          color: weightUnit === "kg" ? "#ffffff" : "#64748b",
                          boxShadow: weightUnit === "kg" ? "0 1px 2px rgba(0,0,0,0.1)" : "none",
                          transition: "all 0.15s ease",
                        }}
                        onClick={() => setWeightUnit("kg")}
                      >
                        kg
                      </button>
                      <button
                        type="button"
                        style={{
                          padding: "2px 8px",
                          fontSize: "11px",
                          fontWeight: 600,
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer",
                          background: weightUnit === "lbs" ? "#006699" : "transparent",
                          color: weightUnit === "lbs" ? "#ffffff" : "#64748b",
                          boxShadow: weightUnit === "lbs" ? "0 1px 2px rgba(0,0,0,0.1)" : "none",
                          transition: "all 0.15s ease",
                        }}
                        onClick={() => setWeightUnit("lbs")}
                      >
                        lbs
                      </button>
                    </div>
                  </div>
                  {weightUnit === "kg" ? (
                    <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                      <input
                        type="number"
                        step="0.1"
                        value={weightKg}
                        onChange={(e) => setWeightKg(e.target.value)}
                        className="charm-input"
                        placeholder="Weight in kg"
                        style={{ width: "100%", height: "36px", paddingRight: "36px" }}
                      />
                      <span style={{ position: "absolute", right: "10px", fontSize: "11.5px", fontWeight: 600, color: "#94a3b8", pointerEvents: "none" }}>
                        kg
                      </span>
                    </div>
                  ) : (
                    <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                      <input
                        type="number"
                        step="0.1"
                        value={weightLbs}
                        onChange={(e) => setWeightLbs(e.target.value)}
                        className="charm-input"
                        placeholder="Weight in lbs"
                        style={{ width: "100%", height: "36px", paddingRight: "36px" }}
                      />
                      <span style={{ position: "absolute", right: "10px", fontSize: "11.5px", fontWeight: 600, color: "#94a3b8", pointerEvents: "none" }}>
                        lbs
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Card 2: Blood Pressure & Position */}
            <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "14px 16px" }}>
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
                <HeartPulse size={16} color="#dc2626" /> Blood Pressure & Position
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                    BP (Systolic / Diastolic) <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <input
                      type="number"
                      placeholder="Sys (120)"
                      value={bpSys}
                      onChange={(e) => setBpSys(e.target.value)}
                      className="charm-input"
                      style={{ width: "95px", height: "36px", textAlign: "center", fontWeight: 600, fontSize: "14px" }}
                    />
                    <span style={{ color: "#94a3b8", fontWeight: 700, fontSize: "16px" }}>/</span>
                    <input
                      type="number"
                      placeholder="Dia (80)"
                      value={bpDia}
                      onChange={(e) => setBpDia(e.target.value)}
                      className="charm-input"
                      style={{ width: "95px", height: "36px", textAlign: "center", fontWeight: 600, fontSize: "14px" }}
                    />
                    <span style={{ background: "#f1f5f9", padding: "6px 10px", fontSize: "11px", fontWeight: 600, color: "#64748b", borderRadius: "4px", border: "1px solid #cbd5e1" }}>
                      mmHg
                    </span>
                  </div>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                    Position & Anatomical Site
                  </label>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <select
                      value={bpPosition}
                      onChange={(e) => setBpPosition(e.target.value)}
                      className="charm-select"
                      style={{ flex: 1, height: "36px" }}
                    >
                      <option value="Sitting">Sitting</option>
                      <option value="Standing">Standing</option>
                      <option value="Supine">Supine</option>
                    </select>
                    <select
                      value={bpSite}
                      onChange={(e) => setBpSite(e.target.value)}
                      className="charm-select"
                      style={{ flex: 1, height: "36px" }}
                    >
                      <option value="Left Arm">Left Arm</option>
                      <option value="Right Arm">Right Arm</option>
                      <option value="Left Wrist">Left Wrist</option>
                      <option value="Right Wrist">Right Wrist</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 3: Pulse, SpO2, Respiration, Temp */}
            <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "14px 16px" }}>
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
                <Activity size={16} color="#0284c7" /> Pulse, Respiration & Oxygen
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", rowGap: "14px" }}>
                {/* Pulse */}
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                    Pulse (Heart Rate)
                  </label>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <div style={{ position: "relative", display: "flex", alignItems: "center", width: "110px" }}>
                      <input
                        type="number"
                        value={pulse}
                        onChange={(e) => setPulse(e.target.value)}
                        className="charm-input"
                        placeholder="72"
                        style={{ width: "100%", height: "36px", paddingRight: "36px", fontWeight: 600 }}
                      />
                      <span style={{ position: "absolute", right: "8px", fontSize: "11px", fontWeight: 600, color: "#94a3b8", pointerEvents: "none" }}>
                        bpm
                      </span>
                    </div>
                    <select
                      value={pulseRhythm}
                      onChange={(e) => setPulseRhythm(e.target.value)}
                      className="charm-select"
                      style={{ flex: 1, height: "36px" }}
                    >
                      <option value="Regular">Regular</option>
                      <option value="Irregular">Irregular</option>
                      <option value="Arrhythmia">Arrhythmia</option>
                      <option value="Tachycardic">Tachycardic</option>
                      <option value="Bradycardic">Bradycardic</option>
                    </select>
                  </div>
                </div>

                {/* SpO2 */}
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                    SpO₂ Oxygen Saturation
                  </label>
                  <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                    <input
                      type="number"
                      min={50}
                      max={100}
                      value={spo2}
                      onChange={(e) => setSpo2(e.target.value)}
                      className="charm-input"
                      placeholder="98"
                      style={{ width: "100%", height: "36px", paddingRight: "105px", fontWeight: 600 }}
                    />
                    <span style={{ position: "absolute", right: "8px", background: "#f1f5f9", padding: "3px 8px", fontSize: "11px", fontWeight: 600, color: "#64748b", borderRadius: "3px", border: "1px solid #cbd5e1", pointerEvents: "none" }}>
                      % (Room Air)
                    </span>
                  </div>
                </div>

                {/* Respiration */}
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                    Respiration Rate
                  </label>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <div style={{ position: "relative", display: "flex", alignItems: "center", width: "130px" }}>
                      <input
                        type="number"
                        value={respiration}
                        onChange={(e) => setRespiration(e.target.value)}
                        className="charm-input"
                        placeholder="16"
                        style={{ width: "100%", height: "36px", paddingRight: "70px", fontWeight: 600 }}
                      />
                      <span style={{ position: "absolute", right: "8px", fontSize: "10px", fontWeight: 600, color: "#94a3b8", pointerEvents: "none" }}>
                        breaths/m
                      </span>
                    </div>
                    <select
                      value={respirationPattern}
                      onChange={(e) => setRespirationPattern(e.target.value)}
                      className="charm-select"
                      style={{ flex: 1, height: "36px" }}
                    >
                      <option value="Normal">Normal</option>
                      <option value="Shallow">Shallow</option>
                      <option value="Labored">Labored</option>
                      <option value="Tachypneic">Tachypneic</option>
                    </select>
                  </div>
                </div>

                {/* Temperature */}
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                    <label style={{ fontSize: "12px", fontWeight: 600, color: "#475569" }}>Temperature</label>
                    <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "2px", borderRadius: "5px", border: "1px solid #e2e8f0" }}>
                      <button
                        type="button"
                        style={{
                          padding: "2px 8px",
                          fontSize: "11px",
                          fontWeight: 600,
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer",
                          background: tempUnit === "F" ? "#006699" : "transparent",
                          color: tempUnit === "F" ? "#ffffff" : "#64748b",
                          boxShadow: tempUnit === "F" ? "0 1px 2px rgba(0,0,0,0.1)" : "none",
                          transition: "all 0.15s ease",
                        }}
                        onClick={() => setTempUnit("F")}
                      >
                        °F
                      </button>
                      <button
                        type="button"
                        style={{
                          padding: "2px 8px",
                          fontSize: "11px",
                          fontWeight: 600,
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer",
                          background: tempUnit === "C" ? "#006699" : "transparent",
                          color: tempUnit === "C" ? "#ffffff" : "#64748b",
                          boxShadow: tempUnit === "C" ? "0 1px 2px rgba(0,0,0,0.1)" : "none",
                          transition: "all 0.15s ease",
                        }}
                        onClick={() => setTempUnit("C")}
                      >
                        °C
                      </button>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <div style={{ position: "relative", display: "flex", alignItems: "center", width: "110px" }}>
                      <input
                        type="number"
                        step="0.1"
                        value={tempVal}
                        onChange={(e) => setTempVal(e.target.value)}
                        className="charm-input"
                        placeholder={tempUnit === "F" ? "98.6" : "37.0"}
                        style={{ width: "100%", height: "36px", paddingRight: "30px", fontWeight: 600 }}
                      />
                      <span style={{ position: "absolute", right: "8px", fontSize: "11.5px", fontWeight: 600, color: "#94a3b8", pointerEvents: "none" }}>
                        °{tempUnit}
                      </span>
                    </div>
                    <select
                      value={tempSite}
                      onChange={(e) => setTempSite(e.target.value)}
                      className="charm-select"
                      style={{ flex: 1, height: "36px" }}
                    >
                      <option value="Oral">Oral</option>
                      <option value="Axillary">Axillary</option>
                      <option value="Tympanic">Tympanic</option>
                      <option value="Temporal">Temporal</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 4: Pain Severity Scale */}
            <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "10px 14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
                  Pain Severity (0 - 10 Numeric Scale)
                </div>
                <span style={{ fontSize: "12px", fontWeight: 700, color: painScore === 0 ? "#16a34a" : painScore <= 3 ? "#ca8a04" : painScore <= 6 ? "#ea580c" : "#dc2626" }}>
                  {painScore === 0 ? "0 — No Pain" : painScore <= 3 ? `${painScore} — Mild Pain` : painScore <= 6 ? `${painScore} — Moderate Pain` : `${painScore} — Severe Pain`}
                </span>
              </div>
              <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                  <button
                    key={num}
                    type="button"
                    style={{
                      width: "32px",
                      height: "30px",
                      borderRadius: "4px",
                      border: painScore === num ? "none" : "1px solid #cbd5e1",
                      background:
                        painScore === num
                          ? num === 0
                            ? "#16a34a"
                            : num <= 3
                              ? "#ca8a04"
                              : num <= 6
                                ? "#ea580c"
                                : "#dc2626"
                          : "#ffffff",
                      color: painScore === num ? "#ffffff" : "#334155",
                      fontWeight: 700,
                      fontSize: "12px",
                      cursor: "pointer",
                    }}
                    onClick={() => setPainScore(num)}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            {/* Card 5: Collapsible Cardiology & SphygmoCor Hemodynamics */}
            <div style={{ border: "1px solid #bae6fd", borderRadius: "6px", background: "#f0f9ff", overflow: "hidden" }}>
              <button
                type="button"
                onClick={() => setShowCardioHemodynamics(!showCardioHemodynamics)}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", fontWeight: 700, color: "#0369a1" }}>
                  <Activity size={16} />
                  <span>Cardiology & SphygmoCor Hemodynamics (Optional)</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", color: "#0284c7" }}>
                  <span>{showCardioHemodynamics ? "Hide Parameters" : "Show 8 Parameters (crPWV, Aix, MAP...)"}</span>
                  <ChevronDown size={14} style={{ transform: showCardioHemodynamics ? "rotate(180deg)" : "none", transition: "transform 0.2s" }} />
                </div>
              </button>

              {showCardioHemodynamics && (
                <div style={{ padding: "12px 14px", borderTop: "1px solid #e0f2fe", background: "#ffffff" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                    <div>
                      <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                        Central BP (Sys / Dia)
                      </label>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <input
                          type="number"
                          value={centralSys}
                          onChange={(e) => setCentralSys(e.target.value)}
                          className="charm-input"
                          placeholder="Sys"
                          style={{ flex: 1, height: "32px" }}
                        />
                        <span>/</span>
                        <input
                          type="number"
                          value={centralDia}
                          onChange={(e) => setCentralDia(e.target.value)}
                          className="charm-input"
                          placeholder="Dia"
                          style={{ flex: 1, height: "32px" }}
                        />
                        <span style={{ fontSize: "11px", color: "#64748b" }}>mmHg</span>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                        crPWV (Pulse Wave Velocity)
                      </label>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <input
                          type="number"
                          step="0.1"
                          value={crPwv}
                          onChange={(e) => setCrPwv(e.target.value)}
                          className="charm-input"
                          style={{ flex: 1, height: "32px" }}
                        />
                        <span style={{ fontSize: "11px", color: "#64748b" }}>m/s</span>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                        cfPWV (Aortic PWV)
                      </label>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <input
                          type="number"
                          step="0.1"
                          value={cfPwv}
                          onChange={(e) => setCfPwv(e.target.value)}
                          className="charm-input"
                          style={{ flex: 1, height: "32px" }}
                        />
                        <span style={{ fontSize: "11px", color: "#64748b" }}>m/s</span>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                        Estimated Vascular Age
                      </label>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <input
                          type="number"
                          value={vascularAge}
                          onChange={(e) => setVascularAge(e.target.value)}
                          className="charm-input"
                          style={{ flex: 1, height: "32px" }}
                        />
                        <span style={{ fontSize: "11px", color: "#64748b" }}>Years</span>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                        Augmentation Index (AIx)
                      </label>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <input
                          type="number"
                          step="0.1"
                          value={aix}
                          onChange={(e) => setAix(e.target.value)}
                          className="charm-input"
                          style={{ flex: 1, height: "32px" }}
                        />
                        <span style={{ fontSize: "11px", color: "#64748b" }}>%</span>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                        Blood Sugar (Glucose)
                      </label>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <input
                          type="number"
                          value={bloodSugar}
                          onChange={(e) => setBloodSugar(e.target.value)}
                          className="charm-input"
                          style={{ flex: 1, height: "32px" }}
                        />
                        <select
                          value={bloodSugarContext}
                          onChange={(e) => setBloodSugarContext(e.target.value)}
                          className="charm-select"
                          style={{ width: "110px", height: "32px", fontSize: "11px" }}
                        >
                          <option value="Fasting">FBS</option>
                          <option value="Post-Prandial">PPBS</option>
                          <option value="Random">RBS</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Clinician Notes */}
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                Clinician Notes / Remarks
              </label>
              <input
                type="text"
                placeholder="e.g. Pre-EECP session vitals. Patient comfortable, resting seated for 10 minutes prior."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="charm-input"
                style={{ width: "100%", height: "34px" }}
              />
            </div>
          </div>
        </div>

        {/* Sticky Pinned Footer */}
        <div className="charm-modal-footer">
          <Button variant="secondary" onClick={onClose} disabled={saving} type="button">
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={saving}>
            <Check size={16} style={{ marginRight: 6 }} />
            {saving ? "Saving Vitals..." : "Save Vitals Observation"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function VitalsSection({
  patient,
  vitals = [],
  writable,
  onRefresh,
}: {
  patient: Row;
  vitals: Row[];
  writable: boolean;
  onRefresh: () => void;
}) {
  const [modal, setModal] = useState<"" | "add">("");
  const latestVital = vitals[0];
  const calcBmi = (v?: Row): number | null => {
    if (!v) return null;
    if (v.bmi) return Number(v.bmi);
    if (v.weight_kg && v.height_cm) {
      const hm = Number(v.height_cm) / 100;
      if (hm > 0) return Number((Number(v.weight_kg) / (hm * hm)).toFixed(1));
    }
    return null;
  };
  const latestBmi = calcBmi(latestVital);

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Header Bar */}
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-slate-900">
            Vitals Observations ({vitals.length})
          </h2>
          <p className="text-[12px] text-slate-500 mt-0.5">
            Longitudinal vital signs, hemodynamic records, and dynamic BMI assessments.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {writable && (
            <button
              type="button"
              onClick={() => setModal("add")}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer"
            >
              <Plus size={14} />
              <span>Record Vitals</span>
            </button>
          )}
        </div>
      </div>

      {latestVital && (
        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/40 grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-md px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 uppercase">Latest BP</div>
            <div className="text-[15.5px] font-semibold text-slate-900 tabular-nums mt-0.5">
              {latestVital.bp_sys && latestVital.bp_dia ? `${latestVital.bp_sys}/${latestVital.bp_dia} mmHg` : "--"}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 uppercase">Pulse Rate</div>
            <div className="text-[15.5px] font-semibold text-slate-900 tabular-nums mt-0.5">
              {latestVital.pulse_bpm ? `${latestVital.pulse_bpm} bpm` : "--"}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 uppercase">SpO₂</div>
            <div className="text-[15.5px] font-semibold text-slate-900 tabular-nums mt-0.5">
              {latestVital.spo2_pct ? `${latestVital.spo2_pct}%` : "--"}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 uppercase">Weight / BMI</div>
            <div className="text-[15.5px] font-semibold text-[#0B6E75] tabular-nums mt-0.5">
              {latestVital.weight_kg ? `${latestVital.weight_kg} kg` : "--"}
              {latestBmi !== null ? ` · ${latestBmi}` : ""}
            </div>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-slate-200 text-[11.5px] font-semibold text-slate-500 uppercase tracking-wide bg-slate-50/40">
              <th className="py-2.5 px-5">Timestamp</th>
              <th className="py-2.5 px-3">BP &amp; Pulse</th>
              <th className="py-2.5 px-3">SpO₂</th>
              <th className="py-2.5 px-3">Weight / Height &amp; BMI</th>
              <th className="py-2.5 px-3">Temp / Pain</th>
              <th className="py-2.5 px-3">Cardiology Markers</th>
              {writable && <th className="py-2.5 px-5 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {vitals.length === 0 ? (
              <tr>
                <td colSpan={writable ? 7 : 6} className="py-12 text-center text-slate-400 text-[13px]">
                  No clinical vitals recorded for this patient yet.
                </td>
              </tr>
            ) : (
              vitals.map((v) => {
                const sysHigh = v.bp_sys && v.bp_sys >= 140;
                const diaHigh = v.bp_dia && v.bp_dia >= 90;
                const pulseHigh = v.pulse_bpm && v.pulse_bpm >= 100;
                const spo2Low = v.spo2_pct && v.spo2_pct < 95;
                const rowBmi = calcBmi(v);

                return (
                  <tr key={v.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5 align-top whitespace-nowrap font-medium text-slate-800 tabular-nums">
                      {v.observed_at
                        ? dateTime(v.observed_at)
                        : v.created_at
                          ? dateTime(v.created_at)
                          : "—"}
                    </td>
                    <td className="py-3 px-3 align-top whitespace-nowrap tabular-nums">
                      <div>
                        <span className={`font-semibold ${sysHigh || diaHigh ? "text-rose-600" : "text-slate-900"}`}>
                          {v.bp_sys}/{v.bp_dia}
                        </span>{" "}
                        <span className="text-[11.5px] text-slate-400">mmHg</span>
                      </div>
                      <div className="text-[11.5px] text-slate-500 mt-0.5">
                        Pulse:{" "}
                        <span className={`font-medium ${pulseHigh ? "text-rose-600" : "text-slate-700"}`}>
                          {v.pulse_bpm ? `${v.pulse_bpm} bpm` : "—"}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 align-top whitespace-nowrap tabular-nums">
                      <span className={`font-medium ${spo2Low ? "text-rose-600" : "text-slate-800"}`}>
                        {v.spo2_pct ? `${v.spo2_pct}%` : "—"}
                      </span>
                    </td>
                    <td className="py-3 px-3 align-top whitespace-nowrap tabular-nums">
                      <div className="text-slate-800">
                        {v.weight_kg ? `${v.weight_kg} kg` : "—"}
                        {v.height_cm ? ` / ${v.height_cm} cm` : ""}
                      </div>
                      {rowBmi !== null && (
                        <div className="mt-0.5">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              rowBmi >= 30
                                ? "bg-rose-50 text-rose-700"
                                : rowBmi >= 25
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            BMI {rowBmi}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 align-top">
                      <div className="text-slate-800">{v.temp_f ? `${v.temp_f} °F` : "—"}</div>
                      <div className="text-[11.5px] text-slate-500">Pain: {v.pain_scale ?? 0}/10</div>
                    </td>
                    <td className="py-3 px-3 align-top text-[11.5px] text-slate-600">
                      {v.central_bp_sys && (
                        <div>
                          C-BP: <strong className="text-slate-800">{v.central_bp_sys}/{v.central_bp_dia}</strong>
                        </div>
                      )}
                      {v.cr_pwv && <div>crPWV: {v.cr_pwv} m/s</div>}
                      {v.vascular_age && <div>Vasc Age: {v.vascular_age} y</div>}
                      {v.blood_sugar && (
                        <div>Glucose: {v.blood_sugar} mg/dL ({v.blood_sugar_context || "RBS"})</div>
                      )}
                    </td>
                    {writable && (
                      <td className="py-3 px-5 align-top text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={async () => {
                            if (confirm("Delete this vitals record?")) {
                              await api(`/records/vitals/${v.id}`, "DELETE");
                              onRefresh();
                            }
                          }}
                          className="text-[12px] font-medium text-rose-600 hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {modal === "add" && (
        <AddVitalsModal
          patientId={patient.id}
          onClose={() => setModal("")}
          onSaved={onRefresh}
        />
      )}
    </div>
  );
}

// ============================================================================
// 5. FLOWSHEET & INTERACTIVE TREND CHARTS (CharmHealth Frames 18–26)
// ============================================================================

export interface FlowsheetMetric {
  id: string;
  label: string;
  unit: string;
  normalRange?: [number, number];
  getValue: (row: Row) => number | null;
}

const FLOWSHEET_TEMPLATES: Record<
  string,
  { title: string; metrics: FlowsheetMetric[] }
> = {
  daily: {
    title: "Vaso-Meditech EECP Daily Chart",
    metrics: [
      {
        id: "bp_sys",
        label: "Systolic Blood Pressure",
        unit: "mmHg",
        normalRange: [90, 120],
        getValue: (r) => (r.bp_sys ? Number(r.bp_sys) : null),
      },
      {
        id: "bp_dia",
        label: "Diastolic Blood Pressure",
        unit: "mmHg",
        normalRange: [60, 80],
        getValue: (r) => (r.bp_dia ? Number(r.bp_dia) : null),
      },
      {
        id: "pulse",
        label: "Pulse / Heart Rate",
        unit: "bpm",
        normalRange: [60, 100],
        getValue: (r) => (r.pulse_bpm ? Number(r.pulse_bpm) : null),
      },
      {
        id: "spo2",
        label: "Oxygen Saturation (SpO₂)",
        unit: "%",
        normalRange: [95, 100],
        getValue: (r) => (r.spo2_pct ? Number(r.spo2_pct) : null),
      },
      {
        id: "weight",
        label: "Weight",
        unit: "kg",
        normalRange: [50, 90],
        getValue: (r) => (r.weight_kg ? Number(r.weight_kg) : null),
      },
      {
        id: "bmi",
        label: "Body Mass Index (BMI)",
        unit: "kg/m²",
        normalRange: [18.5, 24.9],
        getValue: (r) => (r.bmi ? Number(r.bmi) : null),
      },
    ],
  },
  sphygmocor: {
    title: "Sphygmocor Cardiovascular Report",
    metrics: [
      {
        id: "central_sys",
        label: "Central Systolic BP",
        unit: "mmHg",
        normalRange: [90, 120],
        getValue: (r) => (r.central_bp_sys ? Number(r.central_bp_sys) : null),
      },
      {
        id: "central_dia",
        label: "Central Diastolic BP",
        unit: "mmHg",
        normalRange: [60, 80],
        getValue: (r) => (r.central_bp_dia ? Number(r.central_bp_dia) : null),
      },
      {
        id: "cr_pwv",
        label: "crPWV (Pulse Wave Velocity)",
        unit: "m/s",
        normalRange: [5.0, 9.0],
        getValue: (r) => (r.cr_pwv ? Number(r.cr_pwv) : null),
      },
      {
        id: "cf_pwv",
        label: "cfPWV (Aortic Stiffness)",
        unit: "m/s",
        normalRange: [5.0, 10.0],
        getValue: (r) => (r.cf_pwv ? Number(r.cf_pwv) : null),
      },
      {
        id: "vascular_age",
        label: "Estimated Vascular Age",
        unit: "years",
        getValue: (r) => (r.vascular_age ? Number(r.vascular_age) : null),
      },
      {
        id: "aix",
        label: "Augmentation Index (AIx)",
        unit: "%",
        normalRange: [10, 30],
        getValue: (r) => (r.augmentation_index ? Number(r.augmentation_index) : null),
      },
    ],
  },
  sugar: {
    title: "Vaso-Meditech Blood Sugar Chart",
    metrics: [
      {
        id: "sugar",
        label: "Blood Glucose Level",
        unit: "mg/dL",
        normalRange: [70, 140],
        getValue: (r) => (r.blood_sugar ? Number(r.blood_sugar) : null),
      },
      {
        id: "weight",
        label: "Weight",
        unit: "kg",
        normalRange: [50, 90],
        getValue: (r) => (r.weight_kg ? Number(r.weight_kg) : null),
      },
      {
        id: "bp_sys",
        label: "Systolic BP",
        unit: "mmHg",
        normalRange: [90, 120],
        getValue: (r) => (r.bp_sys ? Number(r.bp_sys) : null),
      },
    ],
  },
};

export function InteractiveTrendChartModal({
  metric,
  data,
  onClose,
}: {
  metric: FlowsheetMetric;
  data: { date: string; value: number }[];
  onClose: () => void;
}) {
  const [range, setRange] = useState<"1M" | "3M" | "6M" | "1Y" | "ALL">("ALL");
  const [hoveredPoint, setHoveredPoint] = useState<{
    date: string;
    value: number;
    x: number;
    y: number;
  } | null>(null);

  // Filter data by selected date range
  const filteredData = useMemo(() => {
    if (data.length === 0) return [];
    if (range === "ALL") return data;
    const now = new Date();
    const daysMap = { "1M": 30, "3M": 90, "6M": 180, "1Y": 365 };
    const cutoff = new Date(now.getTime() - daysMap[range] * 24 * 60 * 60 * 1000);
    return data.filter((d) => new Date(d.date) >= cutoff);
  }, [data, range]);

  const stats = useMemo(() => {
    if (filteredData.length === 0) return null;
    const values = filteredData.map((d) => d.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const latest = values[values.length - 1];
    return { min, max, avg: avg.toFixed(1), latest };
  }, [filteredData]);

  // SVG Chart Layout Calculations
  const svgWidth = 720;
  const svgHeight = 280;
  const padding = { top: 30, right: 30, bottom: 45, left: 60 };
  const innerW = svgWidth - padding.left - padding.right;
  const innerH = svgHeight - padding.top - padding.bottom;

  const { points, polylinePath, yMin, yMax, yTicks } = useMemo(() => {
    if (filteredData.length === 0) {
      return { points: [], polylinePath: "", yMin: 0, yMax: 100, yTicks: [] };
    }
    const values = filteredData.map((d) => d.value);
    let valMin = Math.min(...values);
    let valMax = Math.max(...values);
    if (metric.normalRange) {
      valMin = Math.min(valMin, metric.normalRange[0]);
      valMax = Math.max(valMax, metric.normalRange[1]);
    }
    const margin = (valMax - valMin) * 0.15 || 5;
    const yMinCalc = Math.floor(valMin - margin);
    const yMaxCalc = Math.ceil(valMax + margin);

    const step = (yMaxCalc - yMinCalc) / 4;
    const yTicksCalc = [
      yMinCalc,
      Math.round(yMinCalc + step),
      Math.round(yMinCalc + step * 2),
      Math.round(yMinCalc + step * 3),
      yMaxCalc,
    ];

    const pts = filteredData.map((d, i) => {
      const x =
        padding.left +
        (filteredData.length === 1
          ? innerW / 2
          : (i / (filteredData.length - 1)) * innerW);
      const y =
        padding.top +
        innerH -
        ((d.value - yMinCalc) / (yMaxCalc - yMinCalc)) * innerH;
      return { ...d, x, y };
    });

    const path = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

    return {
      points: pts,
      polylinePath: path,
      yMin: yMinCalc,
      yMax: yMaxCalc,
      yTicks: yTicksCalc,
    };
  }, [filteredData, metric, innerW, innerH, padding]);

  return (
    <Modal
      title={`Longitudinal Trend: ${metric.label}`}
      description={`Interactive visual trend history and reference ranges for ${metric.label} (${metric.unit}).`}
      onClose={onClose}
      wide
    >
      <div className="charm-trend-modal-content">
        {/* Controls & Range Selector */}
        <div className="charm-trend-header-bar">
          <div className="charm-trend-stats-summary">
            {stats && (
              <>
                <div className="charm-stat-pill">
                  <small>Latest</small>
                  <strong>
                    {stats.latest} {metric.unit}
                  </strong>
                </div>
                <div className="charm-stat-pill">
                  <small>Average</small>
                  <strong>
                    {stats.avg} {metric.unit}
                  </strong>
                </div>
                <div className="charm-stat-pill">
                  <small>Min</small>
                  <strong>
                    {stats.min} {metric.unit}
                  </strong>
                </div>
                <div className="charm-stat-pill">
                  <small>Max</small>
                  <strong>
                    {stats.max} {metric.unit}
                  </strong>
                </div>
              </>
            )}
          </div>

          <div className="charm-range-buttons">
            {(["1M", "3M", "6M", "1Y", "ALL"] as const).map((r) => (
              <button
                key={r}
                type="button"
                className={`charm-range-btn ${range === r ? "active" : ""}`}
                onClick={() => setRange(r)}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* SVG Line Chart Canvas */}
        <div className="charm-svg-chart-container">
          {filteredData.length === 0 ? (
            <div className="charm-chart-empty">
              No observation readings recorded in this time range.
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="charm-trend-svg"
            >
              {/* Normal Reference Range Shading */}
              {metric.normalRange && (
                <rect
                  x={padding.left}
                  y={
                    padding.top +
                    innerH -
                    ((metric.normalRange[1] - yMin) / (yMax - yMin)) * innerH
                  }
                  width={innerW}
                  height={
                    ((metric.normalRange[1] - metric.normalRange[0]) /
                      (yMax - yMin)) *
                    innerH
                  }
                  fill="rgba(34, 197, 94, 0.08)"
                  stroke="rgba(34, 197, 94, 0.2)"
                  strokeDasharray="4 4"
                />
              )}

              {/* Gridlines & Y-Axis Ticks */}
              {yTicks.map((tickVal, idx) => {
                const yPos =
                  padding.top +
                  innerH -
                  ((tickVal - yMin) / (yMax - yMin)) * innerH;
                return (
                  <g key={idx}>
                    <line
                      x1={padding.left}
                      y1={yPos}
                      x2={svgWidth - padding.right}
                      y2={yPos}
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padding.left - 10}
                      y={yPos + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#64748b"
                    >
                      {tickVal}
                    </text>
                  </g>
                );
              })}

              {/* X-Axis labels */}
              {points.map((p, idx) => {
                if (
                  idx === 0 ||
                  idx === points.length - 1 ||
                  idx === Math.floor(points.length / 2)
                ) {
                  return (
                    <text
                      key={idx}
                      x={p.x}
                      y={svgHeight - 14}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#64748b"
                    >
                      {day(p.date)}
                    </text>
                  );
                }
                return null;
              })}

              {/* Area Gradient */}
              <defs>
                <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0284c7" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#0284c7" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Area under curve */}
              {points.length > 1 && (
                <path
                  d={`${polylinePath} L ${points[points.length - 1].x} ${padding.top + innerH
                    } L ${points[0].x} ${padding.top + innerH} Z`}
                  fill="url(#chartGradient)"
                />
              )}

              {/* Trend Polyline */}
              <path
                d={polylinePath}
                fill="none"
                stroke="#0284c7"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Data points */}
              {points.map((p, idx) => (
                <circle
                  key={idx}
                  cx={p.x}
                  cy={p.y}
                  r={hoveredPoint?.date === p.date ? 6 : 4}
                  fill="#ffffff"
                  stroke="#0284c7"
                  strokeWidth="2.5"
                  className="charm-chart-point"
                  onMouseEnter={() => setHoveredPoint(p)}
                  onMouseLeave={() => setHoveredPoint(null)}
                />
              ))}

              {/* Tooltip on hover */}
              {hoveredPoint && (
                <g>
                  <rect
                    x={Math.min(hoveredPoint.x - 55, svgWidth - 130)}
                    y={Math.max(hoveredPoint.y - 45, 10)}
                    width="110"
                    height="35"
                    rx="4"
                    fill="#1e293b"
                    opacity="0.92"
                  />
                  <text
                    x={Math.min(hoveredPoint.x, svgWidth - 75)}
                    y={Math.max(hoveredPoint.y - 30, 25)}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {hoveredPoint.value} {metric.unit}
                  </text>
                  <text
                    x={Math.min(hoveredPoint.x, svgWidth - 75)}
                    y={Math.max(hoveredPoint.y - 16, 39)}
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="9.5"
                  >
                    {day(hoveredPoint.date)}
                  </text>
                </g>
              )}
            </svg>
          )}
        </div>

        <div className="charm-trend-footer-legend">
          <div className="charm-legend-item">
            <span className="charm-legend-line" />
            <span>Observed Reading</span>
          </div>
          {metric.normalRange && (
            <div className="charm-legend-item">
              <span className="charm-legend-box" />
              <span>
                Target Range ({metric.normalRange[0]} - {metric.normalRange[1]}{" "}
                {metric.unit})
              </span>
            </div>
          )}
        </div>

        <div className="charm-modal-footer">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function FlowsheetSection({
  patient,
  vitals = [],
  writable,
  onRefresh,
}: {
  patient: Row;
  vitals: Row[];
  writable: boolean;
  onRefresh: () => void;
}) {
  const [templateKey, setTemplateKey] = useState<"daily" | "sphygmocor" | "sugar">(
    "daily"
  );
  const [selectedMetric, setSelectedMetric] = useState<FlowsheetMetric | null>(
    null
  );
  const [trendData, setTrendData] = useState<{ date: string; value: number }[]>(
    []
  );

  const currentTemplate = FLOWSHEET_TEMPLATES[templateKey];

  // Sort observation rows chronologically (earliest to latest for trend, or right-to-left)
  const sortedVitals = useMemo(() => {
    return [...vitals].sort((a, b) => {
      const da = new Date(a.observed_at || a.created_at || 0).getTime();
      const db = new Date(b.observed_at || b.created_at || 0).getTime();
      return da - db;
    });
  }, [vitals]);

  // Handle open trend chart
  const openTrendChart = (metric: FlowsheetMetric) => {
    const pts: { date: string; value: number }[] = [];
    for (const r of sortedVitals) {
      const val = metric.getValue(r);
      if (val !== null && !isNaN(val)) {
        pts.push({
          date: r.observed_at || r.created_at,
          value: val,
        });
      }
    }
    setSelectedMetric(metric);
    setTrendData(pts);
  };

  return (
    <div className="charm-flowsheet-container">
      {/* Template selector header */}
      <div className="charm-flowsheet-header">
        <div className="charm-flowsheet-title-group">
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Serial Flowsheet Matrix
          </h3>
          <p style={{ margin: "2px 0 0", fontSize: 12, color: "#64748b" }}>
            Longitudinal multi-parameter matrix tracking with inline interactive trend charts.
          </p>
        </div>

        <div className="charm-flowsheet-controls">
          <label style={{ fontSize: 13, fontWeight: 600, color: "#334155" }}>
            Flowsheet Template:
          </label>
          <select
            value={templateKey}
            onChange={(e) => setTemplateKey(e.target.value as any)}
            className="charm-select-sm"
          >
            <option value="daily">Vaso-Meditech EECP Daily Chart</option>
            <option value="sphygmocor">Sphygmocor Cardiovascular Report</option>
            <option value="sugar">Vaso-Meditech Blood Sugar Chart</option>
          </select>
        </div>
      </div>

      {/* Horizontal Flowsheet Matrix Table */}
      <div className="charm-table-card charm-flowsheet-card">
        <div className="charm-flowsheet-scroll">
          <table className="charm-flowsheet-matrix">
            <thead>
              <tr>
                <th className="charm-matrix-sticky-header">
                  Clinical Parameter / Metric
                </th>
                <th style={{ width: 80, textAlign: "center" }}>Unit</th>
                <th style={{ width: 90, textAlign: "center" }}>Trend</th>
                {sortedVitals.length === 0 ? (
                  <th style={{ textAlign: "center" }}>Observation Sessions</th>
                ) : (
                  sortedVitals.map((v, idx) => (
                    <th key={v.id || idx} className="charm-matrix-col-header">
                      <div>Session #{idx + 1}</div>
                      <small>
                        {day(v.observed_at || v.created_at)}
                      </small>
                    </th>
                  ))
                )}
              </tr>
            </thead>
            <tbody>
              {currentTemplate.metrics.map((metric) => (
                <tr key={metric.id}>
                  <td className="charm-matrix-sticky-col">
                    <strong>{metric.label}</strong>
                    {metric.normalRange && (
                      <span className="charm-matrix-range">
                        [{metric.normalRange[0]} - {metric.normalRange[1]}]
                      </span>
                    )}
                  </td>
                  <td style={{ textAlign: "center", color: "#64748b", fontSize: 12 }}>
                    {metric.unit}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    <button
                      type="button"
                      className="charm-trend-btn"
                      onClick={() => openTrendChart(metric)}
                      title={`View interactive trend chart for ${metric.label}`}
                    >
                      <TrendingUp size={14} style={{ marginRight: 3 }} /> 📈
                    </button>
                  </td>
                  {sortedVitals.length === 0 ? (
                    <td style={{ textAlign: "center", color: "#94a3b8" }}>—</td>
                  ) : (
                    sortedVitals.map((v, idx) => {
                      const val = metric.getValue(v);
                      const isAlert =
                        val !== null &&
                        metric.normalRange &&
                        (val < metric.normalRange[0] || val > metric.normalRange[1]);
                      return (
                        <td
                          key={v.id || idx}
                          className={`charm-matrix-val-cell ${isAlert ? "charm-matrix-alert" : ""
                            }`}
                        >
                          {val !== null ? val : "—"}
                        </td>
                      );
                    })
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedMetric && (
        <InteractiveTrendChartModal
          metric={selectedMetric}
          data={trendData}
          onClose={() => {
            setSelectedMetric(null);
            setTrendData([]);
          }}
        />
      )}
    </div>
  );
}

