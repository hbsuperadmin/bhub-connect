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
  field_officer?: string | null;
  assign_status?: string | null;
  appt_notes?: string | null;
  appt_doc_status?: string | null;
  appt_status?: string | null;
  appt_date?: string | null;
  project_name?: string | null;
  room_no?: string | null;
}

type ContractProgressState =
  | 'เซ็นสัญญาเรียบร้อย'
  | 'ออกสัญญาแล้ว'
  | 'รอออกสัญญา'
  | 'ยกเลิก';

interface CountedCaseDetail {
  id: string;
  projectRoom: string;
  agName: string;
  fieldOfficer: string;
  contractKind: 'สัญญาใหม่' | 'ต่อสัญญา';
  progressState: ContractProgressState;
  signingDate: string;
}

interface AgSummaryRow {
  agName: string;
  newCount: number;
  renewalCount: number;
  issuedCount: number;
  signedDoneCount: number;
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

function getSigningMonthIso(task: Task): string {
  if (task.appt_date && task.appt_date.length >= 7) {
    return task.appt_date.slice(0, 7);
  }
  if (task.due_date && task.due_date.length >= 7) {
    return task.due_date.slice(0, 7);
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

function formatAgDisplayName(rawName: string): string {
  const trimmed = String(rawName || '').trim();
  if (!trimmed || trimmed === 'ไม่ระบุ AG') return 'ไม่ระบุ AG';
  return trimmed.replace(/^(ag\s*)+/i, 'AG ');
}

function extractFieldFromNotes(notes: string, label: string): string | null {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`${escaped}:\\s*([^|•\\]\\)\\n]+)`, 'i');
  const match = notes.match(regex);
  return match ? match[1].trim() : null;
}

// สูตรคำนวณค่าออกสัญญาแบบขั้นบันได (=IFS(...))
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

  const fieldOfficer =
    (task.field_officer && task.field_officer !== 'ไม่ลงภาคสนาม'
      ? task.field_officer.trim()
      : '') || '-';

  const isRenewal =
    combined.includes('ต่อสัญญาเช่ารายปี') || combined.includes('ต่อสัญญาเช่า');

  const isCancelled =
    task.status === 'cancelled' || task.appt_status === 'ยกเลิก';

  const isSignedConfirmed =
    !isCancelled &&
    (task.appt_doc_status === 'ทำสัญญาเรียบร้อย' ||
      task.appt_status === 'เสร็จสิ้น' ||
      task.appt_status === 'ทำสัญญาเรียบร้อย' ||
      combined.includes('เซ็นสัญญาเรียบร้อย') ||
      combined.includes('ปิดจ๊อบเอกสาร'));

  const isIssuedByAdmin =
    !isCancelled &&
    !isSignedConfirmed &&
    (task.status === 'completed' ||
      task.appt_doc_status === 'เอกสารครบพร้อมทำสัญญา' ||
      combined.includes('ออกสัญญาเสร็จ'));

  const progressState: ContractProgressState = isCancelled
    ? 'ยกเลิก'
    : isSignedConfirmed
    ? 'เซ็นสัญญาเรียบร้อย'
    : isIssuedByAdmin
    ? 'ออกสัญญาแล้ว'
    : 'รอออกสัญญา';

  return {
    headerLine,
    primaryAgName,
    fieldOfficer,
    isRenewal,
    progressState,
    signingDate: task.appt_date || task.due_date || '',
  };
}

export default function QueueSummaryPage() {
  const router = useRouter();

  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [searchAg, setSearchAg] = useState<string>('');
  const [selectedAgFilter, setSelectedAgFilter] = useState<string>('ALL');
  const [strictSignedOnly, setStrictSignedOnly] = useState<boolean>(true);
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
          field_officer: linked?.field_officer ?? null,
          assign_status: linked?.assign_status ?? null,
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
      ? allTasks.filter((t) => getSigningMonthIso(t) === selectedMonth)
      : allTasks;

    const agMap = new Map<string, AgSummaryRow>();
    const allItems: CountedCaseDetail[] = [];

    let totalNewCounted = 0;
    let totalRenewalCounted = 0;
    let totalSignedConfirmed = 0;
    let totalIssued = 0;
    let totalCancelled = 0;

    monthFiltered.forEach((task) => {
      const meta = parseTaskMeta(task);
      const isNew = !meta.isRenewal;
      const normalizedAg = formatAgDisplayName(meta.primaryAgName);

      if (meta.progressState === 'ยกเลิก') {
        totalCancelled += 1;
      } else if (meta.progressState === 'เซ็นสัญญาเรียบร้อย') {
        totalSignedConfirmed += 1;
        totalIssued += 1;
      } else if (meta.progressState === 'ออกสัญญาแล้ว') {
        totalIssued += 1;
      }

      const qualifiesForSummary =
        meta.progressState !== 'ยกเลิก' &&
        (strictSignedOnly
          ? meta.progressState === 'เซ็นสัญญาเรียบร้อย'
          : meta.progressState === 'เซ็นสัญญาเรียบร้อย' ||
            meta.progressState === 'ออกสัญญาแล้ว');

      if (qualifiesForSummary) {
        if (isNew) totalNewCounted += 1;
        else totalRenewalCounted += 1;

        if (!agMap.has(normalizedAg)) {
          agMap.set(normalizedAg, {
            agName: normalizedAg,
            newCount: 0,
            renewalCount: 0,
            issuedCount: 0,
            signedDoneCount: 0,
            totalCases: 0,
          });
        }
        const row = agMap.get(normalizedAg)!;
        if (isNew) row.newCount += 1;
        else row.renewalCount += 1;

        if (meta.progressState === 'เซ็นสัญญาเรียบร้อย') {
          row.signedDoneCount += 1;
          row.issuedCount += 1;
        } else if (meta.progressState === 'ออกสัญญาแล้ว') {
          row.issuedCount += 1;
        }

        row.totalCases += 1;
      }

      allItems.push({
        id: task.id,
        projectRoom: meta.headerLine,
        agName: normalizedAg,
        fieldOfficer: meta.fieldOfficer,
        contractKind: isNew ? 'สัญญาใหม่' : 'ต่อสัญญา',
        progressState: meta.progressState,
        signingDate: meta.signingDate,
      });
    });

    const totalCasesCounted = totalNewCounted + totalRenewalCounted;
    const feeResult = calculateTieredContractFee(totalCasesCounted);

    const q = searchAg.trim().toLowerCase();
    const rows = Array.from(agMap.values())
      .filter((r) => (!q ? true : r.agName.toLowerCase().includes(q)))
      .sort((a, b) => b.totalCases - a.totalCases);

    const visibleCases = allItems.filter((c) => {
      if (selectedAgFilter !== 'ALL' && c.agName !== selectedAgFilter) return false;
      if (
        q &&
        !c.agName.toLowerCase().includes(q) &&
        !c.projectRoom.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return {
      rows,
      visibleCases,
      totalNewCounted,
      totalRenewalCounted,
      totalCasesCounted,
      totalSignedConfirmed,
      totalIssued,
      totalCancelled,
      totalFee: feeResult.totalFee,
      feeBreakdown: feeResult.breakdown,
    };
  }, [allTasks, selectedMonth, searchAg, selectedAgFilter, strictSignedOnly]);

  function handleExportCsv() {
    const headers = [
      'ลำดับ',
      'ชื่อเอเจ้นท์ (AG)',
      'สัญญาใหม่ (ฉบับ)',
      'ต่อสัญญา (ฉบับ)',
      'ออกสัญญาแล้ว (ฉบับ)',
      'เซ็นสัญญาเรียบร้อย (ฉบับ)',
      'รวมทั้งหมด (ฉบับ)',
    ];

    const csvLines = [
      headers.join(','),
      ...report.rows.map((r, i) =>
        [
          i + 1,
          `"${r.agName.replace(/"/g, '""')}"`,
          r.newCount,
          r.renewalCount,
          r.issuedCount,
          r.signedDoneCount,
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
    a.download = `สรุปการทำสัญญา_${selectedMonth || 'ทั้งหมด'}.csv`;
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
              BHub Connect • สรุปการทำสัญญาตามวันทำสัญญา
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              สรุปจำนวนสัญญา &amp; ยอดคำนวณค่าออกสัญญา
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-extrabold transition cursor-pointer whitespace-nowrap"
            >
              📥 ดาวน์โหลด Excel (CSV)
            </button>
            <Link
              href="/queue"
              className="px-4 py-2.5 rounded-xl bg-[#E89D25] hover:bg-[#d88e19] text-[#0B2545] text-xs sm:text-sm font-extrabold transition whitespace-nowrap"
            >
              ← กลับหน้าคิวงานธุรการ
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
        {/* แถบตัวกรองวันทำสัญญา (รายเดือน) & ค้นหา AG */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#0B2545] mb-1.5">
                📅 เดือนของวันทำสัญญา ({formatThaiMonthLabel(selectedMonth)})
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
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-bold text-slate-700 transition cursor-pointer whitespace-nowrap"
              >
                ดูทุกเดือน
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSelectedMonth(buildMonthIso(new Date()))}
                className="px-3.5 py-2 rounded-xl border border-[#2596BE]/40 bg-sky-50 hover:bg-sky-100 text-xs sm:text-sm font-bold text-[#0B2545] transition cursor-pointer whitespace-nowrap"
              >
                กลับมาเดือนปัจจุบัน
              </button>
            )}
          </div>

          <div className="w-full sm:w-80">
            <label className="block text-xs sm:text-sm font-bold text-[#0B2545] mb-1.5">
              ค้นหาชื่อเอเจ้นท์ (AG)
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

        {/* เงื่อนไขการนับยอด */}
        <div className="bg-amber-50/70 border border-[#E89D25]/70 rounded-2xl px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs sm:text-sm text-[#0B2545]">
          <div className="space-y-1 leading-relaxed">
            <div>
              <strong>อิงตามวันทำสัญญา:</strong> ออกสัญญาแล้ว{' '}
              <span className="font-extrabold text-[#0B2545]">{report.totalIssued}</span> ฉบับ •
              เซ็นสัญญาเรียบร้อย{' '}
              <span className="font-extrabold text-emerald-700">{report.totalSignedConfirmed}</span> ฉบับ •
              ยกเลิก{' '}
              <span className="font-extrabold text-rose-700">{report.totalCancelled}</span> ฉบับ
            </div>
            <div className="text-xs text-slate-600">
              * กรณีเคสถูกยกเลิกจะไม่นับเป็นผลงานออกสัญญาจริง แม้ธุรการจะเคยร่างสัญญาไว้แล้วก็ตาม
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-300 font-bold text-xs cursor-pointer shrink-0 whitespace-nowrap">
            <input
              type="checkbox"
              checked={strictSignedOnly}
              onChange={(e) => setStrictSignedOnly(e.target.checked)}
              className="rounded"
            />
            <span>นับยอดคำนวณเฉพาะที่ &quot;เซ็นสัญญาเรียบร้อย&quot;</span>
          </label>
        </div>

        {/* การ์ดสรุป 4 ใบ: สัญญาใหม่ / ต่อสัญญา / ออกสัญญาแล้ว / ยอดคำนวณค่าออกสัญญา */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="text-xs sm:text-sm font-bold text-slate-600">
              สัญญาใหม่
            </div>
            <div className="text-3xl font-extrabold text-[#2596BE] mt-2">
              {report.totalNewCounted}{' '}
              <span className="text-sm font-semibold text-slate-500">ฉบับ</span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="text-xs sm:text-sm font-bold text-slate-600">
              ต่อสัญญา
            </div>
            <div className="text-3xl font-extrabold text-[#D48817] mt-2">
              {report.totalRenewalCounted}{' '}
              <span className="text-sm font-semibold text-slate-500">ฉบับ</span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="text-xs sm:text-sm font-bold text-slate-600">
              จำนวนสัญญาที่ออกสัญญาแล้ว
            </div>
            <div className="text-3xl font-extrabold text-emerald-700 mt-2">
              {report.totalIssued}{' '}
              <span className="text-sm font-semibold text-slate-500">ฉบับ</span>
            </div>
            <div className="text-[11px] font-semibold text-slate-500 mt-1">
              นับคำนวณ {report.totalCasesCounted} ฉบับ
            </div>
          </div>

          <div className="bg-[#0B2545] text-white p-5 rounded-2xl border-b-4 border-[#E89D25] shadow-2xs flex flex-col justify-between">
            <div>
              <div className="text-xs sm:text-sm font-bold text-[#F5B041]">
                ยอดคำนวณค่าออกสัญญา
              </div>
              <div className="text-3xl font-extrabold text-white mt-2">
                {report.totalFee.toLocaleString('en-US')}{' '}
                <span className="text-sm font-semibold text-sky-200">บาท</span>
              </div>
            </div>
            <div className="text-[11px] text-sky-200 mt-2 leading-snug">
              {report.feeBreakdown}
            </div>
          </div>
        </div>

        {/* ตารางสรุปแยกตามรายชื่อ AG */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#0B2545]">
                สรุปจำนวนใช้บริการแยกตามรายชื่อ AG ({report.rows.length} ท่าน)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                เรทขั้นบันได: 1–30 ฉบับ (100 บ.) • 31–60 ฉบับ (150 บ.) • 61 ฉบับขึ้นไป (200 บ.)
              </p>
            </div>
            {selectedAgFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedAgFilter('ALL')}
                className="px-3 py-1 rounded-full bg-amber-100 text-[#0B2545] text-xs font-extrabold border border-[#E89D25] cursor-pointer whitespace-nowrap"
              >
                กำลังกรองเฉพาะ: {selectedAgFilter} (แสดงทั้งหมด ✕)
              </button>
            )}
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">กำลังโหลดข้อมูลสรุป...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#0B2545] text-white border-b-2 border-[#E89D25]">
                    <th className="py-3.5 px-4 font-bold text-center w-16 whitespace-nowrap">ลำดับ</th>
                    <th className="py-3.5 px-4 font-bold whitespace-nowrap">ชื่อเอเจ้นท์ (AG)</th>
                    <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap">สัญญาใหม่ (ฉบับ)</th>
                    <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap">ต่อสัญญา (ฉบับ)</th>
                    <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap">ออกสัญญาแล้ว</th>
                    <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap">เซ็นสัญญาเรียบร้อย</th>
                    <th className="py-3.5 px-4 font-bold text-center bg-[#E89D25] text-[#0B2545] whitespace-nowrap">
                      รวมทั้งหมด (ฉบับ)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        ไม่พบรายการตามเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  ) : (
                    report.rows.map((row, idx) => {
                      const isSelected = selectedAgFilter === row.agName;
                      return (
                        <tr
                          key={row.agName}
                          onClick={() =>
                            setSelectedAgFilter(isSelected ? 'ALL' : row.agName)
                          }
                          className={`cursor-pointer transition ${
                            isSelected ? 'bg-amber-50' : 'hover:bg-sky-50/50'
                          }`}
                        >
                          <td className="py-3.5 px-4 text-center text-slate-500 font-semibold whitespace-nowrap">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-[#0B2545] leading-snug max-w-[260px]">
                            {row.agName}
                          </td>
                          <td className="py-3.5 px-4 text-center font-bold text-[#2596BE] whitespace-nowrap">
                            {row.newCount}
                          </td>
                          <td className="py-3.5 px-4 text-center font-bold text-[#D48817] whitespace-nowrap">
                            {row.renewalCount}
                          </td>
                          <td className="py-3.5 px-4 text-center font-semibold text-slate-700 whitespace-nowrap">
                            {row.issuedCount}
                          </td>
                          <td className="py-3.5 px-4 text-center font-semibold text-emerald-700 whitespace-nowrap">
                            {row.signedDoneCount}
                          </td>
                          <td className="py-3.5 px-4 text-center font-extrabold text-[#0B2545] bg-amber-50/70 whitespace-nowrap">
                            {row.totalCases}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {report.rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 font-extrabold text-[#0B2545] border-t-2 border-slate-300">
                      <td colSpan={2} className="py-3.5 px-4 text-right whitespace-nowrap">
                        รวมทั้งหมด
                      </td>
                      <td className="py-3.5 px-4 text-center text-[#2596BE] whitespace-nowrap">
                        {report.totalNewCounted}
                      </td>
                      <td className="py-3.5 px-4 text-center text-[#D48817] whitespace-nowrap">
                        {report.totalRenewalCounted}
                      </td>
                      <td className="py-3.5 px-4 text-center text-slate-700 whitespace-nowrap">
                        {report.totalIssued}
                      </td>
                      <td className="py-3.5 px-4 text-center text-emerald-700 whitespace-nowrap">
                        {report.totalSignedConfirmed}
                      </td>
                      <td className="py-3.5 px-4 text-center bg-[#E89D25]/30 whitespace-nowrap">
                        {report.totalCasesCounted}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>

        {/* รายชื่อห้องย่อยเพื่อตรวจสอบสถานะจริงของแต่ละเคส */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#0B2545]">
              รายการห้องในเดือนนี้ ({report.visibleCases.length} รายการ)
            </h2>
            <span className="text-xs text-slate-500">
              คลิกชื่อ AG ในตารางด้านบนเพื่อกรองดูเฉพาะรายคนได้
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-100 text-[#0B2545] border-b border-slate-200">
                  <th className="py-3.5 px-4 font-bold whitespace-nowrap">โครงการ / ห้อง</th>
                  <th className="py-3.5 px-4 font-bold whitespace-nowrap">ชื่อเอเจ้นท์ (AG)</th>
                  <th className="py-3.5 px-4 font-bold whitespace-nowrap">ภาคสนาม</th>
                  <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap">ประเภท</th>
                  <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap">สถานะ</th>
                  <th className="py-3.5 px-4 font-bold whitespace-nowrap">วันทำสัญญา</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.visibleCases.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      ไม่มีรายการห้องในเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  report.visibleCases.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50 transition">
                      <td className="py-3.5 px-4 font-bold text-[#0B2545] leading-snug max-w-[300px]">
                        {c.projectRoom}
                      </td>
                      <td className="py-3.5 px-4 font-semibold leading-snug max-w-[200px]">
                        {c.agName}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {c.fieldOfficer}
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
                            c.contractKind === 'สัญญาใหม่'
                              ? 'bg-sky-100 text-[#0B2545]'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {c.contractKind}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
                            c.progressState === 'เซ็นสัญญาเรียบร้อย'
                              ? 'bg-emerald-100 text-emerald-800'
                              : c.progressState === 'ออกสัญญาแล้ว'
                              ? 'bg-sky-100 text-[#0B2545]'
                              : c.progressState === 'ยกเลิก'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {c.progressState}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 font-medium whitespace-nowrap">
                        {formatDisplayDate(c.signingDate)}
                      </td>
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
