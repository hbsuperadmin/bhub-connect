'use client';

import React, { useEffect, useState, useMemo } from 'react';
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
  agent_name?: string;
  ag_pc?: string | null;
  ag_fo?: string | null;
  field_officer?: string | null;
  assign_status?: string | null;
  doc_status?: string;
  status?: string;
  notes?: string;
  inspection_file_url?: string | null;
}

interface FieldAvailability {
  id: string;
  date: string;
  officer_name?: string;
  user_name?: string;
  name?: string;
  zone?: string;
  time_slot?: string;
  status?: string;
}

interface UserProfile {
  id: string;
  name: string;
  full_name?: string | null;
  role: string;
}

const ADMIN_DASHBOARD_ROLES = new Set([
  'superadmin',
  'admin',
  'bhubadmin',
  'bhub',
]);

const PRINT_BRANCH_OPTIONS = [
  'สาขาริชพาร์ค @ บางซ่อน',
  'สาขายู ดีไลท์ รัชวิภา',
  'สาขายู ดีไลท์ รัตนาธิเบศร์',
  'สาขาศุภาลัย ซิตี้ รีสอร์ท จรัญฯ 91',
  'เซ็นออนไลน์ทั้งหมด (ไม่ต้องปริ้น)',
] as const;

const DOC_DROP_LOCATIONS = [
  'เก็บไว้ที่ Center / ธุรการสาขา',
  'ส่งมอบให้ AG (PC/FO) แล้ว',
  'ส่งให้ผู้เช่าและเจ้าของครบแล้ว',
  'รอส่งไปรษณีย์ให้เจ้าของห้อง',
] as const;

const DOC_STATUS_OPTIONS = [
  'รอตรวจสอบเอกสาร',
  'ส่งใบตรวจห้องแล้ว',
  'เอกสารครบพร้อมทำสัญญา',
  'ต้องแก้ไขเอกสาร',
  'ทำสัญญาเรียบร้อย',
];

const ZONE_OPTIONS = [
  'ทุกโซน',
  'บางซ่อน / เตาปูน / รัชวิภา',
  'รัชดา / ลาดพร้าว / พหลโยธิน',
  'รัตนาธิเบศร์ / นนทบุรี',
  'จรัญฯ / ปิ่นเกล้า / ฝั่งธน',
  'สุขุมวิท / พระราม 9 / อโศก',
];

const TIME_SLOT_OPTIONS = [
  { value: 'ทั้งวัน', label: 'ทั้งวัน (09:00 - 20:00)', short: 'ทั้งวัน' },
  { value: 'ช่วงเช้า (09:00-12:00)', label: 'ช่วงเช้า (09:00 - 12:00)', short: 'เช้า 09-12' },
  { value: 'ช่วงบ่าย (13:00-17:00)', label: 'ช่วงบ่าย (13:00 - 17:00)', short: 'บ่าย 13-17' },
  { value: 'ช่วงเย็น (17:00-20:00)', label: 'ช่วงเย็น (17:00 - 20:00)', short: 'เย็น 17-20' },
];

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

const WEEK_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

function extractInspectionFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/ไฟล์ตรวจห้อง:\s*([^\]|\n]+)/);
  return match ? match[1].trim() : '';
}

function extractPrintBranchFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/จุดปริ้นสัญญา:\s*([^\]|\n]+)/);
  return match ? match[1].trim() : '';
}

function extractDocDropFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/จุดเก็บเอกสาร:\s*([^\]|\n]+)/);
  return match ? match[1].trim() : '';
}

export default function FieldOfficerDashboardPage() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [availabilities, setAvailabilities] = useState<FieldAvailability[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [togglingDate, setTogglingDate] = useState<string | null>(null);

  const [inspectionInputs, setInspectionInputs] = useState<Record<string, string>>({});
  const [printBranchInputs, setPrintBranchInputs] = useState<Record<string, string>>({});
  const [docDropInputs, setDocDropInputs] = useState<Record<string, string>>({});

  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameInput, setEditNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [todayStr, setTodayStr] = useState<string>('');
  const [calYear, setCalYear] = useState<number>(2026);
  const [calMonth, setCalMonth] = useState<number>(10);
  const [selectedZone, setSelectedZone] = useState<string>(ZONE_OPTIONS[0]);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>(TIME_SLOT_OPTIONS[0].value);

  const [searchTerm, setSearchTerm] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = now.getMonth();
    const dd = String(now.getDate()).padStart(2, '0');
    setTodayStr(`${yyyy}-${String(mm + 1).padStart(2, '0')}-${dd}`);
    setCalYear(yyyy);
    setCalMonth(mm);

    loadFieldDashboard();
  }, []);

  function showToast(type: 'success' | 'error', text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  }

  async function loadFieldDashboard() {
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
        .select('id, name, full_name, role')
        .eq('id', user.id)
        .single();

      const resolvedRole = String(
        profile?.role || user.user_metadata?.role || 'bhubfo'
      )
        .trim()
        .toLowerCase();

      const resolvedUser: UserProfile = {
        id: user.id,
        name: profile?.name || user.email?.split('@')[0] || 'เจ้าหน้าที่ BHub',
        full_name: profile?.full_name || profile?.name || user.email?.split('@')[0] || 'เจ้าหน้าที่ BHub',
        role: resolvedRole,
      };
      setCurrentUser(resolvedUser);
      setEditNameInput(resolvedUser.full_name || resolvedUser.name || '');

      const [{ data: apptData }, { data: availData }] = await Promise.all([
        supabase.from('appointments').select('*').order('date', { ascending: true }),
        supabase.from('field_availability').select('*').order('date', { ascending: true }),
      ]);

      const rows = (apptData as Appointment[]) || [];
      setAppointments(rows);
      setAvailabilities(availData || []);

      const initialLinks: Record<string, string> = {};
      const initialPrints: Record<string, string> = {};
      const initialDrops: Record<string, string> = {};

      rows.forEach((r) => {
        initialLinks[r.id] = r.inspection_file_url || extractInspectionFromNotes(r.notes) || '';
        initialPrints[r.id] = extractPrintBranchFromNotes(r.notes) || PRINT_BRANCH_OPTIONS[0];
        initialDrops[r.id] = extractDocDropFromNotes(r.notes) || DOC_DROP_LOCATIONS[0];
      });

      setInspectionInputs(initialLinks);
      setPrintBranchInputs(initialPrints);
      setDocDropInputs(initialDrops);
    } catch (err) {
      console.error('Error loading เจ้าหน้าที่ BHub dashboard:', err);
    } finally {
      setLoading(false);
    }
  }

  const normalizedRole = useMemo(() => {
    return String(currentUser?.role || '').trim().toLowerCase();
  }, [currentUser]);

  const canBackToMainDashboard = useMemo(() => {
    return ADMIN_DASHBOARD_ROLES.has(normalizedRole);
  }, [normalizedRole]);

  const displayName = useMemo(() => {
    return (currentUser?.full_name || currentUser?.name || 'เจ้าหน้าที่ BHub').trim();
  }, [currentUser]);

  function isMyAssignedJob(item: Appointment): boolean {
    if (!item.field_officer) return false;
    const fo = item.field_officer.trim().toLowerCase();
    const candidates = [currentUser?.name, currentUser?.full_name]
      .filter(Boolean)
      .map((n) => String(n).trim().toLowerCase());
    return candidates.some((c) => c.length > 0 && (fo === c || fo.includes(c)));
  }

  const openJobs = useMemo(() => {
    return appointments.filter((item) => {
      if (item.status === 'ยกเลิก') return false;
      const hasFO = Boolean(item.field_officer && item.field_officer.trim());
      if (hasFO) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          (item.project_name || '').toLowerCase().includes(q) ||
          (item.room_no || '').toLowerCase().includes(q) ||
          (item.agent_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [appointments, searchTerm]);

  const myJobs = useMemo(() => {
    return appointments.filter((item) => {
      if (!isMyAssignedJob(item)) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          (item.project_name || '').toLowerCase().includes(q) ||
          (item.room_no || '').toLowerCase().includes(q) ||
          (item.agent_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [appointments, currentUser, searchTerm]);

  const myAvailabilities = useMemo(() => {
    const candidates = [currentUser?.name, currentUser?.full_name]
      .filter(Boolean)
      .map((n) => String(n).trim().toLowerCase());

    return availabilities.filter((a) => {
      const owner = String(a.officer_name || a.user_name || a.name || '')
        .trim()
        .toLowerCase();
      return candidates.some((c) => c.length > 0 && (owner === c || owner.includes(c)));
    });
  }, [availabilities, currentUser]);

  const myAvailByDate = useMemo(() => {
    const map: Record<string, FieldAvailability> = {};
    myAvailabilities.forEach((av) => {
      if (av.date) map[av.date] = av;
    });
    return map;
  }, [myAvailabilities]);

  const myJobsCountByDate = useMemo(() => {
    const map: Record<string, number> = {};
    myJobs.forEach((j) => {
      if (j.date && j.status !== 'ยกเลิก') {
        map[j.date] = (map[j.date] || 0) + 1;
      }
    });
    return map;
  }, [myJobs]);

  const calendarDays = useMemo(() => {
    const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(calMonth + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ dateStr: `${calYear}-${mm}-${dd}`, dayNum: d });
    }
    return cells;
  }, [calYear, calMonth]);

  async function handleToggleCalendarDate(dateStr: string) {
    if (!displayName || togglingDate) return;
    setTogglingDate(dateStr);

    try {
      const existing = myAvailByDate[dateStr];

      if (existing) {
        const isSameSetting =
          (existing.time_slot || 'ทั้งวัน') === selectedTimeSlot &&
          (existing.zone || 'ทุกโซน') === selectedZone;

        if (!isSameSetting) {
          const { error } = await supabase
            .from('field_availability')
            .update({
              time_slot: selectedTimeSlot,
              zone: selectedZone,
            })
            .eq('id', existing.id);

          if (error) throw error;

          setAvailabilities((prev) =>
            prev.map((a) =>
              a.id === existing.id
                ? { ...a, time_slot: selectedTimeSlot, zone: selectedZone }
                : a
            )
          );
          showToast(
            'success',
            `อัปเดตวันที่ ${formatDisplayDate(dateStr)} เป็น ${selectedTimeSlot} (${selectedZone}) แล้ว`
          );
        } else {
          const { error } = await supabase
            .from('field_availability')
            .delete()
            .eq('id', existing.id);

          if (error) throw error;

          setAvailabilities((prev) => prev.filter((a) => a.id !== existing.id));
          showToast('success', `ยกเลิกวันว่างวันที่ ${formatDisplayDate(dateStr)} แล้ว`);
        }
      } else {
        const payload = {
          date: dateStr,
          officer_name: displayName,
          user_name: displayName,
          name: displayName,
          zone: selectedZone,
          time_slot: selectedTimeSlot,
          status: 'ว่าง',
        };

        const { data, error } = await supabase
          .from('field_availability')
          .insert([payload])
          .select()
          .single();

        if (error) throw error;

        if (data) {
          setAvailabilities((prev) => [...prev, data]);
        } else {
          await loadFieldDashboard();
        }
        showToast(
          'success',
          `ลงวันว่าง ${formatDisplayDate(dateStr)} • ${selectedTimeSlot} (${selectedZone})`
        );
      }
    } catch (err: any) {
      showToast('error', err?.message || 'อัปเดตวันว่างไม่สำเร็จ');
    } finally {
      setTogglingDate(null);
    }
  }

  function handlePrevMonth() {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  }

  function handleGoToday() {
    const now = new Date();
    setCalYear(now.getFullYear());
    setCalMonth(now.getMonth());
  }

  async function handleClaimJob(job: Appointment) {
    if (!displayName) return;
    setBusyId(job.id);
    try {
      const { error } = await supabase
        .from('appointments')
        .update({
          field_officer: displayName,
          assign_status: 'รับงานแล้ว',
          status: job.status === 'รอดำเนินการ' ? 'รับงานแล้ว' : job.status || 'รับงานแล้ว',
        })
        .eq('id', job.id);

      if (error) throw error;

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === job.id
            ? {
                ...a,
                field_officer: displayName,
                assign_status: 'รับงานแล้ว',
                status: a.status === 'รอดำเนินการ' ? 'รับงานแล้ว' : a.status || 'รับงานแล้ว',
              }
            : a
        )
      );
      showToast('success', `รับงาน ${job.project_name} ห้อง ${job.room_no} เรียบร้อยแล้ว`);
    } catch (err: any) {
      showToast('error', err?.message || 'รับงานไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReturnJob(job: Appointment) {
    setBusyId(job.id);
    try {
      const returnLog = `[คืนงานภาคสนามโดย ${displayName}]`;
      const updatedNotes = [job.notes || '', returnLog].filter(Boolean).join('\n');

      const { error } = await supabase
        .from('appointments')
        .update({
          field_officer: null,
          assign_status: 'คืนงาน / รอรับงานใหม่',
          status: 'รอดำเนินการ',
          notes: updatedNotes,
        })
        .eq('id', job.id);

      if (error) throw error;

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === job.id
            ? {
                ...a,
                field_officer: null,
                assign_status: 'คืนงาน / รอรับงานใหม่',
                status: 'รอดำเนินการ',
                notes: updatedNotes,
              }
            : a
        )
      );
      showToast('success', `คืนงาน ${job.project_name} ห้อง ${job.room_no} กลับเข้าระบบแล้ว`);
    } catch (err: any) {
      showToast('error', err?.message || 'คืนงานไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveFieldProgress(job: Appointment, closeJob = false) {
    setBusyId(job.id);
    try {
      const printBranch = printBranchInputs[job.id] || PRINT_BRANCH_OPTIONS[0];
      const docDrop = docDropInputs[job.id] || DOC_DROP_LOCATIONS[0];
      const fileLink = (inspectionInputs[job.id] || '').trim();

      const cleanedBase = String(job.notes || '')
        .replace(/\n?\[ภาคสนามอัปเดต:[^\]]+\]/g, '')
        .trim();

      const updateParts = [
        `จุดปริ้นสัญญา: ${printBranch}`,
        `จุดเก็บเอกสาร: ${docDrop}`,
        fileLink ? `ไฟล์ตรวจห้อง: ${fileLink}` : '',
        closeJob ? `ปิดจ๊อบครบทุกฝ่ายโดย ${displayName}` : '',
      ].filter(Boolean);

      const updatedNotes = `${cleanedBase}\n[ภาคสนามอัปเดต: ${updateParts.join(' | ')}]`.trim();

      const nextDocStatus = closeJob
        ? 'ทำสัญญาเรียบร้อย'
        : fileLink && job.doc_status === 'รอตรวจสอบเอกสาร'
        ? 'ส่งใบตรวจห้องแล้ว'
        : job.doc_status || 'รับงานแล้ว';

      const nextStatus = closeJob ? 'เสร็จสิ้น' : job.status || 'รับงานแล้ว';

      const { error } = await supabase
        .from('appointments')
        .update({
          doc_status: nextDocStatus,
          status: nextStatus,
          notes: updatedNotes,
        })
        .eq('id', job.id);

      if (error) throw error;

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === job.id
            ? {
                ...a,
                doc_status: nextDocStatus,
                status: nextStatus,
                notes: updatedNotes,
              }
            : a
        )
      );

      showToast(
        'success',
        closeJob
          ? `🎉 ปิดจ๊อบ ${job.project_name} ห้อง ${job.room_no} เรียบร้อยแล้ว`
          : `บันทึกจุดปริ้น/ใบตรวจห้องและตำแหน่งเอกสารเรียบร้อยแล้ว`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกข้อมูลภาคสนามไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDocStatusChange(job: Appointment, nextDocStatus: string) {
    setBusyId(job.id);
    try {
      const nextStatus =
        nextDocStatus === 'ทำสัญญาเรียบร้อย' ? 'เสร็จสิ้น' : job.status || 'รับงานแล้ว';

      const { error } = await supabase
        .from('appointments')
        .update({
          doc_status: nextDocStatus,
          status: nextStatus,
        })
        .eq('id', job.id);

      if (error) throw error;

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === job.id ? { ...a, doc_status: nextDocStatus, status: nextStatus } : a
        )
      );
      showToast('success', `อัปเดตสถานะเป็น "${nextDocStatus}" แล้ว`);
    } catch (err: any) {
      showToast('error', err?.message || 'อัปเดตสถานะไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveMyName(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) return;
    const trimmed = editNameInput.trim();
    if (!trimmed) return;

    setSavingName(true);
    try {
      const { error } = await supabase
        .from('users')
        .update({ name: trimmed, full_name: trimmed })
        .eq('id', currentUser.id);

      if (error) throw error;

      await supabase.auth.updateUser({
        data: { name: trimmed, full_name: trimmed },
      });

      setCurrentUser((prev) =>
        prev ? { ...prev, name: trimmed, full_name: trimmed } : prev
      );
      setIsEditingName(false);
      showToast('success', 'บันทึกชื่อเจ้าหน้าที่ BHub เรียบร้อยแล้ว');
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกชื่อไม่สำเร็จ');
    } finally {
      setSavingName(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  function formatDisplayDate(dateStr?: string) {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function getShortSlotLabel(slot?: string) {
    if (!slot || slot === 'ทั้งวัน') return 'ทั้งวัน';
    const found = TIME_SLOT_OPTIONS.find((s) => s.value === slot);
    return found ? found.short : slot;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F8FC] text-[#0B2545] text-sm font-medium">
        กำลังโหลด Dashboard เจ้าหน้าที่ BHub...
      </div>
    );
  }

  const completedCount = myJobs.filter((j) => j.doc_status === 'ทำสัญญาเรียบร้อย').length;

  return (
    <div className="min-h-screen bg-[#F4F8FC] p-4 md:p-8 text-slate-900">
      <div className="max-w-6xl mx-auto space-y-6">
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

        {/* Top Banner */}
        <div className="bg-[#0B2545] text-white p-6 rounded-2xl shadow-sm border-b-4 border-[#E89D25] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#F5B041]">
              BHub Connect • กระดานเจ้าหน้าที่ BHub (BhubFo) ปฏิทินลงวันว่าง รับงาน คืนงาน และปิดจ๊อบ
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold tracking-tight">
              Dashboard เจ้าหน้าที่ภาคสนาม (BHub Field)
            </h1>

            {!isEditingName ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-sky-100 pt-0.5">
                <span>
                  เจ้าหน้าที่ BHub: <span className="font-bold text-white">{displayName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditNameInput(displayName);
                    setIsEditingName(true);
                  }}
                  className="px-2.5 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-[#F5B041] text-[11px] font-semibold border border-white/15 transition cursor-pointer"
                >
                  ✏️ แก้ไขชื่อ
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveMyName} className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  required
                  value={editNameInput}
                  onChange={(e) => setEditNameInput(e.target.value)}
                  className="px-3 py-1 rounded-lg bg-white/10 border border-[#2596BE] text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                />
                <button
                  type="submit"
                  disabled={savingName}
                  className="px-3 py-1 rounded-lg bg-[#2596BE] hover:bg-[#1E7FA2] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                >
                  {savingName ? 'กำลังบันทึก...' : 'บันทึก'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingName(false)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-sky-100 text-xs transition cursor-pointer"
                >
                  ยกเลิก
                </button>
              </form>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canBackToMainDashboard && (
              <button
                type="button"
                onClick={() => router.push('/')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#2596BE]/25 hover:bg-[#2596BE]/40 text-white border border-[#2596BE]/50 text-xs font-bold transition cursor-pointer"
              >
                <span>←</span>
                <span>กลับหน้า Dashboard</span>
              </button>
            )}
            <button
              type="button"
              onClick={loadFieldDashboard}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold transition cursor-pointer"
            >
              รีเฟรช
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/25 text-xs font-semibold transition cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500">คิวเปิดให้กดรับงาน</div>
            <div className="text-2xl font-extrabold text-[#E89D25] mt-1">{openJobs.length}</div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500">งานที่ฉันรับไว้แล้ว</div>
            <div className="text-2xl font-extrabold text-[#2596BE] mt-1">{myJobs.length}</div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500">ปิดจ๊อบเรียบร้อยแล้ว</div>
            <div className="text-2xl font-extrabold text-[#0B2545] mt-1">{completedCount}</div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500">วันที่ฉันลงวันว่างไว้</div>
            <div className="text-2xl font-extrabold text-[#0B2545] mt-1">
              {myAvailabilities.length}
            </div>
          </div>
        </div>

        {/* Section 1: ปฏิทินลงวันว่าง */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0B2545]">
                1. ปฏิทินลงวันว่างเจ้าหน้าที่ BHub (เลือก Slot เวลา &amp; โซน แล้วคลิกวันที่)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ข้อมูลวันว่างและช่วงเวลาจะไปแสดงให้ AG เห็นตอนลงคิวทำสัญญาในหน้า /booking
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">⏰ Slot เวลา:</span>
                <select
                  value={selectedTimeSlot}
                  onChange={(e) => setSelectedTimeSlot(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#2596BE]/40 bg-sky-50/70 text-xs font-semibold text-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                >
                  {TIME_SLOT_OPTIONS.map((slot) => (
                    <option key={slot.value} value={slot.value}>
                      {slot.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">📍 โซน:</span>
                <select
                  value={selectedZone}
                  onChange={(e) => setSelectedZone(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-[#F4F8FC] text-xs font-semibold text-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                >
                  {ZONE_OPTIONS.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between bg-[#F4F8FC] px-4 py-2.5 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-sky-50 text-xs font-semibold text-[#0B2545] transition cursor-pointer"
            >
              ← เดือนก่อน
            </button>

            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-bold text-[#0B2545]">
                {THAI_MONTHS[calMonth]} {calYear + 543}
              </span>
              <button
                type="button"
                onClick={handleGoToday}
                className="px-2.5 py-1 rounded-md bg-[#0B2545]/10 hover:bg-[#0B2545]/20 text-[11px] font-bold text-[#0B2545] transition cursor-pointer"
              >
                วันนี้
              </button>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-sky-50 text-xs font-semibold text-[#0B2545] transition cursor-pointer"
            >
              เดือนถัดไป →
            </button>
          </div>

          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <div className="grid grid-cols-7 bg-[#0B2545]/5 border-b border-slate-200">
              {WEEK_DAYS.map((day, idx) => (
                <div
                  key={day}
                  className={`py-2.5 text-center text-xs font-bold ${
                    idx === 0 || idx === 6 ? 'text-rose-600' : 'text-[#0B2545]'
                  }`}
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-slate-200 bg-white">
              {calendarDays.map((cell, index) => {
                if (!cell.dateStr || !cell.dayNum) {
                  return <div key={`empty-${index}`} className="h-24 sm:h-28 bg-slate-50/60" />;
                }

                const availRecord = myAvailByDate[cell.dateStr];
                const isAvail = Boolean(availRecord);
                const isToday = cell.dateStr === todayStr;
                const jobsCount = myJobsCountByDate[cell.dateStr] || 0;
                const isBusy = togglingDate === cell.dateStr;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleCalendarDate(cell.dateStr!)}
                    className={`h-24 sm:h-28 p-2 text-left flex flex-col justify-between transition relative cursor-pointer ${
                      isAvail
                        ? 'bg-sky-50/90 hover:bg-sky-100/80'
                        : 'bg-white hover:bg-[#F4F8FC]'
                    } ${isBusy ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                          isToday
                            ? 'bg-[#0B2545] text-white'
                            : isAvail
                            ? 'text-[#0B2545]'
                            : 'text-slate-700'
                        }`}
                      >
                        {cell.dayNum}
                      </span>

                      {jobsCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#E89D25] text-slate-950 text-[10px] font-extrabold">
                          {jobsCount} งาน
                        </span>
                      )}
                    </div>

                    {isAvail ? (
                      <div className="space-y-0.5 w-full">
                        <div className="inline-block px-1.5 py-0.5 rounded bg-[#2596BE] text-white text-[10px] font-bold">
                          ✓ {getShortSlotLabel(availRecord.time_slot)}
                        </div>
                        <div className="text-[10px] text-[#0B2545] truncate">
                          {availRecord.zone || 'ทุกโซน'}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-400">คลิกเปิดว่าง</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาชื่อโครงการ, เลขห้อง, หรือชื่อ AG ผู้ลงคิว..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F4F8FC] text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2596BE]"
          />
        </div>

        {/* Section 2: งานที่ฉันรับผิดชอบอยู่ */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-[#0B2545]">
            2. งานที่ฉันรับผิดชอบอยู่ ({myJobs.length})
          </h2>

          {myJobs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              ยังไม่มีงานที่คุณกดรับไว้ สามารถเลือกกดรับคิวจากรายการด้านล่างได้เลยค่ะ
            </div>
          ) : (
            <div className="space-y-4">
              {myJobs.map((job) => {
                const isJobDone = job.doc_status === 'ทำสัญญาเรียบร้อย';

                return (
                  <div
                    key={job.id}
                    className={`p-4 rounded-2xl border space-y-3 ${
                      isJobDone
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : 'border-[#2596BE]/40 bg-sky-50/40'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm sm:text-base font-bold text-[#0B2545]">
                            {job.project_name} (ห้อง {job.room_no})
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border border-[#2596BE]/30 text-[#0B2545]">
                            {job.case_type}
                          </span>
                          {isJobDone && (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-600 text-white">
                              🎉 ปิดจ๊อบครบทุกฝ่ายแล้ว
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600">
                          📅 {formatDisplayDate(job.date)} • ⏰ {job.time_slot || job.time || '-'} • ผู้ลงคิว:{' '}
                          <span className="font-semibold text-[#0B2545]">
                            {job.agent_name || '-'}
                          </span>
                        </div>
                        {(job.ag_pc || job.ag_fo) && (
                          <div className="text-xs text-slate-600">
                            👑 AG(PC ผู้หา Lead): <strong>{job.ag_pc || 'ไม่มี'}</strong> • 🚶 AG(FO ผู้พาเยี่ยมชม):{' '}
                            <strong>{job.ag_fo || 'ไม่มี'}</strong>
                          </div>
                        )}
                        {job.notes && (
                          <div className="text-xs text-slate-500 whitespace-pre-line">
                            📝 หมายเหตุ: {job.notes}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={job.doc_status || 'รอตรวจสอบเอกสาร'}
                          disabled={busyId === job.id}
                          onChange={(e) => handleDocStatusChange(job, e.target.value)}
                          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                        >
                          {DOC_STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>

                        {!isJobDone && (
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => handleReturnJob(job)}
                            className="px-3.5 py-2 rounded-xl border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold transition cursor-pointer"
                          >
                            ↩️ คืนงาน
                          </button>
                        )}
                      </div>
                    </div>

                    {/* ส่วนแจ้งจุดปริ้นสัญญา, แนบใบตรวจห้อง, จุดเก็บเอกสาร และปุ่มปิดจ๊อบ */}
                    <div className="pt-3 border-t border-sky-200/70 grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                          🖨️ แจ้งสาขาที่ปริ้นสัญญา
                        </label>
                        <select
                          value={printBranchInputs[job.id] || PRINT_BRANCH_OPTIONS[0]}
                          onChange={(e) =>
                            setPrintBranchInputs((prev) => ({
                              ...prev,
                              [job.id]: e.target.value,
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                        >
                          {PRINT_BRANCH_OPTIONS.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                          📦 แจ้ง Center/AG: เอกสารอยู่ที่ใด
                        </label>
                        <select
                          value={docDropInputs[job.id] || DOC_DROP_LOCATIONS[0]}
                          onChange={(e) =>
                            setDocDropInputs((prev) => ({
                              ...prev,
                              [job.id]: e.target.value,
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                        >
                          {DOC_DROP_LOCATIONS.map((loc) => (
                            <option key={loc} value={loc}>
                              {loc}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                          📄 ลิงก์ใบตรวจรับห้อง
                        </label>
                        <input
                          type="text"
                          value={inspectionInputs[job.id] || ''}
                          onChange={(e) =>
                            setInspectionInputs((prev) => ({
                              ...prev,
                              [job.id]: e.target.value,
                            }))
                          }
                          placeholder="วางลิงก์ Google Drive / รูปตรวจห้อง..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyId === job.id}
                        onClick={() => handleSaveFieldProgress(job, false)}
                        className="px-3.5 py-2 rounded-xl bg-white hover:bg-sky-50 text-[#0B2545] border border-[#2596BE] text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                      >
                        💾 บันทึกจุดปริ้น / ใบตรวจห้อง
                      </button>

                      {!isJobDone && (
                        <button
                          type="button"
                          disabled={busyId === job.id}
                          onClick={() => handleSaveFieldProgress(job, true)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                        >
                          🎉 เอกสารครบทุกฝ่าย → ปิดจ๊อบ
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Section 3: คิวเปิดให้กดรับงาน */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-[#0B2545]">
            3. คิวที่เปิดให้กดรับงาน ({openJobs.length})
          </h2>

          {openJobs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              ไม่มีคิวว่างที่รอรับงานในขณะนี้
            </div>
          ) : (
            <div className="space-y-3">
              {openJobs.map((job) => (
                <div
                  key={job.id}
                  className="p-4 rounded-2xl border border-slate-200 hover:border-[#2596BE]/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm sm:text-base font-bold text-[#0B2545]">
                        {job.project_name} (ห้อง {job.room_no})
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F4F8FC] text-[#0B2545]">
                        {job.case_type}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      📅 {formatDisplayDate(job.date)} • ⏰ {job.time_slot || job.time || '-'} • ผู้ลงคิว:{' '}
                      <span className="font-semibold text-[#0B2545]">
                        {job.agent_name || '-'}
                      </span>
                    </div>
                    {(job.ag_pc || job.ag_fo) && (
                      <div className="text-xs text-slate-600">
                        👑 AG(PC): <strong>{job.ag_pc || 'ไม่มี'}</strong> • 🚶 AG(FO):{' '}
                        <strong>{job.ag_fo || 'ไม่มี'}</strong>
                      </div>
                    )}
                    {job.notes && (
                      <div className="text-xs text-slate-500 whitespace-pre-line">
                        📝 หมายเหตุ: {job.notes}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => handleClaimJob(job)}
                    className="px-4 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] text-xs font-bold transition disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {busyId === job.id ? 'กำลังรับงาน...' : '✓ รับงานนี้'}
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