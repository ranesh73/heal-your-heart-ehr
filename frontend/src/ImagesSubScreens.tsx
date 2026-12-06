import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api, Row } from "./api";
import { useApp } from "./context";
import { CHARM_IMAGE_TYPES, DEFAULT_IMAGE_TESTS, SelectedImageTest } from "./charmImages";

export const NUMERIC_STYLE: React.CSSProperties = {
  fontVariantNumeric: "tabular-nums lining-nums",
  fontFeatureSettings: '"zero" 0',
};

export const MRN_STYLE: React.CSSProperties = {
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  fontVariantNumeric: "tabular-nums lining-nums",
  fontFeatureSettings: '"zero" 0',
};

export const IMAGE_COMPACT_SELECT_STYLE: React.CSSProperties = {
  height: 32,
  minHeight: 32,
  padding: "4px 10px",
  fontSize: 12.5,
  lineHeight: "1.3",
};

export function todayImageDate(): string {
  return new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatImageDate(raw?: string): string {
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

export function parseImageStudies(order: Row): SelectedImageTest[] {
  try {
    const meta = JSON.parse(order.order_metadata || "{}");
    if (Array.isArray(meta.tests) && meta.tests.length > 0) {
      return meta.tests.map((t: any, idx: number) => ({
        id: `study-${idx}`,
        image_type: t.image_type || "ECHO",
        test_name: t.test_name || order.name || "Imaging Study",
        mapped_dx: Array.isArray(t.mapped_dx) ? t.mapped_dx : [],
      }));
    }
  } catch {
    // Fallback below
  }
  const rawName = (order.name || "").trim();
  const sep = rawName.includes(" : ") ? " : " : rawName.includes(" · ") ? " · " : null;
  if (sep) {
    const parts = rawName.split(sep);
    return [
      {
        id: "study-0",
        image_type: parts[0].trim() || "ECHO",
        test_name: parts.slice(1).join(sep).trim() || rawName,
        mapped_dx: [],
      },
    ];
  }
  return [
    {
      id: "study-0",
      image_type: getImageModality(order),
      test_name: rawName || "Diagnostic Imaging Study",
      mapped_dx: [],
    },
  ];
}

export function getImageModality(order: Row): string {
  const studies = (() => {
    try {
      const meta = JSON.parse(order.order_metadata || "{}");
      if (Array.isArray(meta.tests) && meta.tests[0]?.image_type) {
        return String(meta.tests[0].image_type);
      }
    } catch {
      // ignore
    }
    return "";
  })();
  if (studies) return studies;

  const title = (order.name || "").toLowerCase();
  for (const mod of CHARM_IMAGE_TYPES) {
    if (title.startsWith(mod.toLowerCase()) || title.includes(mod.toLowerCase())) {
      return mod;
    }
  }
  if (title.includes("tmt") || title.includes("treadmill") || title.includes("stress")) return "TMT";
  return "Imaging";
}

export function isImageAbnormal(order: Row): boolean {
  try {
    const meta = JSON.parse(order.order_metadata || "{}");
    const interp = (meta.interpretation || "").toLowerCase();
    if (interp === "abnormal" || interp === "critical") return true;
    if (interp === "normal") return false;
  } catch {
    // ignore
  }
  const combined = `${order.result || ""} ${order.notes_intra_office || ""}`.toLowerCase();
  if (!combined.trim()) return false;
  if (
    combined.includes("normal sinus rhythm") ||
    combined.includes("no acute") ||
    combined.includes("no regional wall motion abnormality") ||
    combined.includes("no rwma")
  ) {
    return /\b(critical|severe|moderate|stenosis|ischemia|reduced ef|lvef <|< 45%|abnormal)\b/i.test(combined);
  }
  return /\b(abnormal|critical|positive for ischemia|reduced lvef|stenosis|effusion)\b/i.test(combined);
}

const BUILTIN_IMAGE_BUNDLES: Array<{
  id: string;
  name: string;
  description: string;
  tests: Array<{ image_type: string; test_name: string }>;
}> = [
  {
    id: "bundle-echo-ecg",
    name: "Routine Cardiology Baseline (ECHO + ECG)",
    description: "Resting 12-Lead ECG + 2D Echocardiography with Color Doppler",
    tests: [
      { image_type: "ECHO", test_name: "2D Echocardiography with Color Doppler [ 93306 ]" },
      { image_type: "ECG", test_name: "12-Lead Electrocardiogram with Interpretation [ 93000 ]" },
    ],
  },
  {
    id: "bundle-eecp-workup",
    name: "Pre-EECP Cardiac Evaluation",
    description: "EF / RWMA / PAH Echo + Resting ECG + TMT or Vascular Assessment",
    tests: [
      { image_type: "ECHO", test_name: "Ejection Fraction / RWMA / PAH [ 93306 ]" },
      { image_type: "ECG", test_name: "Resting [ 93000 ]" },
      { image_type: "Vascular Assessment & Heart Rate Variability", test_name: "EndoPAT Endothelial Function Assessment [ 93998 ]" },
    ],
  },
  {
    id: "bundle-cad-stress",
    name: "Ischemia / Stress Workup",
    description: "TMT Bruce Protocol + Stress Echo + Resting ECG",
    tests: [
      { image_type: "Tread Mill Stress Test", test_name: "TMT - Bruce Protocol [ 93015 ]" },
      { image_type: "ECHO", test_name: "Stress Echocardiography Complete [ 93351 ]" },
      { image_type: "ECG", test_name: "12-Lead Electrocardiogram with Interpretation [ 93000 ]" },
    ],
  },
  {
    id: "bundle-vascular",
    name: "Peripheral & Carotid Vascular Profile",
    description: "Carotid Doppler + Arterial Lower Extremity + ABI",
    tests: [
      { image_type: "Doppler scan", test_name: "Carotid Doppler Bilateral [ 93880 ]" },
      { image_type: "Doppler scan", test_name: "Arterial Doppler Lower Extremity [ 93925 ]" },
      { image_type: "Vascular Assessment & Heart Rate Variability", test_name: "Ankle-Brachial Index (ABI) Bilateral [ 93922 ]" },
    ],
  },
];

/* ============================================================================
   1. SIMPLE IMAGE ORDER BUILDER (Add / Edit Image Order)
   ============================================================================ */
export function SimpleImageOrderBuilder({
  patientId,
  encounterId,
  testCatalogs,
  templateCatalogs,
  allOrders = [],
  initialOrder = null,
  onCancel,
  onSaved,
}: {
  patientId?: string;
  encounterId?: string;
  testCatalogs: Row[];
  templateCatalogs: Row[];
  allOrders?: Row[];
  initialOrder?: Row | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { user, staff, patients, notify } = useApp();
  const isEdit = !!initialOrder;

  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialOrder?.patient_id || patientId || patients[0]?.id || ""
  );
  const [orderedDate, setOrderedDate] = useState<string>(
    initialOrder?.ordered_date ? formatImageDate(initialOrder.ordered_date) : todayImageDate()
  );
  const [orderedBy, setOrderedBy] = useState<string>(initialOrder?.author_id || user?.id || "");
  const [pickerTab, setPickerTab] = useState<"modality" | "templates" | "past">("modality");
  const [activeModality, setActiveModality] = useState<string>("ECHO");
  const [searchTerm, setSearchTerm] = useState<string>("");

  const [selectedTests, setSelectedTests] = useState<SelectedImageTest[]>(() =>
    initialOrder ? parseImageStudies(initialOrder) : []
  );
  const [noteToPatient, setNoteToPatient] = useState<string>(initialOrder?.notes_lab_patient || "");
  const [internalNotes, setInternalNotes] = useState<string>(initialOrder?.notes_intra_office || "");
  const [saving, setSaving] = useState<boolean>(false);

  const doctors = useMemo(() => (staff || []).filter((s) => s.role === "doctor"), [staff]);

  const { data: allDiagnoses = [] } = useQueryPlaceholderDiagnoses(selectedPatientId);

  const allStudyOptions = useMemo(() => {
    const items: Array<{ image_type: string; test_name: string }> = [];
    const seen = new Set<string>();

    (testCatalogs || []).forEach((c) => {
      let mod = "Imaging";
      try {
        const parsed = JSON.parse(c.content || "{}");
        if (parsed.image_type) mod = parsed.image_type;
      } catch {
        // ignore
      }
      const key = `${mod}::${c.name}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({ image_type: mod, test_name: c.name });
      }
    });

    Object.entries(DEFAULT_IMAGE_TESTS).forEach(([mod, tests]) => {
      tests.forEach((testName) => {
        const key = `${mod}::${testName}`;
        if (!seen.has(key)) {
          seen.add(key);
          items.push({ image_type: mod, test_name: testName });
        }
      });
    });

    return items;
  }, [testCatalogs]);

  const visibleStudies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allStudyOptions.filter((item) => {
      if (q) {
        return (
          item.test_name.toLowerCase().includes(q) ||
          item.image_type.toLowerCase().includes(q)
        );
      }
      if (activeModality === "All") return true;
      return item.image_type === activeModality;
    });
  }, [allStudyOptions, activeModality, searchTerm]);

  const pastPatientOrders = useMemo(() => {
    return (allOrders || [])
      .filter((o) => o.patient_id === selectedPatientId && o.id !== initialOrder?.id)
      .slice(0, 12);
  }, [allOrders, selectedPatientId, initialOrder?.id]);

  function addStudy(image_type: string, test_name: string) {
    if (selectedTests.some((t) => t.image_type === image_type && t.test_name === test_name)) {
      notify("Study is already in Selected Studies.");
      return;
    }
    setSelectedTests((prev) => [
      ...prev,
      {
        id: `study-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        image_type,
        test_name,
        mapped_dx: [],
      },
    ]);
  }

  function applyStudies(tests: Array<{ image_type: string; test_name: string }>, label: string) {
    const existingKeys = new Set(
      selectedTests.map((ex) => `${ex.image_type}::${ex.test_name}`)
    );
    const toAdd: SelectedImageTest[] = [];
    tests.forEach((t, idx) => {
      const key = `${t.image_type}::${t.test_name}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        toAdd.push({
          id: `tpl-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          image_type: t.image_type,
          test_name: t.test_name,
          mapped_dx: [],
        });
      }
    });
    if (toAdd.length > 0) {
      setSelectedTests((prev) => [...prev, ...toAdd]);
      notify(`Added ${toAdd.length} study(s) from "${label}".`);
    } else {
      notify("All studies from template already added.");
    }
  }

  function toggleDxForStudy(studyId: string, dxCode: string) {
    setSelectedTests((prev) =>
      prev.map((t) => {
        if (t.id !== studyId) return t;
        const current = t.mapped_dx || [];
        return {
          ...t,
          mapped_dx: current.includes(dxCode)
            ? current.filter((c) => c !== dxCode)
            : [...current, dxCode],
        };
      })
    );
  }

  async function handleSave() {
    if (!selectedPatientId) {
      notify("Select a patient first.");
      return;
    }
    if (selectedTests.length === 0) {
      notify("Add at least one imaging study to save the order.");
      return;
    }

    const primary = selectedTests[0];
    const cleanPrimary = primary.test_name.replace(/\[.*?\]/g, "").trim();
    const orderTitle =
      selectedTests.length === 1
        ? `${primary.image_type} : ${cleanPrimary}`
        : `${primary.image_type} : ${cleanPrimary} (+${selectedTests.length - 1} studies)`;

    const meta = {
      tests: selectedTests.map((t) => ({
        image_type: t.image_type,
        test_name: t.test_name,
        mapped_dx: t.mapped_dx || [],
      })),
    };

    setSaving(true);
    try {
      if (isEdit && initialOrder) {
        await api(`/records/orders/${initialOrder.id}`, "PUT", {
          version: initialOrder.version,
          name: orderTitle,
          ordered_date: orderedDate,
          notes_lab_patient: noteToPatient,
          notes_intra_office: internalNotes,
          order_metadata: JSON.stringify(meta),
        });
      } else {
        await api("/records/orders", "POST", {
          patient_id: selectedPatientId,
          encounter_id: encounterId || undefined,
          kind: "Image",
          name: orderTitle,
          ordered_date: orderedDate,
          status: "Pending",
          notes_lab_patient: noteToPatient,
          notes_intra_office: internalNotes,
          order_metadata: JSON.stringify(meta),
        });
      }
      onSaved();
    } catch (err: any) {
      notify(err?.message || "Failed to save image order.");
    } finally {
      setSaving(false);
    }
  }

  const quickModalities = [
    "All",
    "ECHO",
    "ECG",
    "Tread Mill Stress Test",
    "Angiogram",
    "Doppler scan",
    "CT Scan",
    "X-ray",
    "MRI",
    "PFT",
    "SPECT",
    "SphygmoCor",
    "ABP",
    "Ultrasound Scan",
    "Vascular Assessment & Heart Rate Variability",
  ];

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
            {isEdit ? "Edit Image Order" : "New Image Order"}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="h-8 px-4 rounded-[4px] bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? "Saving..." : isEdit ? "Update Order" : "Save Order"}
          </button>
        </div>
      </div>

      {/* Patient / Date / Ordering Clinician Row */}
      <div
        className={`grid gap-3 bg-slate-50/70 border border-slate-200 rounded-md p-3 ${
          !patientId && !isEdit ? "grid-cols-1 md:grid-cols-3" : "grid-cols-1 md:grid-cols-2"
        }`}
      >
        {!patientId && !isEdit && (
          <div>
            <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
              Patient <span className="text-rose-500">*</span>
            </label>
            <select
              style={IMAGE_COMPACT_SELECT_STYLE}
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
            >
              {(patients || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.first_name} {p.last_name} ({p.mrn})
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
            Ordered Date
          </label>
          <input
            type="text"
            value={orderedDate}
            onChange={(e) => setOrderedDate(e.target.value)}
            className="w-full h-8 px-2.5 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-800"
          />
        </div>
        <div>
          <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
            Ordering Clinician
          </label>
          <select
            style={IMAGE_COMPACT_SELECT_STYLE}
            value={orderedBy}
            onChange={(e) => setOrderedBy(e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
          >
            {doctors.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main 2-column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Studies Picker */}
        <div className="lg:col-span-6 border border-slate-200 rounded-md overflow-hidden bg-white">
          <div className="flex items-center border-b border-slate-200 bg-slate-50/70 px-3">
            {[
              { id: "modality", label: "Studies & Modalities" },
              { id: "templates", label: "Templates" },
              { id: "past", label: `Past Orders (${pastPatientOrders.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPickerTab(t.id as any)}
                className={`py-2 px-3 text-[12.5px] font-medium border-b-2 transition-colors cursor-pointer ${
                  pickerTab === t.id
                    ? "border-[#0B6E75] text-[#0B6E75] font-semibold"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {pickerTab === "modality" && (
            <div className="p-3 space-y-2.5">
              <div className="relative">
                <Search size={13.5} className="absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search imaging studies (Echo, ECG, TMT, Doppler, CPT...)"
                  className="w-full h-8 pl-8 pr-2.5 rounded-md border border-slate-200 text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
                />
              </div>

              {!searchTerm.trim() && (
                <div className="flex flex-wrap gap-1">
                  {quickModalities.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setActiveModality(m)}
                      className={`px-2 py-1 rounded text-[11.5px] font-medium cursor-pointer transition-colors ${
                        activeModality === m
                          ? "bg-[#0B6E75] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {m === "Tread Mill Stress Test"
                        ? "TMT"
                        : m === "Vascular Assessment & Heart Rate Variability"
                        ? "Vascular / HRV"
                        : m}
                    </button>
                  ))}
                </div>
              )}

              <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded">
                {visibleStudies.length === 0 ? (
                  <div className="py-8 text-center text-[12.5px] text-slate-400">
                    No matching imaging studies found.
                  </div>
                ) : (
                  visibleStudies.map((item, idx) => {
                    const alreadyAdded = selectedTests.some(
                      (t) => t.image_type === item.image_type && t.test_name === item.test_name
                    );
                    return (
                      <div
                        key={`${item.image_type}-${item.test_name}-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-slate-800 truncate">
                            {item.test_name}
                          </div>
                          <div className="text-[11px] text-slate-500">{item.image_type}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => addStudy(item.image_type, item.test_name)}
                          disabled={alreadyAdded}
                          className={`shrink-0 h-7 px-2.5 rounded text-[11.5px] font-semibold cursor-pointer ${
                            alreadyAdded
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default"
                              : "bg-[#0B6E75]/10 text-[#0B6E75] hover:bg-[#0B6E75] hover:text-white"
                          }`}
                        >
                          {alreadyAdded ? "Added" : "+ Add"}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {pickerTab === "templates" && (
            <div className="p-3 space-y-2 max-h-[380px] overflow-y-auto">
              {(templateCatalogs || []).map((tpl) => {
                let tplTests: Array<{ image_type: string; test_name: string }> = [];
                try {
                  const parsed = JSON.parse(tpl.content || "{}");
                  tplTests = (parsed.tests || []).map((t: any) => ({
                    image_type: t.image_type || "ECHO",
                    test_name: t.test_name || "",
                  }));
                } catch {
                  // ignore
                }
                return (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded border border-slate-200 hover:border-slate-300 bg-slate-50/40"
                  >
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-slate-900">{tpl.name}</div>
                      <div className="text-[11.5px] text-slate-500 truncate mt-0.5">
                        {tplTests.length} studies:{" "}
                        {tplTests.map((t) => `${t.image_type}`).join(", ") || "Custom protocol"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => applyStudies(tplTests, tpl.name)}
                      className="shrink-0 h-7 px-2.5 rounded bg-[#0B6E75] text-white text-[11.5px] font-semibold cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                );
              })}

              {BUILTIN_IMAGE_BUNDLES.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded border border-slate-200 hover:border-slate-300 bg-white"
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-slate-900">{b.name}</div>
                    <div className="text-[11.5px] text-slate-500 truncate mt-0.5">
                      {b.description}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyStudies(b.tests, b.name)}
                    className="shrink-0 h-7 px-2.5 rounded bg-[#0B6E75]/10 text-[#0B6E75] hover:bg-[#0B6E75] hover:text-white text-[11.5px] font-semibold cursor-pointer"
                  >
                    + Apply
                  </button>
                </div>
              ))}
            </div>
          )}

          {pickerTab === "past" && (
            <div className="p-3 space-y-2 max-h-[380px] overflow-y-auto">
              {pastPatientOrders.length === 0 ? (
                <div className="py-10 text-center text-[12.5px] text-slate-400">
                  No past imaging orders found for this patient.
                </div>
              ) : (
                pastPatientOrders.map((ord) => {
                  const studies = parseImageStudies(ord);
                  return (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded border border-slate-200 bg-slate-50/40"
                    >
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-medium text-slate-900 truncate">
                          {ord.name}
                        </div>
                        <div className="text-[11.5px] text-slate-500 tabular-nums mt-0.5">
                          {formatImageDate(ord.ordered_date || ord.created_at)} · {ord.status || "Pending"}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          applyStudies(
                            studies.map((s) => ({
                              image_type: s.image_type,
                              test_name: s.test_name,
                            })),
                            ord.name || "Past Order"
                          )
                        }
                        className="shrink-0 h-7 px-2.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[#0B6E75] text-[11.5px] font-semibold cursor-pointer"
                      >
                        Re-order
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right: Selected Studies + Inline Dx + Notes */}
        <div className="lg:col-span-6 space-y-3">
          <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
            <div className="px-3 py-2 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-slate-800">
                Selected Studies ({selectedTests.length})
              </span>
              {selectedTests.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedTests([])}
                  className="text-[11.5px] text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>

            {selectedTests.length === 0 ? (
              <div className="py-10 px-4 text-center text-[12.5px] text-slate-400">
                Select studies, templates, or past orders on the left to build this imaging requisition.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[260px] overflow-y-auto">
                {selectedTests.map((t) => (
                  <div key={t.id} className="p-2.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10.5px] font-semibold mr-1.5">
                          {t.image_type}
                        </span>
                        <span className="text-[12.5px] font-medium text-slate-900">
                          {t.test_name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedTests((prev) => prev.filter((item) => item.id !== t.id))
                        }
                        aria-label="Remove study"
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <Trash2 size={13.5} />
                      </button>
                    </div>

                    {allDiagnoses.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <span className="text-[11px] text-slate-400 mr-1">Dx:</span>
                        {allDiagnoses.slice(0, 5).map((dx) => {
                          const code = dx.code || dx.description;
                          const active = (t.mapped_dx || []).includes(code);
                          return (
                            <button
                              key={dx.id}
                              type="button"
                              onClick={() => toggleDxForStudy(t.id, code)}
                              title={dx.description}
                              className={`px-1.5 py-0.5 rounded text-[11px] border cursor-pointer transition-colors ${
                                active
                                  ? "bg-[#0B6E75]/10 border-[#0B6E75] text-[#0B6E75] font-medium"
                                  : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"
                              }`}
                            >
                              {code}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
                Patient Instructions
              </label>
              <textarea
                rows={3}
                value={noteToPatient}
                onChange={(e) => setNoteToPatient(e.target.value)}
                placeholder="e.g. Wear comfortable footwear for TMT, avoid caffeine 4h prior..."
                className="w-full p-2 rounded-md border border-slate-200 text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
              />
            </div>
            <div>
              <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
                Internal / Technician Notes
              </label>
              <textarea
                rows={3}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Clinical indication, contrast precautions..."
                className="w-full p-2 rounded-md border border-slate-200 text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function useQueryPlaceholderDiagnoses(patientId?: string) {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    let active = true;
    if (!patientId) {
      setRows([]);
      return;
    }
    api<Row[]>("/records/diagnoses")
      .then((all) => {
        if (!active) return;
        setRows(
          (all || []).filter(
            (d) => d.patient_id === patientId && (d.status || "active") === "active"
          )
        );
      })
      .catch(() => {
        if (active) setRows([]);
      });
    return () => {
      active = false;
    };
  }, [patientId]);
  return { data: rows };
}

/* ============================================================================
   2. SIMPLE IMAGE RESULT ENTRY (Standalone + Order Import + Edit Result)
   ============================================================================ */
export function SimpleImageResultEntry({
  order = null,
  patientId,
  encounterId,
  pendingOrders = [],
  onCancel,
  onSaved,
}: {
  order?: Row | null;
  patientId?: string;
  encounterId?: string;
  pendingOrders?: Row[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { user, staff, patients, notify } = useApp();

  const [linkedOrderId, setLinkedOrderId] = useState<string>(order?.id || "");
  const effectiveOrder = useMemo(
    () => order || pendingOrders.find((o) => o.id === linkedOrderId) || null,
    [order, pendingOrders, linkedOrderId]
  );

  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    effectiveOrder?.patient_id || patientId || patients[0]?.id || ""
  );
  const [studyDate, setStudyDate] = useState<string>(
    effectiveOrder?.ordered_date ? formatImageDate(effectiveOrder.ordered_date) : todayImageDate()
  );
  const [reviewerId, setReviewerId] = useState<string>(
    effectiveOrder?.reviewed_by || effectiveOrder?.author_id || user?.id || ""
  );
  const [modality, setModality] = useState<string>(
    effectiveOrder ? getImageModality(effectiveOrder) : "ECHO"
  );
  const [studyName, setStudyName] = useState<string>(
    effectiveOrder?.name || "2D Echocardiography with Color Doppler [ 93306 ]"
  );
  const [interpretationFlag, setInterpretationFlag] = useState<"Normal" | "Abnormal" | "Critical">(
    effectiveOrder && isImageAbnormal(effectiveOrder) ? "Abnormal" : "Normal"
  );
  const [observations, setObservations] = useState<string>(effectiveOrder?.notes_intra_office || "");
  const [impression, setImpression] = useState<string>(effectiveOrder?.result || "");
  const [noteToPatient, setNoteToPatient] = useState<string>(effectiveOrder?.notes_lab_patient || "");
  const [uploadedDocs, setUploadedDocs] = useState<Row[]>(effectiveOrder?.documents || []);
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const doctors = useMemo(() => (staff || []).filter((s) => s.role === "doctor"), [staff]);

  const patientPendingOrders = useMemo(() => {
    if (order) return [];
    return pendingOrders.filter((o) => !selectedPatientId || o.patient_id === selectedPatientId);
  }, [order, pendingOrders, selectedPatientId]);

  useEffect(() => {
    if (effectiveOrder) {
      setSelectedPatientId(effectiveOrder.patient_id);
      setStudyDate(
        effectiveOrder.ordered_date ? formatImageDate(effectiveOrder.ordered_date) : todayImageDate()
      );
      setStudyName(effectiveOrder.name || "");
      setModality(getImageModality(effectiveOrder));
      setObservations(effectiveOrder.notes_intra_office || "");
      setImpression(effectiveOrder.result || "");
      setNoteToPatient(effectiveOrder.notes_lab_patient || "");
      setUploadedDocs(effectiveOrder.documents || []);
      setInterpretationFlag(isImageAbnormal(effectiveOrder) ? "Abnormal" : "Normal");
    }
  }, [effectiveOrder?.id]);

  const isAlreadyReviewed = ["reviewed", "signed"].includes((effectiveOrder?.status || "").toLowerCase());
  const isCompletedUnsigned = ["completed", "resulted"].includes((effectiveOrder?.status || "").toLowerCase());

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!effectiveOrder) {
      setQueuedFiles((prev) => [...prev, file]);
      e.target.value = "";
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("patient_id", effectiveOrder.patient_id || selectedPatientId);
      fd.append("order_id", effectiveOrder.id);
      fd.append("title", file.name);
      fd.append("file", file);
      const doc = await api<Row>("/documents", "POST", fd);
      setUploadedDocs((prev) => [...prev, doc]);
      notify(`Uploaded "${file.name}".`);
    } catch (err: any) {
      notify(err?.message || "Document upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleRemoveDoc(docId: string) {
    try {
      await api(`/documents/${docId}`, "DELETE");
      setUploadedDocs((prev) => prev.filter((d) => d.id !== docId));
      notify("Attachment removed.");
    } catch (err: any) {
      notify(err?.message || "Failed to remove attachment.");
    }
  }

  async function handleSave(markComplete: boolean) {
    if (!selectedPatientId) {
      notify("Please select a patient.");
      return;
    }
    if (!effectiveOrder && !studyName.trim()) {
      notify("Please enter or choose the imaging study name.");
      return;
    }

    const finalImpression =
      impression.trim() || "Imaging examination completed. Findings documented.";

    setSaving(true);
    try {
      let targetOrder = effectiveOrder;
      let existingMeta: Record<string, any> = {};
      if (targetOrder?.order_metadata) {
        try {
          existingMeta = JSON.parse(targetOrder.order_metadata || "{}");
        } catch {
          existingMeta = {};
        }
      }
      const nextMeta = {
        ...existingMeta,
        interpretation: interpretationFlag,
        reviewer_id: reviewerId,
      };

      if (!targetOrder) {
        const formattedTitle = studyName.includes(":")
          ? studyName
          : `${modality} : ${studyName.trim()}`;
        const created = await api<Row>("/records/orders", "POST", {
          patient_id: selectedPatientId,
          encounter_id: encounterId || undefined,
          kind: "Image",
          name: formattedTitle,
          ordered_date: studyDate,
          status: markComplete ? "Completed" : "Partial",
          notes_lab_patient: noteToPatient,
          notes_intra_office: observations,
          order_metadata: JSON.stringify({
            ...nextMeta,
            tests: [{ image_type: modality, test_name: studyName.trim(), mapped_dx: [] }],
          }),
        });
        targetOrder = created;

        for (const f of queuedFiles) {
          const fd = new FormData();
          fd.append("patient_id", selectedPatientId);
          fd.append("order_id", created.id);
          fd.append("title", f.name);
          fd.append("file", f);
          await api("/documents", "POST", fd);
        }
      }

      if (isAlreadyReviewed) {
        await api(`/records/orders/${targetOrder.id}`, "PUT", {
          version: targetOrder.version,
          notes_lab_patient: noteToPatient,
          notes_intra_office: observations,
          order_metadata: JSON.stringify(nextMeta),
        });
      } else {
        const updatedOrder = await api<Row>(`/orders/${targetOrder.id}/result`, "POST", {
          version: targetOrder.version || 1,
          result: finalImpression,
          status: markComplete ? "Completed" : "Partial",
          values: [],
        });
        await api(`/records/orders/${targetOrder.id}`, "PUT", {
          version: updatedOrder.version,
          notes_lab_patient: noteToPatient,
          notes_intra_office: observations,
          order_metadata: JSON.stringify(nextMeta),
        });
      }

      onSaved();
    } catch (err: any) {
      notify(err?.message || "Failed to save image result.");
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
            {isAlreadyReviewed
              ? "Signed Image Report — Addendum / Amendment"
              : isCompletedUnsigned
              ? "Edit Completed Image Result"
              : order
              ? "Enter / Edit Image Result"
              : "Log Image Result"}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
          >
            Cancel
          </button>
          {!isAlreadyReviewed && !isCompletedUnsigned && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="h-8 px-3 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer disabled:opacity-50"
            >
              Save partial
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(true)}
            className="h-8 px-4 rounded-[4px] bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : isAlreadyReviewed
              ? "Save Addendum"
              : isCompletedUnsigned
              ? "Save Changes"
              : "Save & Complete"}
          </button>
        </div>
      </div>

      {isAlreadyReviewed && (
        <div className="px-3.5 py-2.5 rounded-[4px] border border-amber-200 bg-amber-50/70 text-[12px] text-amber-900">
          This imaging report has been signed. The primary Diagnostic Impression is locked to preserve clinical audit integrity — you may append an official Addendum or update patient instructions below.
        </div>
      )}

      {/* Context Header Box */}
      <div className="bg-slate-50/70 border border-slate-200 rounded-[6px] p-3.5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-[11.5px] font-medium text-slate-600 block mb-1">Patient</label>
            {order || patientId ? (
              <div className="h-8 flex items-center text-[13px] font-semibold text-slate-900">
                {effectiveOrder?.patient_name ||
                  (() => {
                    const p = (patients || []).find((x) => x.id === selectedPatientId);
                    return p ? `${p.first_name} ${p.last_name} (${p.mrn})` : "Selected Patient";
                  })()}
              </div>
            ) : (
              <select
                style={IMAGE_COMPACT_SELECT_STYLE}
                value={selectedPatientId}
                onChange={(e) => {
                  setSelectedPatientId(e.target.value);
                  setLinkedOrderId("");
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
            <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
              Interpreting Clinician
            </label>
            <select
              style={IMAGE_COMPACT_SELECT_STYLE}
              value={reviewerId}
              onChange={(e) => setReviewerId(e.target.value)}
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
            <label className="text-[11.5px] font-medium text-slate-600 block mb-1">Study Date</label>
            <input
              type="text"
              value={studyDate}
              onChange={(e) => setStudyDate(e.target.value)}
              className="w-full h-8 px-2.5 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-800"
            />
          </div>
        </div>

        {/* Link existing pending order OR define walk-in/external study */}
        {!order && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80">
            {patientPendingOrders.length > 0 && (
              <div>
                <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
                  Link Pending Order (Optional)
                </label>
                <select
                  style={IMAGE_COMPACT_SELECT_STYLE}
                  value={linkedOrderId}
                  onChange={(e) => setLinkedOrderId(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
                >
                  <option value="">New standalone / external scan</option>
                  {patientPendingOrders.map((po) => (
                    <option key={po.id} value={po.id}>
                      {po.name} ({formatImageDate(po.ordered_date || po.created_at)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!effectiveOrder && (
              <>
                <div>
                  <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
                    Modality
                  </label>
                  <select
                    style={IMAGE_COMPACT_SELECT_STYLE}
                    value={modality}
                    onChange={(e) => {
                      const m = e.target.value;
                      setModality(m);
                      const defaults = DEFAULT_IMAGE_TESTS[m];
                      if (defaults && defaults[0]) setStudyName(defaults[0]);
                    }}
                    className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
                  >
                    {CHARM_IMAGE_TYPES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
                    Study Name
                  </label>
                  <input
                    type="text"
                    value={studyName}
                    onChange={(e) => setStudyName(e.target.value)}
                    placeholder="e.g. 2D Echocardiography"
                    className="w-full h-8 px-2.5 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-800"
                  />
                </div>
              </>
            )}
          </div>
        )}

        {effectiveOrder && (
          <div className="pt-1 flex flex-wrap items-center gap-2 text-[12.5px]">
            <span className="px-2 py-0.5 rounded bg-[#0B6E75]/10 text-[#0B6E75] font-semibold">
              {getImageModality(effectiveOrder)}
            </span>
            <span className="font-medium text-slate-800">{effectiveOrder.name}</span>
            {effectiveOrder.lab_ref && (
              <span className="font-mono text-[11.5px] text-slate-500">
                Ref #{effectiveOrder.lab_ref}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Interpretation Flag & Attachment Upload */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[12px] font-semibold text-slate-700">
                Diagnostic Impression / Conclusion
              </label>
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11.5px]">
                {(["Normal", "Abnormal", "Critical"] as const).map((flag) => (
                  <button
                    key={flag}
                    type="button"
                    disabled={isAlreadyReviewed}
                    onClick={() => setInterpretationFlag(flag)}
                    className={`px-2.5 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                      interpretationFlag === flag
                        ? flag === "Normal"
                          ? "bg-emerald-600 text-white"
                          : flag === "Critical"
                          ? "bg-rose-700 text-white"
                          : "bg-amber-600 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {flag}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={3}
              readOnly={isAlreadyReviewed}
              value={impression}
              onChange={(e) => setImpression(e.target.value)}
              placeholder="Diagnostic impression, LVEF %, wall motion, rhythm conclusion..."
              className="w-full p-2.5 rounded-md border border-slate-200 text-[13px] text-slate-800 focus:outline-none focus:border-[#0B6E75] read-only:bg-slate-50"
            />
          </div>

          <div>
            <label className="text-[12px] font-semibold text-slate-700 block mb-1">
              Parameter Findings / Technician Observations
            </label>
            <textarea
              rows={4}
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              placeholder="Measurements, scan quality, aortic/mitral valve details, intervals..."
              className="w-full p-2.5 rounded-md border border-slate-200 text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
            />
          </div>

          <div>
            <label className="text-[12px] font-semibold text-slate-700 block mb-1">
              Note to Patient
            </label>
            <textarea
              rows={2}
              value={noteToPatient}
              onChange={(e) => setNoteToPatient(e.target.value)}
              placeholder="Plain-language summary visible to patient..."
              className="w-full p-2.5 rounded-md border border-slate-200 text-[12.5px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
            />
          </div>
        </div>

        {/* Attachments Box */}
        <div className="lg:col-span-5 border border-slate-200 rounded-md p-3.5 bg-white space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-slate-800">
              Scan Files &amp; PDF Reports
            </span>
            <label className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer">
              <Upload size={13} />
              <span>{uploading ? "Uploading..." : "Upload File"}</span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileSelect}
                disabled={uploading}
                className="hidden"
              />
            </label>
          </div>

          {uploadedDocs.length === 0 && queuedFiles.length === 0 ? (
            <div className="py-10 px-4 text-center rounded border border-dashed border-slate-300 bg-slate-50/50 text-[12px] text-slate-500">
              No scan report uploaded yet. Attach a PDF, PNG, or JPG scan report.
            </div>
          ) : (
            <div className="space-y-2">
              {uploadedDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-slate-200 bg-slate-50/60"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText size={15} className="text-[#0B6E75] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-slate-800 truncate">
                        {doc.title || doc.filename}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {doc.size ? `${Math.max(1, Math.round(doc.size / 1024))} KB` : "Metadata only"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`/api/documents/${doc.id}/download`}
                      download={doc.filename || "report.pdf"}
                      className="text-slate-500 hover:text-[#0B6E75]"
                      title="Download"
                    >
                      <Download size={14} />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleRemoveDoc(doc.id)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Remove"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}

              {queuedFiles.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-[#0B6E75]/30 bg-[#0B6E75]/5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <ImageIcon size={15} className="text-[#0B6E75] shrink-0" />
                    <span className="text-[12.5px] font-medium text-slate-800 truncate">
                      {f.name} (queued)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQueuedFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   3. CLEAN 70/30 REPORT & SCAN VIEWER (No Blank PDF Iframe)
   ============================================================================ */
export function SimpleImageViewer({
  record,
  onClose,
  onReviewed,
  onEditResult,
}: {
  record: Row;
  onClose: () => void;
  onReviewed: () => void;
  onEditResult: () => void;
}) {
  const { user, staff, notify } = useApp();
  const doctors = useMemo(() => (staff || []).filter((s) => s.role === "doctor"), [staff]);

  const docs: Row[] = record.documents || [];
  const [docIndex, setDocIndex] = useState<number>(0);
  const [tab, setTab] = useState<"file" | "summary">("summary");
  const [fileStatus, setFileStatus] = useState<"none" | "checking" | "ready" | "missing">("none");

  const [reviewerId, setReviewerId] = useState<string>(
    record.reviewed_by || record.author_id || user?.id || ""
  );
  const [noteToPatient, setNoteToPatient] = useState<string>(record.notes_lab_patient || "");
  const [internalNotes, setInternalNotes] = useState<string>(record.notes_intra_office || "");
  const [statusLabel, setStatusLabel] = useState<string>(
    (record.status || "").toLowerCase() === "reviewed" ? "Reviewed" : "Unsigned draft"
  );
  const [busy, setBusy] = useState<boolean>(false);

  const activeDoc = docs[docIndex] || docs[0] || null;

  const { previewUrl, downloadUrl, docTitle, docFilename, isImageFile } = useMemo(() => {
    const extractDriveId = (str?: string): string | null => {
      if (!str) return null;
      const m = str.match(/(?:drive\.google\.com\/(?:file\/d\/|open\?id=)|id=)([a-zA-Z0-9_-]{20,})/);
      return m ? m[1] : null;
    };

    let pUrl: string | null = null;
    let dUrl: string | null = null;
    const title = activeDoc?.title || `${record.name || "Imaging"} Report`;
    const fname = activeDoc?.filename || "report.pdf";
    const mime = (activeDoc?.mime || "").toLowerCase();

    if (activeDoc?.id) {
      pUrl = `/api/documents/${activeDoc.id}/download?inline=true`;
      dUrl = `/api/documents/${activeDoc.id}/download`;
    } else if (activeDoc?.url) {
      const driveId = extractDriveId(activeDoc.url);
      if (driveId) {
        pUrl = `/api/device-imports/drive-stream/${driveId}`;
        dUrl = pUrl;
      } else {
        pUrl = activeDoc.url.includes("?") ? `${activeDoc.url}&inline=true` : `${activeDoc.url}?inline=true`;
        dUrl = activeDoc.url;
      }
    } else {
      const recAny = record as any;
      const fnMatch =
        (record.result || "").match(/([0-9]{8}[-_][0-9]{6}[-_][0-9]{6}\.pdf)/i) ||
        (record.notes_intra_office || "").match(/([0-9]{8}[-_][0-9]{6}[-_][0-9]{6}\.pdf)/i);
      const driveId =
        recAny.google_file_id ||
        recAny.drive_file_id ||
        extractDriveId(record.result) ||
        extractDriveId(record.notes_intra_office) ||
        (fnMatch ? fnMatch[1] : null);
      if (driveId) {
        pUrl = `/api/device-imports/drive-stream/${driveId}`;
        dUrl = pUrl;
      }
    }

    const isImg =
      mime.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(fname || title);

    return {
      previewUrl: pUrl,
      downloadUrl: dUrl,
      docTitle: title,
      docFilename: fname,
      isImageFile: isImg,
    };
  }, [activeDoc, record]);

  useEffect(() => {
    let active = true;
    if (!previewUrl || (activeDoc && activeDoc.size === 0)) {
      setFileStatus(previewUrl ? "missing" : "none");
      setTab("summary");
      return;
    }

    setFileStatus("checking");
    fetch(previewUrl, { method: "HEAD", credentials: "same-origin" })
      .then((res) => {
        if (!active) return;
        if (res.ok) {
          setFileStatus("ready");
          setTab("file");
        } else {
          setFileStatus("missing");
          setTab("summary");
        }
      })
      .catch(() => {
        if (!active) return;
        setFileStatus("missing");
        setTab("summary");
      });
    return () => {
      active = false;
    };
  }, [previewUrl, activeDoc?.size]);

  async function handleSign() {
    setBusy(true);
    try {
      await api(`/orders/${record.id}/review`, "POST", {
        version: record.version,
        notes_lab_patient: noteToPatient,
        notes_intra_office: internalNotes,
      });
      setStatusLabel("Reviewed");
      notify("Diagnostic imaging report reviewed and signed.");
      onReviewed();
    } catch (err: any) {
      notify(err?.message || "Failed to review report.");
    } finally {
      setBusy(false);
    }
  }

  const abnormal = isImageAbnormal(record);
  const modality = getImageModality(record);

  // Extract cardiac measurements from report text
  const textBody = `${record.result || ""} ${record.notes_intra_office || ""}`;
  const efMatch = textBody.match(/\b(?:LVEF|EF)[\s:=]*([0-9]{2}(?:-[0-9]{2})?)\s*%/i);
  const hrMatch = textBody.match(/\b(?:HR|Heart rate)[\s:=]*([0-9]{2,3})\s*(?:bpm)?/i);
  const prMatch = textBody.match(/\bPR[\s:=]*([0-9]{2,3})\s*ms/i);
  const qrsMatch = textBody.match(/\bQRS[\s:=]*([0-9]{2,3})\s*ms/i);
  const qtcMatch = textBody.match(/\bQTc[\s:=]*([0-9]{2,3})\s*ms/i);
  const metsMatch = textBody.match(/\b([0-9]+(?:\.[0-9]+)?)\s*METs/i);
  const stenMatch = textBody.match(/\b(>[0-9]{2}%|[0-9]{2}%|[0-9]{2}-[0-9]{2}%)\s*(?:ICA\s*)?stenosis/i);

  const isECG = modality.toUpperCase().includes("ECG") || modality.toUpperCase() === "EKG";
  const isEcho = modality.toUpperCase().includes("ECHO");
  const isDoppler = modality.toUpperCase().includes("DOPPLER");
  const isTMT = modality.toUpperCase().includes("TMT") || modality.toUpperCase().includes("TREADMILL");

  return (
    <div className="space-y-3">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-slate-600 hover:text-[#0B6E75] cursor-pointer shrink-0"
          >
            <ArrowLeft size={14} />
            <span>Back to imaging</span>
          </button>
          <span className="text-slate-300">|</span>
          <span className="text-[13.5px] font-semibold text-slate-900 truncate">
            {record.patient_name}{" "}
            <span style={MRN_STYLE} className="font-normal text-slate-500">
              ({record.patient_mrn})
            </span>{" "}
            — {record.name}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {docs.length > 1 &&
            docs.map((d, idx) => (
              <button
                key={d.id || idx}
                type="button"
                onClick={() => setDocIndex(idx)}
                className={`h-7 px-2.5 rounded-[4px] text-[11.5px] font-semibold border cursor-pointer ${
                  docIndex === idx
                    ? "bg-[#0B6E75] text-white border-[#0B6E75]"
                    : "bg-white text-slate-700 border-slate-200"
                }`}
              >
                Scan {idx + 1}
              </button>
            ))}

          <button
            type="button"
            onClick={onEditResult}
            className="h-8 px-3 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
          >
            Edit result
          </button>

          {fileStatus === "ready" && downloadUrl && (
            <a
              href={downloadUrl}
              download={docFilename}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium"
            >
              <Download size={13.5} />
              <span>Download</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
          >
            <Printer size={13.5} />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* 70 / 30 Reading Room Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-[580px]">
        {/* Left 70%: PACS Reading Room Viewport */}
        <div className="lg:col-span-8 border border-slate-200 rounded-[6px] overflow-hidden flex flex-col bg-white">
          <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-slate-100">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-slate-200">
              <Activity size={15} className="text-cyan-400" />
              <span>Cardiology PACS Console · {docTitle}</span>
              {fileStatus === "missing" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-slate-800 text-slate-300 text-[11px] font-medium">
                  Attachment offline — displaying telemetry report
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {fileStatus === "ready" && previewUrl && (
                <div className="inline-flex bg-slate-800 p-0.5 rounded-[4px] text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => setTab("file")}
                    className={`px-2.5 py-0.5 rounded-[3px] font-semibold cursor-pointer ${
                      tab === "file" ? "bg-[#0B6E75] text-white" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Scan / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("summary")}
                    className={`px-2.5 py-0.5 rounded-[3px] font-semibold cursor-pointer ${
                      tab === "summary" ? "bg-[#0B6E75] text-white" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Telemetry report
                  </button>
                </div>
              )}

              {fileStatus === "ready" && previewUrl && (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11.5px] text-cyan-400 hover:underline"
                >
                  <ExternalLink size={12} />
                  <span>Popout</span>
                </a>
              )}
            </div>
          </div>

          <div className="flex-1 bg-slate-950 overflow-auto">
            {tab === "file" && fileStatus === "ready" && previewUrl ? (
              isImageFile ? (
                <div className="p-6 flex items-center justify-center min-h-[520px] bg-slate-950">
                  <img
                    src={previewUrl}
                    alt={docTitle}
                    className="max-w-full max-h-[640px] rounded-[4px] border border-slate-800 shadow-md object-contain bg-black"
                  />
                </div>
              ) : (
                <iframe
                  src={previewUrl}
                  title={docTitle}
                  className="w-full h-full min-h-[540px] border-0 bg-slate-950"
                />
              )
            ) : (
              /* Telemetry Review Reading Room */
              <div className="p-6 bg-[#0B1120] min-h-full space-y-4 text-slate-100">
                {/* Header Strip */}
                <div className="pb-3 border-b border-slate-800 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      Heal Your Heart · Cardiovascular Diagnostics &amp; Imaging
                    </div>
                    <h3 className="text-[17px] font-semibold text-white mt-0.5">
                      {record.name}
                    </h3>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-[4px] text-[11px] font-semibold border ${
                      statusLabel === "Reviewed"
                        ? "bg-emerald-950/80 text-emerald-300 border-emerald-700"
                        : "bg-amber-950/80 text-amber-300 border-amber-700"
                    }`}
                  >
                    {statusLabel}
                  </span>
                </div>

                {/* Patient Context Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-[4px] bg-slate-900/90 border border-slate-800 text-[12px]">
                  <div>
                    <span className="text-slate-400 text-[11px] block">Patient</span>
                    <span className="font-semibold text-white">{record.patient_name}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">MRN</span>
                    <span style={MRN_STYLE} className="text-slate-300 font-medium">
                      {record.patient_mrn}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">Study date</span>
                    <span style={NUMERIC_STYLE} className="text-slate-200">
                      {formatImageDate(record.ordered_date || record.created_at)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">Accession #</span>
                    <span style={MRN_STYLE} className="text-slate-300">
                      #{record.lab_ref || `00009${record.id.slice(0, 4)}`}
                    </span>
                  </div>
                </div>

                {/* High-Contrast Cardiac Telemetry Measurements Strip */}
                <div className="p-3.5 bg-slate-900 rounded-[6px] border border-slate-800 space-y-2">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                    <span>Diagnostic Telemetry &amp; Measurements</span>
                    <span
                      className={`px-2 py-0.2 rounded-[3px] text-[10px] font-semibold ${
                        abnormal ? "text-rose-400 bg-rose-950/80 border border-rose-800" : "text-emerald-400 bg-emerald-950/80 border border-emerald-800"
                      }`}
                    >
                      {abnormal ? "Abnormal telemetry findings" : "Normal telemetry profile"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {efMatch && (
                      <div className="p-2.5 rounded-[4px] bg-slate-950 border border-slate-800">
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">LVEF (Biplane)</div>
                        <div style={NUMERIC_STYLE} className={`text-[17px] font-bold mt-0.5 ${parseInt(efMatch[1]) < 50 ? "text-rose-400" : "text-cyan-300"}`}>
                          {efMatch[1]}%
                        </div>
                      </div>
                    )}
                    {hrMatch && (
                      <div className="p-2.5 rounded-[4px] bg-slate-950 border border-slate-800">
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">Heart rate</div>
                        <div style={NUMERIC_STYLE} className="text-[17px] font-bold text-white mt-0.5">
                          {hrMatch[1]} <span className="text-[11px] font-normal text-slate-400">bpm</span>
                        </div>
                      </div>
                    )}
                    {prMatch && (
                      <div className="p-2.5 rounded-[4px] bg-slate-950 border border-slate-800">
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">PR interval</div>
                        <div style={NUMERIC_STYLE} className="text-[17px] font-bold text-white mt-0.5">
                          {prMatch[1]} <span className="text-[11px] font-normal text-slate-400">ms</span>
                        </div>
                      </div>
                    )}
                    {qtcMatch && (
                      <div className="p-2.5 rounded-[4px] bg-slate-950 border border-slate-800">
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">QTc interval</div>
                        <div style={NUMERIC_STYLE} className={`text-[17px] font-bold mt-0.5 ${parseInt(qtcMatch[1]) > 450 ? "text-rose-400" : "text-white"}`}>
                          {qtcMatch[1]} <span className="text-[11px] font-normal text-slate-400">ms</span>
                        </div>
                      </div>
                    )}
                    {metsMatch && (
                      <div className="p-2.5 rounded-[4px] bg-slate-950 border border-slate-800">
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">Peak workload</div>
                        <div style={NUMERIC_STYLE} className="text-[17px] font-bold text-amber-300 mt-0.5">
                          {metsMatch[1]} <span className="text-[11px] font-normal text-slate-400">METs</span>
                        </div>
                      </div>
                    )}
                    {stenMatch && (
                      <div className="p-2.5 rounded-[4px] bg-rose-950/70 border border-rose-800">
                        <div className="text-[10px] text-rose-300 uppercase font-semibold">Carotid stenosis</div>
                        <div style={NUMERIC_STYLE} className="text-[17px] font-bold text-rose-200 mt-0.5">
                          {stenMatch[1]}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Modality Telemetry Waveform Strip Preview (Lead II for ECG, Doppler/Echo for others) */}
                {isECG && (
                  <div className="p-3 bg-slate-950 rounded-[4px] border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-semibold text-cyan-400">Lead II Rhythm Strip (Simulated Telemetry Trace)</span>
                      <span style={NUMERIC_STYLE} className="text-slate-500 font-mono text-[10px]">
                        25 mm/s · 10 mm/mV · Filter 0.05-150 Hz
                      </span>
                    </div>
                    {/* SVG Rhythm Waveform */}
                    <div className="h-16 w-full rounded bg-[#070b13] border border-slate-800/80 overflow-hidden relative flex items-center">
                      <svg viewBox="0 0 800 60" className="w-full h-full text-emerald-400" preserveAspectRatio="none">
                        <path
                          d="M0,30 L60,30 L65,28 L70,30 L75,30 L80,26 L83,48 L87,6 L91,34 L94,30 L100,30 L115,22 L130,30 L200,30 L260,30 L265,28 L270,30 L275,30 L280,26 L283,48 L287,6 L291,34 L294,30 L300,30 L315,22 L330,30 L400,30 L460,30 L465,28 L470,30 L475,30 L480,26 L483,48 L487,6 L491,34 L494,30 L500,30 L515,22 L530,30 L600,30 L660,30 L665,28 L670,30 L675,30 L680,26 L683,48 L687,6 L691,34 L694,30 L700,30 L715,22 L730,30 L800,30"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  </div>
                )}

                {/* Diagnostic Impression Panel */}
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center justify-between">
                    <span>Clinical Diagnostic Impression</span>
                    <span className={abnormal ? "text-rose-400" : "text-emerald-400"}>
                      {abnormal ? "Abnormal" : "Normal"}
                    </span>
                  </div>
                  <div
                    className={`p-3.5 rounded-[4px] border text-[12.5px] leading-relaxed font-medium ${
                      abnormal
                        ? "bg-rose-950/40 border-rose-800 text-rose-200"
                        : "bg-emerald-950/40 border-emerald-800 text-emerald-200"
                    }`}
                  >
                    {record.result || "No diagnostic impression recorded yet."}
                  </div>
                </div>

                {/* Technical Findings & Clinical Notes */}
                {record.notes_intra_office && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Technical Measurements &amp; Clinical Notes
                    </div>
                    <div className="p-3.5 rounded-[4px] border border-slate-800 bg-slate-900/80 text-slate-300 text-[12px] leading-relaxed whitespace-pre-wrap">
                      {record.notes_intra_office}
                    </div>
                  </div>
                )}

                {/* Patient Instructions */}
                {record.notes_lab_patient && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Patient Instructions &amp; Follow-Up Guidance
                    </div>
                    <div className="p-3 rounded-[4px] border border-slate-800 bg-slate-900 text-slate-300 text-[12px]">
                      {record.notes_lab_patient}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right 30%: Sign-off Sidebar */}
        <div className="lg:col-span-4 border border-slate-200 rounded-[6px] p-4 bg-white flex flex-col gap-3.5">
          <div className="pb-2 border-b border-slate-100 flex items-center justify-between">
            <span className="text-[13px] font-semibold text-slate-900">Report Sign-Off &amp; Audit</span>
            <span
              className={`px-2 py-0.5 rounded-[3px] text-[11px] font-semibold border ${
                abnormal
                  ? "bg-rose-50 text-rose-800 border-rose-200"
                  : "bg-slate-50 text-slate-700 border-slate-200"
              }`}
            >
              {abnormal ? "Abnormal" : "Normal"}
            </span>
          </div>

          <div className="space-y-1.5 text-[12px]">
            <div className="flex justify-between">
              <span className="text-slate-500">Study date:</span>
              <span style={NUMERIC_STYLE} className="font-medium text-slate-800">
                {formatImageDate(record.ordered_date || record.created_at)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Review status:</span>
              <span
                className={`font-semibold ${
                  statusLabel === "Reviewed" ? "text-emerald-700" : "text-amber-800"
                }`}
              >
                {statusLabel}
              </span>
            </div>
            {record.reviewed_at && (
              <div className="flex justify-between">
                <span className="text-slate-500">Signed at:</span>
                <span style={NUMERIC_STYLE} className="text-slate-600">
                  {formatImageDate(record.reviewed_at)}
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
              Interpreting Cardiologist
            </label>
            <select
              style={IMAGE_COMPACT_SELECT_STYLE}
              value={reviewerId}
              onChange={(e) => setReviewerId(e.target.value)}
              className="w-full rounded-[4px] border border-slate-200 bg-white text-slate-800 text-[12px]"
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
              Guidance to Patient
            </label>
            <textarea
              rows={3}
              value={noteToPatient}
              onChange={(e) => setNoteToPatient(e.target.value)}
              placeholder="Guidance shared with patient on portal / discharge..."
              className="w-full p-2 rounded-[4px] border border-slate-200 text-[12px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
            />
          </div>

          <div>
            <label className="text-[11.5px] font-medium text-slate-600 block mb-0.5">
              Technical Intra-Office Notes
            </label>
            <span className="block text-[10.5px] text-slate-400 mb-1">
              Internal clinical telemetry records only
            </span>
            <textarea
              rows={3}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Internal follow-up measurements..."
              className="w-full p-2 rounded-[4px] border border-slate-200 text-[12px] text-slate-800 focus:outline-none focus:border-[#0B6E75]"
            />
          </div>

          <div className="mt-auto pt-3 border-t border-slate-100 flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleSign}
              className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[4px] bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-50"
            >
              <Check size={14} />
              <span>
                {busy
                  ? "Signing..."
                  : statusLabel === "Reviewed"
                  ? "Update Sign-Off"
                  : "Approve & Sign"}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-[4px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   4. CLEAN PRINTABLE REQUISITION VIEW
   ============================================================================ */
export function SimpleImagePrintView({
  order,
  onClose,
}: {
  order: Row;
  onClose: () => void;
}) {
  const studies = parseImageStudies(order);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200 print:hidden">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-slate-600 hover:text-[#0B6E75] cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back to Images</span>
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md bg-[#0B6E75] text-white text-[12.5px] font-semibold cursor-pointer"
          >
            <Printer size={14} />
            <span>Print Requisition</span>
          </button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-md p-8 space-y-6 text-slate-800">
        <div className="pb-4 border-b-2 border-slate-900 flex items-start justify-between">
          <div>
            <h2 className="text-[18px] font-bold text-slate-900">
              HEAL YOUR HEART — IMAGING REQUISITION
            </h2>
            <p className="text-[12px] text-slate-500">
              Non-Invasive Cardiology &amp; Diagnostic Imaging Center
            </p>
          </div>
          <div className="text-right font-mono text-[12px] text-slate-600">
            Ref #{order.lab_ref || `IMG-${order.id.slice(0, 6)}`}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-[13px]">
          <div>
            <span className="text-slate-500">Patient: </span>
            <span className="font-semibold text-slate-900">{order.patient_name}</span>
          </div>
          <div>
            <span className="text-slate-500">MRN: </span>
            <span className="font-mono">{order.patient_mrn}</span>
          </div>
          <div>
            <span className="text-slate-500">Ordered Date: </span>
            <span>{formatImageDate(order.ordered_date || order.created_at)}</span>
          </div>
          <div>
            <span className="text-slate-500">Ordering Clinician: </span>
            <span>{order.ordered_by || "Attending Cardiologist"}</span>
          </div>
        </div>

        <table className="w-full text-left border-collapse text-[12.5px] border border-slate-200">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="py-2 px-3">Modality</th>
              <th className="py-2 px-3">Requested Study</th>
              <th className="py-2 px-3">Dx Codes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {studies.map((s) => (
              <tr key={s.id}>
                <td className="py-2 px-3 font-semibold text-slate-800">{s.image_type}</td>
                <td className="py-2 px-3 text-slate-700">{s.test_name}</td>
                <td className="py-2 px-3 text-slate-500">
                  {s.mapped_dx && s.mapped_dx.length > 0 ? s.mapped_dx.join(", ") : "--"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {order.notes_lab_patient && (
          <div className="text-[12.5px]">
            <div className="font-semibold text-slate-700 mb-1">Patient Preparation Instructions</div>
            <div className="p-3 rounded border border-slate-200 bg-slate-50/50">
              {order.notes_lab_patient}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
