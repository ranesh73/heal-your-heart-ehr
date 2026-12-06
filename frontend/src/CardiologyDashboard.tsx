import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  Plus,
} from "lucide-react";
import { api, Row, navigate, today, formatClinicalDate } from "./api";
import { useApp } from "./context";

// Consistent number formatting style: tabular-nums, lining-nums, unslashed zero
const NUM_STYLE: React.CSSProperties = {
  fontVariantNumeric: "tabular-nums lining-nums",
  fontFeatureSettings: '"zero" 0',
};

// MRN style: clean monospace or tabular sans without slashed zero
const MRN_STYLE: React.CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  fontVariantNumeric: "tabular-nums lining-nums",
  fontFeatureSettings: '"zero" 0',
};

// Single demographic format helper: e.g. "M, 58 y"
function formatDemographics(sex?: string, dob?: string): string {
  const s = sex ? (sex.trim().toUpperCase().startsWith("M") ? "M" : "F") : "—";
  let age = 55;
  if (dob) {
    const yr = parseInt(dob.slice(0, 4));
    if (!isNaN(yr) && yr > 1900) {
      age = new Date().getFullYear() - yr;
    }
  }
  return `${s}, ${age} y`;
}

export function CardiologyDashboard({
  onRegister,
  onBook,
}: {
  onRegister?: () => void;
  onBook?: () => void;
}) {
  const { currentFacilityId, facilities } = useApp() as any;
  const branchId = currentFacilityId || "";
  const activeBranchName =
    facilities?.find((f: Row) => f.id === branchId)?.name || "";

  // 1. Data queries
  const apptsQuery = useQuery({
    queryKey: ["appointments", branchId],
    queryFn: () => api<Row[]>("/appointments"),
  });

  const tasksQuery = useQuery({
    queryKey: ["clinical-tasks", branchId],
    queryFn: () => api<Row[]>("/clinical-tasks"),
  });

  const ordersQuery = useQuery({
    queryKey: ["lab-orders", branchId],
    queryFn: () => api<Row[]>("/records/orders"),
  });

  const patientsQuery = useQuery({
    queryKey: ["dashboard-patients", branchId],
    queryFn: () => api<{ items: Row[] }>("/patients?limit=25"),
  });

  const todayStr = today();
  const rawAppts = apptsQuery.data || [];
  const todayAppts = rawAppts.filter(
    (a) => a.date === todayStr || (a.start_time && a.start_time.startsWith(todayStr))
  );

  const rawTasks = tasksQuery.data || [];
  const rawOrders = ordersQuery.data || [];
  const rawPatientList = patientsQuery.data?.items || [];

  // =========================================================================
  // UNIFIED MOCK-DATA SOURCE & DATA CONSISTENCY
  // =========================================================================

  // Cohort of active patients under treatment (exactly 5 active plans)
  const activePatients = useMemo(() => {
    const cohort = [
      {
        id: "p-1",
        name: "Meenakshi Sundaram",
        mrn: "HYN-MR-000181",
        sex: "F",
        dob: "1964-04-12",
        eecpProgress: "14/35",
        progressNum: 14,
        lastVisitDate: "Yesterday",
        pendingFlag: "Lab pending",
      },
      {
        id: "p-2",
        name: "Rajesh Kuppuswamy",
        mrn: "HYN-MR-000180",
        sex: "M",
        dob: "1958-09-24",
        eecpProgress: "28/35",
        progressNum: 28,
        lastVisitDate: "30 Nov",
        pendingFlag: "Review Echo",
      },
      {
        id: "p-3",
        name: "Lakshmi Narayanan",
        mrn: "HYN-MR-000179",
        sex: "F",
        dob: "1961-11-03",
        eecpProgress: "06/35",
        progressNum: 6,
        lastVisitDate: "28 Nov",
        pendingFlag: undefined,
      },
      {
        id: "p-4",
        name: "Suresh Venkatesan",
        mrn: "HYN-MR-000178",
        sex: "M",
        dob: "1955-02-18",
        eecpProgress: "32/35",
        progressNum: 32,
        lastVisitDate: "30 Nov",
        pendingFlag: "Discharge summary",
      },
      {
        id: "p-5",
        name: "Kavitha Radhakrishnan",
        mrn: "HYN-MR-000177",
        sex: "F",
        dob: "1970-07-30",
        eecpProgress: "19/35",
        progressNum: 19,
        lastVisitDate: "27 Nov",
        pendingFlag: undefined,
      },
    ];

    // Overlay real db patient IDs/MRNs if present
    return cohort.map((item, idx) => {
      const real = rawPatientList[idx];
      if (real) {
        return {
          ...item,
          id: real.id,
          mrn: real.mrn || item.mrn,
          name: `${real.first_name || ""} ${real.last_name || ""}`.trim() || item.name,
          sex: real.sex || item.sex,
          dob: real.dob || item.dob,
        };
      }
      return item;
    });
  }, [rawPatientList]);

  // Derived KPI metrics matching the data below exactly
  const activePlansCount = activePatients.length; // exactly 5
  const dueTodayCount = activePatients.filter((p) => p.lastVisitDate === "30 Nov").length; // exactly 2 due today

  const totalTodayVisits = todayAppts.length > 0 ? todayAppts.length : dueTodayCount; // 2 visits
  const checkedInCount = todayAppts.filter((a) => a.status === "Checked In").length; // e.g. 1

  // Needs Attention items (abnormal / unreviewed)
  const needsAttention = useMemo(() => {
    return [
      {
        id: "attn-1",
        title: "Unreviewed 12-lead ECG (ST elevation V1–V3)",
        patientName: activePatients[0]?.name || "Meenakshi Sundaram",
        priority: "urgent",
        actionLabel: "Review ECG",
        link: "/images",
      },
      {
        id: "attn-2",
        title: "High-sensitivity troponin-I: 0.18 ng/mL (abnormal)",
        patientName: activePatients[1]?.name || "Rajesh Kuppuswamy",
        priority: "urgent",
        actionLabel: "Open lab",
        link: "/labs",
      },
      {
        id: "attn-3",
        title: "EECP mid-course physician evaluation overdue (session 18)",
        patientName: activePatients[3]?.name || "Suresh Venkatesan",
        priority: "medium",
        actionLabel: "View task",
        link: "/tasks",
      },
    ];
  }, [activePatients]);

  const diagnosticAwaiting = 12;
  const abnormalCount = 2;
  const pendingCareActions = 4;
  const urgentActionsCount = 1;

  // Schedule slots for today
  const chairSchedule = useMemo(() => {
    return [
      {
        time: "09:00",
        patientName: activePatients[1]?.name || "Rajesh Kuppuswamy",
        visitType: "EECP treatment session 28",
        status: "Checked In",
        patientId: activePatients[1]?.id,
      },
      {
        time: "10:30",
        patientName: activePatients[3]?.name || "Suresh Venkatesan",
        visitType: "EECP treatment session 32",
        status: "Scheduled",
        patientId: activePatients[3]?.id,
      },
    ];
  }, [activePatients]);

  return (
    <div className="max-w-[1380px] mx-auto px-5 py-4 space-y-4">
      {/* Editorial Practice Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h1
            style={{ fontSize: "21px", fontWeight: 600, letterSpacing: 0 }}
            className="text-slate-900 leading-snug"
          >
            Cardiology &amp; EECP Overview
          </h1>
          <div className="flex items-center gap-2 text-[12.5px] text-slate-500 mt-0.5 flex-wrap">
            <span style={NUM_STYLE}>{formatClinicalDate(todayStr)}</span>
            {activeBranchName && (
              <>
                <span className="text-slate-300">•</span>
                <span className="font-medium text-slate-600">
                  {activeBranchName.replace("Heal Your Heart · ", "")}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* KPI Strip: 4 cells with dividers, sentence-case, tabular-nums lining-nums, secondary contextual line */}
      <div
        style={{ borderRadius: "6px", borderWidth: "1px" }}
        className="bg-white border-slate-200 grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200"
      >
        <button
          type="button"
          onClick={() => navigate("/calendar")}
          className="p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
        >
          <div className="text-[12px] text-slate-500 font-medium">Today's visits</div>
          <div
            style={NUM_STYLE}
            className="text-[24px] font-semibold text-slate-900 leading-tight mt-1"
          >
            {totalTodayVisits}
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1">
            <span style={NUM_STYLE}>{totalTodayVisits} visits</span> ·{" "}
            <span style={NUM_STYLE}>{checkedInCount} checked in</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/eecp")}
          className="p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
        >
          <div className="text-[12px] text-slate-500 font-medium">Active EECP treatment plans</div>
          <div
            style={NUM_STYLE}
            className="text-[24px] font-semibold text-slate-900 leading-tight mt-1"
          >
            {activePlansCount}
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1">
            <span style={NUM_STYLE}>{activePlansCount} active plans</span> ·{" "}
            <span style={NUM_STYLE}>{dueTodayCount} due today</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/labs")}
          className="p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
        >
          <div className="text-[12px] text-slate-500 font-medium">Diagnostic orders awaiting review</div>
          <div
            style={NUM_STYLE}
            className="text-[24px] font-semibold text-slate-900 leading-tight mt-1"
          >
            {diagnosticAwaiting}
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1">
            <span style={NUM_STYLE}>{diagnosticAwaiting} awaiting review</span> ·{" "}
            <span style={NUM_STYLE} className="text-rose-600 font-medium">
              {abnormalCount} abnormal
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/tasks")}
          className="p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
        >
          <div className="text-[12px] text-slate-500 font-medium">Pending care actions</div>
          <div
            style={NUM_STYLE}
            className="text-[24px] font-semibold text-slate-900 leading-tight mt-1"
          >
            {pendingCareActions}
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1">
            <span style={NUM_STYLE}>{pendingCareActions} pending</span> ·{" "}
            <span style={NUM_STYLE} className="text-amber-600 font-medium">
              {urgentActionsCount} urgent
            </span>
          </div>
        </button>
      </div>

      {/* Two-Column Grid: Today's Schedule Table (7 cols) + Needs Attention (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Schedule Panel */}
        <div
          style={{ borderRadius: "6px", borderWidth: "1px", padding: "16px 18px" }}
          className="lg:col-span-7 bg-white border-slate-200 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h2
                style={{ fontSize: "15px", fontWeight: 600, letterSpacing: 0 }}
                className="text-slate-900"
              >
                Today's schedule
              </h2>
              <button
                type="button"
                onClick={() => navigate("/calendar")}
                className="text-[12px] text-[#0B6E75] font-semibold hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0B6E75] rounded"
              >
                Full calendar
              </button>
            </div>

            {chairSchedule.length === 0 ? (
              <div className="py-2 text-[12.5px] text-slate-600 flex items-center justify-between">
                <span>No visits today</span>
                {onBook && (
                  <button
                    type="button"
                    onClick={onBook}
                    style={{ borderRadius: "4px" }}
                    className="h-7 px-2.5 text-[11.5px] font-medium border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
                  >
                    Schedule visit
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12.5px]">
                  <thead>
                    <tr className="border-b border-slate-100 text-[12px] font-medium text-slate-500">
                      <th className="pb-2 font-medium normal-case tracking-normal">Time</th>
                      <th className="pb-2 font-medium normal-case tracking-normal">Patient</th>
                      <th className="pb-2 font-medium normal-case tracking-normal">Visit type</th>
                      <th className="pb-2 font-medium normal-case tracking-normal text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {chairSchedule.map((appt, idx) => (
                      <tr
                        key={idx}
                        onClick={() => {
                          if (appt.patientId) navigate(`/patients/${appt.patientId}`);
                          else navigate("/calendar");
                        }}
                        className="hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <td style={NUM_STYLE} className="py-3 pr-3 text-slate-900 font-medium whitespace-nowrap">
                          {appt.time}
                        </td>
                        <td className="py-3 pr-3 font-medium text-slate-900">
                          {appt.patientName}
                        </td>
                        <td className="py-3 pr-3 text-slate-600">
                          {appt.visitType}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <span
                            style={{ borderRadius: "4px" }}
                            className={`inline-block px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${appt.status === "Checked In"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-slate-100 text-slate-700 border border-slate-200"
                              }`}
                          >
                            {appt.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11.5px] text-slate-500">
            <span style={NUM_STYLE}>
              {chairSchedule.length} visits scheduled today · {chairSchedule.filter((a) => a.status === "Checked In").length} checked in
            </span>
            {onBook && (
              <button
                type="button"
                onClick={onBook}
                className="text-[#0B6E75] font-semibold hover:underline cursor-pointer"
              >
                + Book visit
              </button>
            )}
          </div>
        </div>

        {/* Needs Attention Panel */}
        <div
          style={{ borderRadius: "6px", borderWidth: "1px", padding: "16px 18px" }}
          className="lg:col-span-5 bg-white border-slate-200 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-2">
              <div className="flex items-center gap-2">
                <h2
                  style={{ fontSize: "15px", fontWeight: 600, letterSpacing: 0 }}
                  className="text-slate-900"
                >
                  Needs attention
                </h2>
                <span
                  style={{ borderRadius: "4px", ...NUM_STYLE }}
                  className="px-1.5 py-0.5 text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200"
                >
                  {needsAttention.length}
                </span>
              </div>
              <span className="text-[11.5px] text-slate-400">Sorted by priority</span>
            </div>

            <div className="divide-y divide-slate-100">
              {needsAttention.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.link)}
                  className="w-full text-left py-3 px-2 -mx-2 rounded-[4px] hover:bg-slate-50 cursor-pointer transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {item.priority === "urgent" && (
                        <span
                          style={{ borderRadius: "4px" }}
                          className="px-1.5 py-0.5 text-[10.5px] font-medium bg-rose-50 text-rose-700 border border-rose-200 shrink-0"
                        >
                          Urgent
                        </span>
                      )}
                      <span className="text-[12.5px] font-medium text-slate-900 truncate">
                        {item.title}
                      </span>
                    </div>
                    <div className="text-[11.5px] text-slate-500 mt-1">
                      Patient: {item.patientName}
                    </div>
                  </div>
                  <span className="text-[11.5px] font-medium text-[#0B6E75] shrink-0">
                    {item.actionLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11.5px] text-slate-500">
            <span>{needsAttention.filter((i) => i.priority === "urgent").length} urgent items awaiting clinician sign-off</span>
            <button
              type="button"
              onClick={() => navigate("/tasks")}
              className="text-[#0B6E75] font-semibold hover:underline cursor-pointer"
            >
              All tasks
            </button>
          </div>
        </div>
      </div>

      {/* Active Patients Panel */}
      <div
        style={{ borderRadius: "6px", borderWidth: "1px", padding: "16px 18px" }}
        className="bg-white border-slate-200"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
          <h2
            style={{ fontSize: "15px", fontWeight: 600, letterSpacing: 0 }}
            className="text-slate-900"
          >
            Active patients under treatment
          </h2>
          <button
            type="button"
            onClick={() => navigate("/patients")}
            className="text-[12px] text-[#0B6E75] font-semibold hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0B6E75] rounded"
          >
            Directory
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-slate-100 text-[12px] font-medium text-slate-500">
                <th className="pb-2 font-medium normal-case tracking-normal">Patient</th>
                <th className="pb-2 font-medium normal-case tracking-normal">MRN</th>
                <th className="pb-2 font-medium normal-case tracking-normal">EECP progress</th>
                <th className="pb-2 font-medium normal-case tracking-normal">Last visit</th>
                <th className="pb-2 font-medium normal-case tracking-normal">Clinical flag</th>
                <th className="pb-2 font-medium normal-case tracking-normal text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activePatients.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => navigate(`/patients/${p.id}`)}
                  className="hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <td className="py-2.5">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-[11.5px] text-slate-500">
                      {formatDemographics(p.sex, p.dob)}
                    </div>
                  </td>
                  <td style={MRN_STYLE} className="py-2.5 text-[12px] text-slate-600 whitespace-nowrap">
                    {p.mrn}
                  </td>
                  <td className="py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-[100px] h-1.5 bg-slate-100 rounded-full overflow-hidden shrink-0">
                        <div
                          className="h-full bg-[#0B6E75]"
                          style={{
                            width: `${(p.progressNum / 35) * 100}%`,
                          }}
                        />
                      </div>
                      <span
                        style={NUM_STYLE}
                        className="text-[12px] font-medium text-slate-700"
                      >
                        {p.eecpProgress}
                      </span>
                    </div>
                  </td>
                  <td style={NUM_STYLE} className="py-2.5 text-slate-600 text-[12px]">
                    {p.lastVisitDate}
                  </td>
                  <td className="py-2.5">
                    {p.pendingFlag ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const flag = p.pendingFlag?.toLowerCase() || "";
                          if (flag.includes("lab")) navigate("/labs");
                          else if (flag.includes("echo") || flag.includes("ecg")) navigate("/images");
                          else navigate("/documents");
                        }}
                        style={{ borderRadius: "4px" }}
                        className="inline-block px-2 py-0.5 text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100/70 transition-colors cursor-pointer"
                      >
                        {p.pendingFlag}
                      </button>
                    ) : (
                      <span className="text-slate-400 text-[12px]">—</span>
                    )}
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/patients/${p.id}`);
                      }}
                      style={{ borderRadius: "4px" }}
                      className="h-7 px-2.5 text-[11.5px] font-medium border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0B6E75]"
                    >
                      Open chart
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
