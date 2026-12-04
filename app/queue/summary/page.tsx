ปรับโค้ดหน้าสรุปผล **`app/queue/summary/page.tsx`** ให้เรียบง่ายและตรงตามความต้องการเรียบร้อยแล้วค่ะ โดยตัดส่วน **ทรัพย์ Shop / นอก Shop**, **ตกเบิกเดือนก่อน**, และ **เรทราคาค่าตอบแทน** ออกทั้งหมด เหลือเฉพาะข้อมูลหลักที่ต้องการดูทันที:

1. **จำนวนสัญญาใหม่ (ฉบับ)** ที่ทำสัญญาเรียบร้อยแล้ว
2. **จำนวนต่อสัญญา (ฉบับ)** ที่ทำสัญญาเรียบร้อยแล้ว
3. **รวมทั้งหมด (ฉบับ)** และ **ตารางสรุปรายชื่อ AG** ว่าแต่ละท่านส่งงานมาใช้บริการทั้งหมดกี่ฉบับ (แยกเป็นสัญญาใหม่กี่ฉบับ / ต่อสัญญากี่ฉบับ) พร้อมคลิกชื่อ AG เพื่อดูรายการห้องย่อยด้านล่างและดาวน์โหลด CSV ได้

*(ยังคงเงื่อนไขกรองข้อมูลเดิม: นับเฉพาะเคสที่ `ทำสัญญาเรียบร้อย` และตัดเคสที่แอดมินรับงานเอเจ้นท์เองออก)*

---

### โค้ดฉบับเต็มของ `app/queue/summary/page.tsx`

คัดลอกโค้ดทั้งหมดด้านล่างนี้ไปวางทับไฟล์ **`app/queue/summary/page.tsx`** บน GitHub แล้วกด **Commit changes...** ได้เลยค่ะ:

```tsx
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
  contractKind: 'สัญญาใหม่' | 'ต่อสัญญา';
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
  const isRenewal =
    combined.includes('ต่อสัญญาเช่ารายปี') || combined.includes('ต่อสัญญาเช่า');

  return {
    headerLine,
    primaryAgName,
    adminAssignee,
    docIssuer,
    isRenewal,
  };
}

export default function QueueSummaryPage() {
  const router = useRouter();

  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [searchAg, setSearchAg] = useState<string>('');
  const [selectedAgFilter, setSelectedAgFilter] = useState<string>('ALL');
  const [userName, setUserName] = useState<string>('ธุรการ');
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

    const agMap = new Map<string, AgSummaryRow>();
    const countedCases: CountedCaseDetail[] = [];

    let totalNewAll = 0;
    let totalRenewalAll = 0;
    let excludedSelfAgentCount = 0;

    monthFiltered.forEach((task) => {
      const isCancelled =
        task.status === 'cancelled' || task.appt_status === 'ยกเลิก';
      if (isCancelled) return;

      // นับเฉพาะเคสที่ทำสัญญาเรียบร้อยแล้วเท่านั้น
      const isCompleted =
        task.status === 'completed' ||
        task.appt_doc_status === 'ทำสัญญาเรียบร้อย';
      if (!isCompleted) return;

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

      // ตัดเคสที่แอดมินรับงานเอเจ้นท์เองออก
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
          newCount: 0,
          renewalCount: 0,
          totalCases: 0,
        });
      }

      const row = agMap.get(agKey)!;

      if (meta.isRenewal) {
        row.renewalCount += 1;
        totalRenewalAll += 1;
      } else {
        row.newCount += 1;
        totalNewAll += 1;
      }

      row.totalCases += 1;

      countedCases.push({
        id: task.id,
        projectRoom: meta.headerLine,
        agName: agKey,
        contractKind: meta.isRenewal ? 'ต่อสัญญา' : 'สัญญาใหม่',
        docIssuer: meta.docIssuer,
        dueDate: task.due_date || task.appt_date || '',
      });
    });

    const q = searchAg.trim().toLowerCase();
    const rows = Array.from(agMap.values())
      .filter((r) => (!q ? true : r.agName.toLowerCase().includes(q)))
      .sort((a, b) => b.totalCases - a.totalCases);

    const visibleCases = countedCases.filter((c) => {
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
      totalNewAll,
      totalRenewalAll,
      totalCasesAll: totalNewAll + totalRenewalAll,
      excludedSelfAgentCount,
    };
  }, [allTasks, selectedMonth, searchAg, selectedAgFilter, userName]);

  function handleExportCsv() {
    const headers = [
      'ลำดับ',
      'ชื่อเอเจ้นท์ (AG)',
      'สัญญาใหม่ (ฉบับ)',
      'ต่อสัญญา (ฉบับ)',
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
    a.download = `สรุปยอดออกสัญญา_${selectedMonth || 'ทั้งหมด'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-slate-900">
      {/* Header */}
      <header className="bg-[#0B2545] text-white border-b-4 border-[#E89D25] px-4 sm:px-6 py-4 shadow-xs">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#F5B041]">
              BHub Connect • รายงานฝ่ายออกสัญญา
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              สรุปจำนวนออกสัญญา &amp; ยอดใช้บริการแยกตาม AG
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

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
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

        {/* การ์ดสรุปตัวเลขหลัก 3 ใบ */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="text-sm font-bold text-slate-600">1. สัญญาใหม่ (ทำสัญญาเรียบร้อย)</div>
            <div className="text-3xl sm:text-4xl font-extrabold text-[#2596BE] mt-2">
              {report.totalNewAll}{' '}
              <span className="text-sm font-semibold text-slate-500">ฉบับ</span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="text-sm font-bold text-slate-600">2. ต่อสัญญา (ทำสัญญาเรียบร้อย)</div>
            <div className="text-3xl sm:text-4xl font-extrabold text-[#D48817] mt-2">
              {report.totalRenewalAll}{' '}
              <span className="text-sm font-semibold text-slate-500">ฉบับ</span>
            </div>
          </div>

          <div className="bg-[#0B2545] text-white p-5 rounded-2xl border-b-4 border-[#E89D25] shadow-2xs">
            <div className="text-sm font-bold text-[#F5B041]">รวมทั้งหมด</div>
            <div className="text-3xl sm:text-4xl font-extrabold text-white mt-2">
              {report.totalCasesAll}{' '}
              <span className="text-sm font-semibold text-sky-200">ฉบับ</span>
            </div>
            {report.excludedSelfAgentCount > 0 && (
              <div className="text-[11px] text-sky-200/80 mt-1">
                * ไม่รวมเคสที่แอดมินรับงานเอเจ้นท์เอง {report.excludedSelfAgentCount} ฉบับ
              </div>
            )}
          </div>
        </div>

        {/* ตารางสรุปแยกตามรายชื่อ AG */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#0B2545]">
              สรุปจำนวนใช้บริการแยกตามรายชื่อ AG ({report.rows.length} ท่าน)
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
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#0B2545] text-white border-b-2 border-[#E89D25]">
                    <th className="py-3.5 px-4 font-bold text-center w-16">ลำดับ</th>
                    <th className="py-3.5 px-4 font-bold">ชื่อเอเจ้นท์ (AG)</th>
                    <th className="py-3.5 px-4 font-bold text-center">สัญญาใหม่ (ฉบับ)</th>
                    <th className="py-3.5 px-4 font-bold text-center">ต่อสัญญา (ฉบับ)</th>
                    <th className="py-3.5 px-4 font-bold text-center bg-[#E89D25] text-[#0B2545]">
                      รวมทั้งหมด (ฉบับ)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        ไม่พบรายการที่ &quot;ทำสัญญาเรียบร้อย&quot; ในเงื่อนไขที่เลือก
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
                          <td className="py-3.5 px-4 text-center text-slate-500 font-semibold">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-[#0B2545]">
                            {row.agName}
                          </td>
                          <td className="py-3.5 px-4 text-center font-bold text-[#2596BE]">
                            {row.newCount}
                          </td>
                          <td className="py-3.5 px-4 text-center font-bold text-[#D48817]">
                            {row.renewalCount}
                          </td>
                          <td className="py-3.5 px-4 text-center font-extrabold text-[#0B2545] bg-amber-50/70">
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
                      <td colSpan={2} className="py-3.5 px-4 text-right">
                        รวมทั้งหมด
                      </td>
                      <td className="py-3.5 px-4 text-center text-[#2596BE]">
                        {report.totalNewAll}
                      </td>
                      <td className="py-3.5 px-4 text-center text-[#D48817]">
                        {report.totalRenewalAll}
                      </td>
                      <td className="py-3.5 px-4 text-center bg-[#E89D25]/30">
                        {report.totalCasesAll}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>

        {/* รายชื่อห้องย่อยที่นำมาคิดยอด */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#0B2545]">
              รายการห้องที่ทำสัญญาเรียบร้อย ({report.visibleCases.length} ฉบับ)
            </h2>
            <span className="text-xs text-slate-500">
              คลิกชื่อ AG ในตารางด้านบนเพื่อกรองดูเฉพาะรายคนได้
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-100 text-[#0B2545] border-b border-slate-200">
                  <th className="py-3 px-4 font-bold">โครงการ / ห้อง</th>
                  <th className="py-3 px-4 font-bold">ชื่อเอเจ้นท์ (AG)</th>
                  <th className="py-3 px-4 font-bold">ประเภท</th>
                  <th className="py-3 px-4 font-bold">เอกสารที่ออก</th>
                  <th className="py-3 px-4 font-bold">วันที่นัด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.visibleCases.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      ไม่มีรายการห้องในเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  report.visibleCases.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-bold text-[#0B2545]">
                        {c.projectRoom}
                      </td>
                      <td className="py-3 px-4 font-semibold">{c.agName}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            c.contractKind === 'สัญญาใหม่'
                              ? 'bg-sky-100 text-[#0B2545]'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {c.contractKind}
                        </span>
                      </td>
                      <td className="py-3 px-4">{c.docIssuer}</td>
                      <td className="py-3 px-4">{formatDisplayDate(c.dueDate)}</td>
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

```

นำไปวางในไฟล์ **`app/queue/summary/page.tsx`** บน GitHub แล้วกด **Commit changes...** ได้เลยค่ะ
