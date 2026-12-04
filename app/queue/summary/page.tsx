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
  const [loading, setLoading] = useState<boolean>(true);

  // เรทค่าออกสัญญา (บาท/ฉบับ) — ตั้งค่าได้บนหน้าจอ
  const [rateNewContract, setRateNewContract] = useState<number>(0);
  const [rateRenewalContract, setRateRenewalContract] = useState<number>(0);
  const [payOnlyCompleted, setPayOnlyCompleted] = useState<boolean>(true);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('bhub_queue_simple_rates');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (typeof parsed.newRate === 'number') setRateNewContract(parsed.newRate);
          if (typeof parsed.renewalRate === 'number') setRateRenewalContract(parsed.renewalRate);
          if (typeof parsed.payOnlyCompleted === 'boolean') {
            setPayOnlyCompleted(parsed.payOnlyCompleted);
          }
        }
      } catch {
        // ignore
      }
    }
  }, []);

  function saveRateSettings(
    nextNewRate: number,
    nextRenewalRate: number,
    nextPayOnlyCompleted: boolean
  ) {
    const cleanNew = Number.isFinite(nextNewRate) && nextNewRate >= 0 ? nextNewRate : 0;
    const cleanRen =
      Number.isFinite(nextRenewalRate) && nextRenewalRate >= 0 ? nextRenewalRate : 0;
    setRateNewContract(cleanNew);
    setRateRenewalContract(cleanRen);
    setPayOnlyCompleted(nextPayOnlyCompleted);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(
          'bhub_queue_simple_rates',
          JSON.stringify({
            newRate: cleanNew,
            renewalRate: cleanRen,
            payOnlyCompleted: nextPayOnlyCompleted,
          })
        );
      } catch {
        // ignore
      }
    }
  }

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

    // ภาพรวม: ทำสัญญาใหม่
    let newTotal = 0;
    let newDone = 0;
    let newPending = 0;
    let newCancelled = 0;

    // ภาพรวม: ต่อสัญญา
    let renewalTotal = 0;
    let renewalDone = 0;
    let renewalPending = 0;
    let renewalCancelled = 0;

    // ยอดค่าออกสัญญา
    let paidNewCount = 0;
    let paidRenewalCount = 0;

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

      const qualifiesForPay = payOnlyCompleted
        ? meta.stateLabel === 'ทำสัญญาแล้ว'
        : meta.stateLabel !== 'ยกเลิก';

      if (qualifiesForPay) {
        if (isNew) paidNewCount += 1;
        else paidRenewalCount += 1;
      }

      // สรุปยอดตาม AG (นับเคสที่ไม่ถูกยกเลิก)
      if (meta.stateLabel !== 'ยกเลิก') {
        const agKey = meta.primaryAgName || 'ไม่ระบุ AG';
        if (!agMap.has(agKey)) {
          agMap.set(agKey, {
            agName: agKey,
            newCount: 0,
            renewalCount: 0,
            totalCases: 0,
          });
        }
        const row = agMap.get(agKey)!;
        if (isNew) row.newCount += 1;
        else row.renewalCount += 1;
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

    const totalContractIssued = newTotal + renewalTotal;
    const totalContractFee =
      paidNewCount * rateNewContract + paidRenewalCount * rateRenewalContract;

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
      totalContractIssued,
      paidNewCount,
      paidRenewalCount,
      totalContractFee,
      agRows,
      visibleItems,
    };
  }, [
    allTasks,
    selectedMonth,
    searchAg,
    selectedAgFilter,
    rateNewContract,
    rateRenewalContract,
    payOnlyCompleted,
  ]);

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-slate-900">
      {/* Header */}
      <header className="bg-[#0B2545] text-white border-b-4 border-[#E89D25] px-4 sm:px-6 py-4 shadow-xs">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#F5B041]">
              BHub Connect • สรุปการออกสัญญาประจำเดือน
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              สรุปยอดออกสัญญา &amp; ค่าออกสัญญา
            </h1>
          </div>

          <Link
            href="/queue"
            className="px-4 py-2.5 rounded-xl bg-[#E89D25] hover:bg-[#d88e19] text-[#0B2545] text-xs sm:text-sm font-extrabold transition"
          >
            ← กลับหน้าคิวงานธุรการ
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5">
        {/* แถบเลือกเดือน */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-wrap items-end justify-between gap-3">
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

          <div className="text-xs sm:text-sm font-bold text-[#0B2545]">
            รวมของเดือนนี้มีการออกสัญญา{' '}
            <span className="text-lg font-extrabold text-[#2596BE]">
              {report.totalContractIssued}
            </span>{' '}
            ฉบับ
          </div>
        </div>

        {/* ภาพรวม */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
          <h2 className="text-lg font-extrabold text-[#0B2545] border-b border-slate-100 pb-2">
            ภาพรวม ({formatThaiMonthLabel(selectedMonth)})
          </h2>

          {loading ? (
            <div className="py-4 text-sm text-slate-500">กำลังโหลดข้อมูล...</div>
          ) : (
            <div className="space-y-3 text-sm sm:text-base font-bold text-slate-900">
              <div className="p-3.5 rounded-xl bg-sky-50/80 border border-[#2596BE]/30 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-[#0B2545] font-extrabold">ทำสัญญาใหม่</span>
                <span className="text-[#2596BE] font-extrabold">{report.newTotal} ฉบับ</span>
                <span className="text-slate-400">/</span>
                <span className="text-emerald-700">ทำสัญญาแล้ว {report.newDone} ฉบับ</span>
                <span className="text-amber-700">รอทำสัญญา {report.newPending} ฉบับ</span>
                <span className="text-rose-700">ยกเลิก {report.newCancelled} ฉบับ</span>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/80 border border-[#E89D25]/40 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-[#0B2545] font-extrabold">ต่อสัญญา</span>
                <span className="text-[#D48817] font-extrabold">{report.renewalTotal} ฉบับ</span>
                <span className="text-slate-400">/</span>
                <span className="text-emerald-700">ทำสัญญาแล้ว {report.renewalDone} ฉบับ</span>
                <span className="text-amber-700">รอทำสัญญา {report.renewalPending} ฉบับ</span>
                <span className="text-rose-700">ยกเลิก {report.renewalCancelled} ฉบับ</span>
              </div>

              <div className="pt-2 text-base sm:text-lg font-extrabold text-[#0B2545]">
                รวมของเดือนนี้มีการออกสัญญา{' '}
                <span className="text-[#2596BE]">{report.totalContractIssued}</span> ฉบับ
              </div>
            </div>
          )}
        </div>

        {/* สรุปยอดแยกตาม AG */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-lg font-extrabold text-[#0B2545]">
              สรุปยอดแยกตาม AG
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {selectedAgFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedAgFilter('ALL')}
                  className="px-3 py-1.5 rounded-xl bg-amber-100 text-[#0B2545] text-xs font-extrabold border border-[#E89D25] cursor-pointer"
                >
                  กรอง: {selectedAgFilter} ✕
                </button>
              )}
              <input
                type="text"
                value={searchAg}
                onChange={(e) => setSearchAg(e.target.value)}
                placeholder="ค้นหาชื่อ AG..."
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
              />
            </div>
          </div>

          {report.agRows.length === 0 ? (
            <div className="text-sm text-slate-500 py-3">ไม่มีรายการเคสของ AG ในเดือนที่เลือก</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {report.agRows.map((row) => {
                const isSelected = selectedAgFilter === row.agName;
                return (
                  <button
                    key={row.agName}
                    type="button"
                    onClick={() => setSelectedAgFilter(isSelected ? 'ALL' : row.agName)}
                    className={`flex items-center justify-between px-4 py-3 rounded-xl border text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50 border-[#E89D25] ring-2 ring-[#E89D25]/30'
                        : 'bg-slate-50/70 border-slate-200 hover:bg-sky-50/70'
                    }`}
                  >
                    <div>
                      <div className="text-sm sm:text-base font-extrabold text-[#0B2545]">
                        AG {row.agName}
                      </div>
                      <div className="text-xs text-slate-500">
                        สัญญาใหม่ {row.newCount} • ต่อสัญญา {row.renewalCount}
                      </div>
                    </div>
                    <div className="text-base sm:text-lg font-extrabold text-[#2596BE]">
                      {row.totalCases} เคส
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* สรุปยอดค่าออกสัญญา */}
        <div className="bg-[#0B2545] text-white rounded-2xl border-b-4 border-[#E89D25] p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-lg font-extrabold text-[#F5B041]">
              สรุปยอดค่าออกสัญญา
            </h2>
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-sky-100 cursor-pointer">
              <input
                type="checkbox"
                checked={payOnlyCompleted}
                onChange={(e) =>
                  saveRateSettings(rateNewContract, rateRenewalContract, e.target.checked)
                }
                className="rounded"
              />
              <span>คิดเฉพาะเคสที่ &quot;ทำสัญญาแล้ว&quot;</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-sky-200 mb-1">
                ค่าออกสัญญาใหม่ (บาท / ฉบับ)
              </label>
              <input
                type="number"
                min={0}
                value={rateNewContract || ''}
                onChange={(e) =>
                  saveRateSettings(
                    Number(e.target.value),
                    rateRenewalContract,
                    payOnlyCompleted
                  )
                }
                placeholder="0"
                className="w-full px-3.5 py-2 rounded-xl bg-white text-[#0B2545] font-extrabold text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-sky-200 mb-1">
                ค่าต่อสัญญา (บาท / ฉบับ)
              </label>
              <input
                type="number"
                min={0}
                value={rateRenewalContract || ''}
                onChange={(e) =>
                  saveRateSettings(
                    rateNewContract,
                    Number(e.target.value),
                    payOnlyCompleted
                  )
                }
                placeholder="0"
                className="w-full px-3.5 py-2 rounded-xl bg-white text-[#0B2545] font-extrabold text-sm"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-white/15 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
            <div className="text-xs sm:text-sm text-sky-200">
              คิดจาก: สัญญาใหม่ {report.paidNewCount} ฉบับ × {rateNewContract.toLocaleString('en-US')} บาท + ต่อสัญญา{' '}
              {report.paidRenewalCount} ฉบับ × {rateRenewalContract.toLocaleString('en-US')} บาท
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-[#F5B041]">
              ยอดค่าออกสัญญาเท่ากับ {report.totalContractFee.toLocaleString('en-US')} บาท
            </div>
          </div>
        </div>

        {/* รายการห้องย่อยสำหรับตรวจสอบ */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm sm:text-base font-extrabold text-[#0B2545]">
              รายการห้องในเดือนนี้ ({report.visibleItems.length} ฉบับ)
            </h3>
            {selectedAgFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedAgFilter('ALL')}
                className="text-xs font-bold text-[#2596BE] hover:underline cursor-pointer"
              >
                ดูทั้งหมด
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
