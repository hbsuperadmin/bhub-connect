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

interface CountedCaseDetail {
  id: string;
  projectRoom: string;
  agName: string;
  assetGroup: 'ทรัพย์ Shop' | 'ทรัพย์นอก Shop';
  contractKind: 'สัญญาใหม่' | 'ต่อสัญญา';
  isCarryOver: boolean;
  docIssuer: string;
  dueDate: string;
  rate: number;
}

interface AgSummaryRow {
  agName: string;
  shopNew: number;
  shopRenewal: number;
  nonShopNew: number;
  nonShopRenewal: number;
  carryOverPrevMonth: number;
  totalNew: number;
  totalRenewal: number;
  totalCases: number;
  estimatedPay: number;
  remarks: string[];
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
  if (task.completed_at && task.completed_at.length >= 7 && task.status === 'completed') {
    return task.completed_at.slice(0, 7);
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

  const adminAssignee = extractFieldFromNotes(combined, 'ธุรการรับงาน') || '';
  const docIssuer = extractFieldFromNotes(combined, 'เอกสารที่ออก') || '-';
  const assetGroupTag = extractFieldFromNotes(combined, 'กลุ่มทรัพย์');
  const isShopAsset = assetGroupTag === 'ทรัพย์ Shop';
  const isCarryOver = combined.includes('[ตกเบิกเดือนก่อน]');
  const isRenewal =
    combined.includes('ต่อสัญญาเช่ารายปี') || combined.includes('ต่อสัญญาเช่า');

  return {
    headerLine,
    primaryAgName,
    adminAssignee,
    pc,
    fo,
    docIssuer,
    isShopAsset,
    isCarryOver,
    isRenewal,
  };
}

export default function QueueCompensationSummaryPage() {
  const router = useRouter();

  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [searchAg, setSearchAg] = useState<string>('');
  const [selectedAgFilter, setSelectedAgFilter] = useState<string>('ALL');
  const [userName, setUserName] = useState<string>('ธุรการ');
  const [loading, setLoading] = useState<boolean>(true);
  const [showRateEditor, setShowRateEditor] = useState<boolean>(false);

  const [rateShopNew, setRateShopNew] = useState<number>(0);
  const [rateShopRenewal, setRateShopRenewal] = useState<number>(0);
  const [rateNonShopNew, setRateNonShopNew] = useState<number>(0);
  const [rateNonShopRenewal, setRateNonShopRenewal] = useState<number>(0);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const savedRates = localStorage.getItem('bhub_admin_comp_rates');
        if (savedRates) {
          const parsed = JSON.parse(savedRates);
          if (typeof parsed.shopNew === 'number') setRateShopNew(parsed.shopNew);
          if (typeof parsed.shopRenewal === 'number') setRateShopRenewal(parsed.shopRenewal);
          if (typeof parsed.nonShopNew === 'number') setRateNonShopNew(parsed.nonShopNew);
          if (typeof parsed.nonShopRenewal === 'number') setRateNonShopRenewal(parsed.nonShopRenewal);
        }
      } catch {
        // ignore
      }
    }
  }, []);

  function updateCompRate(
    field: 'shopNew' | 'shopRenewal' | 'nonShopNew' | 'nonShopRenewal',
    val: number
  ) {
    const cleanVal = Number.isFinite(val) && val >= 0 ? val : 0;
    const nextRates = {
      shopNew: field === 'shopNew' ? cleanVal : rateShopNew,
      shopRenewal: field === 'shopRenewal' ? cleanVal : rateShopRenewal,
      nonShopNew: field === 'nonShopNew' ? cleanVal : rateNonShopNew,
      nonShopRenewal: field === 'nonShopRenewal' ? cleanVal : rateNonShopRenewal,
    };
    setRateShopNew(nextRates.shopNew);
    setRateShopRenewal(nextRates.shopRenewal);
    setRateNonShopNew(nextRates.nonShopNew);
    setRateNonShopRenewal(nextRates.nonShopRenewal);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('bhub_admin_comp_rates', JSON.stringify(nextRates));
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
        .select('name, full_name, role')
        .eq('id', user.id)
        .maybeSingle();

      const role = String(profile?.role || user.user_metadata?.role || '')
        .trim()
        .toLowerCase();

      if (!ALLOWED_ROLES.has(role)) {
        router.replace('/my-work');
        return;
      }

      setUserName(
        profile?.full_name ||
          profile?.name ||
          user.email?.split('@')[0] ||
          'ธุรการ'
      );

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
      console.error('Error loading compensation summary:', err);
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

    const agMap = new Map<string, AgSummaryRow>();
    const countedCases: CountedCaseDetail[] = [];

    let totalNewAll = 0;
    let totalRenewalAll = 0;
    let totalShopNewAll = 0;
    let totalShopRenewalAll = 0;
    let totalNonShopNewAll = 0;
    let totalNonShopRenewalAll = 0;
    let totalCarryOverAll = 0;
    let totalEstimatedPayAll = 0;
    let excludedSelfAgentCount = 0;
    let excludedUnfinishedCount = 0;

    monthFiltered.forEach((task) => {
      const isCancelled =
        task.status === 'cancelled' || task.appt_status === 'ยกเลิก';
      if (isCancelled) return;

      // เงื่อนไข 1: จ่ายต่อเมื่อทำสัญญาเรียบร้อยแล้วเท่านั้น
      const isCompleted =
        task.status === 'completed' ||
        task.appt_doc_status === 'ทำสัญญาเรียบร้อย';
      if (!isCompleted) {
        excludedUnfinishedCount += 1;
        return;
      }

      const meta = parseTaskMeta(task);
      const adminNameLower = (meta.adminAssignee || userName || '')
        .trim()
        .toLowerCase();

      const candidateAgLower = [
        task.agent_name,
        task.ag_pc,
        task.ag_fo,
        meta.primaryAgName,
      ]
        .filter(Boolean)
        .map((s) => String(s).trim().toLowerCase())
        .filter((s) => s && s !== 'ไม่มี' && s !== 'ไม่ระบุ ag');

      // เงื่อนไข 2: กรณีที่เป็นแอดมินรับงานเอเจ้นท์เอง ไม่นำมาคำนวณ
      const isAdminSelfAgent =
        adminNameLower.length > 0 &&
        candidateAgLower.some(
          (ag) => ag === adminNameLower || ag.includes(adminNameLower)
        );

      if (isAdminSelfAgent) {
        excludedSelfAgentCount += 1;
        return;
      }

      const agKey = meta.primaryAgName || 'ไม่ระบุ AG';
      if (!agMap.has(agKey)) {
        agMap.set(agKey, {
          agName: agKey,
          shopNew: 0,
          shopRenewal: 0,
          nonShopNew: 0,
          nonShopRenewal: 0,
          carryOverPrevMonth: 0,
          totalNew: 0,
          totalRenewal: 0,
          totalCases: 0,
          estimatedPay: 0,
          remarks: [],
        });
      }

      const row = agMap.get(agKey)!;

      const apptMonth = (task.appt_date || task.due_date || '').slice(0, 7);
      const compMonth = (task.completed_at || '').slice(0, 7);
      const autoCarryOver =
        Boolean(selectedMonth) &&
        Boolean(apptMonth) &&
        apptMonth < selectedMonth &&
        compMonth === selectedMonth;
      const isCarryOver = meta.isCarryOver || autoCarryOver;

      if (isCarryOver) {
        row.carryOverPrevMonth += 1;
        totalCarryOverAll += 1;
        row.remarks.push(`ตกเบิก: ${meta.headerLine}`);
      }

      let caseRate = 0;
      if (meta.isShopAsset) {
        if (meta.isRenewal) {
          row.shopRenewal += 1;
          totalShopRenewalAll += 1;
          caseRate = rateShopRenewal;
        } else {
          row.shopNew += 1;
          totalShopNewAll += 1;
          caseRate = rateShopNew;
        }
      } else {
        if (meta.isRenewal) {
          row.nonShopRenewal += 1;
          totalNonShopRenewalAll += 1;
          caseRate = rateNonShopRenewal;
        } else {
          row.nonShopNew += 1;
          totalNonShopNewAll += 1;
          caseRate = rateNonShopNew;
        }
      }

      if (meta.isRenewal) {
        row.totalRenewal += 1;
        totalRenewalAll += 1;
      } else {
        row.totalNew += 1;
        totalNewAll += 1;
      }

      if (meta.docIssuer === 'สัญญาเจ้าของ') {
        row.remarks.push(`สัญญาเจ้าของ (${meta.headerLine})`);
      }

      row.totalCases += 1;
      row.estimatedPay += caseRate;
      totalEstimatedPayAll += caseRate;

      countedCases.push({
        id: task.id,
        projectRoom: meta.headerLine,
        agName: agKey,
        assetGroup: meta.isShopAsset ? 'ทรัพย์ Shop' : 'ทรัพย์นอก Shop',
        contractKind: meta.isRenewal ? 'ต่อสัญญา' : 'สัญญาใหม่',
        isCarryOver,
        docIssuer: meta.docIssuer,
        dueDate: task.due_date || task.appt_date || '',
        rate: caseRate,
      });
    });

    const q = searchAg.trim().toLowerCase();
    const rows = Array.from(agMap.values())
      .filter((r) => (!q ? true : r.agName.toLowerCase().includes(q)))
      .sort((a, b) => b.totalCases - a.totalCases);

    const visibleCases = countedCases.filter((c) => {
      if (selectedAgFilter !== 'ALL' && c.agName !== selectedAgFilter) return false;
      if (q && !c.agName.toLowerCase().includes(q) && !c.projectRoom.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return {
      rows,
      visibleCases,
      totalNewAll,
      totalRenewalAll,
      totalShopNewAll,
      totalShopRenewalAll,
      totalNonShopNewAll,
      totalNonShopRenewalAll,
      totalCarryOverAll,
      totalCasesAll: totalNewAll + totalRenewalAll,
      totalEstimatedPayAll,
      excludedSelfAgentCount,
      excludedUnfinishedCount,
    };
  }, [
    allTasks,
    selectedMonth,
    searchAg,
    selectedAgFilter,
    userName,
    rateShopNew,
    rateShopRenewal,
    rateNonShopNew,
    rateNonShopRenewal,
  ]);

  function handleExportCsv() {
    const headers = [
      'ลำดับ',
      'พนักงาน (AG)',
      'ทรัพย์ Shop (สัญญาใหม่)',
      'ทรัพย์ Shop (ต่อสัญญา)',
      'ทรัพย์นอก Shop (สัญญาใหม่)',
      'ทรัพย์นอก Shop (ต่อสัญญา)',
      'ตกเบิกเดือนก่อน',
      'รวมสัญญาใหม่',
      'รวมต่อสัญญา',
      'รวมทั้งหมด',
      'ค่าตอบแทน (บาท)',
      'หมายเหตุ',
    ];

    const csvLines = [
      headers.join(','),
      ...report.rows.map((r, i) =>
        [
          i + 1,
          `"${r.agName.replace(/"/g, '""')}"`,
          r.shopNew,
          r.shopRenewal,
          r.nonShopNew,
          r.nonShopRenewal,
          r.carryOverPrevMonth,
          r.totalNew,
          r.totalRenewal,
          r.totalCases,
          r.estimatedPay,
          `"${r.remarks.join('; ').replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `สรุปสัญญาเช่า_ธุรการ_${selectedMonth || 'ทั้งหมด'}.csv`;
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
              BHub Connect • รายงานฝ่ายออกสัญญา &amp; ค่าตอบแทนธุรการ
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              สรุปยอดออกสัญญา &amp; คำนวณค่าตอบแทนรายเดือน
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRateEditor((prev) => !prev)}
              className="px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              {showRateEditor ? 'ซ่อนตั้งค่าเรทราคา' : '⚙️ ตั้งค่าเรทค่าตอบแทน'}
            </button>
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
        {/* แถบตัวกรองเดือน & ค้นหา AG */}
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

        {/* เงื่อนไขการคิดค่าตอบแทน */}
        <div className="bg-amber-50/80 border border-[#E89D25] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#0B2545]">
          <div>
            <strong>กติกาการคำนวณ:</strong> 1) นับเฉพาะเคสที่ <strong>ทำสัญญาเรียบร้อยแล้ว</strong> เท่านั้น (ไม่รวมยกเลิก/งานค้าง) • 2) ตัดเคสที่ <strong>แอดมินรับงานเอเจ้นท์เอง</strong> ออกจากการคำนวณ
          </div>
          <div className="font-bold text-amber-900">
            ตัดเคสแอดมินรับเองออก {report.excludedSelfAgentCount} เคส
          </div>
        </div>

        {/* กล่องตั้งค่าเรทค่าตอบแทน (เปิด/ปิดได้) */}
        {showRateEditor && (
          <div className="bg-white rounded-2xl border border-[#2596BE]/40 p-4 shadow-2xs grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                เรททรัพย์ Shop • สัญญาใหม่ (บาท)
              </label>
              <input
                type="number"
                min={0}
                value={rateShopNew || ''}
                onChange={(e) => updateCompRate('shopNew', Number(e.target.value))}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-[#0B2545]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                เรททรัพย์ Shop • ต่อสัญญา (บาท)
              </label>
              <input
                type="number"
                min={0}
                value={rateShopRenewal || ''}
                onChange={(e) => updateCompRate('shopRenewal', Number(e.target.value))}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-[#0B2545]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                เรทนอก Shop • สัญญาใหม่ (บาท)
              </label>
              <input
                type="number"
                min={0}
                value={rateNonShopNew || ''}
                onChange={(e) => updateCompRate('nonShopNew', Number(e.target.value))}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-[#0B2545]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                เรทนอก Shop • ต่อสัญญา (บาท)
              </label>
              <input
                type="number"
                min={0}
                value={rateNonShopRenewal || ''}
                onChange={(e) => updateCompRate('nonShopRenewal', Number(e.target.value))}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-[#0B2545]"
              />
            </div>
          </div>
        )}

        {/* การ์ดสรุปตัวเลขหลัก 4 ใบ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="text-xs font-bold text-slate-600">จำนวนทำสัญญาใหม่ (สำเร็จ)</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#2596BE] mt-1">
              {report.totalNewAll} <span className="text-xs font-semibold text-slate-500">เคส</span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="text-xs font-bold text-slate-600">จำนวนต่อสัญญา (สำเร็จ)</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#D48817] mt-1">
              {report.totalRenewalAll} <span className="text-xs font-semibold text-slate-500">เคส</span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="text-xs font-bold text-slate-600">รวมออกสัญญาคิดผลงาน</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-700 mt-1">
              {report.totalCasesAll} <span className="text-xs font-semibold text-slate-500">เคส</span>
            </div>
          </div>

          <div className="bg-[#0B2545] text-white p-4 rounded-2xl border-b-4 border-[#E89D25] shadow-2xs">
            <div className="text-xs font-bold text-[#F5B041]">รวมค่าตอบแทนออกสัญญา</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
              {report.totalEstimatedPayAll.toLocaleString('en-US')}{' '}
              <span className="text-xs font-semibold text-sky-200">บาท</span>
            </div>
          </div>
        </div>

        {/* ตารางหลักแยกตามรายชื่อพนักงาน (AG) ตรงตามโครงสร้าง Google Sheet */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#0B2545]">
              ตารางสรุปจำนวนสัญญาแยกตามพนักงาน (AG)
            </h2>
            {selectedAgFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedAgFilter('ALL')}
                className="px-3 py-1 rounded-full bg-amber-100 text-[#0B2545] text-xs font-extrabold border border-[#E89D25] cursor-pointer"
              >
                กำลังดูเฉพาะ: {selectedAgFilter} (แสดงทั้งหมด ✕)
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
                    <th className="py-3 px-3 font-bold text-center whitespace-nowrap">ลำดับ</th>
                    <th className="py-3 px-4 font-bold whitespace-nowrap">พนักงาน (AG)</th>
                    <th className="py-3 px-3 font-bold text-center bg-sky-900/60 whitespace-nowrap">
                      Shop สัญญาใหม่
                    </th>
                    <th className="py-3 px-3 font-bold text-center bg-sky-900/60 whitespace-nowrap">
                      Shop ต่อสัญญา
                    </th>
                    <th className="py-3 px-3 font-bold text-center whitespace-nowrap">
                      นอก Shop สัญญาใหม่
                    </th>
                    <th className="py-3 px-3 font-bold text-center whitespace-nowrap">
                      นอก Shop ต่อสัญญา
                    </th>
                    <th className="py-3 px-3 font-bold text-center whitespace-nowrap">
                      ตกเบิกเดือนก่อน
                    </th>
                    <th className="py-3 px-3 font-bold text-center whitespace-nowrap">
                      รวมสัญญาใหม่
                    </th>
                    <th className="py-3 px-3 font-bold text-center whitespace-nowrap">
                      รวมต่อสัญญา
                    </th>
                    <th className="py-3 px-3 font-bold text-center bg-[#E89D25] text-[#0B2545] whitespace-nowrap">
                      รวมทั้งหมด
                    </th>
                    <th className="py-3 px-4 font-bold text-right whitespace-nowrap">
                      ค่าตอบแทน (บาท)
                    </th>
                    <th className="py-3 px-4 font-bold whitespace-nowrap">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.rows.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-8 text-center text-slate-500">
                        ไม่พบรายการที่ &quot;ทำสัญญาเรียบร้อย&quot; ตามเงื่อนไขที่เลือก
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
                          <td className="py-3 px-3 text-center text-slate-500 font-semibold">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4 font-bold text-[#0B2545]">
                            {row.agName}
                          </td>
                          <td className="py-3 px-3 text-center font-semibold">
                            {row.shopNew || '-'}
                          </td>
                          <td className="py-3 px-3 text-center font-semibold">
                            {row.shopRenewal || '-'}
                          </td>
                          <td className="py-3 px-3 text-center font-semibold">
                            {row.nonShopNew || '-'}
                          </td>
                          <td className="py-3 px-3 text-center font-semibold">
                            {row.nonShopRenewal || '-'}
                          </td>
                          <td className="py-3 px-3 text-center font-semibold text-amber-800">
                            {row.carryOverPrevMonth || '-'}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-[#2596BE]">
                            {row.totalNew}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-[#D48817]">
                            {row.totalRenewal}
                          </td>
                          <td className="py-3 px-3 text-center font-extrabold text-[#0B2545] bg-amber-50/70">
                            {row.totalCases}
                          </td>
                          <td className="py-3 px-4 text-right font-extrabold text-emerald-700">
                            {row.estimatedPay.toLocaleString('en-US')}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {row.remarks.length > 0 ? row.remarks.join(', ') : '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {report.rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 font-extrabold text-[#0B2545] border-t-2 border-slate-300">
                      <td colSpan={2} className="py-3 px-4 text-right">
                        รวมทั้งหมด
                      </td>
                      <td className="py-3 px-3 text-center">{report.totalShopNewAll}</td>
                      <td className="py-3 px-3 text-center">{report.totalShopRenewalAll}</td>
                      <td className="py-3 px-3 text-center">{report.totalNonShopNewAll}</td>
                      <td className="py-3 px-3 text-center">{report.totalNonShopRenewalAll}</td>
                      <td className="py-3 px-3 text-center">{report.totalCarryOverAll}</td>
                      <td className="py-3 px-3 text-center text-[#2596BE]">
                        {report.totalNewAll}
                      </td>
                      <td className="py-3 px-3 text-center text-[#D48817]">
                        {report.totalRenewalAll}
                      </td>
                      <td className="py-3 px-3 text-center bg-[#E89D25]/30">
                        {report.totalCasesAll}
                      </td>
                      <td className="py-3 px-4 text-right text-emerald-700">
                        {report.totalEstimatedPayAll.toLocaleString('en-US')}
                      </td>
                      <td className="py-3 px-4"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>

        {/* รายชื่อเคสย่อยที่นำมาคำนวณ (เพื่อให้ธุรการตรวจสอบรายห้องได้สะดวก) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#0B2545]">
              รายการห้องที่นำมาคิดยอด ({report.visibleCases.length} เคส)
            </h2>
            <span className="text-xs text-slate-500">
              คลิกชื่อพนักงานในตารางด้านบนเพื่อกรองดูเฉพาะรายคนได้
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-100 text-[#0B2545] border-b border-slate-200">
                  <th className="py-2.5 px-4 font-bold">โครงการ / ห้อง</th>
                  <th className="py-2.5 px-4 font-bold">พนักงาน (AG)</th>
                  <th className="py-2.5 px-4 font-bold">กลุ่มทรัพย์</th>
                  <th className="py-2.5 px-4 font-bold">ประเภทสัญญา</th>
                  <th className="py-2.5 px-4 font-bold">เอกสารที่ออก</th>
                  <th className="py-2.5 px-4 font-bold">วันที่นัด</th>
                  <th className="py-2.5 px-4 font-bold text-right">ค่าตอบแทน (บาท)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.visibleCases.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-500">
                      ไม่มีรายการห้องในเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  report.visibleCases.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-bold text-[#0B2545]">
                        {c.projectRoom}
                        {c.isCarryOver && (
                          <span className="ml-2 px-2 py-0.5 rounded-full text-[11px] bg-amber-100 text-amber-900 font-bold">
                            ตกเบิกเดือนก่อน
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">{c.agName}</td>
                      <td className="py-2.5 px-4">{c.assetGroup}</td>
                      <td className="py-2.5 px-4">{c.contractKind}</td>
                      <td className="py-2.5 px-4">{c.docIssuer}</td>
                      <td className="py-2.5 px-4">{formatDisplayDate(c.dueDate)}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-emerald-700">
                        {c.rate.toLocaleString('en-US')}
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
