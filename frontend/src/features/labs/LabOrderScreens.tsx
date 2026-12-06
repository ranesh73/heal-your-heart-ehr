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
import { SearchAndAddTestsModal, PastLabOrdersModal, TemplatesModal } from "./LabModals";
// SCREEN: ADD / EDIT LAB ORDER REQUISITION BUILDER
// ==========================================
export function AddLabOrderScreen({
  patientId,
  encounterId,
  labCatalogs,
  labTemplates,
  allOrders = [],
  initialOrder = null,
  onCancel,
  onSaved,
}: {
  patientId?: string;
  encounterId?: string;
  labCatalogs: Row[];
  labTemplates: Row[];
  allOrders?: Row[];
  initialOrder?: Row | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { user, staff, patients } = useApp();
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialOrder?.patient_id || patientId || patients[0]?.id || ""
  );
  const [orderedDate, setOrderedDate] = useState<string>(
    initialOrder?.ordered_date || "Nov 06, 2026"
  );
  const [orderedBy, setOrderedBy] = useState<string>(
    initialOrder?.author_id || user.id
  );
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [searchAddModalOpen, setSearchAddModalOpen] = useState(false);
  const [pastOrdersModalOpen, setPastOrdersModalOpen] = useState(false);
  const [specimenModalOpen, setSpecimenModalOpen] = useState(false);
  const [isAddingTestsLoading, setIsAddingTestsLoading] = useState(false);
  const [isSavingLoading, setIsSavingLoading] = useState(false);

  // Ordered tests list
  const [orderedItems, setOrderedItems] = useState<{ labName: string; testName: string }[]>(() => {
    if (initialOrder) {
      const tests = getOrderTests(initialOrder);
      const primaryLab = getOrderLabName(initialOrder);
      return tests.map((t: string) => ({ labName: primaryLab, testName: t }));
    }
    return [];
  });

  // Notes
  const [noteLabPatient, setNoteLabPatient] = useState(
    initialOrder?.notes_lab_patient || initialOrder?.instructions || ""
  );
  const [notesIntraOffice, setNotesIntraOffice] = useState(
    initialOrder?.notes_intra_office || ""
  );

  const handleRemoveItem = (index: number) => {
    setOrderedItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddTests = (testsToAdd: { labName: string; testName: string }[]) => {
    setTemplateModalOpen(false);
    setSearchAddModalOpen(false);
    setPastOrdersModalOpen(false);
    setIsAddingTestsLoading(true);
    setTimeout(() => {
      setOrderedItems((prev) => {
        const existing = new Set(prev.map((x) => x.testName.toLowerCase()));
        const unique = testsToAdd.filter((x) => !existing.has(x.testName.toLowerCase()));
        return [...prev, ...unique];
      });
      setIsAddingTestsLoading(false);
    }, 300);
  };

  const handleSaveOrder = async () => {
    const effPatientId = patientId || selectedPatientId;
    if (!effPatientId) {
      alert("Please select a patient for this lab order.");
      return;
    }
    if (orderedItems.length === 0) {
      alert("Please add at least one test to the order.");
      return;
    }
    setIsSavingLoading(true);
    try {
      const primaryLab = orderedItems[0].labName;
      const testNames = orderedItems.map((x) => x.testName);
      const title = `${primaryLab} · ${testNames[0]}${testNames.length > 1 ? ` (+${testNames.length - 1} tests)` : ""}`;

      if (initialOrder) {
        // UPDATE EXISTING ORDER
        await api(`/records/orders/${initialOrder.id}`, "PUT", {
          name: title,
          ordered_date: orderedDate,
          notes_lab_patient: noteLabPatient,
          notes_intra_office: notesIntraOffice,
          instructions: noteLabPatient,
          version: initialOrder.version,
          order_metadata: JSON.stringify({
            primary_lab: primaryLab,
            tests: testNames,
            notes_lab_patient: noteLabPatient,
            notes_intra_office: notesIntraOffice,
          }),
        });
      } else {
        // CREATE NEW ORDER
        await api("/records/orders", "POST", {
          patient_id: effPatientId,
          encounter_id: encounterId || null,
          kind: "Lab",
          name: title,
          ordered_date: orderedDate,
          status: "Pending",
          notes_lab_patient: noteLabPatient,
          notes_intra_office: notesIntraOffice,
          instructions: noteLabPatient,
          order_metadata: JSON.stringify({
            primary_lab: primaryLab,
            tests: testNames,
            notes_lab_patient: noteLabPatient,
            notes_intra_office: notesIntraOffice,
          }),
        });
      }
      onSaved();
    } catch (err: any) {
      alert(err.message || (initialOrder ? "Failed to update lab order." : "Failed to create lab order."));
      setIsSavingLoading(false);
    }
  };

  return (
    <div style={{ position: "relative" }}>
      {(isAddingTestsLoading || isSavingLoading) && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(255,255,255,0.75)",
            zIndex: 50,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "10px",
          }}
        >
          <div
            style={{
              width: "36px",
              height: "36px",
              border: "4px solid #cbd5e1",
              borderTopColor: "#ea580c",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
            }}
          />
          <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500 }}>Loading...</span>
        </div>
      )}

      {/* Header Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "16px",
        }}
      >
        <h2 style={{ margin: 0, fontSize: "1.25rem", color: "#0f172a", fontWeight: 600 }}>
          {initialOrder ? "Edit Lab Order" : "Add Lab Order"}
        </h2>
        <div style={{ display: "flex", gap: "10px" }}>
          <button
            type="button"
            onClick={handleSaveOrder}
            disabled={isSavingLoading}
            style={{
              backgroundColor: "#ea580c",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              padding: "7px 18px",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {initialOrder ? "Update Order" : "Save"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            style={{
              backgroundColor: "#ffffff",
              color: "#334155",
              border: "1px solid #cbd5e1",
              borderRadius: "4px",
              padding: "7px 14px",
              fontSize: "0.85rem",
              cursor: "pointer",
            }}
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Form Controls Row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "24px",
          padding: "12px 0",
          borderTop: "1px solid #f1f5f9",
          borderBottom: "1px solid #f1f5f9",
          marginBottom: "16px",
          fontSize: "0.85rem",
        }}
      >
        {initialOrder ? (
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ color: "#334155", fontWeight: 600 }}>Patient</span>
            <span
              style={{
                padding: "5px 10px",
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: "4px",
                fontSize: "0.85rem",
                fontWeight: 600,
                color: "#0f172a",
              }}
            >
              {(() => {
                const p = patients.find((x) => x.id === initialOrder.patient_id);
                return p ? `${p.first_name} ${p.last_name} (${p.mrn})` : initialOrder.patient_name || "Patient";
              })()}
            </span>
          </div>
        ) : !patientId ? (
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ color: "#334155", fontWeight: 600 }}>Patient</span>
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              style={{
                padding: "5px 10px",
                border: "1px solid #cbd5e1",
                borderRadius: "4px",
                fontSize: "0.85rem",
                minWidth: "180px",
              }}
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.first_name} {p.last_name} ({p.mrn})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ color: "#334155" }}>Ordered Date</span>
          <div style={{ display: "flex", alignItems: "center", border: "1px solid #cbd5e1", borderRadius: "4px" }}>
            <input
              type="text"
              value={orderedDate}
              onChange={(e) => setOrderedDate(e.target.value)}
              style={{ border: "none", padding: "5px 8px", fontSize: "0.85rem", width: "110px", outline: "none" }}
            />
            <span style={{ padding: "0 6px", color: "#64748b" }}>
              <Calendar size={15} />
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ color: "#334155" }}>Ordered By</span>
          <select
            value={orderedBy}
            onChange={(e) => setOrderedBy(e.target.value)}
            style={{
              padding: "5px 10px",
              border: "1px solid #cbd5e1",
              borderRadius: "4px",
              fontSize: "0.85rem",
              minWidth: "160px",
            }}
          >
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

      {/* Action Links Bar */}
      <div
        style={{
          display: "flex",
          gap: "12px",
          fontSize: "0.85rem",
          color: "#0284c7",
          marginBottom: "16px",
        }}
      >
        <button
          type="button"
          onClick={() => setSearchAddModalOpen(true)}
          style={{ background: "none", border: "none", color: "#0284c7", padding: 0, cursor: "pointer", fontWeight: 600 }}
        >
          Search & Add
        </button>
        <span style={{ color: "#94a3b8" }}>/</span>
        <button
          type="button"
          onClick={() => setTemplateModalOpen(true)}
          style={{ background: "none", border: "none", color: "#0284c7", padding: 0, cursor: "pointer", fontWeight: 600 }}
        >
          Templates
        </button>
        <span style={{ color: "#94a3b8" }}>/</span>
        <button
          type="button"
          onClick={() => setSpecimenModalOpen(true)}
          style={{ background: "none", border: "none", color: "#0284c7", padding: 0, cursor: "pointer" }}
        >
          Specimen Details
        </button>
        <span style={{ color: "#94a3b8" }}>/</span>
        <button
          type="button"
          onClick={() => setPastOrdersModalOpen(true)}
          style={{ background: "none", border: "none", color: "#0284c7", padding: 0, cursor: "pointer" }}
        >
          Past Lab Orders
        </button>
        <span style={{ color: "#94a3b8" }}>/</span>
        <button
          type="button"
          onClick={onCancel}
          style={{ background: "none", border: "none", color: "#0284c7", padding: 0, cursor: "pointer" }}
        >
          View Orders
        </button>
      </div>

      {/* Selection count header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
        <span style={{ fontSize: "0.85rem", color: "#64748b" }}>
          Selected Tests: <strong style={{ color: "#0f766e" }}>{orderedItems.length}</strong>
        </span>
        {orderedItems.length > 0 && (
          <button
            type="button"
            onClick={() => setOrderedItems([])}
            style={{ background: "none", border: "none", color: "#dc2626", fontSize: "0.8rem", cursor: "pointer" }}
          >
            Clear All
          </button>
        )}
      </div>

      {/* Ordered Tests Table */}
      <div style={{ border: "1px solid #e2e8f0", borderRadius: "4px", marginBottom: "20px" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
          <thead>
            <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
              <th style={{ padding: "9px 14px", fontWeight: 600, color: "#334155", width: "40%" }}>Lab Name</th>
              <th style={{ padding: "9px 14px", fontWeight: 600, color: "#334155", width: "50%" }}>Test(s)</th>
              <th style={{ padding: "9px 14px", textAlign: "right" }}></th>
            </tr>
          </thead>
          <tbody>
            {orderedItems.length === 0 ? (
              <tr>
                <td colSpan={3} style={{ padding: "40px", textAlign: "center", color: "#94a3b8" }}>
                  No tests ordered. Click <strong style={{ color: "#0284c7" }}>Search & Add</strong> or <strong style={{ color: "#0284c7" }}>Templates</strong> above to add tests.
                </td>
              </tr>
            ) : (
              orderedItems.map((item, idx) => (
                <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "9px 14px", color: "#1e293b" }}>{item.labName}</td>
                  <td style={{ padding: "9px 14px", color: "#0f172a" }}>{item.testName}</td>
                  <td style={{ padding: "9px 14px", textAlign: "right" }}>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}
                      title="Remove test"
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Dual Note Textareas */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
        <div>
          <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
            Note to Lab / Patient
          </label>
          <textarea
            rows={4}
            value={noteLabPatient}
            onChange={(e) => setNoteLabPatient(e.target.value)}
            placeholder="e.g. 12-hour overnight fasting required; draw prior to morning dose..."
            style={{
              width: "100%",
              padding: "8px 10px",
              border: "1px solid #cbd5e1",
              borderRadius: "4px",
              fontSize: "0.85rem",
              fontFamily: "inherit",
              resize: "vertical",
            }}
          />
        </div>

        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "6px" }}>
            <label style={{ fontSize: "0.85rem", fontWeight: 600, color: "#334155" }}>
              Intra Office Notes
            </label>
            <span style={{ fontSize: "0.75rem", color: "#dc2626", fontStyle: "italic" }}>
              Notes not shared with patient.
            </span>
          </div>
          <textarea
            rows={4}
            value={notesIntraOffice}
            onChange={(e) => setNotesIntraOffice(e.target.value)}
            placeholder="Internal coordination notes (e.g. sample stored in rack B; alert Dr. on arrival)..."
            style={{
              width: "100%",
              padding: "8px 10px",
              border: "1px solid #cbd5e1",
              borderRadius: "4px",
              fontSize: "0.85rem",
              fontFamily: "inherit",
              resize: "vertical",
            }}
          />
        </div>
      </div>

      {/* Search & Add Modal */}
      {searchAddModalOpen && (
        <SearchAndAddTestsModal
          labCatalogs={labCatalogs}
          orderedItems={orderedItems}
          onClose={() => setSearchAddModalOpen(false)}
          onAdd={handleAddTests}
        />
      )}

      {/* Templates Modal */}
      {templateModalOpen && (
        <TemplatesModal
          labCatalogs={labCatalogs}
          labTemplates={labTemplates}
          onClose={() => setTemplateModalOpen(false)}
          onAdd={handleAddTests}
        />
      )}

      {/* Past Orders Modal */}
      {pastOrdersModalOpen && (
        <PastLabOrdersModal
          patientId={patientId || selectedPatientId}
          allOrders={allOrders}
          onClose={() => setPastOrdersModalOpen(false)}
          onReorder={handleAddTests}
        />
      )}

      {/* Specimen Details Modal */}
      {specimenModalOpen && (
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
          <div style={{ background: "#ffffff", borderRadius: "6px", width: "480px", padding: "20px", boxShadow: "0 10px 25px rgba(0,0,0,0.2)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h3 style={{ margin: 0, fontSize: "1.05rem", color: "#0f172a" }}>Specimen Details</h3>
              <button type="button" onClick={() => setSpecimenModalOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "0.85rem" }}>
              <div>
                <label style={{ color: "#475569", display: "block", marginBottom: "4px" }}>Specimen Type</label>
                <select defaultValue="Blood (Serum)" style={{ width: "100%", padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: "4px" }}>
                  <option value="Blood (Serum)">Blood (Serum)</option>
                  <option value="Blood (Whole EDTA)">Blood (Whole EDTA)</option>
                  <option value="Blood (Plasma Citrate)">Blood (Plasma Citrate)</option>
                  <option value="Urine (Spot)">Urine (Spot)</option>
                  <option value="Urine (24-Hour)">Urine (24-Hour)</option>
                </select>
              </div>
              <div>
                <label style={{ color: "#475569", display: "block", marginBottom: "4px" }}>Tube Container</label>
                <input type="text" defaultValue="Gold top (SST gel separator)" style={{ width: "100%", padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: "4px" }} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
                <input type="checkbox" id="fasting-check" defaultChecked />
                <label htmlFor="fasting-check" style={{ color: "#334155" }}>12-hour Overnight Fasting Required</label>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "16px" }}>
              <button type="button" onClick={() => setSpecimenModalOpen(false)} style={{ padding: "6px 14px", borderRadius: "4px", border: "none", background: "#ea580c", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// PRINTABLE REQUISITION VIEW
// ==========================================
export function PrintRequisitionView({
  order,
  patientId,
  onClose,
}: {
  order: Row;
  patientId?: string;
  onClose: () => void;
}) {
  const { patients, staff } = useApp();
  const pid = patientId || order.patient_id;
  const patient = patients.find((p) => p.id === pid);

  const tests = useMemo(() => {
    if (order.order_metadata) {
      try {
        const m = JSON.parse(order.order_metadata);
        if (Array.isArray(m.tests)) return m.tests;
      } catch { }
    }
    return [order.name];
  }, [order]);

  return (
    <div style={{ maxWidth: "780px", margin: "0 auto", padding: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <button
          type="button"
          onClick={() => window.print()}
          style={{
            backgroundColor: "#0B6E75",
            color: "#fff",
            border: "none",
            borderRadius: "4px",
            height: "32px",
            padding: "0 16px",
            fontSize: "12px",
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <Printer size={14} /> Print requisition
        </button>
        <button
          type="button"
          onClick={onClose}
          style={{
            background: "#fff",
            border: "1px solid #cbd5e1",
            borderRadius: "4px",
            height: "32px",
            padding: "0 16px",
            fontSize: "12px",
            fontWeight: 500,
            color: "#334155",
            cursor: "pointer",
          }}
        >
          Back to orders
        </button>
      </div>

      <div
        id="requisition-printable"
        style={{
          border: "1px solid #000",
          padding: "30px",
          fontFamily: "Arial, sans-serif",
          background: "#fff",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "2px solid #000", paddingBottom: "14px", marginBottom: "20px" }}>
          <div>
            <h1 style={{ margin: 0, fontSize: "1.4rem", textTransform: "uppercase" }}>Heal Your Heart Clinic</h1>
            <div style={{ fontSize: "0.85rem", color: "#333" }}>Diagnostic & EECP Center · Tamil Nadu</div>
            <div style={{ fontSize: "0.85rem", color: "#333" }}>Phone: +91 44 2449 0000 · Reg: HYH-CL-TN01</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>LABORATORY REQUISITION</h2>
            <div style={{ fontSize: "1rem", fontWeight: 700, fontFamily: "monospace", marginTop: "4px" }}>
              REF: {order.lab_ref || `00020${order.id.slice(0, 3)}`}
            </div>
            <div style={{ fontSize: "0.85rem", marginTop: "4px" }}>Date: {order.ordered_date || "Nov 06, 2026"}</div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px", marginBottom: "20px", fontSize: "0.9rem" }}>
          <div>
            <div><strong>Patient Name:</strong> {patient?.name || `${patient?.first_name || ""} ${patient?.last_name || ""}`}</div>
            <div><strong>MRN:</strong> {patient?.mrn || "HYN-MR-000001"}</div>
            <div><strong>DOB / Age / Sex:</strong> {patient?.dob || "1968-01-12"} ({patient?.sex || "Male"})</div>
          </div>
          <div>
            <div><strong>Ordering Clinician:</strong> {staff.find((s) => s.id === order.author_id)?.name || "Dr. Ananya Demo"}</div>
            <div><strong>Clinical Priority:</strong> Routine</div>
            <div><strong>Status:</strong> {order.status}</div>
          </div>
        </div>

        <div style={{ marginBottom: "24px" }}>
          <h3 style={{ fontSize: "0.95rem", borderBottom: "1px solid #000", paddingBottom: "4px", marginBottom: "10px" }}>
            ORDERED LABORATORY PANELS ({tests.length})
          </h3>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #ccc", textAlign: "left" }}>
                <th style={{ padding: "6px" }}>#</th>
                <th style={{ padding: "6px" }}>Panel Name</th>
                <th style={{ padding: "6px" }}>Specimen Required</th>
              </tr>
            </thead>
            <tbody>
              {tests.map((tName: string, i: number) => (
                <tr key={i} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: "6px" }}>{i + 1}</td>
                  <td style={{ padding: "6px", fontWeight: 600 }}>{tName}</td>
                  <td style={{ padding: "6px" }}>Blood (Serum) / EDTA</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {order.notes_lab_patient && (
          <div style={{ marginBottom: "24px", fontSize: "0.85rem" }}>
            <strong>Special Instructions / Patient Preparation:</strong>
            <div style={{ border: "1px solid #ddd", padding: "8px", marginTop: "4px", borderRadius: "3px" }}>
              {order.notes_lab_patient}
            </div>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "50px", fontSize: "0.85rem" }}>
          <div>
            <div>Phlebotomist Signature: _________________________</div>
            <div style={{ marginTop: "4px" }}>Date & Time: ________________________________</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div>Clinician Signature: _________________________</div>
            <div style={{ marginTop: "4px" }}>Dr. Ananya Demo, M.D.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
