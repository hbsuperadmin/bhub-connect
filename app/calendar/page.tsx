'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/src/utils/supabase';

interface Appointment {
  id: string;
  date: string;
  time?: string | null;
  time_slot?: string | null;
  case_type?: string | null;
  issued_by?: string | null;
  project_name?: string | null;
  contract_no?: string | null;
  room_no?: string | null;
  floor?: string | null;
  owner_name?: string | null;
  owner_phone?: string | null;
  tenant_name?: string | null;
  tenant_phone?: string | null;
  agent_name?: string | null;
  ag_pc?: string | null;
  ag_fo?: string | null;
  field_officer?: string | null;
  doc_status?: string | null;
  status?: string | null;
  notes?: string | null;
}

interface OfficerAvailability {
  id: string;
  officer_name: string;
  available_date: string;
  shift_type?: string | null;
  zone?: string | null;
}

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

const THAI_WEEKDAYS = [
  'วันอาทิตย์',
  'วันจันทร์',
  'วันอังคาร',
  'วันพุธ',
  'วันพฤหัสบดี',
  'วันศุกร์',
  'วันเสาร์',
];

const WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

const DOC_STATUS_OPTIONS = [
  'ส่งเอกสาร',
  'กำลังดำเนินการ',
  'นัดเซ็นสัญญาแล้ว',
  'ตรวจห้องแล้ว',
  'เสร็จสิ้น',
  'ยกเลิก',
];

const ROLE_LABELS: Record<string, string> = {
  superadmin: 'Superadmin',
  admin: 'Superadmin',
  bhubadmin: 'BHubadmin',
  bhub: 'BHubadmin',
  bhubfo: 'BHubFO',
  agent: 'Agent',
};

function extractNoteTag(rawNotes: string | null | undefined, label: string): string {
  if (!rawNotes) return '';
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`${escaped}:\\s*([^|•\\]\\n]+)`, 'i');
  const match = rawNotes.match(regex);
  return match ? match[1].trim() : '';
}

function formatFullThaiDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [y, m, d] = parts;
  const monthName = THAI_MONTHS[m - 1] || String(m);
  const buddhistYear = y < 2400 ? y + 543 : y;
  return `${d} ${monthName} ${buddhistYear}`;
}

function formatThaiWeekday(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '-';
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return THAI_WEEKDAYS[dt.getDay()] || '-';
}

function buildSummaryCardData(item: Appointment) {
  const notes = item.notes || '';
  const slotText =
    item.time_slot || (item.time ? item.time.slice(0, 5) : '-');

  const teamText =
    item.case_type ||
    (notes.includes('ต่อสัญญาเช่า')
      ? 'ต่อสัญญาเช่า'
      : notes.includes('ทำสัญญาเช่า')
      ? 'ทำสัญญาใหม่'
      : '-');

  const roomDetailFromNote =
    extractNoteTag(notes, 'ห้อง') ||
    (notes.split('\n')[0] || '').replace(/\[[^\]]+\]/g, '').trim();
  const roomParts = [
    item.room_no ? `ห้อง ${item.room_no}` : '',
    item.floor ? `ชั้น ${item.floor}` : '',
    !item.room_no && roomDetailFromNote ? roomDetailFromNote : '',
  ].filter(Boolean);
  const roomDisplay = roomParts.join(' ') || '-';

  const meetingFromNote = extractNoteTag(notes, 'พบ');
  const partyPair = [item.tenant_name, item.owner_name].filter(Boolean).join(' + ');
  const lesseeLessorDisplay = meetingFromNote || partyPair || '-';

  const docLocNote =
    extractNoteTag(notes, 'จุดรับเอกสาร') ||
    extractNoteTag(notes, 'รับเอกสารที่') ||
    extractNoteTag(notes, 'จุดปริ้นสัญญา');
  const assigneeBase = item.field_officer || 'รอรับงาน';
  const responsibleDisplay = docLocNote
    ? `${assigneeBase} (${docLocNote})`
    : assigneeBase;

  return {
    weekdayText: formatThaiWeekday(item.date),
    fullDateText: formatFullThaiDate(item.date),
    slotText,
    projectDisplay: item.project_name || '-',
    teamDisplay: teamText,
    roomDisplay,
    lesseeLessorDisplay,
    agentDisplay: item.agent_name || '-',
    responsibleDisplay,
    hasDocLocNote: Boolean(docLocNote),
  };
}

function BHubConnectLogo({ compact = false }: { compact?: boolean }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex items-center gap-3 select-none">
      <div className="w-11 h-11 rounded-full overflow-hidden bg-white shadow-md shadow-sky-950/50 border border-amber-300/60 shrink-0 flex items-center justify-center">
        {!imgFailed ? (
          <img
            src="/bhub-logo.jpeg"
            alt="BHub Connect Logo"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover scale-[1.13] object-center"
          />
        ) : (
          <span className="font-black text-lg text-[#062d47]">B</span>
        )}
      </div>

      {!compact && (
        <div className="min-w-0">
          <div className="flex items-baseline gap-1 leading-none">
            <span className="font-extrabold text-base tracking-tight text-white">
              BHub
            </span>
            <span className="font-bold text-sm tracking-tight text-sky-300">
              Connect
            </span>
          </div>
          <div className="text-[9.5px] font-bold tracking-widest uppercase text-amber-300/95 mt-1 truncate">
            AG &amp; BHUB TEAM
          </div>
        </div>
      )}
    </div>
  );
}

export default function CalendarPage() {
  const [currentUser, setCurrentUser] = useState<{
    name: string;
    email: string;
    role: string;
  }>({ name: 'YADA', email: '', role: 'superadmin' });

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [availabilities, setAvailabilities] = useState<OfficerAvailability[]>([]);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Calendar navigation state
  const [todayStr, setTodayStr] = useState('');
  const [currentYear, setCurrentYear] = useState(2026);
  const [currentMonth, setCurrentMonth] = useState(10); // 0-indexed (10 = พฤศจิกายน)
  const [selectedDate, setSelectedDate] = useState('');

  useEffect(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = now.getMonth();
    const dd = String(now.getDate()).padStart(2, '0');
    const formattedToday = `${yyyy}-${String(mm + 1).padStart(2, '0')}-${dd}`;

    setTodayStr(formattedToday);
    setCurrentYear(yyyy);
    setCurrentMonth(mm);
    setSelectedDate(formattedToday);

    loadCalendarData();
  }, []);

  async function loadCalendarData() {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: profile } = await supabase
          .from('users')
          .select('name, full_name, email, role')
          .eq('id', user.id)
          .maybeSingle();

        const resolvedName =
          profile?.full_name ||
          profile?.name ||
          user.email?.split('@')[0] ||
          'YADA';

        setCurrentUser({
          name: resolvedName,
          email: profile?.email || user.email || '',
          role: profile?.role || 'superadmin',
        });
      }

      const { data: apptData, error: apptError } = await supabase
        .from('appointments')
        .select('*')
        .order('date', { ascending: true })
        .order('time', { ascending: true });

      if (!apptError && apptData) {
        setAppointments(apptData as Appointment[]);
      }

      const { data: availData } = await supabase
        .from('officer_availability')
        .select('*');

      if (availData) {
        setAvailabilities(availData as OfficerAvailability[]);
      }
    } catch (err) {
      console.error('Error loading calendar:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleAssignOfficer(appointmentId: string, officerName: string) {
    const newStatus = officerName ? 'confirmed' : 'pending';

    setAppointments((prev) =>
      prev.map((item) =>
        item.id === appointmentId
          ? { ...item, field_officer: officerName, status: newStatus }
          : item
      )
    );

    const { error } = await supabase
      .from('appointments')
      .update({ field_officer: officerName, status: newStatus })
      .eq('id', appointmentId);

    if (error) {
      alert('ไม่สามารถอัปเดตผู้รับเคสได้: ' + error.message);
      loadCalendarData();
    }
  }

  async function handleUpdateDocStatus(appointmentId: string, newDocStatus: string) {
    const mappedMainStatus =
      newDocStatus === 'เสร็จสิ้น'
        ? 'completed'
        : newDocStatus === 'ยกเลิก'
        ? 'cancelled'
        : 'confirmed';

    setAppointments((prev) =>
      prev.map((item) =>
        item.id === appointmentId
          ? { ...item, doc_status: newDocStatus, status: mappedMainStatus }
          : item
      )
    );

    const { error } = await supabase
      .from('appointments')
      .update({ doc_status: newDocStatus, status: mappedMainStatus })
      .eq('id', appointmentId);

    if (error) {
      alert('ไม่สามารถอัปเดตสถานะเอกสารได้: ' + error.message);
      loadCalendarData();
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    window.location.href = '/login';
  }

  function prevMonth() {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  }

  function goToToday() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = now.getMonth();
    const dd = String(now.getDate()).padStart(2, '0');
    const formattedToday = `${yyyy}-${String(mm + 1).padStart(2, '0')}-${dd}`;
    setCurrentYear(yyyy);
    setCurrentMonth(mm);
    setSelectedDate(formattedToday);
  }

  function formatDisplayDate(dateStr?: string | null) {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${Number(parts[0]) + 543}`;
  }

  // สร้างช่องวันที่ในเดือนปัจจุบัน
  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const calendarCells: Array<{ day: number | null; dateStr: string | null }> = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    calendarCells.push({ day: null, dateStr: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(
      2,
      '0'
    )}-${String(d).padStart(2, '0')}`;
    calendarCells.push({ day: d, dateStr });
  }

  const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
  const monthlyAppointments = appointments.filter(
    (a) => a.date && a.date.startsWith(monthPrefix) && a.status !== 'cancelled'
  );
  const monthlyUnassignedCount = monthlyAppointments.filter(
    (a) => !a.field_officer || a.field_officer.trim() === ''
  ).length;

  const selectedDayAppointments = selectedDate
    ? appointments.filter((a) => a.date === selectedDate)
    : [];

  const selectedDayOfficers = selectedDate
    ? availabilities.filter((av) => av.available_date === selectedDate)
    : [];

  const isSuperadmin =
    currentUser.role === 'superadmin' || currentUser.role === 'admin';
  const userInitial = (currentUser.name || 'Y').charAt(0).toUpperCase();
  const displayRole = ROLE_LABELS[currentUser.role] || currentUser.role;

  return (
    <div
      className="min-h-screen flex bg-[#eef5fa] text-slate-900"
      suppressHydrationWarning
    >
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/60 z-30 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-gradient-to-b from-[#041f33] via-[#062d47] to-[#031726] text-white flex flex-col justify-between transition-transform duration-200 shrink-0 border-r border-sky-400/15 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-4 flex items-center justify-between border-b border-sky-400/15">
            <BHubConnectLogo />
          </div>

          <nav className="px-3.5 py-5 space-y-6">
            <div>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-sky-300/65 mb-2">
                งานทำสัญญาและคิวงาน
              </p>
              <div className="space-y-1">
                <a
                  href="/"
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white text-xs font-medium transition-colors"
                >
                  <svg
                    className="w-4 h-4 text-sky-300"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
                    />
                  </svg>
                  ภาพรวมคิวทำสัญญา
                </a>

                <a
                  href="/booking"
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white text-xs font-medium transition-colors"
                >
                  <span className="text-amber-300 font-bold">+</span>
                  ลงคิวทำสัญญาใหม่
                </a>

                <a
                  href="/calendar"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500/25 via-cyan-400/15 to-amber-400/10 border border-sky-400/35 text-white font-bold text-xs shadow-xs"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-amber-400 shadow-xs shadow-amber-400" />
                    ปฏิทินนัดหมายรวม
                  </span>
                </a>
              </div>
            </div>

            <div>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-sky-300/65 mb-2">
                ทีมภาคสนาม BHub
              </p>
              <div className="space-y-1">
                <a
                  href="/availability"
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white text-xs font-medium transition-colors"
                >
                  <svg
                    className="w-4 h-4 text-amber-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
                    />
                  </svg>
                  ลงตารางวันว่างทีมงาน
                </a>
              </div>
            </div>

            {isSuperadmin && (
              <div>
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-sky-300/65 mb-2">
                  ทีมและหลังบ้าน
                </p>
                <div className="space-y-1">
                  <a
                    href="/users"
                    className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white text-xs font-medium transition-colors"
                  >
                    <svg
                      className="w-4 h-4 text-sky-300"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                      />
                    </svg>
                    จัดการข้อมูลสมาชิก &amp; สิทธิ์
                  </a>
                </div>
              </div>
            )}
          </nav>
        </div>

        <div className="p-4 border-t border-sky-400/15 bg-[#02121d]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-400 to-amber-400 text-[#041f33] flex items-center justify-center font-extrabold text-sm shrink-0">
                {userInitial}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">
                  {currentUser.name}
                </p>
                <p className="text-[11px] text-amber-300 font-semibold truncate">
                  {displayRole}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              title="ออกจากระบบ"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-sky-900/10 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>

            <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500">
              <span className="font-bold text-[#07395a]">BHub Connect</span>
              <span>›</span>
              <span className="font-semibold text-slate-900">
                ปฏิทินนัดหมายรวม (Contract Calendar)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="/"
              className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-50 text-[#07395a] border border-sky-200 hover:bg-sky-100 transition-colors"
            >
              ดูแบบตารางรวม
            </a>
            <a
              href="/booking"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-sm shadow-amber-500/20 transition-all"
            >
              <span>+ ลงคิวทำสัญญาใหม่</span>
            </a>
          </div>
        </header>

        <main className="p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Hero Header */}
          <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#031929] via-[#063250] to-[#094c75] text-white shadow-md border border-sky-500/20 p-6 sm:p-7">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-400/15 border border-sky-300/30 text-[11px] font-bold tracking-wider uppercase text-sky-200">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span>BHUB SCHEDULE OVERVIEW</span>
                  <span className="text-amber-300">•</span>
                  <span>AG &amp; BHUB TEAM</span>
                </div>

                <h1 className="text-xl sm:text-2xl font-bold mt-2.5 tracking-tight">
                  ปฏิทินคิวออกทำสัญญาและตารางคนว่าง BHub
                </h1>
                <p className="text-xs sm:text-sm text-sky-100/85 mt-1">
                  คลิกเลือกวันที่ในปฏิทินเพื่อตรวจสอบคิวงาน รายชื่อ AG (PC/FO) และจ่ายงานทีมภาคสนามได้ทันที
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="px-4 py-3 rounded-xl bg-white/10 border border-sky-300/20 text-center">
                  <p className="text-[11px] text-sky-200">คิวเดือนนี้</p>
                  <p className="text-xl font-extrabold text-white mt-0.5">
                    {monthlyAppointments.length}
                  </p>
                </div>
                <div className="px-4 py-3 rounded-xl bg-amber-400/15 border border-amber-300/30 text-center">
                  <p className="text-[11px] text-amber-200">รอจ่ายงาน</p>
                  <p className="text-xl font-extrabold text-amber-300 mt-0.5">
                    {monthlyUnassignedCount}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Calendar + Day Detail Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Calendar Grid (8 cols) */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-sky-900/10 shadow-xs overflow-hidden">
              {/* Calendar Toolbar */}
              <div className="px-5 py-4 bg-[#f3f8fc] border-b border-sky-900/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={prevMonth}
                    className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-sky-50 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    ‹
                  </button>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#041f33] px-2">
                    {THAI_MONTHS[currentMonth]} {currentYear + 543}
                  </h2>
                  <button
                    type="button"
                    onClick={nextMonth}
                    className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-sky-50 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    ›
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <div className="hidden sm:flex items-center gap-3 text-[11px] font-semibold text-slate-600">
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                      รอจัดคน
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                      จ่ายงานแล้ว
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      เสร็จสิ้น
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={goToToday}
                    className="px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs font-bold text-[#07395a] hover:bg-sky-50 cursor-pointer"
                  >
                    วันนี้
                  </button>
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/70">
                {WEEKDAYS.map((dayName, idx) => (
                  <div
                    key={dayName}
                    className={`py-2.5 text-center text-xs font-bold ${
                      idx === 0
                        ? 'text-red-500'
                        : idx === 6
                        ? 'text-sky-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {dayName}
                  </div>
                ))}
              </div>

              {/* Calendar Days */}
              {loading ? (
                <div className="py-20 text-center text-xs text-slate-400">
                  กำลังโหลดข้อมูลปฏิทินนัดหมาย...
                </div>
              ) : (
                <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
                  {calendarCells.map((cell, index) => {
                    if (!cell.day || !cell.dateStr) {
                      return (
                        <div
                          key={`empty-${index}`}
                          className="min-h-[96px] sm:min-h-[112px] bg-slate-50/40"
                        />
                      );
                    }

                    const dayAppts = appointments.filter(
                      (a) => a.date === cell.dateStr && a.status !== 'cancelled'
                    );
                    const dayOfficers = availabilities.filter(
                      (av) => av.available_date === cell.dateStr
                    );
                    const isToday = cell.dateStr === todayStr;
                    const isSelected = cell.dateStr === selectedDate;

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => setSelectedDate(cell.dateStr!)}
                        className={`min-h-[96px] sm:min-h-[112px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-sky-50/90 ring-2 ring-inset ring-sky-500'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="w-full flex items-center justify-between">
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                              isToday
                                ? 'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-xs'
                                : isSelected
                                ? 'bg-[#063250] text-white'
                                : 'text-slate-700'
                            }`}
                          >
                            {cell.day}
                          </span>

                          {dayOfficers.length > 0 && (
                            <span
                              title={`มีเจ้าหน้าที่ว่าง ${dayOfficers.length} คน`}
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
                            >
                              ว่าง {dayOfficers.length}
                            </span>
                          )}
                        </div>

                        <div className="w-full space-y-1 mt-1.5">
                          {dayAppts.slice(0, 2).map((appt) => {
                            const isDone =
                              appt.doc_status === 'เสร็จสิ้น' ||
                              appt.status === 'completed';
                            const hasOfficer =
                              appt.field_officer &&
                              appt.field_officer.trim() !== '';

                            return (
                              <div
                                key={appt.id}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold truncate border ${
                                  isDone
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : hasOfficer
                                    ? 'bg-sky-100/80 text-[#041f33] border-sky-200'
                                    : 'bg-amber-50 text-amber-900 border-amber-300'
                                }`}
                              >
                                {(appt.time || '').slice(0, 5)}{' '}
                                {appt.project_name || 'ไม่ระบุโครงการ'}
                              </div>
                            );
                          })}

                          {dayAppts.length > 2 && (
                            <div className="text-[10px] font-bold text-sky-700 pl-1">
                              + อีก {dayAppts.length - 2} คิว
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Selected Day Details (4 cols) */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-sky-900/10 shadow-xs overflow-hidden sticky top-20">
              <div className="px-5 py-4 bg-gradient-to-r from-[#041f33] to-[#07395a] text-white">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  DAILY SCHEDULE DETAIL
                </span>
                <h3 className="text-base font-bold mt-0.5">
                  รายละเอียดวันที่ {formatDisplayDate(selectedDate)}
                </h3>
                <p className="text-[11px] text-sky-200 mt-0.5">
                  พบ {selectedDayAppointments.length} คิวนัดหมาย • ทีม BHub ว่าง{' '}
                  {selectedDayOfficers.length} คน
                </p>
              </div>

              <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
                {/* ทีม BHub ที่ลงวันว่างไว้ */}
                <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-200/80">
                  <p className="text-xs font-bold text-[#041f33] mb-2">
                    ทีมภาคสนาม BHub ที่ลงวันว่าง:
                  </p>
                  {selectedDayOfficers.length === 0 ? (
                    <p className="text-[11px] text-amber-700">
                      ยังไม่มีเจ้าหน้าที่ลงวันว่างในวันนี้
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedDayOfficers.map((av) => (
                        <span
                          key={av.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-[11px] font-semibold text-[#062d47]"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {av.officer_name}
                          {av.shift_type && (
                            <span className="text-slate-400 font-normal">
                              ({av.shift_type})
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* รายการนัดหมายของวันที่เลือก */}
                {selectedDayAppointments.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <p className="text-xs text-slate-400">
                      ยังไม่มีคิวออกทำสัญญาในวันที่เลือก
                    </p>
                    <a
                      href="/booking"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition-colors"
                    >
                      + ลงคิววันนี้นี้เลย
                    </a>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {selectedDayAppointments.map((item) => {
                      const isCancelled =
                        item.doc_status === 'ยกเลิก' ||
                        item.status === 'cancelled';
                      const summary = buildSummaryCardData(item);

                      return (
                        <div
                          key={item.id}
                          className={`p-4 rounded-xl border space-y-3 ${
                            isCancelled
                              ? 'bg-slate-50 border-slate-200 opacity-60'
                              : 'bg-white border-sky-900/15 shadow-2xs'
                          }`}
                        >
                          {/* กล่องสรุปข้อมูลแบบตารางสำหรับ Admin BHub */}
                          <div className="overflow-hidden rounded-lg border border-slate-400 text-xs">
                            <table className="w-full border-collapse text-center">
                              <tbody>
                                <tr>
                                  <th className="w-28 px-2 py-1.5 bg-[#8f644b] text-white font-bold border border-slate-400">
                                    Date
                                  </th>
                                  <td className="px-2 py-1.5 bg-[#8f644b] text-white font-bold border border-slate-400">
                                    {summary.weekdayText}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-[#8f644b] text-white font-bold border border-slate-400">
                                    Time
                                  </th>
                                  <td className="px-2 py-1.5 bg-[#8f644b] text-white font-bold border border-slate-400">
                                    {summary.fullDateText}
                                  </td>
                                </tr>
                                <tr>
                                  <td className="px-2 py-1.5 bg-[#fff2cc] text-slate-950 font-semibold border border-slate-400">
                                    {summary.slotText}
                                  </td>
                                  <td className="px-2 py-1.5 bg-[#fff2cc] text-slate-950 font-semibold border border-slate-400">
                                    {summary.slotText}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-950 font-semibold text-left border border-slate-400">
                                    Project
                                  </th>
                                  <td className="px-2 py-1.5 bg-[#c6ff8c] text-slate-950 font-semibold border border-slate-400">
                                    {summary.projectDisplay}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-950 font-semibold text-left border border-slate-400">
                                    Team
                                  </th>
                                  <td className="px-2 py-1.5 bg-[#c6ff8c] text-slate-950 font-semibold border border-slate-400">
                                    {summary.teamDisplay}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-950 font-semibold text-left border border-slate-400">
                                    Room No.
                                  </th>
                                  <td className="px-2 py-1.5 bg-[#c6ff8c] text-slate-950 font-semibold border border-slate-400">
                                    {summary.roomDisplay}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-950 font-semibold text-left border border-slate-400">
                                    Lessee / Lessor
                                  </th>
                                  <td className="px-2 py-1.5 bg-[#c6ff8c] text-slate-950 font-semibold border border-slate-400">
                                    {summary.lesseeLessorDisplay}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-950 font-semibold text-left border border-slate-400">
                                    AGENT Name
                                  </th>
                                  <td className="px-2 py-1.5 bg-[#c6ff8c] text-slate-950 font-semibold border border-slate-400">
                                    {summary.agentDisplay}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-950 font-semibold text-left border border-slate-400">
                                    ผู้รับผิดชอบ
                                  </th>
                                  <td className="px-2 py-1.5 bg-[#fff2cc] text-slate-950 font-semibold border border-slate-400">
                                    {summary.hasDocLocNote ? (
                                      <span>
                                        {item.field_officer || 'รอรับงาน'}{' '}
                                        <span className="text-red-600 font-bold">
                                          {extractNoteTag(notesOrFallback(item.notes), 'จุดรับเอกสาร') ||
                                            extractNoteTag(notesOrFallback(item.notes), 'รับเอกสารที่') ||
                                            extractNoteTag(notesOrFallback(item.notes), 'จุดปริ้นสัญญา')}
                                        </span>
                                      </span>
                                    ) : (
                                      summary.responsibleDisplay
                                    )}
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          <div className="grid grid-cols-1 gap-2 pt-1">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-1">
                                ผู้รับเคส BHub:
                              </label>
                              <select
                                disabled={isCancelled}
                                value={item.field_officer || ''}
                                onChange={(e) =>
                                  handleAssignOfficer(item.id, e.target.value)
                                }
                                className={`w-full px-3 py-1.5 rounded-lg text-xs font-bold border outline-none cursor-pointer ${
                                  item.field_officer
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : 'bg-amber-50 text-amber-800 border-amber-300'
                                }`}
                              >
                                <option value="">
                                  -- เลือกคนว่าง ({selectedDayOfficers.length} คน) --
                                </option>
                                {item.field_officer &&
                                  !selectedDayOfficers.some(
                                    (av) =>
                                      av.officer_name === item.field_officer
                                  ) && (
                                    <option value={item.field_officer}>
                                      {item.field_officer} (มอบหมายแล้ว)
                                    </option>
                                  )}
                                {selectedDayOfficers.map((av) => (
                                  <option key={av.id} value={av.officer_name}>
                                    {av.officer_name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-1">
                                สถานะเอกสาร:
                              </label>
                              <select
                                value={item.doc_status || 'ส่งเอกสาร'}
                                onChange={(e) =>
                                  handleUpdateDocStatus(item.id, e.target.value)
                                }
                                className="w-full px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 outline-none cursor-pointer"
                              >
                                {DOC_STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function notesOrFallback(raw?: string | null): string {
  return raw || '';
}
