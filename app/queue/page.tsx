'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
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
  agent_name?: string | null;
  ag_pc?: string | null;
  ag_fo?: string | null;
  field_officer?: string | null;
  contract_location?: string | null;
  need_postal_delivery?: boolean | null;
  appt_date?: string | null;
  appt_time_slot?: string | null;
  appt_actual_time?: string | null;
  appt_time_confirmed?: boolean | null;
  appt_case_type?: string | null;
  appt_notes?: string | null;
  appt_doc_status?: string | null;
  appt_status?: string | null;
  inspection_file_url?: string | null;
  booking_slip_url?: string | null;
  lease_contract_url?: string | null;
  tracking_number?: string | null;
  tenant_nationality?: string | null;
  requires_tm30?: boolean | null;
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
  urgent: 'bg-rose-100 text-rose-800 border border-rose-300',
  high: 'bg-amber-100 text-[#9A5B00] border border-[#E89D25]',
  normal: 'bg-sky-100 text-[#0B2545] border border-[#2596BE]/40',
  low: 'bg-slate-100 text-slate-600 border border-slate-300',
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

const DOC_HOLDER_OPTIONS = [
  'อยู่กับธุรการ (กำลังจัดทำ)',
  'ส่งให้ภาคสนามปริ้น/เซ็นหน้างาน',
  'นำส่งให้ AG ประสานงานต่อ',
  'ส่งไปรษณีย์ให้เจ้าของห้องแล้ว',
  'ครบทุกฝ่าย (ปิดจ๊อบเอกสาร)',
] as const;

const FILTER_TABS = ['queued', 'assigned', 'in_progress', 'completed', 'cancelled'] as const;

function extractStoragePathFromUrl(rawUrl: string, bucket: string): string | null {
  try {
    const u = new URL(rawUrl);
    const marker = `/object/public/${bucket}/`;
    const idx = u.pathname.indexOf(marker);
    if (idx === -1) return null;
    return decodeURIComponent(u.pathname.slice(idx + marker.length));
  } catch {
    return null;
  }
}

async function tryDeleteFileFromStorage(url?: string | null) {
  if (!url) return;
  const candidates = ['inspections', 'inspection-files', 'bhub-files', 'contracts'];
  for (const bucket of candidates) {
    const path = extractStoragePathFromUrl(url, bucket);
    if (path) {
      await supabase.storage.from(bucket).remove([path]);
    }
  }
}

function isFieldOnlyTask(task: Partial<Task>): boolean {
  if (task.task_type === 'field_visit' || task.task_type === 'check_out') {
    return true;
  }
  const docStatus = String(task.appt_doc_status || '').trim();
  if (docStatus.includes('ไม่ผ่านฝ่ายออกสัญญา') || docStatus.includes('งานภาคสนาม')) {
    return true;
  }
  const combinedText = `${task.appt_case_type || ''} ${task.notes || ''} ${task.appt_notes || ''}`;
  if (/เฉพาะภาคสนาม \(ไม่มีงานธุรการ\)/i.test(combinedText)) {
    return true;
  }
  const caseTypeStr = String(task.appt_case_type || '').trim();
  if (caseTypeStr && /ย้ายออก|คืนห้อง|ตรวจรับห้อง|ตรวจห้อง|ดูแลหลังการเช่า/i.test(caseTypeStr)) {
    return true;
  }
  if (!caseTypeStr && /ย้ายออก|ตรวจรับคืนห้อง|ตรวจรับห้อง|ดูแลหลังการเช่า/i.test(combinedText)) {
    return true;
  }
  return false;
}

function buildMonthIso(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function parseThaiSlashDateToIso(raw?: string | null): string | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const dd = match[1].padStart(2, '0');
  const mm = match[2].padStart(2, '0');
  let yyyy = Number(match[3]);
  if (yyyy >= 2400) {
    yyyy -= 543;
  }
  return `${yyyy}-${mm}-${dd}`;
}

function extractFieldFromNotes(notes: string, label: string): string | null {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`${escaped}:\\s*([^|•\\]\\)\\n]+)`, 'i');
  const match = notes.match(regex);
  return match ? match[1].trim() : null;
}

function extractContractNoFromNotes(rawNotes: string): string | null {
  const bracketMatch = rawNotes.match(/\[เลขที่สัญญา:\s*([^\]]+)\]/i);
  if (bracketMatch && bracketMatch[1]) {
    return bracketMatch[1].trim();
  }
  return extractFieldFromNotes(rawNotes, 'เลขที่สัญญา');
}

function resolveSigningAppointmentDateIso(task: Task): string | null {
  const combined = `${task.notes || ''}\n${task.appt_notes || ''}`;
  const taggedThaiDate = extractFieldFromNotes(combined, 'วันที่นัดทำสัญญา');
  const isoFromTag = parseThaiSlashDateToIso(taggedThaiDate);
  if (isoFromTag) return isoFromTag;

  if (task.due_date && task.due_date.length >= 10) {
    return task.due_date.slice(0, 10);
  }
  if (task.appt_date && task.appt_date.length >= 10) {
    return task.appt_date.slice(0, 10);
  }
  return null;
}

function getTaskMonthIso(task: Task): string {
  const resolvedDate = resolveSigningAppointmentDateIso(task);
  if (resolvedDate && resolvedDate.length >= 7) {
    return resolvedDate.slice(0, 7);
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

function categorizeDetailItem(label: string): 'contract' | 'finance' | 'parties' {
  if (
    label.includes('ค่าเช่า') ||
    label.includes('ส่วนกลาง') ||
    label.includes('ที่จอดรถ') ||
    label.includes('เงินจอง') ||
    label.includes('ชำระเงิน') ||
    label.includes('บัญชี') ||
    label.includes('ธนาคาร')
  ) {
    return 'finance';
  }
  if (
    label.includes('เจ้าของ') ||
    label.includes('ผู้เช่า') ||
    label.includes('สัญชาติ') ||
    label.includes('TM30') ||
    label.includes('อ้างอิง') ||
    label.includes('ผู้พักอาศัย')
  ) {
    return 'parties';
  }
  return 'contract';
}

function parseStructuredDetails(task: Task) {
  const notes = task.notes || '';
  const combined = `${notes}\n${task.appt_notes || ''}`.trim();

  const headerLine = notes.split('•')[0]?.trim() || '';

  const parenMatch = combined.match(/\(PC:\s*([^|)]+)\s*\|\s*FO:\s*([^)]+)\)/i);
  const notePc = (parenMatch ? parenMatch[1].trim() : '') || extractFieldFromNotes(combined, 'AG(PC)') || '';
  const noteFo = (parenMatch ? parenMatch[2].trim() : '') || extractFieldFromNotes(combined, 'AG(FO)') || '';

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

  const signingDateIso = resolveSigningAppointmentDateIso(task);

  const exactTimeFromTag =
    (task.appt_actual_time || '').trim() ||
    extractFieldFromNotes(combined, 'เวลานัดจริง') ||
    (combined.match(/(?:เวลา|นัดเวลา|Time)\s*:?\s*(\d{1,2}[:.]\d{2})/i)?.[1] || '').replace('.', ':') ||
    null;

  const timeStatusTag = extractFieldFromNotes(combined, 'สถานะเวลา') || '';
  const isTimeConfirmed =
    typeof task.appt_time_confirmed === 'boolean'
      ? task.appt_time_confirmed
      : timeStatusTag.includes('ยืนยันเวลานัดแล้ว') ||
        (Boolean(exactTimeFromTag) && !/ยังไม่คอนเฟิร์มเวลา|รอยืนยัน/i.test(combined));

  const contractBlockMatch = combined.match(/\[ข้อมูลออกสัญญาจาก AG:\s*([^\]]+)\]/i);
  const detailItems: Array<{ label: string; value: string; category: 'contract' | 'finance' | 'parties' }> = [];

  if (contractBlockMatch) {
    const rawParts = contractBlockMatch[1].split('|').map((s) => s.trim()).filter(Boolean);
    rawParts.forEach((part) => {
      const colonIdx = part.indexOf(':');
      if (colonIdx > -1) {
        const key = part.slice(0, colonIdx).trim();
        const val = part.slice(colonIdx + 1).trim();
        if (!['ลิงก์ใบจอง', 'ไฟล์ตรวจห้อง', 'เลขพัสดุไปรษณีย์'].includes(key)) {
          detailItems.push({
            label: key,
            value: val,
            category: categorizeDetailItem(key),
          });
        }
      } else {
        detailItems.push({
          label: 'เงื่อนไขเพิ่มเติม',
          value: part,
          category: categorizeDetailItem(part),
        });
      }
    });
  }

  const nationalityFromNotes = extractFieldFromNotes(combined, 'สัญชาติผู้เช่า') || '';
  const tm30FromNotes = extractFieldFromNotes(combined, 'TM30') || '';
  const tm30HandlerFromNotes = extractFieldFromNotes(combined, 'ผู้ทำ TM30') || '';

  const isForeigner =
    task.requires_tm30 === true ||
    String(task.tenant_nationality || '').includes('ต่างชาติ') ||
    nationalityFromNotes.includes('ต่างชาติ') ||
    tm30FromNotes.includes('ต้องทำ TM30');

  const bookingSlipUrl =
    (task.booking_slip_url || '').trim() ||
    extractFieldFromNotes(combined, 'ลิงก์ใบจอง') ||
    null;

  const contractNo = extractContractNoFromNotes(combined);

  const leaseContractUrl =
    (task.lease_contract_url || '').trim() ||
    extractFieldFromNotes(combined, 'ไฟล์สัญญาเช่า') ||
    null;

  const inspectionUrl =
    (task.inspection_file_url || '').trim() ||
    extractFieldFromNotes(combined, 'ไฟล์ตรวจห้อง') ||
    null;

  const tracking =
    (task.tracking_number || '').trim() ||
    extractFieldFromNotes(combined, 'เลขพัสดุไปรษณีย์') ||
    null;

  const rawFieldOfficer = (task.field_officer || '').trim();
  const fieldOfficer =
    rawFieldOfficer && rawFieldOfficer !== 'ไม่ลงภาคสนาม' ? rawFieldOfficer : null;
  const isNoFieldNeeded = rawFieldOfficer === 'ไม่ลงภาคสนาม';

  const contractLocation =
    (task.contract_location || '').trim() ||
    extractFieldFromNotes(combined, 'สัญญาฉบับจริง') ||
    null;

  const postalFlagFromNotes = extractFieldFromNotes(combined, 'ส่งไปรษณีย์ให้เจ้าของ');
  const needPostalDelivery =
    typeof task.need_postal_delivery === 'boolean'
      ? task.need_postal_delivery
      : postalFlagFromNotes === 'ต้องส่ง';

  const docIssuer = extractFieldFromNotes(combined, 'เอกสารที่ออก');
  const docHolder = extractFieldFromNotes(combined, 'ตำแหน่งเอกสาร');
  const issueNote = extractFieldFromNotes(combined, 'แจ้งปัญหา');

  const isRenewal =
    combined.includes('ต่อสัญญาเช่ารายปี') || combined.includes('ต่อสัญญาเช่า');
  const contractKindLabel = isRenewal ? 'ต่อสัญญาเช่ารายปี' : 'ทำสัญญาเช่าใหม่';

  const agCoordMatches =
    combined.match(/\[AG (?:แก้ไขเสร็จแล้ว|ประสานงานต่อโดย)[^\]]+\]/g) || [];
  const latestAgReply =
    agCoordMatches.length > 0
      ? agCoordMatches[agCoordMatches.length - 1].replace(/^\[|\]$/g, '').trim()
      : null;

  const extraFreeNotes = combined
    .replace(/\[[^\]]+\]/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(
      (line) =>
        line &&
        !line.includes('ทำสัญญาเช่าใหม่') &&
        !line.includes('ต่อสัญญาเช่ารายปี') &&
        !line.startsWith('AG:')
    )
    .join(' • ');

  return {
    headerLine,
    primaryAgName,
    pc,
    fo,
    fieldOfficer,
    isNoFieldNeeded,
    signingDateIso,
    exactTimeFromTag,
    isTimeConfirmed,
    contractLocation,
    needPostalDelivery,
    tracking,
    bookingSlipUrl,
    contractNo,
    leaseContractUrl,
    inspectionUrl,
    contractKindLabel,
    docIssuer,
    docHolder,
    issueNote,
    latestAgReply,
    isForeigner,
    tm30Handler: tm30HandlerFromNotes,
    detailItems,
    extraFreeNotes,
  };
}

export default function QueuePage() {
  const router = useRouter();

  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [filter, setFilter] = useState<string>('queued');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [userId, setUserId] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>('ธุรการ');
  const [canBackToMainDashboard, setCanBackToMainDashboard] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [bellOpen, setBellOpen] = useState<boolean>(false);
  const [acknowledgedNotifKeys, setAcknowledgedNotifKeys] = useState<string[]>([]);

  const [inspectTask, setInspectTask] = useState<Task | null>(null);

  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [newContractMode, setNewContractMode] = useState<'new' | 'renewal'>('new');
  const [newPriority, setNewPriority] = useState<string>('normal');
  const [newDueDate, setNewDueDate] = useState<string>('');
  const [newNotes, setNewNotes] = useState<string>('');
  const [creatingTask, setCreatingTask] = useState<boolean>(false);

  const [rescheduleModalTask, setRescheduleModalTask] = useState<Task | null>(null);
  const [rescheduleDateInput, setRescheduleDateInput] = useState<string>('');
  const [rescheduleSlotInput, setRescheduleSlotInput] = useState<string>('');
  const [rescheduleActualTimeInput, setRescheduleActualTimeInput] = useState<string>('');
  const [rescheduleTimeConfirmedInput, setRescheduleTimeConfirmedInput] =
    useState<boolean>(true);
  const [rescheduleReasonInput, setRescheduleReasonInput] = useState<string>('');
  const [savingReschedule, setSavingReschedule] = useState<boolean>(false);

  const [docModalTask, setDocModalTask] = useState<Task | null>(null);
  const [docHolderInput, setDocHolderInput] = useState<string>(DOC_HOLDER_OPTIONS[0]);
  const [contractNoInput, setContractNoInput] = useState<string>('');
  const [leasePdfUrlInput, setLeasePdfUrlInput] = useState<string>('');
  const [clearLeasePdfInput, setClearLeasePdfInput] = useState<boolean>(false);
  const [inspectionUrlInput, setInspectionUrlInput] = useState<string>('');
  const [clearInspectionInput, setClearInspectionInput] = useState<boolean>(false);
  const [trackingInput, setTrackingInput] = useState<string>('');
  const [docNoteInput, setDocNoteInput] = useState<string>('');
  const [savingDocUpdate, setSavingDocUpdate] = useState<boolean>(false);

  const [issueModalTask, setIssueModalTask] = useState<Task | null>(null);
  const [issueReasonInput, setIssueReasonInput] = useState<string>('');
  const [savingIssue, setSavingIssue] = useState<boolean>(false);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const savedAck = localStorage.getItem('bhub_queue_ack_notifs');
        if (savedAck) setAcknowledgedNotifKeys(JSON.parse(savedAck));
      } catch {
        // ignore
      }
    }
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
        .select('name, full_name, role')
        .eq('id', user.id)
        .maybeSingle();

      const role = String(profile?.role || user.user_metadata?.role || '')
        .trim()
        .toLowerCase();
      setCanBackToMainDashboard(ADMIN_DASHBOARD_ROLES.has(role));
      setUserName(
        profile?.full_name ||
          profile?.name ||
          user.email?.split('@')[0] ||
          'ธุรการ'
      );

      return user.id;
    } catch {
      return null;
    }
  }, [router]);

  const fetchAllTasks = useCallback(async () => {
    setLoading(true);
    try {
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

      const enrichedTasks = rawTasks
        .map((t) => {
          const linked = t.appointment_id ? apptMap[t.appointment_id] : undefined;
          return {
            ...t,
            agent_name: linked?.agent_name ?? null,
            ag_pc: linked?.ag_pc ?? t.ag_pc ?? null,
            ag_fo: linked?.ag_fo ?? t.ag_fo ?? null,
            field_officer: linked?.field_officer ?? null,
            contract_location: linked?.contract_location ?? null,
            need_postal_delivery: linked?.need_postal_delivery ?? null,
            appt_date: linked?.date ?? null,
            appt_time_slot: linked?.time_slot ?? linked?.time ?? null,
            appt_actual_time: linked?.actual_time ?? null,
            appt_time_confirmed: linked?.time_confirmed ?? null,
            appt_case_type: linked?.case_type ?? null,
            appt_notes: linked?.notes ?? null,
            appt_doc_status: linked?.doc_status ?? null,
            appt_status: linked?.status ?? null,
            inspection_file_url: linked?.inspection_file_url ?? null,
            booking_slip_url: linked?.booking_slip_url ?? null,
            lease_contract_url: linked?.lease_contract_url ?? null,
            tracking_number: linked?.tracking_number ?? null,
            tenant_nationality: linked?.tenant_nationality ?? null,
            requires_tm30: linked?.requires_tm30 ?? null,
          };
        })
        .filter((t) => !isFieldOnlyTask(t));

      setAllTasks(enrichedTasks);

      setInspectTask((prev) =>
        prev ? enrichedTasks.find((item) => item.id === prev.id) || null : null
      );
    } catch (err: any) {
      showToast('error', err?.message || 'โหลดคิวงานไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    setSelectedMonth(buildMonthIso(new Date()));
    initUser();
    fetchAllTasks();
  }, [initUser, fetchAllTasks]);

  const agResolvedNotifications = useMemo(() => {
    return allTasks
      .filter((t) => t.status !== 'cancelled' && t.appt_status !== 'ยกเลิก')
      .map((t) => {
        const info = parseStructuredDetails(t);
        if (!info.issueNote) return null;

        const hasAgReply = Boolean(info.latestAgReply);
        const docFixed =
          Boolean(t.appt_doc_status) && t.appt_doc_status !== 'ต้องแก้ไขเอกสาร';

        if (!hasAgReply && !docFixed) return null;

        const notifKey = `${t.id}:${info.latestAgReply || t.appt_doc_status || ''}`;
        return {
          key: notifKey,
          task: t,
          headerLine: info.headerLine || 'คิวออกสัญญา',
          agName: info.primaryAgName,
          issueNote: info.issueNote,
          replyText:
            info.latestAgReply || `สถานะเอกสารอัปเดตเป็น "${t.appt_doc_status}"`,
          isUnread: !acknowledgedNotifKeys.includes(notifKey),
        };
      })
      .filter(Boolean) as Array<{
      key: string;
      task: Task;
      headerLine: string;
      agName: string;
      issueNote: string;
      replyText: string;
      isUnread: boolean;
    }>;
  }, [allTasks, acknowledgedNotifKeys]);

  const unreadBellCount = useMemo(
    () => agResolvedNotifications.filter((n) => n.isUnread).length,
    [agResolvedNotifications]
  );

  function markNotificationsRead(keys: string[]) {
    const next = Array.from(new Set([...acknowledgedNotifKeys, ...keys]));
    setAcknowledgedNotifKeys(next);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('bhub_queue_ack_notifs', JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }

  function handleOpenNotifTask(notif: { key: string; task: Task }) {
    markNotificationsRead([notif.key]);
    setBellOpen(false);
    setSelectedMonth('');
    setFilter(notif.task.status);
    setInspectTask(notif.task);
  }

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

    monthTasks.forEach((t) => {
      if (counts[t.status] !== undefined) {
        counts[t.status] += 1;
      }
    });

    return {
      counts,
      totalInMonth: monthTasks.length,
    };
  }, [monthTasks]);

  const displayedTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthTasks
      .filter((t) => t.status === filter)
      .filter((t) => {
        if (!q) return true;
        const noteText = (t.notes || '').toLowerCase();
        const apptNoteText = (t.appt_notes || '').toLowerCase();
        const typeText = (TASK_LABEL[t.task_type] || t.task_type).toLowerCase();
        const pcText = (t.ag_pc || '').toLowerCase();
        const foText = (t.ag_fo || '').toLowerCase();
        const agentText = (t.agent_name || '').toLowerCase();
        const fieldText = (t.field_officer || '').toLowerCase();
        return (
          noteText.includes(q) ||
          apptNoteText.includes(q) ||
          typeText.includes(q) ||
          pcText.includes(q) ||
          foText.includes(q) ||
          agentText.includes(q) ||
          fieldText.includes(q)
        );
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
      const modePrefix =
        newContractMode === 'renewal' ? 'ต่อสัญญาเช่ารายปี' : 'ทำสัญญาเช่าใหม่';
      const combinedNote = [modePrefix, newNotes.trim()].filter(Boolean).join(' • ');

      const { error } = await supabase.from('task_queue').insert([
        {
          task_type: 'contract_sign',
          priority: newPriority,
          status: 'queued',
          due_date: newDueDate || null,
          notes: combinedNote || null,
          assigned_to: null,
        },
      ]);

      if (error) throw error;

      setNewNotes('');
      setNewDueDate('');
      setNewContractMode('new');
      setShowCreateForm(false);
      setFilter('queued');
      showToast('success', `เพิ่มคิว${modePrefix}เรียบร้อยแล้ว`);
      await fetchAllTasks();
    } catch (err: any) {
      showToast('error', err?.message || 'เพิ่มคิวงานไม่สำเร็จ');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleUpdateStatus = async (task: Task, nextStatus: string) => {
    if (isFieldOnlyTask(task)) {
      showToast('error', 'เคสนี้เป็นงานภาคสนามโดยตรง ไม่ต้องให้ฝ่ายออกสัญญารับงานค่ะ');
      return;
    }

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
        if (nextStatus === 'in_progress') {
          const { data: appt } = await supabase
            .from('appointments')
            .select('notes')
            .eq('id', task.appointment_id)
            .maybeSingle();

          const cleanedNotes = String(appt?.notes || '')
            .replace(/\n?\[ธุรการรับงาน:\s*[^\]]+\]/g, '')
            .trim();
          const updatedApptNotes = [cleanedNotes, `[ธุรการรับงาน: ${userName}]`]
            .filter(Boolean)
            .join('\n');

          await supabase
            .from('appointments')
            .update({
              doc_status: 'รับงานแล้ว / กำลังออกสัญญา',
              notes: updatedApptNotes,
            })
            .eq('id', task.appointment_id);
        } else if (nextStatus === 'completed') {
          await supabase
            .from('appointments')
            .update({ doc_status: 'ออกสัญญาเสร็จแล้ว / รอเซ็นสัญญา' })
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

  const handlePriorityChange = async (task: Task, nextPriority: string) => {
    setBusyId(task.id);
    try {
      const { error } = await supabase
        .from('task_queue')
        .update({ priority: nextPriority })
        .eq('id', task.id);
      if (error) throw error;
      showToast('success', `ปรับความเร่งด่วนเป็น "${PRIORITY_LABEL[nextPriority]}" แล้ว`);
      await fetchAllTasks();
    } catch (err: any) {
      showToast('error', err?.message || 'เปลี่ยนลำดับความสำคัญไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  function openRescheduleModal(task: Task) {
    const info = parseStructuredDetails(task);
    setRescheduleModalTask(task);
    setRescheduleDateInput(info.signingDateIso || '');
    setRescheduleSlotInput(task.appt_time_slot || '11:00 - 12:30');
    setRescheduleActualTimeInput(info.exactTimeFromTag || '');
    setRescheduleTimeConfirmedInput(true);
    setRescheduleReasonInput('');
  }

  async function handleSaveRescheduleConfirmedTime(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleModalTask || !rescheduleDateInput) return;

    setSavingReschedule(true);
    try {
      const cleanActualTime = rescheduleActualTimeInput.trim();
      const timeStatusLabel =
        cleanActualTime && rescheduleTimeConfirmedInput
          ? 'ยืนยันเวลานัดแล้ว'
          : 'รอยืนยันเวลานัดจริง';
      const cleanReason = rescheduleReasonInput.trim();

      const stampParts = [
        rescheduleDateInput
          ? `วันที่นัดทำสัญญา: ${formatDisplayDate(rescheduleDateInput)}`
          : '',
        rescheduleSlotInput.trim() ? `รอบเวลา: ${rescheduleSlotInput.trim()}` : '',
        cleanActualTime ? `เวลานัดจริง: ${cleanActualTime}` : '',
        `สถานะเวลา: ${timeStatusLabel}`,
        cleanReason ? `เหตุผลเลื่อนนัด: ${cleanReason}` : '',
        `อัปเดตโดย: ${userName}`,
      ].filter(Boolean);

      const rescheduleLogTag = `[แอดมินเลื่อนนัด: ${stampParts.join(' | ')}]`;

      const cleanedTaskNotes = String(rescheduleModalTask.notes || '')
        .replace(/\n?\[เวลานัดจริง:\s*[^\]]*\]/gi, '')
        .replace(/\n?\[สถานะเวลา:\s*[^\]]*\]/gi, '')
        .trim();

      const nextTaskNotes = [
        cleanedTaskNotes,
        cleanActualTime ? `[เวลานัดจริง: ${cleanActualTime}]` : '',
        `[สถานะเวลา: ${timeStatusLabel}]`,
        rescheduleLogTag,
      ]
        .filter(Boolean)
        .join('\n');

      const { error: taskErr } = await supabase
        .from('task_queue')
        .update({
          due_date: rescheduleDateInput,
          notes: nextTaskNotes,
        })
        .eq('id', rescheduleModalTask.id);

      if (taskErr) throw taskErr;

      if (rescheduleModalTask.appointment_id) {
        const { data: appt } = await supabase
          .from('appointments')
          .select('notes')
          .eq('id', rescheduleModalTask.appointment_id)
          .maybeSingle();

        const cleanedApptNotes = String(appt?.notes || '')
          .replace(/\n?\[เวลานัดจริง:\s*[^\]]*\]/gi, '')
          .replace(/\n?\[สถานะเวลา:\s*[^\]]*\]/gi, '')
          .trim();

        const nextApptNotes = [
          cleanedApptNotes,
          cleanActualTime ? `[เวลานัดจริง: ${cleanActualTime}]` : '',
          `[สถานะเวลา: ${timeStatusLabel}]`,
          rescheduleLogTag,
        ]
          .filter(Boolean)
          .join('\n');

        const apptUpdate: Record<string, any> = {
          date: rescheduleDateInput,
          time_slot: rescheduleSlotInput.trim() || rescheduleModalTask.appt_time_slot || null,
          actual_time: cleanActualTime || null,
          time_confirmed: Boolean(cleanActualTime && rescheduleTimeConfirmedInput),
          notes: nextApptNotes,
        };

        const { error: apptErr } = await supabase
          .from('appointments')
          .update(apptUpdate)
          .eq('id', rescheduleModalTask.appointment_id);

        if (apptErr) {
          await supabase
            .from('appointments')
            .update({
              date: rescheduleDateInput,
              time_slot:
                rescheduleSlotInput.trim() || rescheduleModalTask.appt_time_slot || null,
              notes: nextApptNotes,
            })
            .eq('id', rescheduleModalTask.appointment_id);
        }
      }

      showToast(
        'success',
        cleanActualTime
          ? `บันทึกเลื่อนนัดและเวลานัดจริง ${cleanActualTime} น. (${timeStatusLabel}) เรียบร้อยแล้ว`
          : 'บันทึกการเลื่อนนัดเรียบร้อยแล้ว'
      );
      setRescheduleModalTask(null);
      await fetchAllTasks();
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกการเลื่อนนัดไม่สำเร็จ');
    } finally {
      setSavingReschedule(false);
    }
  }

  function openDocModal(task: Task) {
    const info = parseStructuredDetails(task);
    setDocModalTask(task);
    setDocHolderInput(info.docHolder || DOC_HOLDER_OPTIONS[0]);
    setContractNoInput(info.contractNo || '');
    setLeasePdfUrlInput(info.leaseContractUrl || '');
    setClearLeasePdfInput(false);
    setInspectionUrlInput(info.inspectionUrl || '');
    setClearInspectionInput(false);
    setTrackingInput(info.tracking || '');
    setDocNoteInput('');
  }

  async function handleSaveDocTracking(e: React.FormEvent) {
    e.preventDefault();
    if (!docModalTask) return;

    setSavingDocUpdate(true);
    try {
      const trimmedContractNo = contractNoInput.trim();
      const effectiveLeasePdf = clearLeasePdfInput ? '' : leasePdfUrlInput.trim();
      const effectiveInspectionUrl = clearInspectionInput ? '' : inspectionUrlInput.trim();
      const trimmedTracking = trackingInput.trim();
      const trimmedNote = docNoteInput.trim();

      const stampParts = [
        `ตำแหน่งเอกสาร: ${docHolderInput}`,
        trimmedContractNo ? `เลขที่สัญญา: ${trimmedContractNo}` : '',
        effectiveLeasePdf ? `ไฟล์สัญญาเช่า: ${effectiveLeasePdf}` : '',
        effectiveInspectionUrl ? `ไฟล์ตรวจห้อง: ${effectiveInspectionUrl}` : '',
        trimmedTracking ? `เลขพัสดุไปรษณีย์: ${trimmedTracking}` : '',
        trimmedNote ? `หมายเหตุนำส่ง: ${trimmedNote}` : '',
      ].filter(Boolean);

      const cleanedBase = String(docModalTask.notes || '')
        .replace(/\[ตำแหน่งเอกสาร:[^\]]+\]/g, '')
        .replace(/\[เลขที่สัญญา:[^\]]+\]/g, '')
        .replace(/\|?\s*ไฟล์สัญญาเช่า:\s*[^|•\]\n]+/gi, '')
        .replace(/\|?\s*ไฟล์ตรวจห้อง:\s*[^|•\]\n]+/gi, '')
        .trim();
      const updatedNotes = `${cleanedBase} [${stampParts.join(' | ')}]`.trim();

      const { error } = await supabase
        .from('task_queue')
        .update({ notes: updatedNotes })
        .eq('id', docModalTask.id);
      if (error) throw error;

      if (docModalTask.appointment_id) {
        const { data: appt } = await supabase
          .from('appointments')
          .select('notes, doc_status, lease_contract_url, inspection_file_url')
          .eq('id', docModalTask.appointment_id)
          .maybeSingle();

        if (clearLeasePdfInput && appt?.lease_contract_url) {
          await tryDeleteFileFromStorage(appt.lease_contract_url);
        }
        if (clearInspectionInput && appt?.inspection_file_url) {
          await tryDeleteFileFromStorage(appt.inspection_file_url);
        }

        const apptBase = String(appt?.notes || '')
          .replace(/\[ตำแหน่งเอกสาร:[^\]]+\]/g, '')
          .replace(/\[เลขที่สัญญา:[^\]]+\]/g, '')
          .replace(/\|?\s*ไฟล์สัญญาเช่า:\s*[^|•\]\n]+/gi, '')
          .replace(/\|?\s*ไฟล์ตรวจห้อง:\s*[^|•\]\n]+/gi, '')
          .trim();
        const updatedApptNotes = `${apptBase}\n[${stampParts.join(' | ')}]`.trim();

        const apptPatch: Record<string, any> = {
          notes: updatedApptNotes,
          lease_contract_url: effectiveLeasePdf || null,
          inspection_file_url: effectiveInspectionUrl || null,
        };
        if (trimmedTracking) {
          apptPatch.tracking_number = trimmedTracking;
        }
        if (docHolderInput === 'ครบทุกฝ่าย (ปิดจ๊อบเอกสาร)') {
          apptPatch.doc_status = 'ทำสัญญาเรียบร้อย';
        } else if (
          docHolderInput === 'ส่งให้ภาคสนามปริ้น/เซ็นหน้างาน' ||
          docHolderInput === 'นำส่งให้ AG ประสานงานต่อ'
        ) {
          apptPatch.doc_status = 'เอกสารครบพร้อมทำสัญญา';
        }

        const { error: apptErr } = await supabase
          .from('appointments')
          .update(apptPatch)
          .eq('id', docModalTask.appointment_id);

        if (apptErr) {
          await supabase
            .from('appointments')
            .update({ notes: updatedApptNotes })
            .eq('id', docModalTask.appointment_id);
        }
      }

      showToast(
        'success',
        clearLeasePdfInput || clearInspectionInput
          ? 'ลบไฟล์ที่เลือกและอัปเดตข้อมูลสัญญาเรียบร้อยแล้ว'
          : trimmedContractNo || effectiveLeasePdf || effectiveInspectionUrl
          ? 'บันทึกข้อมูลสัญญาและไฟล์เอกสารเรียบร้อยแล้ว'
          : 'บันทึกสถานะเอกสารเรียบร้อยแล้ว'
      );
      setDocModalTask(null);
      await fetchAllTasks();
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกสถานะเอกสารไม่สำเร็จ');
    } finally {
      setSavingDocUpdate(false);
    }
  }

  function openIssueModal(task: Task) {
    const info = parseStructuredDetails(task);
    setIssueModalTask(task);
    setIssueReasonInput(info.issueNote || '');
  }

  async function handleReportIssueToAg(e: React.FormEvent) {
    e.preventDefault();
    if (!issueModalTask || !issueReasonInput.trim()) {
      showToast('error', 'กรุณาระบุปัญหาที่ติดเพื่อแจ้งกลับไปยัง AG');
      return;
    }

    setSavingIssue(true);
    try {
      const issueText = issueReasonInput.trim();
      const cleanedBase = String(issueModalTask.notes || '')
        .replace(/\[แจ้งปัญหา:[^\]]+\]/g, '')
        .trim();
      const updatedNotes = `${cleanedBase} [แจ้งปัญหา: ${issueText} (โดย ${userName})]`.trim();

      const { error } = await supabase
        .from('task_queue')
        .update({
          notes: updatedNotes,
          priority: 'urgent',
        })
        .eq('id', issueModalTask.id);
      if (error) throw error;

      if (issueModalTask.appointment_id) {
        const { data: appt } = await supabase
          .from('appointments')
          .select('notes, project_name, room_no, agent_name')
          .eq('id', issueModalTask.appointment_id)
          .maybeSingle();

        const apptBase = String(appt?.notes || '')
          .replace(/\[แจ้งปัญหา:[^\]]+\]/g, '')
          .trim();
        const updatedApptNotes = `${apptBase}\n[แจ้งปัญหา: ${issueText} (โดย ${userName})]`.trim();

        await supabase
          .from('appointments')
          .update({
            doc_status: 'ต้องแก้ไขเอกสาร',
            notes: updatedApptNotes,
          })
          .eq('id', issueModalTask.appointment_id);

        try {
          await fetch('/api/line-notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'ADMIN_REPORT_ISSUE_TO_AG',
              project_name: appt?.project_name || '-',
              room_no: appt?.room_no || '-',
              agent_name: appt?.agent_name || '-',
              issue: issueText,
              reported_by: userName,
            }),
          });
        } catch {
          // ข้ามหากยังไม่เปิด LINE API
        }
      }

      showToast('success', 'ส่งแจ้งปัญหาไปยังหน้างานของ AG เรียบร้อยแล้ว');
      setIssueModalTask(null);
      await fetchAllTasks();
    } catch (err: any) {
      showToast('error', err?.message || 'ส่งแจ้งปัญหาไม่สำเร็จ');
    } finally {
      setSavingIssue(false);
    }
  }

  function handleCopyAllDetails(task: Task) {
    const info = parseStructuredDetails(task);
    const lines = [
      `โครงการ/ห้อง: ${info.headerLine || '-'}`,
      `ประเภทงาน: ${info.contractKindLabel} (${info.docIssuer || '-'})`,
      info.contractNo ? `เลขที่สัญญา: ${info.contractNo}` : '',
      `วันนัดทำสัญญา: ${formatDisplayDate(info.signingDateIso)}${
        info.exactTimeFromTag
          ? ` • นัดจริง ${info.exactTimeFromTag} น. (${
              info.isTimeConfirmed ? 'ยืนยันแล้ว' : 'รอยืนยันเวลา'
            })`
          : ''
      }`,
      `AG (PC): ${info.pc || '-'} | AG (FO): ${info.fo || '-'} | ภาคสนาม: ${info.fieldOfficer || 'รอรับงาน'}`,
      info.isForeigner ? `⚠️ ลูกค้าต่างชาติ: ต้องทำ TM30 (${info.tm30Handler || '-'})` : '',
      ...info.detailItems.map((d) => `${d.label}: ${d.value}`),
    ].filter(Boolean);

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(lines.join('\n'));
      showToast('success', 'คัดลอกข้อมูลสัญญาทั้งหมดลงคลิปบอร์ดแล้ว');
    }
  }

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

  const inspectedInfo = useMemo(
    () => (inspectTask ? parseStructuredDetails(inspectTask) : null),
    [inspectTask]
  );

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-slate-900">
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-semibold border ${
            toast.type === 'success'
              ? 'bg-[#0B2545] text-white border-[#E89D25]'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {toast.text}
        </div>
      )}

      <nav className="bg-[#0B2545] text-white border-b-4 border-[#E89D25] px-4 sm:px-6 py-4 shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#F5B041]">
              BHub Connect • Bhub Contract (รับงาน • ออกสัญญา • แจ้งปัญหา AG • ส่งไฟล์ PDF สัญญา)
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              คิวงานธุรการ &amp; ฝ่ายออกสัญญา
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((prev) => !prev)}
                title="แจ้งเตือนเมื่อ AG แก้ไขเอกสาร/ประสานงานกลับแล้ว"
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 transition cursor-pointer"
              >
                <span className="text-lg">🔔</span>
                {unreadBellCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-extrabold flex items-center justify-center border-2 border-[#0B2545]">
                    {unreadBellCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 z-50 overflow-hidden">
                  <div className="bg-[#0B2545] text-white px-4 py-3 flex items-center justify-between border-b-2 border-[#E89D25]">
                    <span className="text-xs sm:text-sm font-extrabold">
                      🔔 แจ้งเตือน AG ดำเนินการแก้ไขแล้ว ({agResolvedNotifications.length})
                    </span>
                    {unreadBellCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          markNotificationsRead(agResolvedNotifications.map((n) => n.key))
                        }
                        className="text-[11px] font-bold text-[#F5B041] hover:underline cursor-pointer"
                      >
                        อ่านทั้งหมด
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {agResolvedNotifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        ยังไม่มีรายการแจ้งเตือนเคสที่ AG แก้ไขเสร็จในขณะนี้
                      </div>
                    ) : (
                      agResolvedNotifications.map((notif) => (
                        <button
                          key={notif.key}
                          type="button"
                          onClick={() => handleOpenNotifTask(notif)}
                          className={`w-full text-left p-3.5 hover:bg-sky-50 transition cursor-pointer space-y-1 ${
                            notif.isUnread ? 'bg-amber-50/70' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[#0B2545] truncate">
                              {notif.headerLine}
                            </span>
                            {notif.isUnread && (
                              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shrink-0">
                                ใหม่
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-600">
                            AG: {notif.agName} • ปัญหาเดิม: {notif.issueNote}
                          </div>
                          <div className="text-[11px] font-bold text-emerald-700">
                            ✓ {notif.replyText}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/queue/summary"
              className="px-4 py-2.5 rounded-xl bg-[#E89D25] hover:bg-[#d88e19] text-[#0B2545] text-xs sm:text-sm font-extrabold transition"
            >
              📊 สรุปยอด &amp; ค่าตอบแทน ↗
            </Link>

            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="px-4 py-2.5 rounded-xl bg-[#2596BE] hover:bg-[#1E7FA2] text-white text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              {showCreateForm ? 'ปิดฟอร์มเพิ่มคิว' : '+ เพิ่มคิวออกสัญญา'}
            </button>

            {canBackToMainDashboard && (
              <button
                type="button"
                onClick={() => router.push('/')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2596BE]/25 hover:bg-[#2596BE]/40 text-white border border-[#2596BE]/50 text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                <span>←</span>
                <span>กลับหน้า Dashboard</span>
              </button>
            )}

            <button
              type="button"
              onClick={fetchAllTasks}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              รีเฟรช
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/25 text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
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

          <div className="w-full sm:w-96">
            <label className="block text-xs sm:text-sm font-bold text-[#0B2545] mb-1">
              ค้นหาโครงการ / ห้อง / AG / ภาคสนาม
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="พิมพ์ชื่อโครงการ, เลขห้อง, ชื่อ AG, ภาคสนาม..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
            />
          </div>
        </div>

        {showCreateForm && (
          <form
            onSubmit={handleCreateTask}
            className="bg-white rounded-2xl border border-[#2596BE]/40 p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#0B2545]">
                สร้างคิวงานออกสัญญาใหม่ (ธุรการ)
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="text-sm text-slate-500 hover:text-[#0B2545] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#0B2545] mb-1">
                  ประเภทงานสัญญา
                </label>
                <select
                  value={newContractMode}
                  onChange={(e) =>
                    setNewContractMode(e.target.value as 'new' | 'renewal')
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                >
                  <option value="new">1. ทำสัญญาเช่าใหม่</option>
                  <option value="renewal">2. ต่อสัญญาเช่ารายปี</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B2545] mb-1">
                  ระดับความเร่งด่วน
                </label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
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
                  วันนัดทำสัญญา
                </label>
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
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
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={creatingTask}
                className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] text-sm font-bold transition disabled:opacity-50 cursor-pointer"
              >
                {creatingTask ? 'กำลังบันทึก...' : 'บันทึกคิวงาน'}
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap gap-2">
          {FILTER_TABS.map((s) => {
            const active = filter === s;
            const count = monthlyStats.counts[s] ?? 0;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setFilter(s)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[#0B2545] text-white border-b-2 border-[#E89D25] shadow-2xs'
                    : 'bg-white text-[#0B2545] border border-slate-200 hover:bg-sky-50'
                }`}
              >
                <span>{STATUS_LABEL[s]}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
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

        <div className="space-y-4">
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-base text-slate-600 font-medium">
              กำลังโหลดรายการคิวงาน...
            </div>
          ) : displayedTasks.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-base text-slate-500">
              ไม่มีงานในคิวสถานะ &quot;{STATUS_LABEL[filter]}&quot;{' '}
              {selectedMonth ? `ประจำเดือน ${formatThaiMonthLabel(selectedMonth)}` : ''}
            </div>
          ) : (
            displayedTasks.map((task) => {
              const isBusy = busyId === task.id;
              const info = parseStructuredDetails(task);

              return (
                <div
                  key={task.id}
                  className={`bg-white rounded-2xl border shadow-xs p-5 sm:p-6 space-y-4 transition ${
                    info.isForeigner
                      ? 'border-amber-400 ring-2 ring-amber-400/20'
                      : info.issueNote
                      ? 'border-rose-300 border-l-4 border-l-rose-500'
                      : 'border-slate-200 hover:border-[#2596BE]/60'
                  }`}
                >
                  {info.isForeigner && (
                    <div className="p-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white flex flex-wrap items-center justify-between gap-2 shadow-2xs">
                      <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold">
                        <span className="text-lg">🌏</span>
                        <span>ลูกค้าชาวต่างชาติ • ต้องทำ TM30!</span>
                      </div>
                      <span className="px-3 py-1 rounded-lg bg-white text-slate-950 text-xs sm:text-sm font-extrabold">
                        ผู้ทำ TM30: {info.tm30Handler || 'ตรวจสอบในรายละเอียด'}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4 border-b border-slate-100 pb-4">
                    <div className="space-y-2.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <select
                          value={task.priority}
                          disabled={isBusy}
                          onChange={(e) => handlePriorityChange(task, e.target.value)}
                          className={`px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                            PRIORITY_BADGE[task.priority] || PRIORITY_BADGE.normal
                          }`}
                        >
                          {Object.entries(PRIORITY_LABEL).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => setInspectTask(task)}
                          className="text-left text-lg sm:text-xl font-extrabold text-[#0B2545] hover:text-[#2596BE] transition cursor-pointer"
                          title="คลิกเพื่อขยายดูข้อมูลเต็มหน้าจอ"
                        >
                          {info.headerLine ||
                            (task.task_type === 'contract_sign'
                              ? info.contractKindLabel
                              : TASK_LABEL[task.task_type] || task.task_type)}
                        </button>

                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-[#0B2545] border border-slate-200">
                          {info.contractKindLabel}
                        </span>

                        {info.docIssuer && (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-50 text-[#0B2545] border border-[#2596BE]/40">
                            📄 {info.docIssuer}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {info.pc ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs sm:text-sm font-extrabold bg-[#E89D25] text-[#0B2545] border border-[#C88212]">
                            👑 AG (PC): {info.pc}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-500">
                            PC: ไม่ระบุ
                          </span>
                        )}

                        {info.fo && (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-bold bg-sky-50 text-[#0B2545] border border-[#2596BE]/40">
                            🚶 AG (FO): {info.fo}
                          </span>
                        )}

                        {info.isNoFieldNeeded ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-semibold bg-slate-100 text-slate-600">
                            🛠️ ภาคสนาม: ไม่ลงภาคสนาม
                          </span>
                        ) : info.fieldOfficer ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-bold bg-sky-100 text-[#0B2545] border border-[#2596BE]/50">
                            🛠️ ภาคสนาม: {info.fieldOfficer}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            ⏳ ภาคสนาม: รอรับงาน
                          </span>
                        )}

                        {info.contractLocation && (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-bold bg-emerald-50 text-emerald-900 border border-emerald-300">
                            📍 สัญญาฉบับจริง: {info.contractLocation}
                          </span>
                        )}

                        {info.needPostalDelivery && (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-bold bg-orange-50 text-orange-900 border border-orange-300">
                            📮 ต้องส่งไปรษณีย์ให้เจ้าของ
                          </span>
                        )}

                        {info.tracking && (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-bold bg-emerald-600 text-white">
                            🚚 พัสดุ: {info.tracking}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                        <span className="px-3 py-1 rounded-lg bg-indigo-50 text-indigo-950 border border-indigo-200 font-bold">
                          📦 สถานะเอกสาร: {info.docHolder || 'อยู่กับธุรการ (รอจัดทำ)'}
                        </span>
                        <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                          📅 วันนัดทำสัญญา: {formatDisplayDate(info.signingDateIso)}
                        </span>
                        {info.exactTimeFromTag && (
                          <span
                            className={`px-3 py-1 rounded-lg font-bold border ${
                              info.isTimeConfirmed
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                                : 'bg-amber-50 text-amber-900 border-amber-300'
                            }`}
                          >
                            🕒 นัดจริง {info.exactTimeFromTag} น. (
                            {info.isTimeConfirmed ? '✓ ยืนยันเวลาแล้ว' : '⏳ รอยืนยันเวลา'})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectTask(task)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-amber-100 hover:bg-amber-200 text-[#0B2545] border border-[#E89D25] rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer shadow-2xs"
                      >
                        <span>🔍</span>
                        <span>ขยายดูเต็มจอ</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openRescheduleModal(task)}
                        className="px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer"
                      >
                        🕒 เลื่อนนัด / ยืนยันเวลาจริง
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openIssueModal(task)}
                        className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer"
                      >
                        ⚠️ แจ้งปัญหา AG
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openDocModal(task)}
                        className="px-3.5 py-2.5 bg-white hover:bg-sky-50 text-[#0B2545] border border-[#2596BE] rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer"
                      >
                        📎 แนบ PDF สัญญา / พัสดุ
                      </button>

                      {(task.status === 'queued' || task.status === 'assigned') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateStatus(task, 'in_progress')}
                          className="px-4 py-2.5 bg-[#2596BE] hover:bg-[#1E7FA2] text-white rounded-xl text-xs sm:text-sm font-bold transition disabled:opacity-50 cursor-pointer"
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
                            className="px-4 py-2.5 bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] rounded-xl text-xs sm:text-sm font-bold transition disabled:opacity-50 cursor-pointer"
                          >
                            {isBusy ? 'กำลังบันทึก...' : 'เสร็จสิ้น'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateStatus(task, 'cancelled')}
                            className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {info.issueNote && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 font-bold space-y-1">
                      <div>⚠️ แจ้งปัญหาไปที่ AG: {info.issueNote}</div>
                      {info.latestAgReply && (
                        <div className="text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 text-xs sm:text-sm">
                          ✅ AG ดำเนินการตอบกลับแล้ว: {info.latestAgReply}
                        </div>
                      )}
                    </div>
                  )}

                  {(info.contractNo || info.leaseContractUrl) && (
                    <div className="p-3.5 rounded-xl bg-sky-50/80 border border-[#2596BE]/40 space-y-2">
                      <div className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
                        📑 ข้อมูลสัญญาที่ออกแล้ว
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
                        {info.contractNo && (
                          <span className="px-3 py-1 rounded-lg bg-white border border-sky-200 font-bold text-slate-900">
                            เลขที่สัญญา: <strong className="text-[#0B2545]">{info.contractNo}</strong>
                          </span>
                        )}
                        {info.leaseContractUrl && (
                          <a
                            href={info.leaseContractUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B2545] hover:bg-[#143968] text-white text-xs sm:text-sm font-bold transition"
                          >
                            เปิดไฟล์ PDF สัญญาเช่า ↗
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {(info.bookingSlipUrl || info.inspectionUrl) && (
                    <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
                        📁 ไฟล์เอกสารประกอบ:
                      </span>

                      {info.bookingSlipUrl && (
                        <a
                          href={info.bookingSlipUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-xs sm:text-sm font-bold transition"
                        >
                          🧾 เปิดดูใบจอง (จาก AG) ↗
                        </a>
                      )}

                      {info.inspectionUrl && (
                        <a
                          href={info.inspectionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border border-emerald-300 text-xs sm:text-sm font-bold transition"
                        >
                          🏠 เปิดดูใบตรวจรับห้อง ↗
                        </a>
                      )}
                    </div>
                  )}

                  {info.detailItems.length > 0 && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
                          📋 รายละเอียดข้อมูลออกสัญญา
                        </span>
                        <button
                          type="button"
                          onClick={() => setInspectTask(task)}
                          className="text-xs font-bold text-[#2596BE] hover:underline cursor-pointer"
                        >
                          🔍 เปิดอ่านเต็มหน้าจอ →
                        </button>
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-2.5 text-sm sm:text-[15px]">
                        {info.detailItems.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex flex-col sm:flex-row sm:items-baseline gap-1 border-b border-slate-200/80 pb-2"
                          >
                            <span className="font-bold text-slate-600 shrink-0 sm:min-w-[165px]">
                              • {item.label}:
                            </span>
                            <span className="font-semibold text-slate-950 break-words leading-relaxed">
                              {item.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {info.extraFreeNotes && (
                    <div className="text-sm text-slate-800 bg-amber-50/60 border border-amber-200 rounded-xl p-3.5">
                      <span className="font-bold text-[#0B2545]">📝 หมายเหตุเพิ่มเติม: </span>
                      <span>{info.extraFreeNotes}</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {rescheduleModalTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRescheduleConfirmedTime}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-slate-200"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#0B2545]">
                  🕒 แก้ไข / เลื่อนวันนัดทำสัญญา &amp; ยืนยันเวลานัดจริง
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  {parseStructuredDetails(rescheduleModalTask).headerLine || 'คิวออกสัญญา'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleModalTask(null)}
                className="text-slate-400 hover:text-slate-700 text-base font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  วันนัดทำสัญญา <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={rescheduleDateInput}
                  onChange={(e) => setRescheduleDateInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  ช่วงเวลา / กรอบรอบ
                </label>
                <input
                  type="text"
                  value={rescheduleSlotInput}
                  onChange={(e) => setRescheduleSlotInput(e.target.value)}
                  placeholder="เช่น 11:00 - 12:30"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-300 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs sm:text-sm font-extrabold text-slate-900">
                  🕒 เวลานัดจริงที่ยืนยันแล้ว (กรณีแอดมิน / Super Admin เลื่อนนัดให้)
                </label>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    rescheduleActualTimeInput.trim() && rescheduleTimeConfirmedInput
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                      : 'bg-amber-100 text-amber-900 border-amber-300'
                  }`}
                >
                  {rescheduleActualTimeInput.trim() && rescheduleTimeConfirmedInput
                    ? `✓ ยืนยันนัดจริง ${rescheduleActualTimeInput.trim()} น.`
                    : '⏳ รอยืนยันเวลานัดจริง'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    เวลานัดจริง (เช่น 14:30)
                  </label>
                  <input
                    type="time"
                    value={rescheduleActualTimeInput}
                    onChange={(e) => setRescheduleActualTimeInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-950 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                  />
                </div>

                <div className="pt-4 sm:pt-5">
                  <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rescheduleTimeConfirmedInput}
                      onChange={(e) => setRescheduleTimeConfirmedInput(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                    />
                    <span>ยืนยันการนัดเวลานี้จริงแล้ว</span>
                  </label>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                เหตุผลการเลื่อนวันนัดทำสัญญา / หมายเหตุเพิ่มเติม
              </label>
              <input
                type="text"
                value={rescheduleReasonInput}
                onChange={(e) => setRescheduleReasonInput(e.target.value)}
                placeholder="เช่น ลูกค้าขอเลื่อนเวลาและยืนยันเวลานัดจริงเรียบร้อยแล้ว..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <button
                type="submit"
                disabled={savingReschedule}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] text-sm font-bold transition disabled:opacity-50 cursor-pointer"
              >
                {savingReschedule ? 'กำลังบันทึก...' : '✓ บันทึกการเลื่อนนัดและเวลานัดจริง'}
              </button>
              <button
                type="button"
                onClick={() => setRescheduleModalTask(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </form>
        </div>
      )}

      {inspectTask && inspectedInfo && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs overflow-y-auto p-3 sm:p-6">
          <div className="max-w-5xl mx-auto bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-2">
            <div className="bg-[#0B2545] text-white px-6 py-5 border-b-4 border-[#E89D25] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-[#F5B041]">
                  🔍 รายละเอียดข้อมูลออกสัญญาฉบับเต็ม • {inspectedInfo.contractKindLabel}
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  {inspectedInfo.headerLine || 'รายละเอียดคิวงานออกสัญญา'}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyAllDetails(inspectTask)}
                  className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold border border-white/20 transition cursor-pointer"
                >
                  📋 คัดลอกข้อมูลทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => setInspectTask(null)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
                >
                  ✕ ปิดหน้าต่าง
                </button>
              </div>
            </div>

            {inspectedInfo.isForeigner && (
              <div className="bg-gradient-to-r from-amber-500 to-orange-600 text-white px-6 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 text-base sm:text-lg font-extrabold">
                  <span className="text-2xl">🌏</span>
                  <span>เคสลูกค้าชาวต่างชาติ — ต้องดำเนินการแจ้ง TM30!</span>
                </div>
                <span className="px-3.5 py-1 rounded-xl bg-white text-slate-950 text-sm font-extrabold">
                  ผู้รับผิดชอบทำ TM30: {inspectedInfo.tm30Handler || 'ตรวจสอบด้านล่าง'}
                </span>
              </div>
            )}

            <div className="p-6 sm:p-8 space-y-6 bg-[#F8FAFD]">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
                <h3 className="text-base font-extrabold text-[#0B2545] border-b border-slate-100 pb-2">
                  1. ผู้รับผิดชอบและสถานะการดำเนินงาน
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm sm:text-base">
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                    <div className="text-xs font-bold text-slate-500">👑 AG (PC ผู้หา Lead)</div>
                    <div className="font-extrabold text-[#0B2545] mt-0.5">
                      {inspectedInfo.pc || 'ไม่ระบุ'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200">
                    <div className="text-xs font-bold text-slate-500">🚶 AG (FO ผู้พาเยี่ยมชม)</div>
                    <div className="font-extrabold text-[#0B2545] mt-0.5">
                      {inspectedInfo.fo || 'ไม่ระบุ'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200">
                    <div className="text-xs font-bold text-slate-500">🛠️ เจ้าหน้าที่ภาคสนาม</div>
                    <div className="font-extrabold text-[#0B2545] mt-0.5">
                      {inspectedInfo.isNoFieldNeeded
                        ? 'ไม่ลงภาคสนาม'
                        : inspectedInfo.fieldOfficer || 'รอรับงาน'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-xs font-bold text-slate-500">📅 วันนัดทำสัญญา</div>
                    <div className="font-extrabold text-slate-900 mt-0.5">
                      {formatDisplayDate(inspectedInfo.signingDateIso)}
                      {inspectedInfo.exactTimeFromTag && (
                        <span className="block text-xs font-bold text-emerald-700 mt-0.5">
                          🕒 นัดจริง {inspectedInfo.exactTimeFromTag} น. (
                          {inspectedInfo.isTimeConfirmed ? 'ยืนยันเวลาแล้ว' : 'รอยืนยันเวลา'})
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                    <div className="text-xs font-bold text-slate-500">📍 ตำแหน่งสัญญาฉบับจริง</div>
                    <div className="font-extrabold text-emerald-950 mt-0.5">
                      {inspectedInfo.contractLocation || 'ยังไม่ระบุ'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200">
                    <div className="text-xs font-bold text-slate-500">📦 สถานะเอกสารปัจจุบัน</div>
                    <div className="font-extrabold text-indigo-950 mt-0.5">
                      {inspectedInfo.docHolder || 'อยู่กับธุรการ (รอจัดทำ)'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
                <h3 className="text-base font-extrabold text-[#0B2545] border-b border-slate-100 pb-2">
                  2. เงื่อนไขสัญญาและการลงนาม
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-base">
                  {inspectedInfo.detailItems
                    .filter((item) => item.category === 'contract')
                    .map((item, idx) => (
                      <div key={idx} className="border-b border-slate-100 pb-2">
                        <div className="text-xs font-bold text-slate-500">{item.label}</div>
                        <div className="font-bold text-slate-950 mt-0.5">{item.value}</div>
                      </div>
                    ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
                <h3 className="text-base font-extrabold text-[#0B2545] border-b border-slate-100 pb-2">
                  3. อัตราค่าเช่า การชำระเงิน และบัญชีรับค่าเช่า
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-base">
                  {inspectedInfo.detailItems
                    .filter((item) => item.category === 'finance')
                    .map((item, idx) => (
                      <div key={idx} className="border-b border-slate-100 pb-2">
                        <div className="text-xs font-bold text-slate-500">{item.label}</div>
                        <div className="font-bold text-slate-950 mt-0.5">{item.value}</div>
                      </div>
                    ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
                <h3 className="text-base font-extrabold text-[#0B2545] border-b border-slate-100 pb-2">
                  4. ข้อมูลเจ้าของห้อง ผู้เช่า และบุคคลอ้างอิง
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-base">
                  {inspectedInfo.detailItems
                    .filter((item) => item.category === 'parties')
                    .map((item, idx) => (
                      <div key={idx} className="border-b border-slate-100 pb-2">
                        <div className="text-xs font-bold text-slate-500">{item.label}</div>
                        <div className="font-bold text-slate-950 mt-0.5">{item.value}</div>
                      </div>
                    ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
                <h3 className="text-base font-extrabold text-[#0B2545] border-b border-slate-100 pb-2">
                  5. ข้อมูลสัญญาที่ออกแล้ว &amp; ไฟล์เอกสารที่แนบในเคส
                </h3>

                {(inspectedInfo.contractNo || inspectedInfo.leaseContractUrl) && (
                  <div className="p-3.5 rounded-xl bg-sky-50/80 border border-[#2596BE]/40 space-y-2">
                    <div className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
                      📑 ข้อมูลสัญญาที่ออกแล้ว
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
                      {inspectedInfo.contractNo && (
                        <span className="px-3 py-1 rounded-lg bg-white border border-sky-200 font-bold text-slate-900">
                          เลขที่สัญญา:{' '}
                          <strong className="text-[#0B2545]">{inspectedInfo.contractNo}</strong>
                        </span>
                      )}
                      {inspectedInfo.leaseContractUrl && (
                        <a
                          href={inspectedInfo.leaseContractUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white text-xs sm:text-sm font-bold"
                        >
                          เปิดไฟล์ PDF สัญญาเช่า ↗
                        </a>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  {inspectedInfo.bookingSlipUrl ? (
                    <a
                      href={inspectedInfo.bookingSlipUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-sm font-bold"
                    >
                      🧾 เปิดดูใบจอง (จาก AG) ↗
                    </a>
                  ) : (
                    <span className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-500 text-xs sm:text-sm font-semibold">
                      ยังไม่มีลิงก์ใบจอง
                    </span>
                  )}

                  {inspectedInfo.inspectionUrl && (
                    <a
                      href={inspectedInfo.inspectionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border border-emerald-300 text-sm font-bold"
                    >
                      🏠 เปิดดูใบตรวจรับห้อง ↗
                    </a>
                  )}
                </div>

                {inspectedInfo.extraFreeNotes && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-sm sm:text-base text-slate-900">
                    <span className="font-bold text-[#0B2545]">📝 หมายเหตุเพิ่มเติม: </span>
                    <span>{inspectedInfo.extraFreeNotes}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => openRescheduleModal(inspectTask)}
                  className="px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 rounded-xl text-sm font-bold cursor-pointer"
                >
                  🕒 เลื่อนนัด / ยืนยันเวลาจริง
                </button>
                <button
                  type="button"
                  onClick={() => openIssueModal(inspectTask)}
                  className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-xl text-sm font-bold cursor-pointer"
                >
                  ⚠️ แจ้งปัญหา AG
                </button>
                <button
                  type="button"
                  onClick={() => openDocModal(inspectTask)}
                  className="px-4 py-2.5 bg-white hover:bg-sky-50 text-[#0B2545] border border-[#2596BE] rounded-xl text-sm font-bold cursor-pointer"
                >
                  📎 แนบ PDF สัญญา / พัสดุ
                </button>
                {(inspectTask.status === 'queued' || inspectTask.status === 'assigned') && (
                  <button
                    type="button"
                    disabled={busyId === inspectTask.id}
                    onClick={() => handleUpdateStatus(inspectTask, 'in_progress')}
                    className="px-5 py-2.5 bg-[#2596BE] hover:bg-[#1E7FA2] text-white rounded-xl text-sm font-bold cursor-pointer"
                  >
                    ✓ กดรับงานนี้
                  </button>
                )}
                {inspectTask.status === 'in_progress' && (
                  <button
                    type="button"
                    disabled={busyId === inspectTask.id}
                    onClick={() => handleUpdateStatus(inspectTask, 'completed')}
                    className="px-5 py-2.5 bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] rounded-xl text-sm font-bold cursor-pointer"
                  >
                    🎉 ปิดงานออกสัญญาเสร็จสิ้น
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {issueModalTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleReportIssueToAg}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-rose-700">
                  ⚠️ แจ้งปัญหา (ติดอะไร) กลับไปยัง AG
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  ระบบจะเปลี่ยนสถานะเอกสารเป็น &quot;ต้องแก้ไขเอกสาร&quot; และแจ้งเตือนไปที่หน้างานของ AG ทันที
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIssueModalTask(null)}
                className="text-slate-400 hover:text-slate-700 text-base font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                รายละเอียดปัญหา / เอกสารที่ขาด <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={issueReasonInput}
                onChange={(e) => setIssueReasonInput(e.target.value)}
                placeholder="เช่น ขาดใบจอง / ขาดสำเนาบัตรประชาชนเจ้าของห้อง / เลขบัญชีรับค่าเช่าไม่ตรง..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <button
                type="submit"
                disabled={savingIssue}
                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold transition disabled:opacity-50 cursor-pointer"
              >
                {savingIssue ? 'กำลังส่งแจ้งเตือน...' : '⚠️ ส่งแจ้งปัญหาให้ AG'}
              </button>
              <button
                type="button"
                onClick={() => setIssueModalTask(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </form>
        </div>
      )}

      {docModalTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDocTracking}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#0B2545]">
                  📎 แนบไฟล์ PDF สัญญาเช่า &amp; ติดตามเอกสาร
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  กรอก แก้ไข หรือลบไฟล์สัญญาเช่าและใบตรวจห้องเพื่อให้ AG และทีมภาคสนามเห็นข้อมูลล่าสุดทันที
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDocModalTask(null)}
                className="text-slate-400 hover:text-slate-700 text-base font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 rounded-xl bg-sky-50/70 border border-[#2596BE]/40 space-y-3">
              <div className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
                📑 ข้อมูลสัญญาที่ออกแล้ว
              </div>

              <div>
                <label className="block text-sm font-bold text-[#0B2545] mb-1">
                  เลขที่สัญญา
                </label>
                <input
                  type="text"
                  value={contractNoInput}
                  onChange={(e) => setContractNoInput(e.target.value)}
                  placeholder="เช่น BH-2026-0012"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sky-300 bg-white text-slate-950 text-sm font-bold placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-sm font-bold text-[#0B2545]">
                    ลิงก์แนบไฟล์สัญญา (PDF)
                  </label>
                  {(leasePdfUrlInput || clearLeasePdfInput) && (
                    <button
                      type="button"
                      onClick={() => {
                        setLeasePdfUrlInput('');
                        setClearLeasePdfInput(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                    >
                      🗑️ ล้างลิงก์ / ลบไฟล์นี้
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  value={leasePdfUrlInput}
                  onChange={(e) => {
                    setLeasePdfUrlInput(e.target.value);
                    setClearLeasePdfInput(false);
                  }}
                  placeholder="วางลิงก์ Google Drive / PDF สัญญาเช่าที่นี่..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sky-300 bg-white text-slate-950 text-sm font-semibold placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                />
                {clearLeasePdfInput && (
                  <p className="text-xs font-semibold text-rose-700 mt-1">
                    จะลบไฟล์/ลิงก์สัญญาเช่าออกจากเคสนี้เมื่อกด &quot;บันทึกและส่งไฟล์สัญญา&quot;
                  </p>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-300 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-sm font-bold text-emerald-950">
                  🏠 ลิงก์ / ไฟล์ใบตรวจห้อง (inspection_file_url)
                </label>
                {(inspectionUrlInput || clearInspectionInput) && (
                  <button
                    type="button"
                    onClick={() => {
                      setInspectionUrlInput('');
                      setClearInspectionInput(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                  >
                    🗑️ ลบ/ล้างใบตรวจห้อง
                  </button>
                )}
              </div>
              <input
                type="url"
                value={inspectionUrlInput}
                onChange={(e) => {
                  setInspectionUrlInput(e.target.value);
                  setClearInspectionInput(false);
                }}
                placeholder="วางลิงก์ไฟล์ตรวจห้อง (Google Drive / PDF / รูป)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-white text-slate-950 text-sm font-semibold placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {clearInspectionInput && (
                <p className="text-xs font-semibold text-rose-700">
                  จะลบไฟล์/ลิงก์ใบตรวจห้องออกจากเคสนี้เมื่อกด &quot;บันทึกและส่งไฟล์สัญญา&quot;
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                📦 ตอนนี้เอกสารอยู่ที่ฝ่ายใด / สถานะการนำส่ง
              </label>
              <select
                value={docHolderInput}
                onChange={(e) => setDocHolderInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
              >
                {DOC_HOLDER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                📮 เลขพัสดุไปรษณีย์ (Tracking Number — กรณีส่งไปรษณีย์ให้เจ้าของ)
              </label>
              <input
                type="text"
                value={trackingInput}
                onChange={(e) => setTrackingInput(e.target.value)}
                placeholder="เช่น EMS EF123456789TH"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm font-semibold placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                หมายเหตุเพิ่มเติมถึง AG / ภาคสนาม (ถ้ามี)
              </label>
              <input
                type="text"
                value={docNoteInput}
                onChange={(e) => setDocNoteInput(e.target.value)}
                placeholder="เช่น ออกสัญญาเสร็จแล้ว รบกวน AG ตรวจทานความถูกต้อง..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <button
                type="submit"
                disabled={savingDocUpdate}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white text-sm font-bold transition disabled:opacity-50 cursor-pointer"
              >
                {savingDocUpdate ? 'กำลังบันทึก...' : '✓ บันทึกและส่งไฟล์สัญญา'}
              </button>
              <button
                type="button"
                onClick={() => setDocModalTask(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition cursor-pointer"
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
