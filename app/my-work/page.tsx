'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '../../src/utils/supabase';
import NotificationBell, { BellNotificationItem } from '../../src/components/NotificationBell';

const TIME_SLOTS = [
  { id: 'รอบเช้า 1', label: 'รอบเช้า 1', time: '09:00 - 10:30' },
  { id: 'รอบสาย 2', label: 'รอบสาย 2', time: '11:00 - 12:30' },
  { id: 'รอบบ่าย 3', label: 'รอบบ่าย 3', time: '13:30 - 15:00' },
  { id: 'รอบเย็น 4', label: 'รอบเย็น 4', time: '15:30 - 17:00' },
  { id: 'รอบค่ำ 5', label: 'รอบค่ำ 5', time: '17:30 - 19:00' },
];

const DASHBOARD_ROLES = new Set(['superadmin', 'admin', 'bhubadmin', 'bhub']);
const CONTRACT_ROLES = new Set(['bhub_contract', 'contract_admin', 'admin_staff', 'staff']);
const CLAIMABLE_CANCEL_STATUS = 'ยกเลิก (ไปหน้างานแล้ว • เคลมค่าบริการ)';

interface Appointment {
  id: string;
  project_name: string;
  room_no: string;
  date: string;
  time_slot?: string;
  time?: string;
  actual_time?: string | null;
  time_confirmed?: boolean | null;
  case_type: string;
  agent_name?: string;
  ag_pc?: string | null;
  ag_fo?: string | null;
  field_officer?: string | null;
  assign_status?: string | null;
  doc_status?: string;
  status?: string;
  notes?: string;
  tracking_carrier?: string | null;
  tracking_number?: string | null;
  inspection_file_url?: string | null;
  lease_contract_url?: string | null;
  field_arrived_at?: string | null;
  field_claim_status?: string | null;
  field_claim_note?: string | null;
}

interface FieldAvailability {
  id: string;
  date: string;
  officer_name?: string;
  user_name?: string;
  name?: string;
  zone?: string;
  zones?: string;
  time_slot?: string;
  time_slots?: string[];
  status?: string;
}

interface UserProfile {
  id: string;
  name: string;
  full_name?: string | null;
  email_prefix?: string;
  previous_names?: string[];
  role: string;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function isFutureAppointmentDate(dateStr?: string | null, todayIso?: string): boolean {
  const cleanDate = String(dateStr || '').slice(0, 10);
  if (!cleanDate || !todayIso) return false;
  return cleanDate > todayIso;
}

function isFieldOnlyCaseType(item: Appointment): boolean {
  const doc = String(item.doc_status || '').trim();
  if (doc.includes('ไม่ผ่านฝ่ายออกสัญญา') || doc.includes('งานภาคสนาม')) {
    return true;
  }
  return /ย้ายออก|คืนห้อง|ตรวจรับห้อง|ตรวจห้อง|ดูแลหลังการเช่า/i.test(
    String(item.case_type || '')
  );
}

function isCancelledStatus(status?: string | null): boolean {
  const s = String(status || '').trim();
  return s === 'ยกเลิก' || s.startsWith('ยกเลิก');
}

function getCurrentYearMonth(): string {
  return '';
}

function buildYearMonthFromDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function parseAppointmentDateTime(dateStr?: string, slotStr?: string): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [year, month, day] = parts;

  let hour = 9;
  let minute = 0;
  const startMatch = String(slotStr || '').match(/(\d{1,2}):(\d{2})/);
  if (startMatch) {
    hour = Number(startMatch[1]);
    minute = Number(startMatch[2]);
  }

  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

function getHoursUntilAppointment(dateStr?: string, slotStr?: string): number | null {
  const apptDate = parseAppointmentDateTime(dateStr, slotStr);
  if (!apptDate || Number.isNaN(apptDate.getTime())) return null;
  return (apptDate.getTime() - Date.now()) / (1000 * 60 * 60);
}

function sanitizeHhMm(raw?: string | null): string {
  if (!raw) return '';
  const m = String(raw).trim().match(/\b(\d{1,2})[:.](\d{2})\b/);
  if (!m) return '';
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function extractExactAppointmentTime(item: Appointment): string {
  const fromItem = sanitizeHhMm(item.actual_time);
  if (fromItem) return fromItem;

  const notes = String(item.notes || '');
  const tagMatches = Array.from(
    notes.matchAll(/(?:เวลานัดจริง|เวลานัด|นัดเวลา|เวลาเริ่ม)\s*:?\s*([0-9:.]{4,5})/gi)
  );
  for (let i = tagMatches.length - 1; i >= 0; i--) {
    const valid = sanitizeHhMm(tagMatches[i][1]);
    if (valid) return valid;
  }

  const rawTime = String(item.time || '').trim();
  if (rawTime && !rawTime.includes('-') && !rawTime.includes('–')) {
    return sanitizeHhMm(rawTime);
  }
  return '';
}

function isAppointmentTimeConfirmed(item: Appointment): boolean {
  if (typeof item.time_confirmed === 'boolean') {
    return item.time_confirmed;
  }
  const notes = String(item.notes || '');
  if (/\[สถานะเวลา:\s*รอยืนยัน/i.test(notes) || /ยังไม่คอนเฟิร์มเวลา|ยังไม่ชัวร์เวลา/i.test(notes)) {
    return false;
  }
  if (/\[สถานะเวลา:\s*ยืนยันเวลานัดแล้ว\]/i.test(notes)) {
    return true;
  }
  return Boolean(extractExactAppointmentTime(item));
}

function extractAdminAssignee(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/\[ธุรการรับงาน:\s*([^\]]+)\]/);
  return match ? match[1].trim() : '';
}

function extractTrackingFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/เลขพัสดุไปรษณีย์:\s*([^\]|]+)/);
  return match ? match[1].trim() : '';
}

function extractInspectionUrlFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/ไฟล์ตรวจห้อง:\s*([^\]|]+)/);
  return match ? match[1].trim() : '';
}

function extractContractNoFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const bracketMatch = rawNotes.match(/\[เลขที่สัญญา:\s*([^\]]+)\]/i);
  if (bracketMatch && bracketMatch[1]) {
    return bracketMatch[1].trim();
  }
  const inlineMatch = rawNotes.match(/เลขที่สัญญา:\s*([^|•\]\)\n]+)/i);
  return inlineMatch ? inlineMatch[1].trim() : '';
}

function extractLeaseContractUrlFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/ไฟล์สัญญาเช่า:\s*([^\]|\n]+)/);
  return match ? match[1].trim() : '';
}

function parseMyWorkCardMeta(rawNotes?: string | null) {
  const notes = String(rawNotes || '');
  const building = notes.match(/ตึก\s*([^\s|\]]+)/)?.[1] || '';
  const floor = notes.match(/ชั้น\s*([^\s|\]]+)/)?.[1] || '';
  const locationBadge = [
    building ? `ตึก ${building}` : '',
    floor ? `ชั้น ${floor}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const meetingMatch = notes.match(/(?:พบ|ภาคสนามพบ|วันนัดพบ):\s*([^|\]]+)/);
  const meetingParties = meetingMatch ? meetingMatch[1].trim() : '';

  const separateFieldMatch = notes.match(
    /นัดภาคสนามแยก:\s*([0-9/]+)\s*\(([^)]+)\)/
  );
  const isSeparateFieldRenewal = Boolean(separateFieldMatch);
  const separateFieldText = separateFieldMatch
    ? `เซ็นออนไลน์ทั้งคู่ • นัดภาคสนามแยก: ${separateFieldMatch[1]} (${separateFieldMatch[2]})`
    : '';

  return {
    locationBadge,
    meetingParties,
    isSeparateFieldRenewal,
    separateFieldText,
  };
}

function cleanAgTagFromText(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/\[AG\(PC\):[^\]]*\]/gi, '')
    .replace(/\[ธุรการรับงาน:\s*[^\]]*\]/gi, '')
    .replace(/\[เวลานัดจริง:\s*[^\]]*\]/gi, '')
    .replace(/\[สถานะเวลา:\s*[^\]]*\]/gi, '')
    .replace(/\[เลขที่สัญญา:\s*[^\]]*\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function parseNotesAndHistory(rawNotes?: string | null): {
  baseNote: string;
  historyItems: string[];
} {
  const cleaned = cleanAgTagFromText(rawNotes);
  if (!cleaned) return { baseNote: '', historyItems: [] };

  const bracketMatches = cleaned.match(/\[[^\]]+\]/g) || [];
  const historyItems = bracketMatches
    .map((b) => b.slice(1, -1).trim())
    .filter(Boolean);

  const baseNote = cleaned.replace(/\[[^\]]+\]/g, '').trim();
  return { baseNote, historyItems };
}

export default function AgentDashboardPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [todayIso, setTodayIso] = useState<string>('');

  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'PENDING_ADMIN' | 'PENDING_FIELD' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED'
  >('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentYearMonth());
  const [searchTerm, setSearchTerm] = useState('');

  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameInput, setEditNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [timeTarget, setTimeTarget] = useState<Appointment | null>(null);
  const [exactTimeInput, setExactTimeInput] = useState<string>('');
  const [timeConfirmedInput, setTimeConfirmedInput] = useState<boolean>(true);
  const [timeNoteInput, setTimeNoteInput] = useState<string>('');
  const [savingExactTime, setSavingExactTime] = useState<boolean>(false);

  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [newDate, setNewDate] = useState<string>('');
  const [newSlot, setNewSlot] = useState<string>('09:00 - 10:30');
  const [newActualTime, setNewActualTime] = useState<string>('');
  const [newTimeConfirmed, setNewTimeConfirmed] = useState<boolean>(false);
  const [rescheduleReason, setRescheduleReason] = useState<string>('');
  const [dateAvailabilities, setDateAvailabilities] = useState<FieldAvailability[]>([]);
  const [loadingAvail, setLoadingAvail] = useState<boolean>(false);
  const [savingReschedule, setSavingReschedule] = useState<boolean>(false);

  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [savingCancel, setSavingCancel] = useState<boolean>(false);

  const [trackingTarget, setTrackingTarget] = useState<Appointment | null>(null);
  const [trackingCarrierInput, setTrackingCarrierInput] = useState<string>('ไปรษณีย์ไทย (EMS)');
  const [trackingNoInput, setTrackingNoInput] = useState<string>('');
  const [coordinationNoteInput, setCoordinationNoteInput] = useState<string>('');
  const [savingTracking, setSavingTracking] = useState<boolean>(false);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setTodayIso(getLocalTodayIso());
    setSelectedMonth(buildYearMonthFromDate(new Date()));
    loadAgentDashboard();
  }, []);

  useEffect(() => {
    if (rescheduleTarget && newDate) {
      fetchAvailabilityForDate(newDate);
    }
  }, [rescheduleTarget, newDate]);

  function showToast(type: 'success' | 'error', text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }

  function getStoredAliases(userId: string): string[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(`bhub_aliases_${userId}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveStoredAliases(userId: string, aliases: string[]) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(`bhub_aliases_${userId}`, JSON.stringify(aliases));
    } catch {
      // ignore
    }
  }

  async function loadAgentDashboard() {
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

      const emailPrefix = user.email?.split('@')[0] || '';
      const metaFullName = user.user_metadata?.full_name || '';
      const metaName = user.user_metadata?.name || '';
      const metaPrevNames: string[] = Array.isArray(user.user_metadata?.previous_names)
        ? user.user_metadata.previous_names
        : [];
      const localAliases = getStoredAliases(user.id);

      const primaryName =
        profile?.full_name ||
        profile?.name ||
        metaFullName ||
        metaName ||
        emailPrefix ||
        'AG';

      const allAliases = Array.from(
        new Set(
          [
            profile?.name,
            profile?.full_name,
            metaName,
            metaFullName,
            emailPrefix,
            ...metaPrevNames,
            ...localAliases,
          ]
            .filter(Boolean)
            .map((s) => String(s).trim())
            .filter((s) => s.length > 0)
        )
      );

      saveStoredAliases(user.id, allAliases);

      const resolvedUser: UserProfile = {
        id: user.id,
        name: profile?.name || metaName || primaryName,
        full_name: profile?.full_name || metaFullName || primaryName,
        email_prefix: emailPrefix,
        previous_names: allAliases,
        role: profile?.role || 'agent',
      };

      setCurrentUser(resolvedUser);
      setEditNameInput(resolvedUser.full_name || resolvedUser.name || '');

      const { data: apptData } = await supabase
        .from('appointments')
        .select('*')
        .order('date', { ascending: true });

      if (apptData) {
        setAppointments(apptData);
      }
    } catch (err) {
      console.error('Error loading AG dashboard:', err);
    } finally {
      setLoading(false);
    }
  }

  async function fetchAvailabilityForDate(targetDate: string) {
    setLoadingAvail(true);
    try {
      const { data } = await supabase
        .from('field_availability')
        .select('*')
        .eq('date', targetDate);

      setDateAvailabilities(data || []);
    } catch {
      setDateAvailabilities([]);
    } finally {
      setLoadingAvail(false);
    }
  }

  function openExactTimeModal(job: Appointment) {
    const existingExact = extractExactAppointmentTime(job);
    const slotStartMatch = String(job.time_slot || job.time || '').match(/(\d{1,2}:\d{2})/);
    setTimeTarget(job);
    setExactTimeInput(existingExact || (slotStartMatch ? slotStartMatch[1].padStart(5, '0') : ''));
    setTimeConfirmedInput(isAppointmentTimeConfirmed(job));
    setTimeNoteInput('');
  }

  async function handleSaveExactTime(e: React.FormEvent) {
    e.preventDefault();
    if (!timeTarget) return;

    const cleanTime = sanitizeHhMm(exactTimeInput);
    if (!cleanTime) {
      showToast('error', 'กรุณาระบุเวลานัดจริงกับลูกค้าในรูปแบบ HH:mm ค่ะ');
      return;
    }

    setSavingExactTime(true);
    try {
      const actorName = currentUser?.full_name || currentUser?.name || 'AG';
      const statusLabel = timeConfirmedInput ? 'ยืนยันเวลานัดแล้ว' : 'รอยืนยันเวลานัดจริง';
      const existingAdmin = extractAdminAssignee(timeTarget.notes);
      const cleanedBase = cleanAgTagFromText(timeTarget.notes);

      const historyEntry = `[AG อัปเดตเวลานัดจริง: ${cleanTime} น. (${statusLabel}) โดย ${actorName}${
        timeNoteInput.trim() ? ` • ${timeNoteInput.trim()}` : ''
      }]`;

      const updatedNotes = [
        cleanedBase,
        existingAdmin ? `[ธุรการรับงาน: ${existingAdmin}]` : '',
        `[เวลานัดจริง: ${cleanTime}]`,
        `[สถานะเวลา: ${statusLabel}]`,
        historyEntry,
      ]
        .filter(Boolean)
        .join('\n');

      const updatePayload: Record<string, any> = {
        actual_time: cleanTime,
        time_confirmed: timeConfirmedInput,
        notes: updatedNotes,
      };

      const { error } = await supabase
        .from('appointments')
        .update(updatePayload)
        .eq('id', timeTarget.id);

      if (error) {
        const fallbackRes = await supabase
          .from('appointments')
          .update({ notes: updatedNotes })
          .eq('id', timeTarget.id);
        if (fallbackRes.error) throw fallbackRes.error;
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === timeTarget.id
            ? {
                ...a,
                actual_time: cleanTime,
                time_confirmed: timeConfirmedInput,
                notes: updatedNotes,
              }
            : a
        )
      );

      showToast(
        'success',
        `บันทึกเวลานัดจริง ${cleanTime} น. (${statusLabel}) เรียบร้อยแล้ว`
      );
      setTimeTarget(null);
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกเวลานัดจริงไม่สำเร็จ');
    } finally {
      setSavingExactTime(false);
    }
  }

  function openRescheduleModal(job: Appointment) {
    const hoursLeft = getHoursUntilAppointment(job.date, job.time_slot || job.time);
    if (hoursLeft !== null && hoursLeft < 24) {
      showToast(
        'error',
        'เลยกำหนดเลื่อนนัดล่วงหน้า 24 ชม. แล้ว กรุณาติดต่อธุรการหรือแอดมินโดยตรงค่ะ'
      );
      return;
    }

    setRescheduleTarget(job);
    setNewDate(job.date || '');
    setNewSlot(job.time_slot || job.time || '09:00 - 10:30');
    setNewActualTime(extractExactAppointmentTime(job));
    setNewTimeConfirmed(isAppointmentTimeConfirmed(job));
    setRescheduleReason('');
  }

  function openCancelModal(job: Appointment) {
    setCancelTarget(job);
    setCancelReason(job.field_claim_note || '');
  }

  function openTrackingModal(job: Appointment) {
    const existingTracking = job.tracking_number || extractTrackingFromNotes(job.notes);
    setTrackingTarget(job);
    setTrackingCarrierInput(job.tracking_carrier || 'ไปรษณีย์ไทย (EMS)');
    setTrackingNoInput(existingTracking || '');
    setCoordinationNoteInput('');
  }

  const matchingRescheduleAvail = useMemo(() => {
    return dateAvailabilities.filter((item) => {
      const slot = (item.time_slot || 'ทั้งวัน').trim();
      if (!slot || slot === 'ทั้งวัน') return true;
      if (slot === newSlot) return true;
      if (Array.isArray(item.time_slots) && item.time_slots.includes(newSlot)) {
        return true;
      }
      return false;
    });
  }, [dateAvailabilities, newSlot]);

  async function handleConfirmReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget || !newDate || !newSlot) return;

    const hoursLeft = getHoursUntilAppointment(
      rescheduleTarget.date,
      rescheduleTarget.time_slot || rescheduleTarget.time
    );
    if (hoursLeft !== null && hoursLeft < 24) {
      showToast(
        'error',
        'ไม่สามารถเลื่อนนัดได้ เนื่องจากเหลือน้อยกว่า 24 ชั่วโมงก่อนเวลานัดหมาย'
      );
      setRescheduleTarget(null);
      return;
    }

    setSavingReschedule(true);
    try {
      const oldDateStr = formatDisplayDate(rescheduleTarget.date);
      const oldSlotStr = rescheduleTarget.time_slot || rescheduleTarget.time || '-';
      const newDateStr = formatDisplayDate(newDate);
      const cleanNewActual = sanitizeHhMm(newActualTime);
      const timeStatusLabel = newTimeConfirmed ? 'ยืนยันเวลานัดแล้ว' : 'รอยืนยันเวลานัดจริง';

      const historyEntry = `[เลื่อนนัดจาก ${oldDateStr} (${oldSlotStr}) → ${newDateStr} (${newSlot})${
        cleanNewActual ? ` • นัดจริง ${cleanNewActual} น. (${timeStatusLabel})` : ''
      }${rescheduleReason.trim() ? ` • เหตุผล: ${rescheduleReason.trim()}` : ''}]`;

      const existingAdmin = extractAdminAssignee(rescheduleTarget.notes);
      const cleanedExistingNotes = cleanAgTagFromText(rescheduleTarget.notes);
      const updatedNotes = [
        cleanedExistingNotes,
        existingAdmin ? `[ธุรการรับงาน: ${existingAdmin}]` : '',
        cleanNewActual ? `[เวลานัดจริง: ${cleanNewActual}]` : '',
        `[สถานะเวลา: ${timeStatusLabel}]`,
        historyEntry,
      ]
        .filter(Boolean)
        .join('\n');

      const updatePayload: Record<string, any> = {
        date: newDate,
        time: newSlot,
        time_slot: newSlot,
        actual_time: cleanNewActual || null,
        time_confirmed: newTimeConfirmed,
        field_officer: null,
        assign_status: 'รอรับงาน',
        status: 'รอดำเนินการ',
        notes: updatedNotes,
      };

      const { error } = await supabase
        .from('appointments')
        .update(updatePayload)
        .eq('id', rescheduleTarget.id);

      if (error) {
        const fallbackPayload = {
          date: newDate,
          time: newSlot,
          time_slot: newSlot,
          field_officer: null,
          assign_status: 'รอรับงาน',
          status: 'รอดำเนินการ',
          notes: updatedNotes,
        };
        const fallbackRes = await supabase
          .from('appointments')
          .update(fallbackPayload)
          .eq('id', rescheduleTarget.id);
        if (fallbackRes.error) throw fallbackRes.error;
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === rescheduleTarget.id
            ? {
                ...a,
                date: newDate,
                time: newSlot,
                time_slot: newSlot,
                actual_time: cleanNewActual || null,
                time_confirmed: newTimeConfirmed,
                field_officer: null,
                assign_status: 'รอรับงาน',
                status: 'รอดำเนินการ',
                notes: updatedNotes,
              }
            : a
        )
      );

      try {
        await fetch('/api/line-notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'RESCHEDULE_BOOKING',
            project_name: rescheduleTarget.project_name,
            room_no: rescheduleTarget.room_no,
            old_date: rescheduleTarget.date,
            old_slot: oldSlotStr,
            ...updatePayload,
          }),
        });
      } catch {
        // ข้ามหากยังไม่ได้เปิดใช้งาน LINE API
      }

      showToast(
        'success',
        `เลื่อนนัด ${rescheduleTarget.project_name} ห้อง ${rescheduleTarget.room_no} และเปิดคิวหาคนว่างใหม่แล้ว`
      );
      setRescheduleTarget(null);
    } catch (err: any) {
      showToast('error', err?.message || 'เลื่อนนัดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSavingReschedule(false);
    }
  }

  async function handleSaveTrackingAndCoordination(e: React.FormEvent) {
    e.preventDefault();
    if (!trackingTarget) return;

    const trimmedNo = trackingNoInput.trim();
    const trimmedNote = coordinationNoteInput.trim();
    if (!trimmedNo && !trimmedNote) {
      showToast('error', 'กรุณาระบุเลข Tracking Number หรือบันทึกการประสานงานต่อ');
      return;
    }

    setSavingTracking(true);
    try {
      const actorName = currentUser?.full_name || currentUser?.name || 'AG';
      const trackingLabel = trimmedNo
        ? `${trackingCarrierInput.trim() ? `${trackingCarrierInput.trim()}: ` : ''}${trimmedNo}`
        : '';

      const detailParts = [
        trackingLabel ? `เลขพัสดุ: ${trackingLabel}` : '',
        trimmedNote || 'อัปเดตข้อมูลแก้ไขเรียบร้อยแล้ว',
      ].filter(Boolean);

      const bellReadyTag = `[AG แก้ไขเสร็จแล้ว: ${actorName} • ${detailParts.join(' • ')}]`;

      const existingAdmin = extractAdminAssignee(trackingTarget.notes);
      const existingExact = extractExactAppointmentTime(trackingTarget);
      const existingTimeConf = isAppointmentTimeConfirmed(trackingTarget);
      const cleanedExistingNotes = cleanAgTagFromText(trackingTarget.notes);
      const updatedNotes = [
        cleanedExistingNotes,
        existingAdmin ? `[ธุรการรับงาน: ${existingAdmin}]` : '',
        existingExact ? `[เวลานัดจริง: ${existingExact}]` : '',
        `[สถานะเวลา: ${existingTimeConf ? 'ยืนยันเวลานัดแล้ว' : 'รอยืนยันเวลานัดจริง'}]`,
        bellReadyTag,
      ]
        .filter(Boolean)
        .join('\n');

      const updatePayload: Record<string, any> = {
        notes: updatedNotes,
      };
      if (trimmedNo) {
        updatePayload.tracking_carrier = trackingCarrierInput.trim() || null;
        updatePayload.tracking_number = trimmedNo;
      }

      const { error } = await supabase
        .from('appointments')
        .update(updatePayload)
        .eq('id', trackingTarget.id);

      if (error) {
        const fallbackRes = await supabase
          .from('appointments')
          .update({ notes: updatedNotes })
          .eq('id', trackingTarget.id);
        if (fallbackRes.error) throw fallbackRes.error;
      }

      const { data: linkedQueueRows } = await supabase
        .from('task_queue')
        .select('id, notes')
        .eq('appointment_id', trackingTarget.id);

      if (linkedQueueRows && linkedQueueRows.length > 0) {
        for (const qRow of linkedQueueRows) {
          const baseQNotes = String(qRow.notes || '').trim();
          const nextQNotes = [baseQNotes, bellReadyTag].filter(Boolean).join(' ');
          await supabase
            .from('task_queue')
            .update({ notes: nextQNotes })
            .eq('id', qRow.id);
        }
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === trackingTarget.id
            ? {
                ...a,
                notes: updatedNotes,
                tracking_carrier: trimmedNo ? trackingCarrierInput.trim() : a.tracking_carrier,
                tracking_number: trimmedNo ? trimmedNo : a.tracking_number,
              }
            : a
        )
      );

      showToast(
        'success',
        `บันทึกข้อมูลและแจ้งเตือนธุรการว่า AG แก้ไขเรียบร้อยแล้ว${
          trimmedNo ? ` (${trimmedNo})` : ''
        }`
      );
      setTrackingTarget(null);
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกเลขพัสดุไม่สำเร็จ');
    } finally {
      setSavingTracking(false);
    }
  }

  async function handleConfirmCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;

    setSavingCancel(true);
    try {
      const actorName = currentUser?.full_name || currentUser?.name || 'AG';
      const hasFieldArrived =
        Boolean(cancelTarget.field_arrived_at) ||
        cancelTarget.status === CLAIMABLE_CANCEL_STATUS ||
        Boolean(cancelTarget.field_claim_status);

      const reasonClean = cancelReason.trim();
      const cancelEntry = `[ยกเลิกเคสโดย ${actorName}${
        reasonClean ? ` • เหตุผล: ${reasonClean}` : ''
      }${hasFieldArrived ? ' • เจ้าหน้าที่ไปหน้างานแล้ว (คงสิทธิ์เบิกเคลม)' : ''}]`;

      const existingAdmin = extractAdminAssignee(cancelTarget.notes);
      const cleanedExistingNotes = cleanAgTagFromText(cancelTarget.notes);
      const updatedNotes = [
        cleanedExistingNotes,
        existingAdmin ? `[ธุรการรับงาน: ${existingAdmin}]` : '',
        cancelEntry,
      ]
        .filter(Boolean)
        .join('\n');

      const updatePayload: Record<string, any> = hasFieldArrived
        ? {
            status: CLAIMABLE_CANCEL_STATUS,
            assign_status: 'ไปหน้างานแล้ว (เคลมค่าบริการ)',
            field_officer: cancelTarget.field_officer,
            field_claim_status:
              cancelTarget.field_claim_status || 'อนุมัติเบิกเคลม (ไปหน้างานแล้ว)',
            field_claim_note: reasonClean || cancelTarget.field_claim_note || null,
            notes: updatedNotes,
          }
        : {
            status: 'ยกเลิก',
            assign_status: 'ยกเลิก',
            field_officer: null,
            notes: updatedNotes,
          };

      const { error } = await supabase
        .from('appointments')
        .update(updatePayload)
        .eq('id', cancelTarget.id);

      if (error && hasFieldArrived) {
        const fallbackRes = await supabase
          .from('appointments')
          .update({
            status: CLAIMABLE_CANCEL_STATUS,
            assign_status: 'ไปหน้างานแล้ว (เคลมค่าบริการ)',
            field_officer: cancelTarget.field_officer,
            notes: updatedNotes,
          })
          .eq('id', cancelTarget.id);
        if (fallbackRes.error) throw fallbackRes.error;
      } else if (error) {
        throw error;
      }

      if (!hasFieldArrived) {
        await supabase
          .from('task_queue')
          .update({ status: 'cancelled' })
          .eq('appointment_id', cancelTarget.id);
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === cancelTarget.id ? { ...a, ...updatePayload } : a
        )
      );

      try {
        await fetch('/api/line-notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'CANCEL_BOOKING',
            project_name: cancelTarget.project_name,
            room_no: cancelTarget.room_no,
            date: cancelTarget.date,
            time_slot: cancelTarget.time_slot || cancelTarget.time,
            cancelled_by: actorName,
            field_arrived: hasFieldArrived,
            field_officer: hasFieldArrived ? cancelTarget.field_officer : null,
            reason: reasonClean,
          }),
        });
      } catch {
        // ข้ามหากยังไม่ได้เปิดใช้งาน LINE API
      }

      showToast(
        'success',
        hasFieldArrived
          ? `ยกเลิกคิว ${cancelTarget.project_name} ห้อง ${cancelTarget.room_no} และคงชื่อเจ้าหน้าที่ ${
              cancelTarget.field_officer || '-'
            } ไว้เบิกเคลมแล้ว`
          : `ยกเลิกคิว ${cancelTarget.project_name} ห้อง ${cancelTarget.room_no} เรียบร้อยแล้ว`
      );
      setCancelTarget(null);
    } catch (err: any) {
      showToast('error', err?.message || 'ยกเลิกเคสไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSavingCancel(false);
    }
  }

  async function handleSaveMyName(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) return;

    const trimmed = editNameInput.trim();
    if (!trimmed) return;

    setSavingName(true);
    try {
      const oldNames = Array.from(
        new Set(
          [
            currentUser.name,
            currentUser.full_name,
            ...(currentUser.previous_names || []),
          ]
            .filter(Boolean)
            .map((s) => String(s).trim())
            .filter((s) => s.length > 0)
        )
      );

      const updatedAliases = Array.from(new Set([...oldNames, trimmed]));

      const { error } = await supabase
        .from('users')
        .update({ name: trimmed, full_name: trimmed })
        .eq('id', currentUser.id);

      if (error) throw error;

      await supabase.auth.updateUser({
        data: {
          name: trimmed,
          full_name: trimmed,
          previous_names: updatedAliases,
        },
      });
      saveStoredAliases(currentUser.id, updatedAliases);

      const lowerOldSet = new Set(oldNames.map((n) => n.toLowerCase()));
      const jobsToSync = appointments.filter((item) => {
        const ag = String(item.agent_name || '').trim().toLowerCase();
        const pc = String(item.ag_pc || '').trim().toLowerCase();
        const fo = String(item.ag_fo || '').trim().toLowerCase();
        return lowerOldSet.has(ag) || lowerOldSet.has(pc) || lowerOldSet.has(fo);
      });

      for (const job of jobsToSync) {
        const patch: Record<string, string> = {};
        if (lowerOldSet.has(String(job.agent_name || '').trim().toLowerCase())) {
          patch.agent_name = trimmed;
        }
        if (lowerOldSet.has(String(job.ag_pc || '').trim().toLowerCase())) {
          patch.ag_pc = trimmed;
        }
        if (lowerOldSet.has(String(job.ag_fo || '').trim().toLowerCase())) {
          patch.ag_fo = trimmed;
        }

        if (Object.keys(patch).length > 0) {
          await supabase.from('appointments').update(patch).eq('id', job.id);
        }
      }

      if (jobsToSync.length > 0) {
        setAppointments((prev) =>
          prev.map((item) => {
            const ag = String(item.agent_name || '').trim().toLowerCase();
            const pc = String(item.ag_pc || '').trim().toLowerCase();
            const fo = String(item.ag_fo || '').trim().toLowerCase();
            return {
              ...item,
              agent_name: lowerOldSet.has(ag) ? trimmed : item.agent_name,
              ag_pc: lowerOldSet.has(pc) ? trimmed : item.ag_pc,
              ag_fo: lowerOldSet.has(fo) ? trimmed : item.ag_fo,
            };
          })
        );
      }

      setCurrentUser((prev) =>
        prev
          ? {
              ...prev,
              name: trimmed,
              full_name: trimmed,
              previous_names: updatedAliases,
            }
          : prev
      );
      setIsEditingName(false);
      showToast('success', `เปลี่ยนชื่อเป็น "${trimmed}" และซิงก์ข้อมูลคิวเดิมเรียบร้อยแล้ว`);
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกชื่อไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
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

  const normalizedUserRole = useMemo(() => {
    return String(currentUser?.role || '').trim().toLowerCase();
  }, [currentUser]);

  const isContractUser = useMemo(() => {
    return CONTRACT_ROLES.has(normalizedUserRole);
  }, [normalizedUserRole]);

  const canAccessDashboard = useMemo(() => {
    return DASHBOARD_ROLES.has(normalizedUserRole);
  }, [normalizedUserRole]);

  const myCandidateNames = useMemo(() => {
    if (!currentUser) return [];
    const raw = [
      currentUser.name,
      currentUser.full_name,
      ...(currentUser.previous_names || []),
    ];
    return Array.from(
      new Set(
        raw
          .filter(Boolean)
          .map((n) => String(n).trim().toLowerCase())
          .filter((n) => n.length >= 2)
      )
    );
  }, [currentUser]);

  const relatedBookings = useMemo(() => {
    if (myCandidateNames.length === 0) return [];

    return appointments.filter((item) => {
      const agentField = String(item.agent_name || '').trim().toLowerCase();
      const agPcField = String(item.ag_pc || '').trim().toLowerCase();
      const agFoField = String(item.ag_fo || '').trim().toLowerCase();

      return myCandidateNames.some(
        (myName) =>
          agentField === myName ||
          agentField.includes(myName) ||
          (agPcField !== 'ไม่มี' && agPcField.includes(myName)) ||
          (agFoField !== 'ไม่มี' && agFoField.includes(myName))
      );
    });
  }, [appointments, myCandidateNames]);

  const agentBellItems = useMemo<BellNotificationItem[]>(() => {
    const resetToAllOverview = () => {
      setStatusFilter('ALL');
      setSearchTerm('');
    };

    return relatedBookings
      .filter((item) => !isCancelledStatus(item.status))
      .map((item) => {
        const roomTitle = `${item.project_name || 'โครงการ'} (${item.room_no || '-'})`;
        const adminName = extractAdminAssignee(item.notes);
        const contractNo = extractContractNoFromNotes(item.notes);
        const leaseUrl =
          item.lease_contract_url || extractLeaseContractUrlFromNotes(item.notes);
        const trackingNo =
          item.tracking_number || extractTrackingFromNotes(item.notes);
        const isFutureDate = isFutureAppointmentDate(item.date, todayIso);
        const isCompletedNow = item.doc_status === 'ทำสัญญาเรียบร้อย' && !isFutureDate;

        if (item.doc_status === 'ต้องแก้ไขเอกสาร') {
          return {
            id: `${item.id}:issue:${item.doc_status}`,
            title: `⚠️ ${roomTitle} — ต้องแก้ไขเอกสาร`,
            subtitle: `ธุรการแจ้งให้แก้ไข/ส่งเอกสารเพิ่ม • นัด ${formatDisplayDate(item.date)}`,
            badgeText: 'แก้ไข',
            onSelect: resetToAllOverview,
          };
        }

        if (contractNo || leaseUrl || trackingNo || isCompletedNow) {
          return {
            id: `${item.id}:doc:${item.doc_status || ''}:${contractNo || ''}:${leaseUrl || trackingNo || ''}`,
            title: `📑 ${roomTitle} — ${
              isCompletedNow ? 'ทำสัญญาเรียบร้อย' : item.doc_status || 'อัปเดตเอกสาร'
            }`,
            subtitle: [
              contractNo ? `เลขที่สัญญา ${contractNo}` : '',
              leaseUrl ? 'มีไฟล์ PDF สัญญาเช่าแล้ว' : '',
              trackingNo ? `พัสดุ ${trackingNo}` : '',
              `นัด ${formatDisplayDate(item.date)}`,
            ]
              .filter(Boolean)
              .join(' • '),
            badgeText: 'อัปเดต',
            onSelect: resetToAllOverview,
          };
        }

        if (adminName || item.field_officer) {
          return {
            id: `${item.id}:assigned:${adminName}:${item.field_officer || ''}`,
            title: `✓ ${roomTitle} — มีการรับงานแล้ว`,
            subtitle: [
              adminName ? `ธุรการ: ${adminName}` : '',
              item.field_officer ? `ภาคสนาม: ${item.field_officer}` : '',
            ]
              .filter(Boolean)
              .join(' • '),
            badgeText: 'ใหม่',
            onSelect: resetToAllOverview,
          };
        }

        return null;
      })
      .filter(Boolean) as BellNotificationItem[];
  }, [relatedBookings, todayIso]);

  const monthlySummary = useMemo(() => {
    const inMonthAll = relatedBookings.filter(
      (item) => !selectedMonth || String(item.date || '').startsWith(selectedMonth)
    );
    const monthItems = inMonthAll.filter((item) => !isCancelledStatus(item.status));
    const cancelledItems = inMonthAll.filter((item) => isCancelledStatus(item.status));

    return {
      totalCount: monthItems.length,
      doneCount: monthItems.filter(
        (i) => i.doc_status === 'ทำสัญญาเรียบร้อย' && !isFutureAppointmentDate(i.date, todayIso)
      ).length,
      activeCount: monthItems.filter(
        (i) => !(i.doc_status === 'ทำสัญญาเรียบร้อย' && !isFutureAppointmentDate(i.date, todayIso))
      ).length,
      cancelledCount: cancelledItems.length,
    };
  }, [relatedBookings, selectedMonth, todayIso]);

  const filteredList = useMemo(() => {
    return relatedBookings.filter((item) => {
      const isCancelled = isCancelledStatus(item.status);
      const isFieldOnly = isFieldOnlyCaseType(item);
      const hasOfficer = Boolean(item.field_officer && item.field_officer.trim());
      const hasAdmin = Boolean(extractAdminAssignee(item.notes));
      const hasPendingSign = /ยังไม่เซ็น|รอเจ้าของเซ็น|รอผู้เช่าเซ็น/i.test(item.notes || '');
      const isFutureDate = isFutureAppointmentDate(item.date, todayIso);
      const isDone =
        item.doc_status === 'ทำสัญญาเรียบร้อย' && !hasPendingSign && !isFutureDate;

      if (statusFilter === 'CANCELLED') return isCancelled;
      if (isCancelled) return false;

      if (statusFilter === 'PENDING_ADMIN') return !isFieldOnly && !hasAdmin;
      if (statusFilter === 'PENDING_FIELD') return !hasOfficer;
      if (statusFilter === 'DONE') return isDone;
      if (statusFilter === 'IN_PROGRESS') {
        const adminReady = isFieldOnly || hasAdmin;
        return adminReady && hasOfficer && !isDone;
      }

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchProj = (item.project_name || '').toLowerCase().includes(q);
        const matchRoom = (item.room_no || '').toLowerCase().includes(q);
        const matchFO = (item.field_officer || '').toLowerCase().includes(q);
        const matchAdmin = extractAdminAssignee(item.notes).toLowerCase().includes(q);
        const matchCase = (item.case_type || '').toLowerCase().includes(q);
        const matchContract = extractContractNoFromNotes(item.notes).toLowerCase().includes(q);
        if (!matchProj && !matchRoom && !matchFO && !matchAdmin && !matchCase && !matchContract) {
          return false;
        }
      }

      return true;
    });
  }, [relatedBookings, statusFilter, searchTerm, todayIso]);

  const stats = useMemo(() => {
    const active = relatedBookings.filter((a) => !isCancelledStatus(a.status));
    const cancelled = relatedBookings.filter((a) => isCancelledStatus(a.status));

    const pendingAdmin = active.filter(
      (a) => !isFieldOnlyCaseType(a) && !extractAdminAssignee(a.notes)
    );
    const pendingField = active.filter(
      (a) => !a.field_officer || !a.field_officer.trim()
    );

    const done = active.filter((a) => {
      const pendingSign = /ยังไม่เซ็น|รอเจ้าของเซ็น|รอผู้เช่าเซ็น/i.test(a.notes || '');
      const isFutureDate = isFutureAppointmentDate(a.date, todayIso);
      return a.doc_status === 'ทำสัญญาเรียบร้อย' && !pendingSign && !isFutureDate;
    });

    const inProgress = active.filter((a) => {
      const adminReady = isFieldOnlyCaseType(a) || Boolean(extractAdminAssignee(a.notes));
      const fieldReady = Boolean(a.field_officer && a.field_officer.trim());
      const pendingSign = /ยังไม่เซ็น|รอเจ้าของเซ็น|รอผู้เช่าเซ็น/i.test(a.notes || '');
      const isFutureDate = isFutureAppointmentDate(a.date, todayIso);
      const isDone = a.doc_status === 'ทำสัญญาเรียบร้อย' && !pendingSign && !isFutureDate;
      return adminReady && fieldReady && !isDone;
    });

    return {
      total: active.length,
      pendingAdmin: pendingAdmin.length,
      pendingField: pendingField.length,
      inProgress: inProgress.length,
      done: done.length,
      cancelled: cancelled.length,
    };
  }, [relatedBookings, todayIso]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        กำลังโหลด Dashboard คิวงานที่เพิ่งลงระบบ...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-medium border ${
              toast.type === 'success'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-rose-600 text-white border-rose-500'
            }`}
          >
            {toast.text}
          </div>
        )}

        <div className="bg-slate-900 text-white p-5 sm:p-6 rounded-2xl shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="text-[11px] font-semibold text-amber-400">
                AG Personal Dashboard • คิวงานที่เพิ่งส่งเข้าระบบ &amp; สรุปรายเดือน
              </div>
              <h1 className="text-lg sm:text-xl font-bold leading-snug">
                สรุปคิวงานประจำเดือน &amp; ติดตามคิวที่เพิ่งลงระบบ
              </h1>

              {!isEditingName ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 pt-0.5">
                  <span>
                    ผู้ใช้งาน:{' '}
                    <span className="font-semibold text-white">
                      {currentUser?.full_name || currentUser?.name}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditNameInput(currentUser?.full_name || currentUser?.name || '');
                      setIsEditingName(true);
                    }}
                    className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-medium border border-slate-700 transition cursor-pointer"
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
                    placeholder="ระบุชื่อเล่นที่ใช้ในระบบ..."
                    className="px-3 py-1 rounded-lg bg-slate-800 border border-slate-600 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={savingName}
                    className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                  >
                    {savingName ? 'กำลังบันทึก...' : 'บันทึก'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingName(false)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                </form>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 self-start">
              <NotificationBell
                roleScope="agent"
                storageKey={currentUser ? `bhub_bell_agent_${currentUser.id}` : 'bhub_bell_agent'}
                panelTitle="🔔 แจ้งเตือนอัปเดตงานของ AG"
                items={agentBellItems}
                emptyText="ยังไม่มีรายการอัปเดตใหม่ในเคสของคุณ"
              />
              <Link
                href="/booking"
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition whitespace-nowrap"
              >
                ➕ ลงคิวทำสัญญาใหม่
              </Link>
            </div>
          </div>

          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/my-work/portfolio"
                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/30 text-xs font-semibold transition whitespace-nowrap"
              >
                🏠 พอร์ทลูกค้าเก่า &amp; เตือนหมดสัญญา
              </Link>
              {isContractUser && (
                <Link
                  href="/queue"
                  className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/30 text-xs font-semibold transition whitespace-nowrap"
                >
                  ← กลับคิวงานธุรการ
                </Link>
              )}
              {canAccessDashboard && (
                <Link
                  href="/"
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold transition whitespace-nowrap"
                >
                  ← กลับ Dashboard
                </Link>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={loadAgentDashboard}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-medium transition cursor-pointer"
              >
                รีเฟรช
              </button>
              <button
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-medium transition cursor-pointer"
              >
                ออกจากระบบ
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                📊 สรุปคิวงานของฉันประจำเดือน
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ดูจำนวนเคสที่ลงระบบในเดือนที่เลือก
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="month-picker" className="text-xs font-semibold text-slate-600">
                เลือกเดือน:
              </label>
              <input
                id="month-picker"
                type="month"
                value={selectedMonth}
                onChange={(e) =>
                  setSelectedMonth(e.target.value || buildYearMonthFromDate(new Date()))
                }
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">จำนวนเคสเดือนนี้</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {monthlySummary.totalCount}{' '}
                <span className="text-xs font-normal text-slate-500">เคส</span>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200">
              <div className="text-xs text-blue-700 font-medium">กำลังดำเนินการ</div>
              <div className="text-2xl font-extrabold text-blue-700 mt-1">
                {monthlySummary.activeCount} <span className="text-xs font-normal">เคส</span>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <div className="text-xs text-emerald-700 font-medium">เซ็นสัญญาเรียบร้อย</div>
              <div className="text-2xl font-extrabold text-emerald-700 mt-1">
                {monthlySummary.doneCount} <span className="text-xs font-normal">เคส</span>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200">
              <div className="text-xs text-rose-700 font-medium">ยกเลิกเคส</div>
              <div className="text-2xl font-extrabold text-rose-700 mt-1">
                {monthlySummary.cancelledCount} <span className="text-xs font-normal">เคส</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
              statusFilter === 'ALL'
                ? 'bg-white border-slate-900 ring-2 ring-slate-900/10 shadow-sm'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] text-slate-500">ทั้งหมด</div>
            <div className="text-xl font-bold text-slate-900 mt-1">{stats.total}</div>
          </button>

          <button
            onClick={() => setStatusFilter('PENDING_ADMIN')}
            className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
              statusFilter === 'PENDING_ADMIN'
                ? 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/15 shadow-sm'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] text-amber-800 font-semibold">รอธุรการรับ</div>
            <div className="text-xl font-bold text-amber-600 mt-1">{stats.pendingAdmin}</div>
          </button>

          <button
            onClick={() => setStatusFilter('PENDING_FIELD')}
            className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
              statusFilter === 'PENDING_FIELD'
                ? 'bg-orange-50/70 border-orange-500 ring-2 ring-orange-500/15 shadow-sm'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] text-orange-800 font-semibold">รอภาคสนามรับ</div>
            <div className="text-xl font-bold text-orange-600 mt-1">{stats.pendingField}</div>
          </button>

          <button
            onClick={() => setStatusFilter('IN_PROGRESS')}
            className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
              statusFilter === 'IN_PROGRESS'
                ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/15 shadow-sm'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] text-blue-800 font-semibold">กำลังดำเนินการ</div>
            <div className="text-xl font-bold text-blue-600 mt-1">{stats.inProgress}</div>
          </button>

          <button
            onClick={() => setStatusFilter('DONE')}
            className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
              statusFilter === 'DONE'
                ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/15 shadow-sm'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] text-emerald-800 font-semibold">เซ็นสัญญาแล้ว</div>
            <div className="text-xl font-bold text-emerald-600 mt-1">{stats.done}</div>
          </button>

          <button
            onClick={() => setStatusFilter('CANCELLED')}
            className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
              statusFilter === 'CANCELLED'
                ? 'bg-rose-50/70 border-rose-500 ring-2 ring-rose-500/15 shadow-sm'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] text-rose-800 font-semibold">ยกเลิกเคส</div>
            <div className="text-xl font-bold text-rose-600 mt-1">{stats.cancelled}</div>
          </button>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาชื่อโครงการ, เลขห้อง, เลขที่สัญญา, ประเภทงาน, ธุรการ, หรือภาคสนาม..."
            className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
          {(searchTerm.trim() || statusFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('ALL');
              }}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              ล้างตัวกรอง (ดูทั้งหมด)
            </button>
          )}
        </div>

        <div className="space-y-4">
          {filteredList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              ไม่พบรายการคิวงานที่เกี่ยวข้องกับคุณในเงื่อนไขที่เลือก
            </div>
          ) : (
            filteredList.map((item) => {
              const isCancelled = isCancelledStatus(item.status);
              const isClaimableCancel = item.status === CLAIMABLE_CANCEL_STATUS;
              const isFieldOnly = isFieldOnlyCaseType(item);
              const hasOfficer = Boolean(item.field_officer && item.field_officer.trim());
              const assignedAdmin = extractAdminAssignee(item.notes);
              const hasAdmin = Boolean(assignedAdmin);
              const adminReady = isFieldOnly || hasAdmin;
              const isFutureDate = isFutureAppointmentDate(item.date, todayIso);
              const isDocReady =
                item.doc_status === 'เอกสารครบพร้อมทำสัญญา' ||
                item.doc_status === 'ออกสัญญาเสร็จแล้ว / รอเซ็นสัญญา' ||
                item.doc_status === 'ทำสัญญาเรียบร้อย';
              const hasPendingSign = /ยังไม่เซ็น|รอเจ้าของเซ็น|รอผู้เช่าเซ็น/i.test(
                item.notes || ''
              );
              const isSignedComplete =
                item.doc_status === 'ทำสัญญาเรียบร้อย' && !hasPendingSign && !isFutureDate;
              const isDocIssue = item.doc_status === 'ต้องแก้ไขเอกสาร';
              const { baseNote, historyItems } = parseNotesAndHistory(item.notes);
              const cardMeta = parseMyWorkCardMeta(item.notes);

              const exactApptTime = extractExactAppointmentTime(item);
              const timeConfirmed = isAppointmentTimeConfirmed(item);

              const hoursUntilAppt = getHoursUntilAppointment(
                item.date,
                item.time_slot || item.time
              );
              const canRescheduleWithinRule =
                hoursUntilAppt === null ? true : hoursUntilAppt >= 24;

              const trackingDisplay =
                item.tracking_number || extractTrackingFromNotes(item.notes);
              const inspectionUrl =
                item.inspection_file_url || extractInspectionUrlFromNotes(item.notes);
              const contractNo = extractContractNoFromNotes(item.notes);
              const leaseContractUrl =
                item.lease_contract_url || extractLeaseContractUrlFromNotes(item.notes);

              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl border p-5 shadow-sm space-y-4 ${
                    isCancelled ? 'border-rose-200 bg-rose-50/30 opacity-85' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-slate-900">
                          {item.project_name} (ห้อง {item.room_no})
                        </span>
                        {cardMeta.locationBadge && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
                            🏢 {cardMeta.locationBadge}
                          </span>
                        )}
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                          {item.case_type}
                        </span>
                        {isClaimableCancel && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-900 border border-rose-300">
                            💰 ไปหน้างานแล้ว (เบิกเคลมค่าบริการ)
                          </span>
                        )}
                        {cardMeta.meetingParties && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-50 text-[#0B2545] border border-[#2596BE]/40">
                            🤝 พบ: {cardMeta.meetingParties}
                          </span>
                        )}
                        {cardMeta.isSeparateFieldRenewal && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-950 border border-amber-300">
                            🗓️ {cardMeta.separateFieldText}
                          </span>
                        )}
                        {trackingDisplay && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-100 text-[#0B2545] border border-sky-200">
                            📮 พัสดุ: {item.tracking_carrier ? `${item.tracking_carrier} ` : ''}
                            {trackingDisplay}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span>
                          📅 วันทำสัญญา:{' '}
                          <span className="font-semibold">{formatDisplayDate(item.date)}</span>
                        </span>
                        <span>•</span>
                        <span>
                          ⏰ กรอบรอบ:{' '}
                          <span className="font-semibold">
                            {item.time_slot || item.time || '-'}
                          </span>
                        </span>

                        {exactApptTime ? (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              timeConfirmed
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-amber-50 text-amber-900 border-amber-300'
                            }`}
                          >
                            🕒 นัดจริง {exactApptTime} น. (
                            {timeConfirmed ? '✓ ยืนยันเวลานัดแล้ว' : '⏳ รอยืนยันเวลานัดจริง'})
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            ⏳ ยังไม่ระบุเวลานัดจริงกับลูกค้า
                          </span>
                        )}

                        <span>
                          • ผู้ลงคิว: <span>{item.agent_name || '-'}</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
                        <span>
                          👑 AG (PC ผู้หา Lead):{' '}
                          <strong className="text-slate-900">{item.ag_pc || 'ไม่มี'}</strong>
                        </span>
                        <span>
                          🚶 AG (FO ผู้พาเยี่ยมชม):{' '}
                          <strong className="text-slate-900">{item.ag_fo || 'ไม่มี'}</strong>
                        </span>
                        <span>
                          📋 ธุรการ:{' '}
                          <strong className="text-slate-900">
                            {isFieldOnly ? 'ไม่ต้องผ่าน' : hasAdmin ? assignedAdmin : 'รอรับงาน'}
                          </strong>
                        </span>
                        <span>
                          🛠️ ภาคสนาม:{' '}
                          <strong className="text-slate-900">
                            {hasOfficer ? item.field_officer : 'รอรับงาน'}
                          </strong>
                        </span>
                      </div>

                      {(contractNo || leaseContractUrl) && (
                        <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 space-y-1.5 text-xs">
                          <div className="font-bold text-[#0B2545]">📑 ข้อมูลสัญญาที่ออกแล้ว</div>
                          <div className="flex flex-wrap items-center gap-3">
                            {contractNo && (
                              <span className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 font-semibold text-slate-800">
                                เลขที่สัญญา:{' '}
                                <strong className="text-[#0B2545]">{contractNo}</strong>
                              </span>
                            )}
                            {leaseContractUrl &&
                              (leaseContractUrl.startsWith('http') ? (
                                <a
                                  href={leaseContractUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B2545] hover:bg-[#143968] text-white font-bold transition"
                                >
                                  เปิดไฟล์ PDF สัญญาเช่า ↗
                                </a>
                              ) : (
                                <span className="text-slate-700 font-semibold">
                                  {leaseContractUrl}
                                </span>
                              ))}
                          </div>
                        </div>
                      )}

                      {inspectionUrl && (
                        <div className="flex flex-wrap items-center gap-3 text-xs pt-0.5">
                          <div>
                            <span className="font-semibold text-slate-700">
                              📄 ไฟล์ตรวจห้อง:{' '}
                            </span>
                            {inspectionUrl.startsWith('http') ? (
                              <a
                                href={inspectionUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 hover:underline font-semibold break-all"
                              >
                                เปิดดูไฟล์ตรวจรับห้อง ↗
                              </a>
                            ) : (
                              <span className="text-slate-600">{inspectionUrl}</span>
                            )}
                          </div>
                        </div>
                      )}

                      {(baseNote || historyItems.length > 0) && (
                        <div className="text-xs text-slate-500 pt-0.5 space-y-1">
                          {baseNote && <div>📝 หมายเหตุ: {baseNote}</div>}
                          {historyItems.length > 0 && (
                            <div className="space-y-0.5 pl-4">
                              <div className="font-semibold text-slate-600">
                                ประวัติการดำเนินงาน / แก้ไข:
                              </div>
                              <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-slate-500">
                                {historyItems.map((entry, idx) => (
                                  <li key={idx}>{entry}</li>
                                ))}
                              </ol>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isCancelled ? (
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 w-fit">
                          {isClaimableCancel ? '💰 ยกเลิก (ไปหน้างานแล้ว • เคลมได้)' : '❌ ยกเลิกเคสแล้ว'}
                        </span>
                      ) : (
                        <>
                          {!isSignedComplete && (
                            <button
                              type="button"
                              onClick={() => openExactTimeModal(item)}
                              className="px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold transition cursor-pointer"
                            >
                              🕒 ยืนยัน/แก้เวลานัดจริง
                            </button>
                          )}

                          {!isSignedComplete && (
                            <button
                              type="button"
                              onClick={() => openTrackingModal(item)}
                              className="px-3.5 py-2 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-[#0B2545] text-xs font-bold transition cursor-pointer"
                            >
                              📮 ประสานงาน / แจ้งแก้ไขเสร็จ
                            </button>
                          )}

                          {!isSignedComplete && (
                            <>
                              {canRescheduleWithinRule ? (
                                <button
                                  type="button"
                                  onClick={() => openRescheduleModal(item)}
                                  className="px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold transition cursor-pointer"
                                >
                                  📅 เลื่อนนัด (≥24 ชม.)
                                </button>
                              ) : (
                                <span
                                  title="เหลือน้อยกว่า 24 ชั่วโมงก่อนนัด กรุณาติดต่อธุรการหรือแอดมิน"
                                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-500 text-[11px] font-semibold cursor-not-allowed"
                                >
                                  🔒 เลื่อนนัด &lt;24 ชม. (ติดต่อแอดมิน)
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => openCancelModal(item)}
                                className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition cursor-pointer"
                              >
                                ❌ ยกเลิกเคส
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {!isCancelled && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-100 text-xs">
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800">
                        <div className="font-bold">✓ 1. ลงคิวเรียบร้อย</div>
                        <div className="text-[11px] text-emerald-700 mt-0.5">
                          ส่งคิวเข้าระบบแล้ว
                        </div>
                      </div>

                      <div
                        className={`p-2.5 rounded-xl border ${
                          adminReady && hasOfficer
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : adminReady || hasOfficer
                            ? 'bg-sky-50 border-sky-200 text-sky-900'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        <div className="font-bold">
                          {isFieldOnly
                            ? hasOfficer
                              ? '✓ 2. ภาคสนามรับแล้ว'
                              : '⏳ 2. รอภาคสนามรับ'
                            : adminReady && hasOfficer
                            ? '✓ 2. รับครบทั้ง 2 ฝ่าย'
                            : !adminReady && !hasOfficer
                            ? '⏳ 2. รอรับทั้ง 2 ฝ่าย'
                            : !adminReady
                            ? '⏳ 2. รอธุรการรับ'
                            : '⏳ 2. รอภาคสนามรับ'}
                        </div>
                        <div className="text-[11px] mt-0.5 truncate">
                          ธุรการ: {isFieldOnly ? 'ไม่ต้องผ่าน' : hasAdmin ? assignedAdmin : 'รอรับ'} •{' '}
                          ภาคสนาม: {hasOfficer ? item.field_officer : 'รอรับ'}
                        </div>
                      </div>

                      <div
                        className={`p-2.5 rounded-xl border ${
                          isDocIssue
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : isDocReady
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        <div className="font-bold">
                          {isDocIssue
                            ? '⚠️ 3. ต้องแก้ไขเอกสาร'
                            : isDocReady
                            ? '✓ 3. ออกสัญญาแล้ว'
                            : '📄 3. ตรวจสอบเอกสาร'}
                        </div>
                        <div className="text-[11px] mt-0.5 truncate">
                          {isFutureDate && item.doc_status === 'ทำสัญญาเรียบร้อย'
                            ? 'ออกสัญญาเสร็จแล้ว / รอเซ็นสัญญา'
                            : item.doc_status || 'รอตรวจสอบเอกสาร'}
                        </div>
                      </div>

                      <div
                        className={`p-2.5 rounded-xl border ${
                          isSignedComplete
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : isFutureDate
                            ? 'bg-sky-50 border-sky-300 text-sky-950'
                            : hasPendingSign
                            ? 'bg-amber-50 border-amber-300 text-amber-900'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        <div className="font-bold">
                          {isSignedComplete
                            ? '🎉 4. เซ็นสัญญาเรียบร้อย'
                            : isFutureDate
                            ? '⏳ 4. รอเซ็นสัญญาตามวันนัด'
                            : hasPendingSign
                            ? '⏳ 4. รอเซ็นสัญญาครบ'
                            : '4. ทำสัญญา & ประสานต่อ'}
                        </div>
                        <div className="text-[11px] mt-0.5">
                          {isSignedComplete
                            ? 'เซ็นสัญญาเรียบร้อยแล้ว'
                            : isFutureDate
                            ? `นัดเซ็น ${formatDisplayDate(item.date)}`
                            : hasPendingSign
                            ? 'ยังมีคู่สัญญาที่รอเซ็น / ตรวจห้อง'
                            : 'ติดตาม / ส่งเอกสารต่อ'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {timeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveExactTime}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  🕒 ยืนยัน / แก้ไขเวลานัดจริงกับลูกค้า
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  โครงการ{' '}
                  <span className="font-semibold text-slate-800">
                    {timeTarget.project_name}
                  </span>{' '}
                  ห้อง{' '}
                  <span className="font-semibold text-slate-800">{timeTarget.room_no}</span> •
                  รอบเวลา: <strong>{timeTarget.time_slot || timeTarget.time || '-'}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTimeTarget(null)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เวลานัดจริงกับลูกค้า (เช่น 15:00) <span className="text-rose-500">*</span>
              </label>
              <input
                type="time"
                required
                value={exactTimeInput}
                onChange={(e) => setExactTimeInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                สถานะการยืนยันเวลานัด:
              </label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setTimeConfirmedInput(true)}
                  className={`p-3 rounded-xl border text-left font-bold transition cursor-pointer ${
                    timeConfirmedInput
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  ✓ ยืนยันเวลานัดแล้ว
                  <div className="text-[10px] font-normal mt-0.5">
                    ลูกค้าและทุกฝ่ายคอนเฟิร์มเวลาเป๊ะแล้ว
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setTimeConfirmedInput(false)}
                  className={`p-3 rounded-xl border text-left font-bold transition cursor-pointer ${
                    !timeConfirmedInput
                      ? 'bg-amber-50 border-amber-500 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  ⏳ รอยืนยันเวลานัดจริง
                  <div className="text-[10px] font-normal mt-0.5">
                    ลงเวลาคร่าวๆ ไว้ก่อน อาจมีการปรับเวลา
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                หมายเหตุเพิ่มเติมเรื่องเวลา (ถ้ามี)
              </label>
              <input
                type="text"
                value={timeNoteInput}
                onChange={(e) => setTimeNoteInput(e.target.value)}
                placeholder="เช่น คอนเฟิร์มเวลา 15:00 น. กับผู้เช่าแล้ว..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <button
                type="submit"
                disabled={savingExactTime}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition disabled:opacity-50 cursor-pointer"
              >
                {savingExactTime ? 'กำลังบันทึก...' : '✓ บันทึกเวลานัดจริง'}
              </button>
              <button
                type="button"
                onClick={() => setTimeTarget(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </form>
        </div>
      )}

      {trackingTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTrackingAndCoordination}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  📮 ประสานงานต่อ &amp; แจ้งแก้ไขเสร็จ
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  โครงการ{' '}
                  <span className="font-semibold text-slate-800">
                    {trackingTarget.project_name}
                  </span>{' '}
                  ห้อง{' '}
                  <span className="font-semibold text-slate-800">{trackingTarget.room_no}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrackingTarget(null)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ขนส่ง / ประเภทการส่ง
              </label>
              <input
                type="text"
                value={trackingCarrierInput}
                onChange={(e) => setTrackingCarrierInput(e.target.value)}
                placeholder="เช่น ไปรษณีย์ไทย (EMS), Flash, Kerry"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เลข Tracking Number (กรณีส่งไปรษณีย์ให้เจ้าของ/คู่สัญญา)
              </label>
              <input
                type="text"
                value={trackingNoInput}
                onChange={(e) => setTrackingNoInput(e.target.value)}
                placeholder="เช่น EF123456789TH"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                บันทึกการแก้ไข / การประสานงานต่อ (เด้งกระดิ่งแจ้งเตือนธุรการ)
              </label>
              <input
                type="text"
                value={coordinationNoteInput}
                onChange={(e) => setCoordinationNoteInput(e.target.value)}
                placeholder="เช่น ส่งรูปเอกสารครบให้ธุรการแล้ว / แจ้งผลตรวจห้องให้ลูกค้าแล้ว"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <button
                type="submit"
                disabled={savingTracking}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition disabled:opacity-50 cursor-pointer"
              >
                {savingTracking ? 'กำลังบันทึก...' : '✓ บันทึกและแจ้งธุรการ'}
              </button>
              <button
                type="button"
                onClick={() => setTrackingTarget(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </form>
        </div>
      )}

      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReschedule}
            className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  📅 เลื่อนนัดทำสัญญา / หาทีมภาคสนามใหม่ (ล่วงหน้า ≥ 24 ชม.)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  โครงการ{' '}
                  <span className="font-semibold text-slate-800">
                    {rescheduleTarget.project_name}
                  </span>{' '}
                  ห้อง{' '}
                  <span className="font-semibold text-slate-800">
                    {rescheduleTarget.room_no}
                  </span>{' '}
                  • นัดเดิม: {formatDisplayDate(rescheduleTarget.date)} (
                  {rescheduleTarget.time_slot || rescheduleTarget.time || '-'})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {rescheduleTarget.field_officer && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                ⚠️ เคสนี้มีผู้รับงานเดิมคือ{' '}
                <span className="font-bold">{rescheduleTarget.field_officer}</span>{' '}
                เมื่อกดยืนยันเลื่อนนัด ระบบจะปลดคิวเดิมออกและส่งเข้ากระดานให้ทีมภาคสนามกดรับใหม่ตามวัน/เวลาใหม่ค่ะ
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                เลือกวันที่นัดใหม่ <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                เลือกรอบเวลาใหม่ (B-HUB Slot) <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {TIME_SLOTS.map((slot) => {
                  const isSelected = newSlot === slot.time;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => setNewSlot(slot.time)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <div
                        className={`text-[10px] font-medium ${
                          isSelected ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        {slot.label}
                      </div>
                      <div className="text-xs font-bold mt-0.5">{slot.time}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  เวลานัดจริงในรอบใหม่ (ถ้าทราบแล้ว)
                </label>
                <input
                  type="time"
                  value={newActualTime}
                  onChange={(e) => setNewActualTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs font-bold text-emerald-950 cursor-pointer pb-2">
                  <input
                    type="checkbox"
                    checked={newTimeConfirmed}
                    onChange={(e) => setNewTimeConfirmed(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                  />
                  <span>ยืนยันเวลานัดจริงกับลูกค้าแล้ว</span>
                </label>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  ทีมภาคสนาม BHub ที่ว่างในวันและรอบเวลาใหม่ ({formatDisplayDate(newDate)}):
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                  ว่าง {matchingRescheduleAvail.length} คน
                </span>
              </div>

              {loadingAvail ? (
                <div className="text-xs text-slate-400">กำลังตรวจสอบคิวว่าง...</div>
              ) : matchingRescheduleAvail.length === 0 ? (
                <div className="text-xs text-slate-400">
                  ยังไม่มีทีมภาคสนามลงวันว่างในรอบเวลานี้ (สามารถยืนยันเลื่อนนัดไว้ก่อนได้ค่ะ)
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {matchingRescheduleAvail.map((item) => {
                    const officer =
                      item.officer_name || item.user_name || item.name || 'ทีม BHub';
                    const zoneText = item.zone || item.zones || 'ทุกโซน';
                    const slotText = item.time_slot || 'ทั้งวัน';
                    return (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                      >
                        • {officer} ({slotText}) • โซน: {zoneText}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                เหตุผลการเลื่อนนัด / หมายเหตุเพิ่มเติม (ถ้ามี)
              </label>
              <input
                type="text"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="เช่น ลูกค้าขอเลื่อนเป็นช่วงบ่าย, รอเอกสารเจ้าของห้อง..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <button
                type="submit"
                disabled={savingReschedule}
                className="flex-1 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition disabled:opacity-50 cursor-pointer"
              >
                {savingReschedule
                  ? 'กำลังบันทึกการเลื่อนนัด...'
                  : '✓ ยืนยันเลื่อนนัดและเปิดหาคนรับงานใหม่'}
              </button>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="py-3 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition cursor-pointer"
              >
                ยกเลิก
              </button>
            </div>
          </form>
        </div>
      )}

      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmCancel}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-rose-700">
                  ❌ ยืนยันการยกเลิกคิวงาน
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  โครงการ{' '}
                  <span className="font-semibold text-slate-800">
                    {cancelTarget.project_name}
                  </span>{' '}
                  ห้อง{' '}
                  <span className="font-semibold text-slate-800">{cancelTarget.room_no}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {Boolean(cancelTarget.field_arrived_at) ||
            cancelTarget.status === CLAIMABLE_CANCEL_STATUS ||
            Boolean(cancelTarget.field_claim_status) ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 leading-relaxed space-y-1">
                <div className="font-bold">
                  💰 เคสนี้มีบันทึกการไปหน้างานแล้ว ({cancelTarget.field_officer || 'เจ้าหน้าที่ภาคสนาม'})
                </div>
                <div>
                  เมื่อยืนยันยกเลิก ระบบจะตั้งสถานะเป็น{' '}
                  <strong>{CLAIMABLE_CANCEL_STATUS}</strong> และคงชื่อเจ้าหน้าที่ไว้สำหรับเบิกค่าตอบแทนค่ะ
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed">
                เมื่อกดยืนยันยกเลิก ระบบจะยกเลิกคิวนัดวันที่ {formatDisplayDate(cancelTarget.date)}{' '}
                (รอบ {cancelTarget.time_slot || cancelTarget.time || '-'}) และคืนคิวว่างให้ทีมภาคสนามทันที
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                เหตุผลการยกเลิก <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="เช่น ผู้เช่าเลื่อนเวลา เจ้าหน้าที่ไปรอหน้างาน / ลูกค้ายกเลิกสัญญา..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <button
                type="submit"
                disabled={savingCancel}
                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold transition disabled:opacity-50 cursor-pointer"
              >
                {savingCancel ? 'กำลังยกเลิกเคส...' : 'ยืนยันยกเลิกคิวนี้'}
              </button>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
