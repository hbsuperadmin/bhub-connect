'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../src/utils/supabase';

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
}

const ADMIN_DASHBOARD_ROLES = new Set([
  'superadmin',
  'admin',
  'bhubadmin',
  'bhub',
]);

const PRIORITY_WEIGHT: Record<string, number> = {
  urgent: 1,
  high: 2,
  normal: 3,
  low: 4,
};

const PRIORITY_BADGE: Record<string, string> = {
  urgent: 'bg-rose-100 text-rose-800 border border-rose-200',
  high: 'bg-amber-100 text-[#9A5B00] border border-[#E89D25]/40',
  normal: 'bg-sky-100 text-[#0B2545] border border-[#2596BE]/35',
  low: 'bg-slate-100 text-slate-600 border border-slate-200',
};

const PRIORITY_LABEL: Record<string, string> = {
  urgent: 'เร่งด่วนมาก',
  high: 'เร่งด่วน',
  normal: 'ปกติ',
  low: 'ต่ำ',
};

const TASK_LABEL: Record<string, string> = {
  contract_sign: 'ออกสัญญาเช่า',
  field_visit: 'ภาคสนาม',
  check_out: 'ตรวจรับคืนห้อง',
  document_return: 'คืนเอกสาร',
  follow_up: 'ติดตาม',
};

const STATUS_LABEL: Record<string, string> = {
  queued: 'รอรับ',
  assigned: 'มอบหมายแล้ว',
  in_progress: 'กำลังทำ',
  completed: 'ออกสัญญาเสร็จแล้ว',
  cancelled: 'ยกเลิก',
};

const FILTER_TABS = ['queued', 'assigned', 'in_progress', 'completed', 'cancelled'] as const;

function getCurrentMonthIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function getTaskMonthIso(task: Task): string {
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
  const monthIndex = Number(m) - 1;
  const buddhistYear = Number(y) < 2400 ? Number(y) + 543 : Number(y);
  if (monthIndex >= 0 && monthIndex < 12) {
    return `${thaiMonths[monthIndex]} ${buddhistYear}`;
  }
  return monthIso;
}

function parseTaskOwnerInfo(notes?: string | null): {
  pc: string | null;
  fo: string | null;
  bookedBy: string | null;
  cleanNotes: string;
} {
  if (!notes) {
    return { pc: null, fo: null, bookedBy: null, cleanNotes: '' };
  }

  const pcMatch = notes.match(/AG\(PC\):\s*([^|•\]]+)/i);
  const foMatch = notes.match(/AG\(FO\):\s*([^|•\]]+)/i);
  const bookedMatch = notes.match(/AG:\s*([^|(•\]]+)/i);

  const rawPc = pcMatch ? pcMatch[1].trim() : '';
  const rawFo = foMatch ? foMatch[1].trim() : '';
  const rawBooked = bookedMatch ? bookedMatch[1].trim() : '';

  const pc = rawPc && rawPc !== 'ไม่มี' ? rawPc : null;
  const fo = rawFo && rawFo !== 'ไม่มี' ? rawFo : null;
  const bookedBy = rawBooked || null;

  // ตัดส่วน AG: ... (PC: ... | FO: ...) ออกจากการแสดงซ้ำในบรรทัดรายละเอียด
  const cleanNotes = notes
    .replace(/\s*•?\s*AG:\s*[^•\[]+/gi, '')
    .replace(/\[AG\(PC\):[^\]]+\]\s*/gi, '')
    .replace(/^\s*•\s*/, '')
    .trim();

  return { pc, fo, bookedBy, cleanNotes };
}

export default function QueuePage() {
  const router = useRouter();

  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [filter, setFilter] = useState<string>('queued');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [userId, setUserId] = useState<string | null>(null);
  const [canBackToMainDashboard, setCanBackToMainDashboard] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // ฟอร์มสร้างคิวงานธุรการใหม่
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [newTaskType, setNewTaskType] = useState<string>('contract_sign');
  const [newPriority, setNewPriority] = useState<string>('normal');
  const [newDueDate, setNewDueDate] = useState<string>('');
  const [newNotes, setNewNotes] = useState<string>('');
  const [creatingTask, setCreatingTask] = useState<boolean>(false);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const initUser = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace('/login');
        return null;
      }

      setUserId(user.id);

      const { data: profile } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      const role = String(profile?.role || user.user_metadata?.role || '')
        .trim()
        .toLowerCase();
      setCanBackToMainDashboard(ADMIN_DASHBOARD_ROLES.has(role));

      return user.id;
    } catch {
      return null;
    }
  }, [router]);

  const fetchAllTasks = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('task_queue')
        .select('*')
        .order('created_at', { ascending: true });

      if (error) throw error;
      setAllTasks(data || []);
    } catch (err: any) {
      showToast('error', err?.message || 'โหลดคิวงานไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    setSelectedMonth(getCurrentMonthIso());
    initUser();
    fetchAllTasks();
  }, [initUser, fetchAllTasks]);

  const monthTasks = useMemo(() => {
    if (!selectedMonth) return allTasks;
    return allTasks.filter((t) => getTaskMonthIso(t) === selectedMonth);
  }, [allTasks, selectedMonth]);

  const monthlyStats = useMemo(() => {
    const counts: Record<string, number> = {
      queued: 0,
      assigned: 0,
      in_progress: 0,
      completed: 0,
      cancelled: 0,
    };

    let contractCompleted = 0;
    let contractCancelled = 0;

    monthTasks.forEach((t) => {
      if (counts[t.status] !== undefined) {
        counts[t.status] += 1;
      }
      if (t.task_type === 'contract_sign') {
        if (t.status === 'completed') contractCompleted += 1;
        if (t.status === 'cancelled') contractCancelled += 1;
      }
    });

    return {
      counts,
      totalInMonth: monthTasks.length,
      contractCompleted,
      contractCancelled,
    };
  }, [monthTasks]);

  const displayedTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthTasks
      .filter((t) => t.status === filter)
      .filter((t) => {
        if (!q) return true;
        const noteText = (t.notes || '').toLowerCase();
        const typeText = (TASK_LABEL[t.task_type] || t.task_type).toLowerCase();
        return noteText.includes(q) || typeText.includes(q);
      })
      .sort((a, b) => {
        const wa = PRIORITY_WEIGHT[a.priority] ?? 99;
        const wb = PRIORITY_WEIGHT[b.priority] ?? 99;
        if (wa !== wb) return wa - wb;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      });
  }, [monthTasks, filter, searchQuery]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingTask(true);
    try {
      const { error } = await supabase.from('task_queue').insert([
        {
          task_type: newTaskType,
          priority: newPriority,
          status: 'queued',
          due_date: newDueDate || null,
          notes: newNotes.trim() || null,
          assigned_to: null,
        },
      ]);

      if (error) throw error;

      setNewNotes('');
      setNewDueDate('');
      setShowCreateForm(false);
      setFilter('queued');
      showToast('success', 'เพิ่มคิวงานธุรการใหม่เรียบร้อยแล้ว');
      await fetchAllTasks();
    } catch (err: any) {
      showToast('error', err?.message || 'เพิ่มคิวงานไม่สำเร็จ');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleUpdateStatus = async (task: Task, nextStatus: string) => {
    setBusyId(task.id);
    try {
      const payload: Record<string, any> = { status: nextStatus };
      if (nextStatus === 'in_progress' && userId) {
        payload.assigned_to = task.assigned_to || userId;
      }
      if (nextStatus === 'completed') {
        payload.completed_at = new Date().toISOString();
      }

      const { error } = await supabase
        .from('task_queue')
        .update(payload)
        .eq('id', task.id);

      if (error) throw error;

      if (task.appointment_id) {
        if (nextStatus === 'completed') {
          await supabase
            .from('appointments')
            .update({ doc_status: 'ทำสัญญาเรียบร้อย' })
            .eq('id', task.appointment_id);
        } else if (nextStatus === 'cancelled') {
          await supabase
            .from('appointments')
            .update({ status: 'ยกเลิก', assign_status: 'ยกเลิก' })
            .eq('id', task.appointment_id);
        }
      }

      showToast('success', `อัปเดตสถานะเป็น "${STATUS_LABEL[nextStatus] || nextStatus}" แล้ว`);
      await fetchAllTasks();
    } catch (err: any) {
      showToast('error', err?.message || 'อัปเดตสถานะไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  function formatDisplayDate(dateStr?: string | null) {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-slate-900">
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-semibold border ${
            toast.type === 'success'
              ? 'bg-[#0B2545] text-white border-[#E89D25]'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Top Navigation */}
      <nav className="bg-[#0B2545] text-white border-b-4 border-[#E89D25] px-4 sm:px-6 py-4 shadow-xs">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-[#F5B041]">
              BHub Connect • ระบบจัดการคิวงานหลังบ้าน
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
              คิวงานธุรการ
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="px-3.5 py-2 rounded-xl bg-[#2596BE] hover:bg-[#1E7FA2] text-white text-xs font-bold transition cursor-pointer"
            >
              {showCreateForm ? 'ปิดฟอร์มเพิ่มคิว' : '+ เพิ่มคิวงานธุรการ'}
            </button>
            {canBackToMainDashboard && (
              <button
                type="button"
                onClick={() => router.push('/')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2596BE]/25 hover:bg-[#2596BE]/40 text-white border border-[#2596BE]/50 text-xs font-bold transition cursor-pointer"
              >
                <span>←</span>
                <span>กลับหน้า Dashboard</span>
              </button>
            )}
            <button
              type="button"
              onClick={fetchAllTasks}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold transition cursor-pointer"
            >
              รีเฟรช
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/25 text-xs font-semibold transition cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
        {/* แถบตัวกรองเดือน + ค้นหา */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-bold text-[#0B2545] mb-1">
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
                className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
              >
                ดูทุกเดือน
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSelectedMonth(getCurrentMonthIso())}
                className="px-3 py-2 rounded-xl border border-[#2596BE]/40 bg-sky-50 hover:bg-sky-100 text-xs font-bold text-[#0B2545] transition cursor-pointer"
              >
                กลับมาเดือนปัจจุบัน
              </button>
            )}
          </div>

          <div className="w-full sm:w-72">
            <label className="block text-xs font-bold text-[#0B2545] mb-1">
              ค้นหาโครงการ / ห้อง / AG (PC)
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="พิมพ์ชื่อโครงการ, เลขห้อง, ชื่อ AG..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
            />
          </div>
        </div>

        {/* การ์ดสรุปตัวเลขประจำเดือน */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setFilter('completed')}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              filter === 'completed'
                ? 'bg-emerald-50/70 border-emerald-600 ring-2 ring-emerald-500/20 shadow-xs'
                : 'bg-white border-slate-200 hover:border-emerald-300'
            }`}
          >
            <div className="text-xs font-bold text-emerald-800">
              ✅ ออกสัญญาเสร็จแล้ว
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">
              {monthlyStats.counts.completed}{' '}
              <span className="text-xs font-semibold text-slate-600">ฉบับ</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              เฉพาะออกสัญญาเช่า: {monthlyStats.contractCompleted} ฉบับ
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilter('cancelled')}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              filter === 'cancelled'
                ? 'bg-rose-50/70 border-rose-600 ring-2 ring-rose-500/20 shadow-xs'
                : 'bg-white border-slate-200 hover:border-rose-300'
            }`}
          >
            <div className="text-xs font-bold text-rose-800">❌ ยกเลิก</div>
            <div className="text-2xl font-extrabold text-rose-700 mt-1">
              {monthlyStats.counts.cancelled}{' '}
              <span className="text-xs font-semibold text-slate-600">ฉบับ</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              เฉพาะออกสัญญาเช่า: {monthlyStats.contractCancelled} ฉบับ
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilter('in_progress')}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              filter === 'in_progress'
                ? 'bg-amber-50/70 border-[#E89D25] ring-2 ring-[#E89D25]/25 shadow-xs'
                : 'bg-white border-slate-200 hover:border-[#E89D25]/60'
            }`}
          >
            <div className="text-xs font-bold text-[#9A5B00]">⏳ กำลังทำ</div>
            <div className="text-2xl font-extrabold text-[#9A5B00] mt-1">
              {monthlyStats.counts.in_progress}{' '}
              <span className="text-xs font-semibold text-slate-600">เคส</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">อยู่ระหว่างดำเนินการ</div>
          </button>

          <button
            type="button"
            onClick={() => setFilter('queued')}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              filter === 'queued'
                ? 'bg-sky-50/70 border-[#2596BE] ring-2 ring-[#2596BE]/25 shadow-xs'
                : 'bg-white border-slate-200 hover:border-[#2596BE]/60'
            }`}
          >
            <div className="text-xs font-bold text-[#0B2545]">📥 รอรับงาน</div>
            <div className="text-2xl font-extrabold text-[#2596BE] mt-1">
              {monthlyStats.counts.queued}{' '}
              <span className="text-xs font-semibold text-slate-600">เคส</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">รอธุรการกดรับ</div>
          </button>

          <button
            type="button"
            onClick={() => setFilter('assigned')}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              filter === 'assigned'
                ? 'bg-indigo-50/70 border-indigo-600 ring-2 ring-indigo-500/20 shadow-xs'
                : 'bg-white border-slate-200 hover:border-indigo-300'
            }`}
          >
            <div className="text-xs font-bold text-indigo-900">📌 มอบหมายแล้ว</div>
            <div className="text-2xl font-extrabold text-indigo-700 mt-1">
              {monthlyStats.counts.assigned}{' '}
              <span className="text-xs font-semibold text-slate-600">เคส</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              รวมทั้งหมดในเดือน: {monthlyStats.totalInMonth} เคส
            </div>
          </button>
        </div>

        {/* ฟอร์มสร้างคิวงานธุรการใหม่ */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateTask}
            className="bg-white rounded-2xl border border-[#2596BE]/40 p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-extrabold text-[#0B2545]">
                สร้างคิวงานธุรการใหม่
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="text-xs text-slate-500 hover:text-[#0B2545] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#0B2545] mb-1">
                  ประเภทงาน
                </label>
                <select
                  value={newTaskType}
                  onChange={(e) => setNewTaskType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                >
                  {Object.entries(TASK_LABEL).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B2545] mb-1">
                  ระดับความเร่งด่วน
                </label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                >
                  {Object.entries(PRIORITY_LABEL).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B2545] mb-1">
                  วันครบกำหนด
                </label>
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B2545] mb-1">
                รายละเอียด / หมายเหตุ
              </label>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="เช่น โครงการ ยู ดีไลท์ รัตนาธิเบศร์ ห้อง 1205 รอเตรียมสัญญาเช่า"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={creatingTask}
                className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] text-xs font-bold transition disabled:opacity-50 cursor-pointer"
              >
                {creatingTask ? 'กำลังบันทึก...' : 'บันทึกคิวงาน'}
              </button>
            </div>
          </form>
        )}

        {/* Filter Tabs พร้อมตัวเลขจำนวน */}
        <div className="flex flex-wrap gap-2">
          {FILTER_TABS.map((s) => {
            const active = filter === s;
            const count = monthlyStats.counts[s] ?? 0;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setFilter(s)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[#0B2545] text-white border-b-2 border-[#E89D25] shadow-2xs'
                    : 'bg-white text-[#0B2545] border border-slate-200 hover:bg-sky-50'
                }`}
              >
                <span>{STATUS_LABEL[s]}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                    active
                      ? 'bg-[#E89D25] text-[#0B2545]'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Task List */}
        <div className="space-y-3">
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600 font-medium">
              กำลังโหลดรายการคิวงาน...
            </div>
          ) : displayedTasks.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              ไม่มีงานในคิวสถานะ "{STATUS_LABEL[filter]}"{' '}
              {selectedMonth ? `ประจำเดือน ${formatThaiMonthLabel(selectedMonth)}` : ''}
            </div>
          ) : (
            displayedTasks.map((task) => {
              const isBusy = busyId === task.id;
              const ownerInfo = parseTaskOwnerInfo(task.notes);

              return (
                <div
                  key={task.id}
                  className={`bg-white rounded-2xl border border-slate-200 hover:border-[#2596BE]/50 shadow-2xs p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition ${
                    ownerInfo.pc ? 'border-l-4 border-l-[#E89D25]' : ''
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0 whitespace-nowrap ${
                        PRIORITY_BADGE[task.priority] || PRIORITY_BADGE.normal
                      }`}
                    >
                      {PRIORITY_LABEL[task.priority] || task.priority.toUpperCase()}
                    </span>

                    <div className="space-y-1.5 min-w-0">
                      {/* แถวหัวข้อ + ป้าย AG (PC) เด่นชัด */}
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-[#0B2545] text-sm sm:text-base">
                          {TASK_LABEL[task.task_type] || task.task_type}
                        </p>

                        {ownerInfo.pc ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#E89D25] text-[#0B2545] border border-[#C88212] shadow-2xs">
                            <span>👑 AG (PC):</span>
                            <span>{ownerInfo.pc}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                            PC: ไม่ระบุ
                          </span>
                        )}

                        {ownerInfo.fo && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-[#0B2545] border border-[#2596BE]/40">
                            FO: {ownerInfo.fo}
                          </span>
                        )}

                        {ownerInfo.bookedBy && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                            ผู้ลงคิว: {ownerInfo.bookedBy}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-700 break-words">
                        📅 กำหนด:{' '}
                        <span className="font-semibold text-slate-900">
                          {formatDisplayDate(task.due_date)}
                        </span>
                        {ownerInfo.cleanNotes ? ` • 📝 ${ownerInfo.cleanNotes}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                    {(task.status === 'queued' || task.status === 'assigned') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateStatus(task, 'in_progress')}
                        className="px-3.5 py-2 bg-[#2596BE] hover:bg-[#1E7FA2] text-white rounded-xl text-xs font-bold transition disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {isBusy ? 'กำลังบันทึก...' : 'รับงาน'}
                      </button>
                    )}

                    {task.status === 'in_progress' && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateStatus(task, 'completed')}
                          className="px-3.5 py-2 bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] rounded-xl text-xs font-bold transition disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          {isBusy ? 'กำลังบันทึก...' : 'เสร็จสิ้น'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateStatus(task, 'cancelled')}
                          className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          ยกเลิก
                        </button>
                      </>
                    )}

                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
                        task.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-900'
                          : task.status === 'cancelled'
                          ? 'bg-rose-100 text-rose-800'
                          : task.status === 'in_progress'
                          ? 'bg-[#E89D25]/20 text-[#9A5B00]'
                          : 'bg-[#F4F8FC] text-[#0B2545]'
                      }`}
                    >
                      {STATUS_LABEL[task.status] || task.status}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}