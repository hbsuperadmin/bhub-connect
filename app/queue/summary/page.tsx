'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../src/utils/supabase';

interface Task {
  id: string;
  appointment_id: string | null;
  assigned_to: string | null;
  task_type: string;
  priority: string;
  status: string;
  notes: string | null;
  due_date: string | null;
  created_at: string;
  completed_at?: string | null;
  agent_name?: string | null;
  ag_pc?: string | null;
  ag_fo?: string | null;
  appt_notes?: string | null;
  appt_doc_status?: string | null;
  appt_status?: string | null;
  appt_date?: string | null;
  project_name?: string | null;
  room_no?: string | null;
}

interface CaseDetailItem {
  id: string;
  projectRoom: string;
  agName: string;
  contractKind: 'สัญญาใหม่' | 'ต่อสัญญา';
  stateLabel: 'ทำสัญญาแล้ว' | 'รอทำสัญญา' | 'ยกเลิก';
  docIssuer: string;
  dueDate: string;
}

interface AgSummaryRow {
  agName: string;
  newCount: number;
  renewalCount: number;
  doneCount: number;
  pendingCount: number;
  totalCases: number;
}

const ALLOWED_ROLES = new Set([
  'superadmin',
  'admin',
  'bhubadmin',
  'bhub',
  'bhub_contract',
  'contract_admin',
  'admin_staff',
  'staff',
]);

function buildMonthIso(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function getTaskMonthIso(task: Task): string {
  if (task.due_date && task.due_date.length >= 7) {
    return task.due_date.slice(0, 7);
  }
  if (task.appt_date && task.appt_date.length >= 7) {
    return task.appt_date.slice(0, 7);
  }
  if (task.created_at && task.created_at.length >= 7) {
    return task.created_at.slice(0, 7);
  }
  return '';
}

function formatThaiMonthLabel(monthIso: string): string {
  if (!monthIso) return 'ทุกเดือน';
  const [y, m] = monthIso.split('-');
  const thaiMonths = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
  ];
  const monthIndex = Number(m) - 1;
  const buddhistYear = Number(y) < 2400 ? Number(y) + 543 : Number(y);
  if (monthIndex >= 0 && monthIndex < 12) {
    return `${thaiMonths[monthIndex]} ${buddhistYear}`;
  }
  return monthIso;
}

function formatDisplayDate(dateStr?: string | null) {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function extractFieldFromNotes(notes: string, label: string): string | null {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`${escaped}:\\s*([^|•\\]\\)\\n]+)`, 'i');
  const match = notes.match(regex);
  return match ? match[1].trim() : null;
}

// สูตรคำนวณค่าตอบแทนแบบขั้นบันไดตามสูตร =IFS(...)
function calculateTieredContractFee(totalContracts: number): {
  totalFee: number;
  breakdown: string;
} {
  const n = Math.max(0, Math.floor(Number(totalContracts) || 0));
  if (n <= 0) {
    return { totalFee: 0, breakdown: 'ยังไม่มีจำนวนฉบับที่นำมาคำนวณ' };
  }
  if (n <= 30) {
    const fee = n * 100;
    return {
      totalFee: fee,
      breakdown: `${n} ฉบับ × 100 บาท (ขั้น 1–30 ฉบับ)`,
    };
  }
  if (n <= 60) {
    const tier1 = 30 * 100;
    const tier2Count = n - 30;
    const tier2 = tier2Count * 150;
    return {
      totalFee: tier1 + tier2,
      breakdown: `(30 × 100) + (${tier2Count} × 150) = ${(tier1 + tier2).toLocaleString('en-US')} บาท`,
    };
  }
  if (n <= 100) {
    const tier1 = 30 * 100;
    const tier2 = 30 * 150;
    const tier3Count = n - 60;
    const tier3 = tier3Count * 200;
    return {
      totalFee: tier1 + tier2 + tier3,
      breakdown: `(30 × 100) + (30 × 150) + (${tier3Count} × 200) = ${(tier1 + tier2 + tier3).toLocaleString('en-US')} บาท`,
    };
  }
  const tier1 = 30 * 100;
  const tier2 = 30 * 150;
  const tier3 = 40 * 200;
  const tier4Count = n - 100;
  const tier4 = tier4Count * 200;
  const totalFee = tier1 + tier2 + tier3 + tier4;
  return {
    totalFee,
    breakdown: `(30 × 100) + (30 × 150) + (40 × 200) + (${tier4Count} × 200) = ${totalFee.toLocaleString('en-US')} บาท`,
  };
}

function parseTaskMeta(task: Task) {
  const notes = task.notes || '';
  const combined = `${notes}\n${task.appt_notes || ''}`.trim();

  const headerLine =
    (task.project_name
      ? `${task.project_name}${task.room_no ? ` ห้อง ${task.room_no}` : ''}`
      : '') ||
    notes.split('•')[0]?.trim() ||
    '-';

  const parenMatch = combined.match(/\(PC:\s*([^|)]+)\s*\|\s*FO:\s*([^)]+)\)/i);
  const notePc =
    (parenMatch ? parenMatch[1].trim() : '') ||
    extractFieldFromNotes(combined, 'AG(PC)') ||
    '';
  const noteFo =
    (parenMatch ? parenMatch[2].trim() : '') ||
    extractFieldFromNotes(combined, 'AG(FO)') ||
    '';

  const dbPc = task.ag_pc && task.ag_pc !== 'ไม่มี' ? task.ag_pc.trim() : '';
  const dbFo = task.ag_fo && task.ag_fo !== 'ไม่มี' ? task.ag_fo.trim() : '';

  const pc = dbPc || (notePc && notePc !== 'ไม่มี' ? notePc : null);
  const fo = dbFo || (noteFo && noteFo !== 'ไม่มี' ? noteFo : null);

  const primaryAgName =
    (task.agent_name || '').trim() ||
    pc ||
    fo ||
    extractFieldFromNotes(combined, 'AG') ||
    'ไม่ระบุ AG';

  const docIssuer = extractFieldFromNotes(combined, 'เอกสารที่ออก') || '-';
  const isRenewal =
    combined.includes('ต่อสัญญาเช่ารายปี') || combined.includes('ต่อสัญญาเช่า');

  const isCancelled =
    task.status === 'cancelled' || task.appt_status === 'ยกเลิก';

  const isDone =
    !isCancelled &&
    (task.status === 'completed' || task.appt_doc_status === 'ทำสัญญาเรียบร้อย');

  const stateLabel: 'ทำสัญญาแล้ว' | 'รอทำสัญญา' | 'ยกเลิก' = isCancelled
    ? 'ยกเลิก'
    : isDone
    ? 'ทำสัญญาแล้ว'
    : 'รอทำสัญญา';

  return {
    headerLine,
    primaryAgName,
    docIssuer,
    isRenewal,
    stateLabel,
  };
}

export default function QueueSummaryPage() {
  const router = useRouter();

  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [searchAg, setSearchAg] = useState<string>('');
  const [selectedAgFilter, setSelectedAgFilter] = useState<string>('ALL');
  const [payOnlyCompleted, setPayOnlyCompleted] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace('/login');
        return;
      }

      const { data: profile } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      const role = String(profile?.role || user.user_metadata?.role || '')
        .trim()
        .toLowerCase();

      if (!ALLOWED_ROLES.has(role)) {
        router.replace('/my-work');
        return;
      }

      const { data: tasksData, error } = await supabase
        .from('task_queue')
        .select('*')
        .order('created_at', { ascending: true });

      if (error) throw error;

      const rawTasks: Task[] = tasksData || [];
      const apptIds = Array.from(
        new Set(rawTasks.map((t) => t.appointment_id).filter(Boolean))
      ) as string[];

      let apptMap: Record<string, any> = {};
      if (apptIds.length > 0) {
        const { data: apptsData } = await supabase
          .from('appointments')
          .select('*')
          .in('id', apptIds);

        (apptsData || []).forEach((a: any) => {
          apptMap[a.id] = a;
        });
      }

      const enriched = rawTasks.map((t) => {
        const linked = t.appointment_id ? apptMap[t.appointment_id] : undefined;
        return {
          ...t,
          project_name: linked?.project_name ?? null,
          room_no: linked?.room_no ?? null,
          agent_name: linked?.agent_name ?? null,
          ag_pc: linked?.ag_pc ?? t.ag_pc ?? null,
          ag_fo: linked?.ag_fo ?? t.ag_fo ?? null,
          appt_notes: linked?.notes ?? null,
          appt_doc_status: linked?.doc_status ?? null,
          appt_status: linked?.status ?? null,
          appt_date: linked?.date ?? null,
        };
      });

      setAllTasks(enriched);
    } catch (err) {
      console.error('Error loading summary:', err);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    setSelectedMonth(buildMonthIso(new Date()));
    loadData();
  }, [loadData]);

  const report = useMemo(() => {
    const monthFiltered = selectedMonth
      ? allTasks.filter((t) => getTaskMonthIso(t) === selectedMonth)
      : allTasks;

    let newTotal = 0;
    let newDone = 0;
    let newPending = 0;
    let newCancelled = 0;

    let renewalTotal = 0;
    let renewalDone = 0;
    let renewalPending = 0;
    let renewalCancelled = 0;

    const agMap = new Map<string, AgSummaryRow>();
    const allItems: CaseDetailItem[] = [];

    monthFiltered.forEach((task) => {
      const meta = parseTaskMeta(task);
      const isNew = !meta.isRenewal;

      if (isNew) {
        newTotal += 1;
        if (meta.stateLabel === 'ทำสัญญาแล้ว') newDone += 1;
        else if (meta.stateLabel === 'รอทำสัญญา') newPending += 1;
        else newCancelled += 1;
      } else {
        renewalTotal += 1;
        if (meta.stateLabel === 'ทำสัญญาแล้ว') renewalDone += 1;
        else if (meta.stateLabel === 'รอทำสัญญา') renewalPending += 1;
        else renewalCancelled += 1;
      }

      if (meta.stateLabel !== 'ยกเลิก') {
        const agKey = meta.primaryAgName || 'ไม่ระบุ AG';
        if (!agMap.has(agKey)) {
          agMap.set(agKey, {
            agName: agKey,
            newCount: 0,
            renewalCount: 0,
            doneCount: 0,
            pendingCount: 0,
            totalCases: 0,
          });
        }
        const row = agMap.get(agKey)!;
        if (isNew) row.newCount += 1;
        else row.renewalCount += 1;

        if (meta.stateLabel === 'ทำสัญญาแล้ว') row.doneCount += 1;
        else row.pendingCount += 1;

        row.totalCases += 1;
      }

      allItems.push({
        id: task.id,
        projectRoom: meta.headerLine,
        agName: meta.primaryAgName,
        contractKind: isNew ? 'สัญญาใหม่' : 'ต่อสัญญา',
        stateLabel: meta.stateLabel,
        docIssuer: meta.docIssuer,
        dueDate: task.due_date || task.appt_date || '',
      });
    });

    const totalAllIssued = newTotal + renewalTotal;
    const totalDoneAll = newDone + renewalDone;
    const totalPendingAll = newPending + renewalPending;
    const totalCancelledAll = newCancelled + renewalCancelled;
    const totalActiveAll = totalDoneAll + totalPendingAll;

    const countableForFee = payOnlyCompleted ? totalDoneAll : totalActiveAll;
    const feeResult = calculateTieredContractFee(countableForFee);

    const q = searchAg.trim().toLowerCase();
    const agRows = Array.from(agMap.values())
      .filter((r) => (!q ? true : r.agName.toLowerCase().includes(q)))
      .sort((a, b) => b.totalCases - a.totalCases);

    const visibleItems = allItems.filter((item) => {
      if (selectedAgFilter !== 'ALL' && item.agName !== selectedAgFilter) return false;
      if (
        q &&
        !item.agName.toLowerCase().includes(q) &&
        !item.projectRoom.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return {
      newTotal,
      newDone,
      newPending,
      newCancelled,
      renewalTotal,
      renewalDone,
      renewalPending,
      renewalCancelled,
      totalAllIssued,
      totalDoneAll,
      totalPendingAll,
      totalCancelledAll,
      countableForFee,
      totalFee: feeResult.totalFee,
      feeBreakdown: feeResult.breakdown,
      agRows,
      visibleItems,
    };
  }, [allTasks, selectedMonth, searchAg, selectedAgFilter, payOnlyCompleted]);

  function handleExportCsv() {
    const headers = [
      'ลำดับ',
      'ชื่อเอเจ้นท์ (AG)',
      'สัญญาใหม่ (ฉบับ)',
      'ต่อสัญญา (ฉบับ)',
      'ทำสัญญาแล้ว (ฉบับ)',
      'รอทำสัญญา (ฉบับ)',
      'รวมทั้งหมด (เคส)',
    ];

    const csvLines = [
      headers.join(','),
      ...report.agRows.map((r, i) =>
        [
          i + 1,
          `"${r.agName.replace(/"/g, '""')}"`,
          r.newCount,
          r.renewalCount,
          r.doneCount,
          r.pendingCount,
          r.totalCases,
        ].join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `สรุปการออกสัญญา_${selectedMonth || 'ทั้งหมด'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-slate-900">
      {/* Header */}
      <header className="bg-[#0B2545] text-white border-b-4 border-[#E89D25] px-4 sm:px-6 py-4 shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#F5B041]">
              BHub Connect • รายงานฝ่ายออกสัญญา
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              สรุปการออกสัญญา &amp; ค่าออกสัญญาประจำเดือน
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-extrabold transition cursor-pointer"
            >
              📥 ดาวน์โหลด Excel (CSV)
            </button>
            <Link
              href="/queue"
              className="px-4 py-2.5 rounded-xl bg-[#E89D25] hover:bg-[#d88e19] text-[#0B2545] text-xs sm:text-sm font-extrabold transition"
            >
              ← กลับหน้าคิวงานธุรการ
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
        {/* แถบเลือกเดือน & ค้นหา AG */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#0B2545] mb-1">
                📅 ประจำเดือน ({formatThaiMonthLabel(selectedMonth)})
              </label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
              />
            </div>

            {selectedMonth ? (
              <button
                type="button"
                onClick={() => setSelectedMonth('')}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-bold text-slate-700 transition cursor-pointer"
              >
                ดูทุกเดือน
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSelectedMonth(buildMonthIso(new Date()))}
                className="px-3.5 py-2 rounded-xl border border-[#2596BE]/40 bg-sky-50 hover:bg-sky-100 text-xs sm:text-sm font-bold text-[#0B2545] transition cursor-pointer"
              >
                กลับมาเดือนปัจจุบัน
              </button>
            )}
          </div>

          <div className="w-full sm:w-80">
            <label className="block text-xs sm:text-sm font-bold text-[#0B2545] mb-1">
              ค้นหาชื่อเอเจ้นท์ (AG) / โครงการ
            </label>
            <input
              type="text"
              value={searchAg}
              onChange={(e) => setSearchAg(e.target.value)}
              placeholder="พิมพ์ชื่อ AG เพื่อดูจำนวนงาน..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
            />
          </div>
        </div>

        {/* การ์ดสรุป 4 ใบ (ดีไซน์เดิม: ขาว 3 ใบ + น้ำเงินเข้มขอบทอง 1 ใบ) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* ใบที่ 1: ทำสัญญาใหม่ */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="text-xs font-bold text-slate-600">ทำสัญญาใหม่</div>
              <div className="text-3xl font-extrabold text-[#2596BE] mt-1">
                {report.newTotal}{' '}
                <span className="text-xs font-semibold text-slate-500">ฉบับ</span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap gap-x-2.5 gap-y-1 text-[11px] font-bold">
              <span className="text-emerald-700">ทำสัญญาแล้ว {report.newDone}</span>
              <span className="text-amber-700">รอทำสัญญา {report.newPending}</span>
              <span className="text-rose-600">ยกเลิก {report.newCancelled}</span>
            </div>
          </div>

          {/* ใบที่ 2: ต่อสัญญา */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="text-xs font-bold text-slate-600">ต่อสัญญา</div>
              <div className="text-3xl font-extrabold text-[#D48817] mt-1">
                {report.renewalTotal}{' '}
                <span className="text-xs font-semibold text-slate-500">ฉบับ</span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap gap-x-2.5 gap-y-1 text-[11px] font-bold">
              <span className="text-emerald-700">ทำสัญญาแล้ว {report.renewalDone}</span>
              <span className="text-amber-700">รอทำสัญญา {report.renewalPending}</span>
              <span className="text-rose-600">ยกเลิก {report.renewalCancelled}</span>
            </div>
          </div>

          {/* ใบที่ 3: รวมออกสัญญาเดือนนี้ */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="text-xs font-bold text-slate-600">
                รวมของเดือนนี้มีการออกสัญญา
              </div>
              <div className="text-3xl font-extrabold text-emerald-700 mt-1">
                {report.totalAllIssued}{' '}
                <span className="text-xs font-semibold text-slate-500">ฉบับ</span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap gap-x-2.5 gap-y-1 text-[11px] font-bold">
              <span className="text-emerald-700">ทำสัญญาแล้ว {report.totalDoneAll}</span>
              <span className="text-amber-700">รอทำสัญญา {report.totalPendingAll}</span>
              <span className="text-rose-600">ยกเลิก {report.totalCancelledAll}</span>
            </div>
          </div>

          {/* ใบที่ 4: ยอดค่าออกสัญญา (สูตรขั้นบันได) */}
          <div className="bg-[#0B2545] text-white p-4 rounded-2xl border-b-4 border-[#E89D25] shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-[#F5B041]">
                  ยอดค่าออกสัญญา ({report.countableForFee} ฉบับ)
                </span>
              </div>
              <div className="text-3xl font-extrabold text-white mt-1">
                {report.totalFee.toLocaleString('en-US')}{' '}
                <span className="text-xs font-semibold text-sky-200">บาท</span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-white/15 space-y-1.5">
              <div className="text-[11px] text-sky-200 leading-snug">
                {report.feeBreakdown}
              </div>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#F5B041] cursor-pointer">
                <input
                  type="checkbox"
                  checked={payOnlyCompleted}
                  onChange={(e) => setPayOnlyCompleted(e.target.checked)}
                  className="rounded"
                />
                <span>นับเฉพาะฉบับที่ &quot;ทำสัญญาแล้ว&quot;</span>
              </label>
            </div>
          </div>
        </div>

        {/* ตารางสรุปรายชื่อ AG ดีไซน์หัวตารางน้ำเงินเข้ม + คอลัมน์รวมสีทอง */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#0B2545]">
                📊 สรุปยอดใช้บริการแยกตามเอเจ้นท์ ({formatThaiMonthLabel(selectedMonth)})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                เรทขั้นบันได: 1–30 ฉบับ (100 บ.) • 31–60 ฉบับ (150 บ.) • 61 ฉบับขึ้นไป (200 บ.)
              </p>
            </div>

            {selectedAgFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedAgFilter('ALL')}
                className="px-3.5 py-1.5 rounded-xl bg-amber-100 text-[#0B2545] text-xs font-extrabold border border-[#E89D25] w-fit cursor-pointer"
              >
                กำลังกรอง AG: {selectedAgFilter} (คลิกเพื่อดูทุกคน) ✕
              </button>
            )}
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">กำลังโหลดข้อมูลสรุป...</div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#0B2545] text-white border-b-2 border-[#E89D25]">
                    <th className="py-3 px-4 font-bold text-center w-16">ลำดับ</th>
                    <th className="py-3 px-4 font-bold">
                      พนักงาน (AG) — คลิกเพื่อกรองรายการห้อง
                    </th>
                    <th className="py-3 px-4 font-bold text-center">สัญญาใหม่ (ฉบับ)</th>
                    <th className="py-3 px-4 font-bold text-center">ต่อสัญญา (ฉบับ)</th>
                    <th className="py-3 px-4 font-bold text-center">ทำสัญญาแล้ว</th>
                    <th className="py-3 px-4 font-bold text-center">รอทำสัญญา</th>
                    <th className="py-3 px-4 font-bold text-center bg-[#E89D25] text-[#0B2545]">
                      รวมทั้งหมด (เคส)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.agRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        ไม่มีรายการของ AG ในเดือนที่เลือก
                      </td>
                    </tr>
                  ) : (
                    report.agRows.map((row, idx) => {
                      const isSelected = selectedAgFilter === row.agName;
                      return (
                        <tr
                          key={row.agName}
                          onClick={() =>
                            setSelectedAgFilter(isSelected ? 'ALL' : row.agName)
                          }
                          className={`cursor-pointer transition ${
                            isSelected ? 'bg-amber-50 font-semibold' : 'hover:bg-sky-50/40'
                          }`}
                        >
                          <td className="py-3 px-4 text-center text-slate-600">{idx + 1}</td>
                          <td className="py-3 px-4 font-bold text-[#0B2545]">
                            AG {row.agName}
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-[#2596BE]">
                            {row.newCount || '-'}
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-[#D48817]">
                            {row.renewalCount || '-'}
                          </td>
                          <td className="py-3 px-4 text-center font-semibold text-emerald-700">
                            {row.doneCount || '-'}
                          </td>
                          <td className="py-3 px-4 text-center font-semibold text-amber-700">
                            {row.pendingCount || '-'}
                          </td>
                          <td className="py-3 px-4 text-center font-extrabold text-[#0B2545] bg-amber-50/70">
                            {row.totalCases}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {report.agRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 font-extrabold text-[#0B2545] border-t-2 border-slate-300">
                      <td colSpan={2} className="py-3 px-4 text-right">
                        รวมทั้งหมด
                      </td>
                      <td className="py-3 px-4 text-center text-[#2596BE]">
                        {report.newTotal - report.newCancelled}
                      </td>
                      <td className="py-3 px-4 text-center text-[#D48817]">
                        {report.renewalTotal - report.renewalCancelled}
                      </td>
                      <td className="py-3 px-4 text-center text-emerald-700">
                        {report.totalDoneAll}
                      </td>
                      <td className="py-3 px-4 text-center text-amber-700">
                        {report.totalPendingAll}
                      </td>
                      <td className="py-3 px-4 text-center bg-[#E89D25]/30">
                        {report.totalDoneAll + report.totalPendingAll}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>

        {/* ตารางรายการห้องย่อย */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm sm:text-base font-extrabold text-[#0B2545]">
              รายการห้องทั้งหมดในเดือนนี้ ({report.visibleItems.length} ฉบับ)
            </h3>
            {selectedAgFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedAgFilter('ALL')}
                className="text-xs font-bold text-[#2596BE] hover:underline cursor-pointer"
              >
                แสดงทั้งหมด
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-100 text-[#0B2545] border-b border-slate-200">
                  <th className="py-2.5 px-4 font-bold">โครงการ / ห้อง</th>
                  <th className="py-2.5 px-4 font-bold">AG</th>
                  <th className="py-2.5 px-4 font-bold">ประเภท</th>
                  <th className="py-2.5 px-4 font-bold">สถานะ</th>
                  <th className="py-2.5 px-4 font-bold">วันที่นัด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.visibleItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      ไม่มีรายการในเดือนที่เลือก
                    </td>
                  </tr>
                ) : (
                  report.visibleItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-bold text-[#0B2545]">
                        {item.projectRoom}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">{item.agName}</td>
                      <td className="py-2.5 px-4">{item.contractKind}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            item.stateLabel === 'ทำสัญญาแล้ว'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.stateLabel === 'รอทำสัญญา'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {item.stateLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">{formatDisplayDate(item.dueDate)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
