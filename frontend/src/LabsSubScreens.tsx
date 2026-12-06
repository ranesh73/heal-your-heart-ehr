import React, { useEffect, useMemo, useState } from "react";
import { Check, Download, Paperclip, Plus, Search, Trash2, Upload } from "lucide-react";
import { api, Row } from "./api";
import { useApp } from "./context";
import {
  AnalyteItem,
  getOrderLabName,
  getOrderTests,
  getTestAnalytes,
  parseCsvResults,
  parseJsonResults,
} from "./charmLabOrders";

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

function todayFormatted(): string {
  return new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const TEMPLATE_PANEL_SETS: Record<string, { category: string; tests: string[] }> = {
  "HUH-Cardio Diabetic": {
    category: "HUH-Cardio Diabetic",
    tests: [
      "HUH-CD-Bone Marker",
      "HUH-CD-Cardiac Risk Marker",
      "HUH-CD-Complete Hemogram",
      "HUH-CD-Diabetes",
      "HUH-CD-Electrolytes",
      "HUH-CD-Free Thyroid",
      "HUH-CD-Gout Marker",
      "HUH-CD-Iron Deficiency Profile",
      "HUH-CD-Kidney Microvascular",
      "HUH-CD-Lipid Profile",
      "HUH-CD-Liver Function Test",
      "HUH-CD-Pancreas Profile",
      "HUH-CD-Renal Function Test",
      "HUH-CD-Trace Micronutrients",
      "HUH-CD-Urine Routine",
      "HUH-CD-Vitamins",
    ],
  },
  "HUH - EECP Routine": {
    category: "HUH - EECP Routine",
    tests: [
      "Complete Hemogram",
      "Renal Function Test",
      "Electrolytes",
      "Lipid Profile",
      "Fasting Blood Sugar",
      "HbA1c",
    ],
  },
  "Cardiac Biomarkers": {
    category: "Cardiac Risk Marker",
    tests: ["Cardiac Troponin I", "NT-proBNP", "hs-CRP", "Homocysteine", "Lipoprotein-A"],
  },
  "Lipid & Thyroid": {
    category: "Lipid & Thyroid",
    tests: ["Lipid Profile", "Thyroid Function (TSH, FT3, FT4)"],
  },
  "Iron & Anemia": {
    category: "Iron & Anemia",
    tests: ["Iron Profile", "Complete Hemogram"],
  },
};

export function SimpleLabOrderBuilder({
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
  const { user, staff, patients, notify } = useApp();
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialOrder?.patient_id || patientId || patients[0]?.id || ""
  );
  const [orderedDate, setOrderedDate] = useState<string>(
    initialOrder?.ordered_date || todayFormatted()
  );
  const [orderedBy, setOrderedBy] = useState<string>(initialOrder?.author_id || user.id);
  const [pickerTab, setPickerTab] = useState<"templates" | "search" | "past">("templates");

  const [selectedTemplateKey, setSelectedTemplateKey] = useState<string>("HUH-Cardio Diabetic");
  const [templateChecked, setTemplateChecked] = useState<Record<string, boolean>>({});
  const [searchTerm, setSearchTerm] = useState<string>("");

  const [orderedItems, setOrderedItems] = useState<{ labName: string; testName: string }[]>(() => {
    if (initialOrder) {
      const tests = getOrderTests(initialOrder);
      const primaryLab = getOrderLabName(initialOrder);
      return tests.map((t: string) => ({ labName: primaryLab, testName: t }));
    }
    return [];
  });

  const [noteLabPatient, setNoteLabPatient] = useState(
    initialOrder?.notes_lab_patient || initialOrder?.instructions || ""
  );
  const [notesIntraOffice, setNotesIntraOffice] = useState(
    initialOrder?.notes_intra_office || ""
  );
  const [isSaving, setIsSaving] = useState(false);

  const templateNames = useMemo(() => {
    const fromApi = labTemplates.map((t) => t.name).filter(Boolean);
    const merged = Array.from(new Set([...Object.keys(TEMPLATE_PANEL_SETS), ...fromApi]));
    return merged;
  }, [labTemplates]);

  const activeTemplateTests = useMemo(() => {
    const preset = TEMPLATE_PANEL_SETS[selectedTemplateKey];
    if (preset) return preset;
    const found = labTemplates.find((t) => t.name === selectedTemplateKey);
    if (found?.content) {
      try {
        const parsed = JSON.parse(found.content);
        if (Array.isArray(parsed.tests)) {
          return {
            category: parsed.category || selectedTemplateKey,
            tests: parsed.tests as string[],
          };
        }
      } catch {}
    }
    return { category: selectedTemplateKey, tests: [selectedTemplateKey] };
  }, [selectedTemplateKey, labTemplates]);

  // Select all tests in newly chosen template by default for fast 1-click addition
  useEffect(() => {
    const next: Record<string, boolean> = {};
    activeTemplateTests.tests.forEach((t) => {
      next[t] = true;
    });
    setTemplateChecked(next);
  }, [selectedTemplateKey]);

  const addTestsUnique = (items: { labName: string; testName: string }[]) => {
    if (items.length === 0) return;
    setOrderedItems((prev) => {
      const seen = new Set(prev.map((x) => x.testName.toLowerCase()));
      const fresh = items.filter((x) => !seen.has(x.testName.toLowerCase()));
      return [...prev, ...fresh];
    });
  };

  const catalogMatches = useMemo(() => {
    const base =
      labCatalogs.length > 0
        ? labCatalogs.map((c) => c.name)
        : [
            "Complete Hemogram",
            "Lipid Profile",
            "Renal Function Test",
            "Liver Function Test",
            "Thyroid Function (TSH, FT3, FT4)",
            "HbA1c",
            "Fasting Blood Sugar",
            "Iron Profile",
            "Electrolytes",
            "Cardiac Troponin I",
            "NT-proBNP",
            "hs-CRP",
            "Urine Microalbumin",
          ];
    if (!searchTerm.trim()) return base;
    const q = searchTerm.toLowerCase();
    return base.filter((n) => n.toLowerCase().includes(q));
  }, [labCatalogs, searchTerm]);

  const effPatientId = patientId || selectedPatientId;
  const pastOrders = useMemo(
    () =>
      allOrders
        .filter((o) => (!effPatientId || o.patient_id === effPatientId) && (o.kind || "lab").toLowerCase() === "lab")
        .slice(0, 10),
    [allOrders, effPatientId]
  );

  const lockedPatient = patients.find((p) => p.id === (initialOrder?.patient_id || patientId));

  const handleSave = async () => {
    if (!effPatientId) {
      notify("Please select a patient.");
      return;
    }
    if (orderedItems.length === 0) {
      notify("Add at least one lab test before saving.");
      return;
    }
    setIsSaving(true);
    try {
      const primaryLab = orderedItems[0].labName || "HUH Lab";
      const testNames = orderedItems.map((x) => x.testName);
      const title = `${primaryLab} · ${testNames[0]}${testNames.length > 1 ? ` (+${testNames.length - 1} tests)` : ""}`;

      if (initialOrder) {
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
      notify(err?.message || "Failed to save lab order.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <h2 className="text-[16px] font-semibold text-slate-900">
          {initialOrder ? "Edit Lab Order" : "New Lab Order"}
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="h-8 px-4 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
          >
            {isSaving ? "Saving..." : initialOrder ? "Update Order" : "Save Order"}
          </button>
        </div>
      </div>

      {/* Metadata Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3 border-b border-slate-100">
        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">Patient</label>
          {lockedPatient || initialOrder ? (
            <div className="h-8 px-2.5 rounded-md border border-slate-200 bg-slate-50 flex items-center text-[12.5px] font-medium text-slate-800">
              {lockedPatient
                ? `${lockedPatient.first_name} ${lockedPatient.last_name} (${lockedPatient.mrn})`
                : initialOrder?.patient_name || "Patient"}
            </div>
          ) : (
            <select
              style={COMPACT_SELECT_STYLE}
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.first_name} {p.last_name} ({p.mrn})
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">Ordered Date</label>
          <input
            type="text"
            value={orderedDate}
            onChange={(e) => setOrderedDate(e.target.value)}
            className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px]"
          />
        </div>

        <div>
          <label className="text-[11.5px] text-slate-500 block mb-1">Ordering Clinician</label>
          <select
            style={COMPACT_SELECT_STYLE}
            value={orderedBy}
            onChange={(e) => setOrderedBy(e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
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

      {/* Main 2-Column Picker + Selected Tests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Test Picker */}
        <div className="lg:col-span-5 border border-slate-200 rounded-md overflow-hidden">
          <div className="flex border-b border-slate-200 bg-slate-50/70 text-[12px]">
            {(
              [
                { id: "templates", label: "Templates" },
                { id: "search", label: "Search Tests" },
                { id: "past", label: "Past Orders" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPickerTab(tab.id)}
                className={`flex-1 py-2 font-medium cursor-pointer transition-colors ${
                  pickerTab === tab.id
                    ? "bg-white text-[#0B6E75] border-b-2 border-[#0B6E75]"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-3 space-y-3">
            {pickerTab === "templates" && (
              <>
                <select
                  style={COMPACT_SELECT_STYLE}
                  value={selectedTemplateKey}
                  onChange={(e) => setSelectedTemplateKey(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
                >
                  {templateNames.map((tName) => (
                    <option key={tName} value={tName}>
                      {tName}
                    </option>
                  ))}
                </select>

                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded">
                  {activeTemplateTests.tests.map((testName) => (
                    <label
                      key={testName}
                      className="flex items-center gap-2 px-2.5 py-1.5 text-[12px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        className="rounded text-[#0B6E75]"
                        checked={!!templateChecked[testName]}
                        onChange={(e) =>
                          setTemplateChecked((p) => ({ ...p, [testName]: e.target.checked }))
                        }
                      />
                      <span className="truncate">{testName}</span>
                    </label>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const allOn = activeTemplateTests.tests.every((t) => templateChecked[t]);
                      const next: Record<string, boolean> = {};
                      activeTemplateTests.tests.forEach((t) => {
                        next[t] = !allOn;
                      });
                      setTemplateChecked(next);
                    }}
                    className="text-[12px] text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Toggle All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const chosen = activeTemplateTests.tests
                        .filter((t) => templateChecked[t])
                        .map((t) => ({ labName: activeTemplateTests.category, testName: t }));
                      addTestsUnique(chosen);
                    }}
                    className="inline-flex items-center gap-1 h-7 px-3 rounded bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12px] font-medium cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>Add Selected</span>
                  </button>
                </div>
              </>
            )}

            {pickerTab === "search" && (
              <>
                <div className="relative">
                  <Search
                    size={13}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                  <input
                    type="text"
                    placeholder="Type test name..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full h-8 pl-8 pr-2.5 rounded-md border border-slate-200 text-[12.5px]"
                  />
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded">
                  {catalogMatches.map((name) => {
                    const already = orderedItems.some(
                      (i) => i.testName.toLowerCase() === name.toLowerCase()
                    );
                    return (
                      <div
                        key={name}
                        className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[12px] hover:bg-slate-50"
                      >
                        <span className="text-slate-800 truncate">{name}</span>
                        <button
                          type="button"
                          disabled={already}
                          onClick={() =>
                            addTestsUnique([{ labName: "HUH Lab Tests", testName: name }])
                          }
                          className="text-[11.5px] font-medium text-[#0B6E75] hover:underline disabled:text-slate-400 cursor-pointer shrink-0"
                        >
                          {already ? "Added" : "+ Add"}
                        </button>
                      </div>
                    );
                  })}
                  {searchTerm.trim() &&
                    !catalogMatches.some(
                      (m) => m.toLowerCase() === searchTerm.trim().toLowerCase()
                    ) && (
                      <button
                        type="button"
                        onClick={() => {
                          addTestsUnique([
                            { labName: "Custom Test", testName: searchTerm.trim() },
                          ]);
                          setSearchTerm("");
                        }}
                        className="w-full px-2.5 py-2 text-left text-[12px] text-[#0B6E75] font-medium hover:bg-slate-50 cursor-pointer"
                      >
                        + Add "{searchTerm.trim()}"
                      </button>
                    )}
                </div>
              </>
            )}

            {pickerTab === "past" && (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded">
                {pastOrders.length === 0 ? (
                  <div className="p-4 text-center text-[12px] text-slate-400">
                    No prior lab orders for this patient.
                  </div>
                ) : (
                  pastOrders.map((ord) => {
                    const tests = getOrderTests(ord);
                    const lab = getOrderLabName(ord);
                    return (
                      <div
                        key={ord.id}
                        className="px-2.5 py-2 flex items-start justify-between gap-2 text-[12px]"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 truncate">{lab}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {tests.slice(0, 3).join(", ")}
                            {tests.length > 3 ? ` +${tests.length - 3}` : ""}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            addTestsUnique(tests.map((t) => ({ labName: lab, testName: t })))
                          }
                          className="text-[11.5px] font-medium text-[#0B6E75] hover:underline shrink-0 cursor-pointer"
                        >
                          Copy
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Selected Tests & Notes */}
        <div className="lg:col-span-7 space-y-4">
          <div className="border border-slate-200 rounded-md overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between text-[12px]">
              <span className="font-semibold text-slate-700">
                Selected Tests ({orderedItems.length})
              </span>
              {orderedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOrderedItems([])}
                  className="text-rose-600 hover:underline cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>

            {orderedItems.length === 0 ? (
              <div className="py-10 text-center text-[12.5px] text-slate-400">
                Select tests or a template from the left to build this requisition.
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {orderedItems.map((item, idx) => (
                  <div
                    key={`${item.testName}-${idx}`}
                    className="px-3.5 py-2 flex items-center justify-between gap-3 text-[12.5px]"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-slate-800">{item.testName}</span>
                      <span className="text-[11px] text-slate-400 ml-2">{item.labName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setOrderedItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove ${item.testName}`}
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11.5px] text-slate-500 block mb-1">
                Patient Preparation Instructions
              </label>
              <textarea
                rows={2}
                placeholder="e.g. 12-hour overnight fasting required..."
                value={noteLabPatient}
                onChange={(e) => setNoteLabPatient(e.target.value)}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-[12.5px] focus:outline-none focus:border-[#0B6E75]"
              />
            </div>
            <div>
              <label className="text-[11.5px] text-slate-500 block mb-1">
                Internal Lab Notes
              </label>
              <textarea
                rows={2}
                placeholder="Internal clinic or specimen handling note..."
                value={notesIntraOffice}
                onChange={(e) => setNotesIntraOffice(e.target.value)}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-[12.5px] focus:outline-none focus:border-[#0B6E75]"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SimpleLabResultEntry({
  order = null,
  patientId,
  labCatalogs,
  pendingOrders = [],
  onCancel,
  onSaved,
}: {
  order?: Row | null;
  patientId?: string;
  labCatalogs: Row[];
  pendingOrders?: Row[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { patients, notify } = useApp();
  const [linkedOrderId, setLinkedOrderId] = useState<string>(order?.id || "");
  const activeOrder = useMemo(
    () => order || pendingOrders.find((o) => o.id === linkedOrderId) || null,
    [order, pendingOrders, linkedOrderId]
  );

  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    activeOrder?.patient_id || patientId || patients[0]?.id || ""
  );
  const [resultDate, setResultDate] = useState<string>(
    activeOrder?.ordered_date || todayFormatted()
  );
  const [specimenSource, setSpecimenSource] = useState<string>("Blood (Serum)");
  const [groupComments, setGroupComments] = useState<string>(activeOrder?.notes_intra_office || "");
  const [uploadedPdfFile, setUploadedPdfFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [newTestInput, setNewTestInput] = useState<string>("");

  const [testNames, setTestNames] = useState<string[]>(() => {
    if (order) return getOrderTests(order);
    return [];
  });

  const [activePanel, setActivePanel] = useState<string>(testNames[0] || "");
  const [showAllPanels, setShowAllPanels] = useState<boolean>(false);
  const [analyteState, setAnalyteState] = useState<Record<string, AnalyteItem[]>>({});

  const patientPendingOrders = useMemo(() => {
    if (order) return [];
    const effPid = patientId || selectedPatientId;
    return pendingOrders.filter((o) => !effPid || o.patient_id === effPid);
  }, [order, pendingOrders, patientId, selectedPatientId]);

  useEffect(() => {
    if (activeOrder) {
      setSelectedPatientId(activeOrder.patient_id);
      if (activeOrder.ordered_date) setResultDate(activeOrder.ordered_date);
      setGroupComments(activeOrder.notes_intra_office || "");
      const tests = getOrderTests(activeOrder);
      setTestNames(tests);
      setActivePanel(tests[0] || "");
    }
  }, [activeOrder?.id]);

  useEffect(() => {
    const existingValues: any[] = activeOrder?.values || [];
    setAnalyteState((prev) => {
      const next: Record<string, AnalyteItem[]> = {};
      testNames.forEach((tName) => {
        if (prev[tName] && !activeOrder) {
          next[tName] = prev[tName];
          return;
        }
        const defaults = getTestAnalytes(tName, labCatalogs);
        next[tName] = defaults.map((item) => {
          const matched = existingValues.find(
            (v) =>
              v.parameter?.toLowerCase() === item.name.toLowerCase() &&
              (!v.test_name || v.test_name === tName)
          );
          return {
            ...item,
            result: matched?.value || prev[tName]?.find((p) => p.name === item.name)?.result || "",
            interpretation:
              matched?.interpretation ||
              prev[tName]?.find((p) => p.name === item.name)?.interpretation ||
              item.interpretation ||
              "-",
            comments: matched?.comments || prev[tName]?.find((p) => p.name === item.name)?.comments || "",
          };
        });
      });
      return next;
    });
    if (!activePanel || !testNames.includes(activePanel)) {
      setActivePanel(testNames[0] || "");
    }
  }, [activeOrder?.id, testNames, labCatalogs]);

  const handleResultChange = (tName: string, idx: number, val: string) => {
    setAnalyteState((prev) => {
      const items = [...(prev[tName] || [])];
      const target = { ...items[idx], result: val };
      if (val.trim() === "") {
        target.interpretation = "-";
      } else {
        const num = parseFloat(val);
        if (!isNaN(num)) {
          if (target.minRef !== undefined && num < target.minRef) target.interpretation = "Low";
          else if (target.maxRef !== undefined && num > target.maxRef) target.interpretation = "High";
          else if (target.minRef !== undefined || target.maxRef !== undefined) target.interpretation = "Normal";
        }
      }
      items[idx] = target;
      return { ...prev, [tName]: items };
    });
  };

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const raw = (e.target?.result as string) || "";
      const rows = file.name.toLowerCase().endsWith(".json")
        ? parseJsonResults(raw)
        : parseCsvResults(raw);
      if (rows.length === 0) {
        notify("No readable rows found in uploaded file.");
        return;
      }
      setAnalyteState((prev) => {
        const next = { ...prev };
        rows.forEach((row) => {
          const targetPanel =
            testNames.find(
              (t) =>
                row.test_name &&
                t.toLowerCase().includes(row.test_name.toLowerCase())
            ) || activePanel || testNames[0];
          if (!targetPanel) return;
          const list = [...(next[targetPanel] || [])];
          const idx = list.findIndex(
            (x) => x.name.toLowerCase() === row.parameter.toLowerCase()
          );
          if (idx >= 0) {
            list[idx] = {
              ...list[idx],
              result: row.value,
              interpretation: row.interpretation || list[idx].interpretation,
              comments: row.comments || list[idx].comments,
            };
          } else {
            list.push({
              name: row.parameter,
              result: row.value,
              unit: row.unit,
              textRef: row.reference_range,
              interpretation: row.interpretation || "-",
              comments: row.comments || "",
            });
          }
          next[targetPanel] = list;
        });
        return next;
      });
      notify(`Imported ${rows.length} result values.`);
    };
    reader.readAsText(file);
  };

  const handleDownloadCsvTemplate = () => {
    const headers = ["Test Name", "Parameter", "Result Value", "Unit", "Reference Range", "Interpretation", "Comments"];
    const rows: string[][] = [];
    testNames.forEach((tName) => {
      (analyteState[tName] || []).forEach((item) => {
        const refStr =
          item.minRef !== undefined && item.maxRef !== undefined
            ? `${item.minRef} - ${item.maxRef}`
            : item.textRef || "";
        rows.push([`"${tName}"`, `"${item.name}"`, `""`, `"${item.unit || ""}"`, `"${refStr}"`, `"Normal"`, `""`]);
      });
    });
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Lab_Result_Template_${order?.lab_ref || "Panel"}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSave = async (status: "Partial" | "Completed") => {
    const effPid = activeOrder?.patient_id || patientId || selectedPatientId;
    if (!effPid) {
      notify("Select a patient before saving.");
      return;
    }
    if (testNames.length === 0) {
      notify("Select a pending order or add at least one test panel first.");
      return;
    }

    const payloadValues: any[] = [];
    let completedPanels = 0;
    Object.entries(analyteState).forEach(([tName, items]) => {
      let hasAny = false;
      items.forEach((item) => {
        if (item.result.trim() !== "") {
          hasAny = true;
          payloadValues.push({
            test_name: tName,
            parameter: item.name,
            value: item.result.trim(),
            unit: item.unit || "",
            reference_range:
              item.minRef !== undefined && item.maxRef !== undefined
                ? `Min ${item.minRef} - Max ${item.maxRef}`
                : item.textRef || "",
            interpretation: item.interpretation || "Normal",
            comments: item.comments || "",
          });
        }
      });
      if (hasAny) completedPanels++;
    });

    if (payloadValues.length === 0) {
      notify("Enter at least one parameter value before saving.");
      return;
    }

    setIsSaving(true);
    try {
      let targetOrderId = activeOrder?.id;
      let targetVersion = activeOrder?.version || 1;

      if (!targetOrderId) {
        const title = `${testNames[0]}${testNames.length > 1 ? ` (+${testNames.length - 1} tests)` : ""}`;
        const created = await api<Row>("/records/orders", "POST", {
          patient_id: effPid,
          kind: "Lab",
          name: title,
          ordered_date: resultDate,
          status,
          notes_intra_office: groupComments,
          instructions: `Specimen: ${specimenSource}`,
          order_metadata: JSON.stringify({
            primary_lab: testNames[0],
            tests: testNames,
            specimen: { source: specimenSource, date: resultDate },
          }),
        });
        targetOrderId = created.id;
        targetVersion = created.version || 1;
      }

      await api(`/orders/${targetOrderId}/result`, "POST", {
        version: targetVersion,
        status,
        result: `Recorded results for ${completedPanels} of ${testNames.length} test panels.${groupComments ? ` ${groupComments}` : ""}`,
        values: payloadValues,
      });

      if (uploadedPdfFile) {
        const fd = new FormData();
        fd.append("patient_id", effPid);
        fd.append("title", `Lab Result Report - ${testNames[0] || "Laboratory"}`);
        fd.append("order_id", targetOrderId);
        fd.append("file", uploadedPdfFile);
        await api("/documents", "POST", fd);
      }

      onSaved();
    } catch (err: any) {
      notify(err?.message || "Failed to save lab results.");
    } finally {
      setIsSaving(false);
    }
  };

  const patientObj = patients.find((p) => p.id === (activeOrder?.patient_id || patientId || selectedPatientId));
  const panelsToRender = showAllPanels ? testNames : testNames.filter((t) => t === activePanel);
  const existingStatus = (activeOrder?.status || "").toLowerCase();
  const isSignedOrder = ["reviewed", "signed"].includes(existingStatus);
  const isCompletedOrder = ["completed", "resulted"].includes(existingStatus);
  const quickPanels = [
    "Lipid Profile",
    "Complete Hemogram",
    "Renal Function Test",
    "Liver Function Test",
    "Thyroid Function (TSH, FT3, FT4)",
    "HbA1c",
    "Fasting Blood Sugar",
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h2 className="text-[16px] font-semibold text-slate-900">
            {isSignedOrder
              ? "Amend Signed Lab Results"
              : isCompletedOrder
              ? "Edit Completed Lab Results"
              : activeOrder
              ? activeOrder.values?.length
                ? "Edit Lab Results"
                : "Enter Lab Results"
              : "Log Lab Results"}
          </h2>
          {patientObj && (
            <div className="text-[12px] text-slate-500 mt-0.5">
              {patientObj.first_name} {patientObj.last_name} · {patientObj.mrn}
              {activeOrder?.lab_ref ? ` · Ref #${activeOrder.lab_ref}` : ""}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          {!isSignedOrder && !isCompletedOrder && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave("Partial")}
              className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-medium text-slate-800 cursor-pointer disabled:opacity-50"
            >
              Save Partial
            </button>
          )}
          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleSave("Completed")}
            className="h-8 px-4 rounded-md bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
          >
            {isSaving
              ? "Saving..."
              : isSignedOrder
              ? "Save Amendment"
              : isCompletedOrder
              ? "Save Changes"
              : "Save & Complete"}
          </button>
        </div>
      </div>

      {isSignedOrder && (
        <div className="px-3.5 py-2.5 rounded-md border border-amber-200 bg-amber-50/70 text-[12.5px] text-amber-900">
          This lab report has already been reviewed and signed. Edits saved here are recorded as an updated report amendment.
        </div>
      )}

      {!order && (
        <div className="p-3.5 rounded-md border border-slate-200 bg-slate-50/60 space-y-2.5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[260px] flex-1">
              <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
                Link to Existing Pending Lab Order (recommended)
              </label>
              <select
                style={COMPACT_SELECT_STYLE}
                value={linkedOrderId}
                onChange={(e) => {
                  const id = e.target.value;
                  setLinkedOrderId(id);
                  if (!id) setTestNames([]);
                }}
                className="w-full rounded-md border border-slate-200 bg-white text-slate-800"
              >
                <option value="">-- Ad-hoc / External Lab Result (no pending order linked) --</option>
                {patientPendingOrders.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.ordered_date || "Ordered"} · {po.name} ({po.status || "Pending"})
                  </option>
                ))}
              </select>
            </div>
            {!linkedOrderId && (
              <div>
                <label className="text-[11.5px] font-medium text-slate-600 block mb-1">
                  Add Test / Panel
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="Type test name (e.g. HbA1c)..."
                    value={newTestInput}
                    onChange={(e) => setNewTestInput(e.target.value)}
                    className="h-8 px-2.5 rounded-md border border-slate-200 bg-white text-[12.5px] w-56"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newTestInput.trim();
                      if (!clean || testNames.includes(clean)) return;
                      setTestNames((prev) => [...prev, clean]);
                      setActivePanel(clean);
                      setNewTestInput("");
                    }}
                    className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[12px] text-[#0B6E75] font-semibold cursor-pointer"
                  >
                    + Add Panel
                  </button>
                </div>
              </div>
            )}
          </div>
          {!linkedOrderId && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-slate-500 mr-1">Quick panels:</span>
              {quickPanels.map((qp) => {
                const added = testNames.includes(qp);
                return (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => {
                      if (added) {
                        setTestNames((prev) => prev.filter((x) => x !== qp));
                      } else {
                        setTestNames((prev) => [...prev, qp]);
                        setActivePanel(qp);
                      }
                    }}
                    className={`px-2 py-0.5 rounded text-[11.5px] border cursor-pointer transition-colors ${
                      added
                        ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-medium"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {added ? `✓ ${qp}` : `+ ${qp}`}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Metadata & File Actions Strip */}
      <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-3">
          {!activeOrder && !patientId && (
            <div>
              <label className="text-[11px] text-slate-500 block mb-1">Patient</label>
              <select
                style={COMPACT_SELECT_STYLE}
                value={selectedPatientId}
                onChange={(e) => {
                  setSelectedPatientId(e.target.value);
                  setLinkedOrderId("");
                }}
                className="rounded-md border border-slate-200 bg-white text-slate-800 min-w-[180px]"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.first_name} {p.last_name} ({p.mrn})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="text-[11px] text-slate-500 block mb-1">Result Date</label>
            <input
              type="text"
              value={resultDate}
              onChange={(e) => setResultDate(e.target.value)}
              className="h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px] w-32"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-500 block mb-1">Specimen</label>
            <select
              style={COMPACT_SELECT_STYLE}
              value={specimenSource}
              onChange={(e) => setSpecimenSource(e.target.value)}
              className="rounded-md border border-slate-200 bg-white text-slate-800"
            >
              <option>Blood (Serum)</option>
              <option>Blood (Whole EDTA)</option>
              <option>Blood (Plasma)</option>
              <option>Urine</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer">
            <Upload size={13} />
            <span>Import CSV / JSON</span>
            <input
              type="file"
              accept=".csv,.txt,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportFile(f);
              }}
            />
          </label>
          <button
            type="button"
            onClick={handleDownloadCsvTemplate}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
          >
            <Download size={13} />
            <span>CSV Template</span>
          </button>
          <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer">
            <Paperclip size={13} />
            <span>{uploadedPdfFile ? uploadedPdfFile.name : "Attach PDF"}</span>
            <input
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={(e) => setUploadedPdfFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>
      </div>

      {/* Focused Panel Switcher (eliminates scrolling through 16 expanded cards) */}
      {testNames.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {testNames.map((tName) => {
              const items = analyteState[tName] || [];
              const filled = items.filter((x) => x.result.trim() !== "").length;
              const isCurr = !showAllPanels && activePanel === tName;
              return (
                <button
                  key={tName}
                  type="button"
                  onClick={() => {
                    setShowAllPanels(false);
                    setActivePanel(tName);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] border cursor-pointer transition-colors ${
                    isCurr
                      ? "bg-[#EFF8F7] border-[#0B6E75] text-[#0B6E75] font-semibold"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span>{tName}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {filled}/{items.length}
                  </span>
                  {filled > 0 && <Check size={11} className="text-emerald-600" />}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setShowAllPanels((s) => !s)}
            className="text-[12px] text-[#0B6E75] hover:underline shrink-0 cursor-pointer"
          >
            {showAllPanels ? "Single panel view" : `Show all (${testNames.length})`}
          </button>
        </div>
      )}

      {/* Analyte Input Tables */}
      {testNames.length === 0 ? (
        <div className="py-12 px-6 border border-dashed border-slate-300 rounded-md text-center bg-slate-50/40">
          <p className="text-[13.5px] font-medium text-slate-700">
            No test panel selected yet
          </p>
          <p className="text-[12.5px] text-slate-500 mt-1">
            Select a pending lab order above or click a quick panel / Add Panel to begin entering values.
          </p>
        </div>
      ) : (
      <div className="space-y-5">
        {panelsToRender.map((tName) => {
          const items = analyteState[tName] || [];
          return (
            <div key={tName} className="border border-slate-200 rounded-md overflow-hidden">
              <div className="px-4 py-2 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800">{tName}</span>
                <button
                  type="button"
                  onClick={() =>
                    setAnalyteState((prev) => ({
                      ...prev,
                      [tName]: [
                        ...(prev[tName] || []),
                        {
                          name: `Parameter ${(prev[tName] || []).length + 1}`,
                          result: "",
                          unit: "",
                          textRef: "",
                          interpretation: "-",
                          comments: "",
                        },
                      ],
                    }))
                  }
                  className="text-[12px] font-medium text-[#0B6E75] hover:underline cursor-pointer"
                >
                  + Add Parameter
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/50 text-[11.5px] font-medium text-slate-500">
                      <th className="py-2 px-3 w-[24%] font-medium">Parameter</th>
                      <th className="py-2 px-2 w-[14%] font-medium">Result value</th>
                      <th className="py-2 px-2 w-[11%] font-medium">Unit</th>
                      <th className="py-2 px-2 w-[22%] font-medium">Reference range</th>
                      <th className="py-2 px-2 w-[13%] font-medium">Clinical flag</th>
                      <th className="py-2 px-2 w-[13%] font-medium">Clinical notes</th>
                      <th className="py-2 px-2 w-[3%]"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item, idx) => {
                      const isAbn = ["low", "high", "abnormal"].includes(
                        (item.interpretation || "").toLowerCase()
                      );
                      const refDisplay =
                        item.textRef ||
                        (item.minRef !== undefined && item.maxRef !== undefined
                          ? `${item.minRef} - ${item.maxRef}`
                          : "--");

                      return (
                        <tr key={idx} className={isAbn ? "bg-rose-50/20" : "bg-white hover:bg-slate-50/40"}>
                          <td className="py-2 px-3 align-top">
                            <input
                              type="text"
                              value={item.name}
                              onChange={(e) =>
                                setAnalyteState((prev) => {
                                  const next = [...(prev[tName] || [])];
                                  next[idx] = { ...next[idx], name: e.target.value };
                                  return { ...prev, [tName]: next };
                                })
                              }
                              style={{ borderRadius: "4px" }}
                              className="w-full h-8 px-2 border border-slate-200 text-[12px] font-medium text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
                            />
                          </td>
                          <td className="py-2 px-2 align-top">
                            <input
                              type="text"
                              placeholder="Value"
                              value={item.result}
                              onChange={(e) => handleResultChange(tName, idx, e.target.value)}
                              style={{ ...NUM_STYLE, borderRadius: "4px" }}
                              className={`w-full h-8 px-2 border text-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                                isAbn
                                  ? "border-rose-400 bg-rose-50/30 text-rose-800 font-semibold focus-visible:ring-rose-500"
                                  : "border-slate-200 text-slate-900 focus-visible:ring-[#0B6E75]"
                              }`}
                            />
                          </td>
                          <td className="py-2 px-2 align-top">
                            <input
                              type="text"
                              placeholder="Unit"
                              value={item.unit}
                              onChange={(e) =>
                                setAnalyteState((prev) => {
                                  const next = [...(prev[tName] || [])];
                                  next[idx] = { ...next[idx], unit: e.target.value };
                                  return { ...prev, [tName]: next };
                                })
                              }
                              style={{ borderRadius: "4px" }}
                              className="w-full h-8 px-2 border border-slate-200 text-[11.5px] text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
                            />
                          </td>
                          <td className="py-2.5 px-2 align-top text-[11.5px] whitespace-normal break-words leading-snug">
                            <span
                              style={{ ...NUM_STYLE, borderRadius: "4px" }}
                              className="inline-block px-2 py-0.5 bg-slate-50 text-slate-700 border border-slate-200 font-mono text-[11px]"
                            >
                              {refDisplay}
                            </span>
                          </td>
                          <td className="py-2 px-2 align-top">
                            <select
                              style={{ ...COMPACT_SELECT_STYLE, borderRadius: "4px" }}
                              value={item.interpretation}
                              onChange={(e) =>
                                setAnalyteState((prev) => {
                                  const next = [...(prev[tName] || [])];
                                  next[idx] = { ...next[idx], interpretation: e.target.value };
                                  return { ...prev, [tName]: next };
                                })
                              }
                              className={`w-full border text-[11.5px] font-semibold ${
                                isAbn
                                  ? "border-rose-300 bg-rose-50 text-rose-800"
                                  : item.interpretation === "Normal"
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                  : "border-slate-200 bg-white text-slate-700"
                              }`}
                            >
                              <option value="-">-</option>
                              <option value="Normal">Normal</option>
                              <option value="Low">Low</option>
                              <option value="High">High</option>
                              <option value="Abnormal">Abnormal</option>
                            </select>
                          </td>
                          <td className="py-2 px-2 align-top">
                            <input
                              type="text"
                              placeholder="Clinical note"
                              value={item.comments}
                              onChange={(e) =>
                                setAnalyteState((prev) => {
                                  const next = [...(prev[tName] || [])];
                                  next[idx] = { ...next[idx], comments: e.target.value };
                                  return { ...prev, [tName]: next };
                                })
                              }
                              style={{ borderRadius: "4px" }}
                              className="w-full h-8 px-2 border border-slate-200 text-[11.5px] text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
                            />
                          </td>
                          <td className="py-2.5 px-2 align-top text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setAnalyteState((prev) => {
                                  const next = [...(prev[tName] || [])];
                                  next.splice(idx, 1);
                                  return { ...prev, [tName]: next };
                                })
                              }
                              title="Remove parameter"
                              style={{ borderRadius: "4px" }}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer p-1"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
      )}

      <div>
        <label className="text-[11.5px] text-slate-500 block mb-1">
          Clinical / Laboratory Comment
        </label>
        <textarea
          rows={2}
          placeholder="Optional overall clinical interpretation..."
          value={groupComments}
          onChange={(e) => setGroupComments(e.target.value)}
          className="w-full rounded-md border border-slate-200 px-3 py-2 text-[12.5px] focus:outline-none focus:border-[#0B6E75]"
        />
      </div>
    </div>
  );
}
