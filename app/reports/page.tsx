'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '../../src/utils/supabase';

interface Appointment {
  id: string;
  project_name: string;
  room_no: string;
  date: string;
  time_slot?: string;
  time?: string;
  case_type: string;
  contract_type?: string | null;
  contract_start_date?: string | null;
  contract_end_date?: string | null;
  rent_amount?: number | null;
  termination_reason?: string | null;
  agent_name?: string;
  ag_pc?: string | null;
  ag_fo?: string | null;
  field_officer?: string | null;
  assign_status?: string | null;
  doc_status?: string;
  status?: string;
  notes?: string;
  admin_issue_note?: string | null;
  field_base_fee?: number | null;
  field_overlap_bonus?: number | null;
  parking_fee?: number | null;
}

interface QueueTask {
  id: string;
  appointment_id?: string | null;
  task_type: string;
  priority: string;
  status: string;
  notes?: string | null;
  due_date?: string | null;
  created_at: string;
}

const EXEC_ALLOWED_ROLES = new Set([
  'superadmin',
  'admin',
  'bhubadmin',
  'bhub',
]);

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

function buildMonthIso(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function buildTodayIso(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatThaiMonthLabel(monthIso: string): string {
  if (!monthIso) return 'ภาพรวมทุกเดือน';
  const [y, m] = monthIso.split('-');
  const idx = Number(m) - 1;
  const buddhistYear = Number(y) < 2400 ? Number(y) + 543 : Number(y);
  if (idx >= 0 && idx < 12) {
    return `${THAI_MONTHS[idx]} ${buddhistYear}`;
  }
  return monthIso;
}

function formatDisplayDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getDefaultBaseFee(caseType?: string): number {
  const ct = String(caseType || '').trim();
  if (ct.includes('ทำสัญญาเช่าใหม่') || ct.includes('เข้าอยู่ใหม่')) {
    return 450;
  }
  if (ct.includes('ต่อสัญญา') || ct.includes('เซ็นสัญญา')) {
    return 350;
  }
  if (ct.includes('ตรวจรับห้อง') || ct.includes('ย้ายออก') || ct.includes('คืนห้อง')) {
    return 350;
  }
  return 300;
}

function extractIssueFromNotes(notes?: string | null): string {
  if (!notes) return '';
  const match = notes.match(/\[(?:แจ้งปัญหา|ปัญหาเอกสาร)[^\]]*:\s*([^\]]+)\]/i);
  return match ? match[1].trim() : '';
}

function hasRescheduleHistory(notes?: string | null): boolean {
  if (!notes) return false;
  return notes.includes('[เลื่อนนัดจาก');
}

export default function ExecutiveReportsPage(): React.JSX.Element {
  const router = useRouter();
  const [loading, setLoading] = useState<boolean>(true);
  const [userName, setUserName] = useState<string>('ผู้บริหาร');
  const [userRole, setUserRole] = useState<string>('');

  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [todayIso, setTodayIso] = useState<string>('');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [tasks, setTasks] = useState<QueueTask[]>([]);

  useEffect(() => {
    const now = new Date();
    setSelectedMonth(buildMonthIso(now));
    setTodayIso(buildTodayIso(now));
    loadExecutiveData();
  }, []);

  async function loadExecutiveData() {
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

      const role = String(profile?.role || user.user_metadata?.role || 'agent')
        .trim()
        .toLowerCase();

      if (!EXEC_ALLOWED_ROLES.has(role)) {
        router.replace(role === 'bhubfo' ? '/field' : '/my-work');
        return;
      }

      setUserRole(role);
      setUserName(
        profile?.full_name ||
          profile?.name ||
          user.user_metadata?.full_name ||
          user.email?.split('@')[0] ||
          'ผู้บริหาร'
      );

      const [{ data: apptData }, { data: taskData }] = await Promise.all([
        supabase.from('appointments').select('*').order('date', { ascending: false }),
        supabase.from('task_queue').select('*').order('created_at', { ascending: false }),
      ]);

      setAppointments((apptData as Appointment[]) || []);
      setTasks((taskData as QueueTask[]) || []);
    } catch (err) {
      console.error('Error loading executive reports:', err);
    } finally {
      setLoading(false);
    }
  }

  const monthAppointments = useMemo(() => {
    if (!selectedMonth) return appointments;
    return appointments.filter((a) => String(a.date || '').startsWith(selectedMonth));
  }, [appointments, selectedMonth]);

  const monthlySummary = useMemo(() => {
    const active = monthAppointments.filter((a) => a.status !== 'ยกเลิก');

    const newContracts = active.filter((a) => {
      const ct = String(a.case_type || '');
      return (
        ct.includes('ทำสัญญาเช่าใหม่') ||
        ct.includes('เข้าอยู่ใหม่') ||
        ct.includes('เซ็นสัญญาอย่างเดียว')
      );
    });

    const renewals = active.filter((a) =>
      String(a.case_type || '').includes('ต่อสัญญา')
    );

    const returns = active.filter((a) => {
      const ct = String(a.case_type || '');
      return ct.includes('ย้ายออก') || ct.includes('คืนห้อง');
    });

    return {
      newContractCount: newContracts.length,
      renewalCount: renewals.length,
      returnCount: returns.length,
    };
  }, [monthAppointments]);

  const droppedUnitsReport = useMemo(() => {
    const dropped = monthAppointments.filter((a) => {
      const ct = String(a.case_type || '');
      return (
        ct.includes('ย้ายออก') ||
        ct.includes('คืนห้อง') ||
        Boolean(a.termination_reason && a.termination_reason.trim())
      );
    });

    const reasonCounts: Record<string, number> = {};
    dropped.forEach((item) => {
      const key =
        (item.termination_reason && item.termination_reason.trim()) ||
        'คืนห้อง / ไม่ระบุสาเหตุ';
      reasonCounts[key] = (reasonCounts[key] || 0) + 1;
    });

    return {
      total: dropped.length,
      byReason: Object.entries(reasonCounts).sort((a, b) => b[1] - a[1]),
      items: dropped,
    };
  }, [monthAppointments]);

  const issueQueueReport = useMemo(() => {
    const issueAppts = monthAppointments.filter((a) => {
      const isDocIssue = a.doc_status === 'ต้องแก้ไขเอกสาร';
      const hasNoteIssue = Boolean(
        a.admin_issue_note || extractIssueFromNotes(a.notes)
      );
      return isDocIssue || hasNoteIssue;
    });

    const openIssues = issueAppts.filter(
      (a) => a.doc_status === 'ต้องแก้ไขเอกสาร' && a.status !== 'ยกเลิก'
    );
    const fixedIssues = issueAppts.filter(
      (a) => a.doc_status !== 'ต้องแก้ไขเอกสาร' && a.status !== 'ยกเลิก'
    );

    const stuckTasks = tasks.filter(
      (t) =>
        (!selectedMonth || String(t.due_date || t.created_at || '').startsWith(selectedMonth)) &&
        String(t.notes || '').includes('แจ้งปัญหา')
    );

    return {
      total: issueAppts.length,
      openCount: openIssues.length,
      fixedCount: fixedIssues.length,
      stuckTaskCount: stuckTasks.length,
      items: issueAppts,
    };
  }, [monthAppointments, tasks, selectedMonth]);

  const accountStatusSummary = useMemo(() => {
    const records = appointments.filter((a) => {
      const ct = String(a.case_type || '');
      return (
        ct.includes('ทำสัญญาเช่าใหม่') ||
        ct.includes('เข้าอยู่ใหม่') ||
        ct.includes('ต่อสัญญา') ||
        Boolean(a.contract_end_date)
      );
    });

    let normal = 0;
    let expiringSoon = 0;
    let expired = 0;
    let cancelled = 0;

    const todayMs = todayIso ? new Date(todayIso).getTime() : 0;
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

    records.forEach((r) => {
      if (r.status === 'ยกเลิก') {
        cancelled += 1;
        return;
      }
      if (r.contract_end_date && todayMs > 0) {
        const endMs = new Date(r.contract_end_date).getTime();
        if (!Number.isNaN(endMs)) {
          if (endMs < todayMs) {
            expired += 1;
            return;
          }
          if (endMs - todayMs <= thirtyDaysMs) {
            expiringSoon += 1;
          }
        }
      }
      normal += 1;
    });

    return {
      total: records.length,
      normal,
      expiringSoon,
      expired,
      cancelled,
    };
  }, [appointments, todayIso]);

  const appointmentSummary = useMemo(() => {
    const total = monthAppointments.length;
    const completed = monthAppointments.filter(
      (a) =>
        a.status !== 'ยกเลิก' &&
        (a.doc_status === 'ทำสัญญาเรียบร้อย' || a.status === 'เสร็จสิ้น')
    ).length;
    const cancelled = monthAppointments.filter((a) => a.status === 'ยกเลิก').length;
    const rescheduled = monthAppointments.filter((a) =>
      hasRescheduleHistory(a.notes)
    ).length;

    return {
      total,
      completed,
      cancelled,
      rescheduled,
    };
  }, [monthAppointments]);

  const fieldCompensationSummary = useMemo(() => {
    const fieldJobs = monthAppointments.filter((a) => {
      if (a.status === 'ยกเลิก') return false;
      const fo = String(a.field_officer || '').trim();
      return fo.length > 0 && fo !== 'ไม่ลงภาคสนาม';
    });

    const groupedByOfficerDate: Record<string, Appointment[]> = {};
    fieldJobs.forEach((job) => {
      const officer = String(job.field_officer || '').trim();
      const key = `${officer}|${job.date}`;
      if (!groupedByOfficerDate[key]) groupedByOfficerDate[key] = [];
      groupedByOfficerDate[key].push(job);
    });

    const byOfficer: Record<
      string,
      {
        officerName: string;
        jobCount: number;
        baseTotal: number;
        overlapTotal: number;
        parkingTotal: number;
        grandTotal: number;
      }
    > = {};

    Object.values(groupedByOfficerDate).forEach((dayJobs) => {
      dayJobs.forEach((job, idx) => {
        const officer = String(job.field_officer || '').trim();
        if (!byOfficer[officer]) {
          byOfficer[officer] = {
            officerName: officer,
            jobCount: 0,
            baseTotal: 0,
            overlapTotal: 0,
            parkingTotal: 0,
            grandTotal: 0,
          };
        }

        const baseFee =
          typeof job.field_base_fee === 'number' && job.field_base_fee > 0
            ? job.field_base_fee
            : getDefaultBaseFee(job.case_type);

        const overlapBonus =
          typeof job.field_overlap_bonus === 'number'
            ? job.field_overlap_bonus
            : idx > 0
            ? 200
            : 0;

        const parkingFee =
          typeof job.parking_fee === 'number' ? job.parking_fee : 0;

        byOfficer[officer].jobCount += 1;
        byOfficer[officer].baseTotal += baseFee;
        byOfficer[officer].overlapTotal += overlapBonus;
        byOfficer[officer].parkingTotal += parkingFee;
        byOfficer[officer].grandTotal += baseFee + overlapBonus + parkingFee;
      });
    });

    const rows = Object.values(byOfficer).sort((a, b) => b.grandTotal - a.grandTotal);
    const totalAmount = rows.reduce((sum, r) => sum + r.grandTotal, 0);

    return {
      rows,
      totalJobs: fieldJobs.length,
      totalAmount,
    };
  }, [monthAppointments]);

  function handleExportCsv() {
    const headers = [
      'วันที่',
      'รอบเวลา',
      'โครงการ',
      'เลขห้อง',
      'ประเภทเคส',
      'AG(PC)',
      'AG(FO)',
      'เจ้าหน้าที่ภาคสนาม',
      'สถานะเอกสาร',
      'สถานะงาน',
      'สาเหตุหลุดระบบ/ย้ายออก',
    ];

    const csvRows = [
      headers.join(','),
      ...monthAppointments.map((a) =>
        [
          a.date || '',
          a.time_slot || a.time || '',
          `"${String(a.project_name || '').replace(/"/g, '""')}"`,
          `"${String(a.room_no || '').replace(/"/g, '""')}"`,
          `"${String(a.case_type || '').replace(/"/g, '""')}"`,
          `"${String(a.ag_pc || '').replace(/"/g, '""')}"`,
          `"${String(a.ag_fo || '').replace(/"/g, '""')}"`,
          `"${String(a.field_officer || '').replace(/"/g, '""')}"`,
          `"${String(a.doc_status || '').replace(/"/g, '""')}"`,
          `"${String(a.status || '').replace(/"/g, '""')}"`,
          `"${String(a.termination_reason || '').replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF' + csvRows.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bhub-admin-report-${selectedMonth || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F8FC] text-[#0B2545] text-sm font-semibold">
        กำลังโหลดข้อมูลระบบฝ่ายบริหาร...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-slate-900">
      <header className="bg-[#0B2545] text-white border-b-4 border-[#E89D25] px-4 sm:px-6 py-4 shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/bhub-logo.jpeg"
              alt="BHub Logo"
              className="w-10 h-10 rounded-full object-cover border-2 border-[#E89D25] bg-white shrink-0"
            />
            <div>
              <div className="text-[11px] font-bold text-[#F5B041]">
                BHub Connect • ระบบฝ่ายบริหาร ({userName} • {userRole})
              </div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
                Dashboard รายงานฝ่ายบริหาร
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-xl bg-[#E89D25] hover:bg-[#d88e19] text-[#0B2545] text-xs font-extrabold transition cursor-pointer"
            >
              📥 ส่งออก CSV
            </button>
            <button
              type="button"
              onClick={loadExecutiveData}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold transition cursor-pointer"
            >
              รีเฟรช
            </button>
            <Link
              href="/"
              className="px-3.5 py-2 rounded-xl bg-[#2596BE] hover:bg-[#1E7FA2] text-white text-xs font-bold transition"
            >
              ← กลับหน้าหลัก
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#2596BE]">รอบรายงาน</div>
            <div className="text-base sm:text-lg font-extrabold text-[#0B2545]">
              ประจำเดือน {formatThaiMonthLabel(selectedMonth)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
            />
            {selectedMonth ? (
              <button
                type="button"
                onClick={() => setSelectedMonth('')}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                ทุกเดือน
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSelectedMonth(buildMonthIso(new Date()))}
                className="px-3 py-2 rounded-xl border border-[#2596BE]/40 bg-sky-50 hover:bg-sky-100 text-xs font-bold text-[#0B2545] cursor-pointer"
              >
                เดือนปัจจุบัน
              </button>
            )}
          </div>
        </div>

        {/* 1. สรุปรายเดือน (สัญญาใหม่ / ต่อสัญญา / คืนห้อง) */}
        <section className="space-y-3">
          <h2 className="text-sm sm:text-base font-extrabold text-[#0B2545]">
            1. สรุปรายเดือน (สัญญาใหม่ / ต่อสัญญา / คืนห้อง)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs border-t-4 border-t-[#0B2545]">
              <div className="text-xs font-bold text-slate-600">สัญญาใหม่</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#0B2545] mt-1">
                {monthlySummary.newContractCount}{' '}
                <span className="text-xs font-semibold text-slate-500">ห้อง</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs border-t-4 border-t-[#2596BE]">
              <div className="text-xs font-bold text-slate-600">ต่อสัญญา</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#2596BE] mt-1">
                {monthlySummary.renewalCount}{' '}
                <span className="text-xs font-semibold text-slate-500">ห้อง</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs border-t-4 border-t-[#E89D25]">
              <div className="text-xs font-bold text-slate-600">คืนห้อง</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#9A5B00] mt-1">
                {monthlySummary.returnCount}{' '}
                <span className="text-xs font-semibold text-slate-500">ห้อง</span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. สถานะบัญชี & 3. สถิตินัดหมาย */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm sm:text-base font-extrabold text-[#0B2545]">
                2. สถานะบัญชี
              </h2>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                รวม {accountStatusSummary.total} บัญชี
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-[11px] font-semibold text-emerald-700">ปกติ</div>
                <div className="text-xl font-extrabold text-emerald-700 mt-0.5">
                  {accountStatusSummary.normal}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-[11px] font-semibold text-amber-800">ใกล้หมดอายุ</div>
                <div className="text-xl font-extrabold text-amber-700 mt-0.5">
                  {accountStatusSummary.expiringSoon}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-100 border border-slate-300">
                <div className="text-[11px] font-semibold text-slate-700">หมดอายุ</div>
                <div className="text-xl font-extrabold text-slate-800 mt-0.5">
                  {accountStatusSummary.expired}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                <div className="text-[11px] font-semibold text-rose-700">ยกเลิก</div>
                <div className="text-xl font-extrabold text-rose-700 mt-0.5">
                  {accountStatusSummary.cancelled}
                </div>
              </div>
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm sm:text-base font-extrabold text-[#0B2545]">
                3. สถิตินัดหมาย ({formatThaiMonthLabel(selectedMonth)})
              </h2>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-sky-50 text-[#0B2545] border border-[#2596BE]/40">
                ทั้งหมด {appointmentSummary.total} นัด
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500">ทั้งหมด</div>
                <div className="text-xl font-extrabold text-slate-900 mt-0.5">
                  {appointmentSummary.total}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-[11px] font-semibold text-emerald-700">สำเร็จ</div>
                <div className="text-xl font-extrabold text-emerald-700 mt-0.5">
                  {appointmentSummary.completed}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-[11px] font-semibold text-amber-800">เลื่อนนัด</div>
                <div className="text-xl font-extrabold text-amber-700 mt-0.5">
                  {appointmentSummary.rescheduled}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                <div className="text-[11px] font-semibold text-rose-700">ยกเลิก</div>
                <div className="text-xl font-extrabold text-rose-700 mt-0.5">
                  {appointmentSummary.cancelled}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* 4. ห้องหลุดจากระบบ & 5. คิวติดปัญหา */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm sm:text-base font-extrabold text-[#0B2545]">
                4. ห้องหลุดจากระบบ
              </h2>
              <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900">
                {droppedUnitsReport.total} ห้อง
              </span>
            </div>

            {droppedUnitsReport.byReason.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                ไม่มีรายการห้องหลุดจากระบบในรอบที่เลือก
              </div>
            ) : (
              <div className="space-y-2">
                {droppedUnitsReport.byReason.map(([reason, count]) => (
                  <div
                    key={reason}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                  >
                    <span className="font-semibold text-slate-800">{reason}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#0B2545] text-white font-bold shrink-0">
                      {count} ห้อง
                    </span>
                  </div>
                ))}
              </div>
            )}

            {droppedUnitsReport.items.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1 max-h-44 overflow-y-auto">
                {droppedUnitsReport.items.map((item) => (
                  <div
                    key={item.id}
                    className="text-xs flex items-center justify-between text-slate-600 py-1"
                  >
                    <span>
                      • <strong>{item.project_name}</strong> ห้อง {item.room_no}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatDisplayDate(item.date)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm sm:text-base font-extrabold text-[#0B2545]">
                5. คิวติดปัญหา
              </h2>
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
                  ค้างแก้ {issueQueueReport.openCount}
                </span>
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                  แก้ไขแล้ว {issueQueueReport.fixedCount}
                </span>
              </div>
            </div>

            {issueQueueReport.items.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                ไม่มีคิวติดปัญหาในรอบที่เลือก
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {issueQueueReport.items.map((item) => {
                  const isOpen = item.doc_status === 'ต้องแก้ไขเอกสาร';
                  const issueText =
                    item.admin_issue_note ||
                    extractIssueFromNotes(item.notes) ||
                    'ต้องแก้ไขเอกสาร';

                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border text-xs space-y-1 ${
                        isOpen
                          ? 'bg-rose-50/70 border-rose-200'
                          : 'bg-emerald-50/50 border-emerald-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {item.project_name} ห้อง {item.room_no}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isOpen ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
                          }`}
                        >
                          {isOpen ? 'ค้างแก้ไข' : 'แก้ไขแล้ว'}
                        </span>
                      </div>
                      <div className="text-slate-700">{issueText}</div>
                      <div className="text-[11px] text-slate-500">
                        {formatDisplayDate(item.date)} • AG: {item.agent_name || '-'}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* 6. ยอดค่าตอบแทนภาคสนาม */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#0B2545]">
                6. ยอดค่าตอบแทนภาคสนาม ({formatThaiMonthLabel(selectedMonth)})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                รวม {fieldCompensationSummary.totalJobs} เคสภาคสนาม
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[11px] text-slate-500">ยอดค่าตอบแทนรวม</div>
                <div className="text-lg sm:text-xl font-extrabold text-[#0B2545]">
                  {fieldCompensationSummary.totalAmount.toLocaleString('en-US')} บาท
                </div>
              </div>
              <Link
                href="/compensation"
                className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] text-xs font-bold transition"
              >
                หน้ารายละเอียดภาคสนาม →
              </Link>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#0B2545] text-white border-b-2 border-[#E89D25]">
                  <th className="py-3 px-4 font-bold">เจ้าหน้าที่ภาคสนาม</th>
                  <th className="py-3 px-4 font-bold text-center">จำนวนเคส</th>
                  <th className="py-3 px-4 font-bold text-right">ค่าเคส</th>
                  <th className="py-3 px-4 font-bold text-right">เคสซ้อน</th>
                  <th className="py-3 px-4 font-bold text-right">ค่าที่จอดรถ</th>
                  <th className="py-3 px-4 font-bold text-right">ยอดรวม (บาท)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {fieldCompensationSummary.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                      ไม่มีรายการค่าตอบแทนภาคสนามในรอบที่เลือก
                    </td>
                  </tr>
                ) : (
                  fieldCompensationSummary.rows.map((row) => (
                    <tr key={row.officerName} className="hover:bg-sky-50/40">
                      <td className="py-3 px-4 font-bold text-[#0B2545]">
                        {row.officerName}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold">
                        {row.jobCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        {row.baseTotal.toLocaleString('en-US')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#9A5B00]">
                        +{row.overlapTotal.toLocaleString('en-US')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        {row.parkingTotal.toLocaleString('en-US')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-extrabold text-[#0B2545]">
                        {row.grandTotal.toLocaleString('en-US')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}