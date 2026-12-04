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
  agent_name?: string | null;
  ag_pc?: string | null;
  ag_fo?: string | null;
  field_officer?: string | null;
  contract_location?: string | null;
  need_postal_delivery?: boolean | null;
  appt_notes?: string | null;
  appt_doc_status?: string | null;
  appt_status?: string | null;
  appt_date?: string | null;
  appt_updated_at?: string | null;
  inspection_file_url?: string | null;
  booking_slip_url?: string | null;
  lease_contract_url?: string | null;
  tracking_number?: string | null;
  tenant_nationality?: string | null;
  requires_tm30?: boolean | null;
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

function extractFieldFromNotes(notes: string, label: string): string | null {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`${escaped}:\\s*([^|•\\]\\)\\n]+)`, 'i');
  const match = notes.match(regex);
  return match ? match[1].trim() : null;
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

  const adminAssignee = extractFieldFromNotes(combined, 'ธุรการรับงาน') || '';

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
  const assetGroupTag = extractFieldFromNotes(combined, 'กลุ่มทรัพย์');
  const isShopAsset = assetGroupTag === 'ทรัพย์ Shop';
  const isCarryOver = combined.includes('[ตกเบิกเดือนก่อน]');

  const isRenewal =
    combined.includes('ต่อสัญญาเช่ารายปี') || combined.includes('ต่อสัญญาเช่า');
  const contractKindLabel = isRenewal ? 'ต่อสัญญาเช่ารายปี' : 'ทำสัญญาเช่าใหม่';

  const agCoordMatches = combined.match(/\[AG ประสานงานต่อโดย[^\]]+\]/g) || [];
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
    adminAssignee,
    pc,
    fo,
    fieldOfficer,
    isNoFieldNeeded,
    contractLocation,
    needPostalDelivery,
    tracking,
    bookingSlipUrl,
    leaseContractUrl,
    inspectionUrl,
    isRenewal,
    contractKindLabel,
    docIssuer,
    docHolder,
    issueNote,
    latestAgReply,
    isShopAsset,
    isCarryOver,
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
  const [selectedAgFilter, setSelectedAgFilter] = useState<string>('ALL');

  const [userId, setUserId] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>('ธุรการ');
  const [canBackToMainDashboard, setCanBackToMainDashboard] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // แผงรายงานสรุป & คำนวณค่าตอบแทนรายเดือนของธุรการ
  const [showReportPanel, setShowReportPanel] = useState<boolean>(true);
  const [rateShopNew, setRateShopNew] = useState<number>(0);
  const [rateShopRenewal, setRateShopRenewal] = useState<number>(0);
  const [rateNonShopNew, setRateNonShopNew] = useState<number>(0);
  const [rateNonShopRenewal, setRateNonShopRenewal] = useState<number>(0);

  // กระดิ่งแจ้งเตือนเมื่อ AG ดำเนินการแก้ไขหลังแอดมินแจ้งปัญหา
  const [bellOpen, setBellOpen] = useState<boolean>(false);
  const [acknowledgedNotifKeys, setAcknowledgedNotifKeys] = useState<string[]>([]);

  // หน้าต่างดูรายละเอียดเต็มจอ (Full-Screen Detail Viewer)
  const [inspectTask, setInspectTask] = useState<Task | null>(null);

  // ฟอร์มสร้างคิวงานออกสัญญาใหม่
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [newContractMode, setNewContractMode] = useState<'new' | 'renewal'>('new');
  const [newPriority, setNewPriority] = useState<string>('normal');
  const [newDueDate, setNewDueDate] = useState<string>('');
  const [newNotes, setNewNotes] = useState<string>('');
  const [creatingTask, setCreatingTask] = useState<boolean>(false);

  // โมดอลแนบ PDF สัญญาเช่า & ติดตามเอกสาร/พัสดุ
  const [docModalTask, setDocModalTask] = useState<Task | null>(null);
  const [docHolderInput, setDocHolderInput] = useState<string>(DOC_HOLDER_OPTIONS[0]);
  const [leasePdfUrlInput, setLeasePdfUrlInput] = useState<string>('');
  const [trackingInput, setTrackingInput] = useState<string>('');
  const [docNoteInput, setDocNoteInput] = useState<string>('');
  const [savingDocUpdate, setSavingDocUpdate] = useState<boolean>(false);

  // โมดอลแจ้งปัญหา (ติดอะไร) กลับไปหา AG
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

      const enrichedTasks = rawTasks.map((t) => {
        const linked = t.appointment_id ? apptMap[t.appointment_id] : undefined;
        return {
          ...t,
          agent_name: linked?.agent_name ?? null,
          ag_pc: linked?.ag_pc ?? t.ag_pc ?? null,
          ag_fo: linked?.ag_fo ?? t.ag_fo ?? null,
          field_officer: linked?.field_officer ?? null,
          contract_location: linked?.contract_location ?? null,
          need_postal_delivery: linked?.need_postal_delivery ?? null,
          appt_notes: linked?.notes ?? null,
          appt_doc_status: linked?.doc_status ?? null,
          appt_status: linked?.status ?? null,
          appt_date: linked?.date ?? null,
          appt_updated_at: linked?.updated_at ?? null,
          inspection_file_url: linked?.inspection_file_url ?? null,
          booking_slip_url: linked?.booking_slip_url ?? null,
          lease_contract_url: linked?.lease_contract_url ?? null,
          tracking_number: linked?.tracking_number ?? null,
          tenant_nationality: linked?.tenant_nationality ?? null,
          requires_tm30: linked?.requires_tm30 ?? null,
        };
      });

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

  // แจ้งเตือนกระดิ่งเมื่อ AG แก้ไข/ตอบกลับหลังแอดมินแจ้งปัญหา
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

  // คำนวณสรุปรายงาน & ค่าตอบแทนตามเงื่อนไขชีท
  // 1. นับเฉพาะทำสัญญาเรียบร้อยแล้วเท่านั้น (ตัดยกเลิกและงานค้างออก)
  // 2. ตัดเคสที่แอดมินรับงานเอเจ้นท์เองออกไม่นำมาคำนวณ
  const compensationReport = useMemo(() => {
    const agMap = new Map<string, AgSummaryRow>();
    let totalNewAll = 0;
    let totalRenewalAll = 0;
    let totalShopNewAll = 0;
    let totalShopRenewalAll = 0;
    let totalNonShopNewAll = 0;
    let totalNonShopRenewalAll = 0;
    let totalCarryOverAll = 0;
    let totalEstimatedPayAll = 0;
    let excludedSelfAgentCount = 0;

    monthTasks.forEach((task) => {
      const isCancelled =
        task.status === 'cancelled' || task.appt_status === 'ยกเลิก';
      if (isCancelled) return;

      const isCompleted =
        task.status === 'completed' ||
        task.appt_doc_status === 'ทำสัญญาเรียบร้อย';
      if (!isCompleted) return;

      const info = parseStructuredDetails(task);
      const adminNameLower = (info.adminAssignee || userName || '')
        .trim()
        .toLowerCase();

      const candidateAgLower = [
        task.agent_name,
        task.ag_pc,
        task.ag_fo,
        info.primaryAgName,
      ]
        .filter(Boolean)
        .map((s) => String(s).trim().toLowerCase())
        .filter((s) => s && s !== 'ไม่มี' && s !== 'ไม่ระบุ ag');

      // เงื่อนไขข้อ 2: กรณีที่เป็น แอดมินรับงานเอเจ้นท์เอง ไม่นำมาคำนวณในหน้านี้
      const isAdminSelfAgent =
        adminNameLower.length > 0 &&
        candidateAgLower.some(
          (ag) => ag === adminNameLower || ag.includes(adminNameLower)
        );

      if (isAdminSelfAgent) {
        excludedSelfAgentCount += 1;
        return;
      }

      const agKey = info.primaryAgName || 'ไม่ระบุ AG';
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

      // ตรวจว่าเป็นเคสตกเบิกข้ามเดือนหรือไม่
      const apptMonth = (task.appt_date || task.due_date || '').slice(0, 7);
      const compMonth = (task.completed_at || '').slice(0, 7);
      const autoCarryOver =
        Boolean(selectedMonth) &&
        Boolean(apptMonth) &&
        apptMonth < selectedMonth &&
        compMonth === selectedMonth;

      if (info.isCarryOver || autoCarryOver) {
        row.carryOverPrevMonth += 1;
        totalCarryOverAll += 1;
        if (info.headerLine) {
          row.remarks.push(`ตกเบิก: ${info.headerLine}`);
        }
      }

      let caseRate = 0;
      if (info.isShopAsset) {
        if (info.isRenewal) {
          row.shopRenewal += 1;
          totalShopRenewalAll += 1;
          caseRate = rateShopRenewal;
        } else {
          row.shopNew += 1;
          totalShopNewAll += 1;
          caseRate = rateShopNew;
        }
      } else {
        if (info.isRenewal) {
          row.nonShopRenewal += 1;
          totalNonShopRenewalAll += 1;
          caseRate = rateNonShopRenewal;
        } else {
          row.nonShopNew += 1;
          totalNonShopNewAll += 1;
          caseRate = rateNonShopNew;
        }
      }

      if (info.isRenewal) {
        row.totalRenewal += 1;
        totalRenewalAll += 1;
      } else {
        row.totalNew += 1;
        totalNewAll += 1;
      }

      if (info.docIssuer === 'สัญญาเจ้าของ') {
        row.remarks.push(`สัญญาเจ้าของ (${info.headerLine || '-'})`);
      }

      row.totalCases += 1;
      row.estimatedPay += caseRate;
      totalEstimatedPayAll += caseRate;
    });

    const rows = Array.from(agMap.values()).sort(
      (a, b) => b.totalCases - a.totalCases
    );

    return {
      rows,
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
    };
  }, [
    monthTasks,
    selectedMonth,
    userName,
    rateShopNew,
    rateShopRenewal,
    rateNonShopNew,
    rateNonShopRenewal,
  ]);

  const displayedTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthTasks
      .filter((t) => t.status === filter)
      .filter((t) => {
        const info = parseStructuredDetails(t);
        if (
          selectedAgFilter !== 'ALL' &&
          info.primaryAgName !== selectedAgFilter &&
          info.pc !== selectedAgFilter &&
          info.fo !== selectedAgFilter
        ) {
          return false;
        }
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
  }, [monthTasks, filter, searchQuery, selectedAgFilter]);

  async function handleToggleAssetTag(
    task: Task,
    tagType: 'shop' | 'carryover'
  ) {
    setBusyId(task.id);
    try {
      const info = parseStructuredDetails(task);
      let updatedNotes = String(task.notes || '');

      if (tagType === 'shop') {
        updatedNotes = updatedNotes.replace(/\[กลุ่มทรัพย์:[^\]]+\]/g, '').trim();
        const nextLabel = info.isShopAsset ? 'ทรัพย์นอก Shop' : 'ทรัพย์ Shop';
        updatedNotes = `${updatedNotes} [กลุ่มทรัพย์: ${nextLabel}]`.trim();
      } else {
        if (info.isCarryOver) {
          updatedNotes = updatedNotes.replace(/\[ตกเบิกเดือนก่อน\]/g, '').trim();
        } else {
          updatedNotes = `${updatedNotes} [ตกเบิกเดือนก่อน]`.trim();
        }
      }

      const { error } = await supabase
        .from('task_queue')
        .update({ notes: updatedNotes })
        .eq('id', task.id);

      if (error) throw error;
      showToast('success', 'อัปเดตประเภททรัพย์/ตกเบิกในตารางสรุปแล้ว');
      await fetchAllTasks();
    } catch (err: any) {
      showToast('error', err?.message || 'อัปเดตข้อมูลไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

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

  function openDocModal(task: Task) {
    const info = parseStructuredDetails(task);
    setDocModalTask(task);
    setDocHolderInput(info.docHolder || DOC_HOLDER_OPTIONS[0]);
    setLeasePdfUrlInput(info.leaseContractUrl || '');
    setTrackingInput(info.tracking || '');
    setDocNoteInput('');
  }

  async function handleSaveDocTracking(e: React.FormEvent) {
    e.preventDefault();
    if (!docModalTask) return;

    setSavingDocUpdate(true);
    try {
      const trimmedLeasePdf = leasePdfUrlInput.trim();
      const trimmedTracking = trackingInput.trim();
      const trimmedNote = docNoteInput.trim();

      const stampParts = [
        `ตำแหน่งเอกสาร: ${docHolderInput}`,
        trimmedLeasePdf ? `ไฟล์สัญญาเช่า: ${trimmedLeasePdf}` : '',
        trimmedTracking ? `เลขพัสดุไปรษณีย์: ${trimmedTracking}` : '',
        trimmedNote ? `หมายเหตุนำส่ง: ${trimmedNote}` : '',
      ].filter(Boolean);

      const cleanedBase = String(docModalTask.notes || '')
        .replace(/\[ตำแหน่งเอกสาร:[^\]]+\]/g, '')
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
          .select('notes, doc_status')
          .eq('id', docModalTask.appointment_id)
          .maybeSingle();

        const apptBase = String(appt?.notes || '')
          .replace(/\[ตำแหน่งเอกสาร:[^\]]+\]/g, '')
          .trim();
        const updatedApptNotes = `${apptBase}\n[${stampParts.join(' | ')}]`.trim();

        const apptPatch: Record<string, any> = {
          notes: updatedApptNotes,
        };
        if (trimmedLeasePdf) {
          apptPatch.lease_contract_url = trimmedLeasePdf;
        }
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
        trimmedLeasePdf
          ? 'บันทึกและส่งลิงก์ PDF สัญญาเช่าให้ AG & ภาคสนามเรียบร้อยแล้ว'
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
      `กำหนดนัด: ${formatDisplayDate(task.due_date)}`,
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

      {/* Top Navigation */}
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
            {/* ปุ่มรูปกระดิ่งแจ้งเตือนมุมบน เมื่อ AG แก้ไขงานที่แจ้งปัญหาเสร็จแล้ว */}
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

            <button
              type="button"
              onClick={() => setShowReportPanel((prev) => !prev)}
              className="px-3.5 py-2.5 rounded-xl bg-[#E89D25] hover:bg-[#d88e19] text-[#0B2545] text-xs sm:text-sm font-extrabold transition cursor-pointer"
            >
              {showReportPanel ? 'ซ่อนตารางสรุปยอด' : '📊 ตารางสรุป & ค่าตอบแทน'}
            </button>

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

      {/* ขยายความกว้างเป็น max-w-7xl เพื่อให้อ่านข้อมูลได้กว้างและไม่อึดอัด */}
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
        {/* แถบตัวกรองเดือน + ค้นหา */}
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

        {/* =====================================================================
            แผงรายงานสรุปยอดออกสัญญา & คำนวณค่าตอบแทนรายเดือน (ตามโครงสร้างชีท)
           ===================================================================== */}
        {showReportPanel && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0B2545]">
                  📊 สรุปสัญญาเช่า &amp; คำนวณค่าตอบแทนรายเดือน ({formatThaiMonthLabel(selectedMonth)})
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  นับเฉพาะเคสที่ <strong>ทำสัญญาเรียบร้อยแล้ว</strong> (ไม่รวมเคสยกเลิก และตัดเคสที่แอดมินรับงานเอเจ้นท์เองออก{' '}
                  <strong className="text-amber-700">{compensationReport.excludedSelfAgentCount} เคส</strong>)
                </p>
              </div>

              {selectedAgFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedAgFilter('ALL')}
                  className="px-3 py-1.5 rounded-xl bg-amber-100 text-[#0B2545] text-xs font-extrabold border border-[#E89D25] w-fit cursor-pointer"
                >
                  กำลังกรอง AG: {selectedAgFilter} (คลิกเพื่อดูทุกคน) ✕
                </button>
              )}
            </div>

            {/* การ์ดตัวเลขสรุปรวม */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-sky-50 border border-[#2596BE]/40">
                <div className="text-xs font-bold text-[#0B2545]">จำนวนทำสัญญาใหม่ (สำเร็จ)</div>
                <div className="text-2xl font-extrabold text-[#2596BE] mt-1">
                  {compensationReport.totalNewAll}{' '}
                  <span className="text-xs font-semibold text-slate-600">เคส</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-[#E89D25]/60">
                <div className="text-xs font-bold text-[#0B2545]">จำนวนต่อสัญญา (สำเร็จ)</div>
                <div className="text-2xl font-extrabold text-[#D48817] mt-1">
                  {compensationReport.totalRenewalAll}{' '}
                  <span className="text-xs font-semibold text-slate-600">เคส</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300">
                <div className="text-xs font-bold text-emerald-900">รวมออกสัญญาคิดผลงาน</div>
                <div className="text-2xl font-extrabold text-emerald-700 mt-1">
                  {compensationReport.totalCasesAll}{' '}
                  <span className="text-xs font-semibold text-emerald-800">เคส</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0B2545] text-white border-b-4 border-[#E89D25]">
                <div className="text-xs font-bold text-[#F5B041]">ประมาณการค่าตอบแทนรวม</div>
                <div className="text-2xl font-extrabold text-white mt-1">
                  {compensationReport.totalEstimatedPayAll.toLocaleString('en-US')}{' '}
                  <span className="text-xs font-semibold text-sky-200">บาท</span>
                </div>
              </div>
            </div>

            {/* ช่องตั้งค่าเรทค่าตอบแทนต่อเคส (รองรับการคำนวณรายเดือนในอนาคต) */}
            <div className="p-3.5 rounded-xl bg-[#F8FAFD] border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  เรททรัพย์ Shop • สัญญาใหม่ (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  value={rateShopNew || ''}
                  onChange={(e) => updateCompRate('shopNew', Number(e.target.value))}
                  placeholder="0"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-bold text-[#0B2545]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  เรททรัพย์ Shop • ต่อสัญญา (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  value={rateShopRenewal || ''}
                  onChange={(e) => updateCompRate('shopRenewal', Number(e.target.value))}
                  placeholder="0"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-bold text-[#0B2545]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  เรทนอก Shop • สัญญาใหม่ (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  value={rateNonShopNew || ''}
                  onChange={(e) => updateCompRate('nonShopNew', Number(e.target.value))}
                  placeholder="0"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-bold text-[#0B2545]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  เรทนอก Shop • ต่อสัญญา (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  value={rateNonShopRenewal || ''}
                  onChange={(e) => updateCompRate('nonShopRenewal', Number(e.target.value))}
                  placeholder="0"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-bold text-[#0B2545]"
                />
              </div>
            </div>

            {/* ตารางสรุปแยกตามรายชื่อ AG ตรงตามคอลัมน์ใน Google Sheet */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#0B2545] text-white border-b-2 border-[#E89D25]">
                    <th className="py-2.5 px-3 font-bold text-center">ลำดับ</th>
                    <th className="py-2.5 px-3 font-bold">พนักงาน (AG) — คลิกเพื่อกรอง</th>
                    <th className="py-2.5 px-3 font-bold text-center bg-sky-900/60">
                      Shop สัญญาใหม่
                    </th>
                    <th className="py-2.5 px-3 font-bold text-center bg-sky-900/60">
                      Shop ต่อสัญญา
                    </th>
                    <th className="py-2.5 px-3 font-bold text-center">นอก Shop สัญญาใหม่</th>
                    <th className="py-2.5 px-3 font-bold text-center">นอก Shop ต่อสัญญา</th>
                    <th className="py-2.5 px-3 font-bold text-center">ตกเบิกเดือนก่อน</th>
                    <th className="py-2.5 px-3 font-bold text-center">รวมสัญญาใหม่</th>
                    <th className="py-2.5 px-3 font-bold text-center">รวมต่อสัญญา</th>
                    <th className="py-2.5 px-3 font-bold text-center bg-[#E89D25] text-[#0B2545]">
                      รวมทั้งหมด
                    </th>
                    <th className="py-2.5 px-3 font-bold text-right">ค่าตอบแทน (บาท)</th>
                    <th className="py-2.5 px-3 font-bold">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {compensationReport.rows.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-6 text-center text-slate-500">
                        ยังไม่มีรายการที่ &quot;ทำสัญญาเรียบร้อย&quot; ในเดือนที่เลือก
                      </td>
                    </tr>
                  ) : (
                    compensationReport.rows.map((row, idx) => {
                      const isSelectedAg = selectedAgFilter === row.agName;
                      return (
                        <tr
                          key={row.agName}
                          className={
                            isSelectedAg ? 'bg-amber-50 font-semibold' : 'hover:bg-sky-50/40'
                          }
                        >
                          <td className="py-2.5 px-3 text-center text-slate-600">{idx + 1}</td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedAgFilter(isSelectedAg ? 'ALL' : row.agName)
                              }
                              className="font-bold text-[#0B2545] hover:text-[#2596BE] hover:underline cursor-pointer text-left"
                            >
                              {row.agName}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold">
                            {row.shopNew || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold">
                            {row.shopRenewal || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold">
                            {row.nonShopNew || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold">
                            {row.nonShopRenewal || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold text-amber-800">
                            {row.carryOverPrevMonth || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-[#2596BE]">
                            {row.totalNew}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-[#D48817]">
                            {row.totalRenewal}
                          </td>
                          <td className="py-2.5 px-3 text-center font-extrabold text-[#0B2545] bg-amber-50/70">
                            {row.totalCases}
                          </td>
                          <td className="py-2.5 px-3 text-right font-extrabold text-emerald-700">
                            {row.estimatedPay.toLocaleString('en-US')}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-600">
                            {row.remarks.length > 0 ? row.remarks.join(', ') : '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {compensationReport.rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 font-extrabold text-[#0B2545] border-t-2 border-slate-300">
                      <td colSpan={2} className="py-2.5 px-3 text-right">
                        รวมทั้งหมด
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {compensationReport.totalShopNewAll}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {compensationReport.totalShopRenewalAll}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {compensationReport.totalNonShopNewAll}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {compensationReport.totalNonShopRenewalAll}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {compensationReport.totalCarryOverAll}
                      </td>
                      <td className="py-2.5 px-3 text-center text-[#2596BE]">
                        {compensationReport.totalNewAll}
                      </td>
                      <td className="py-2.5 px-3 text-center text-[#D48817]">
                        {compensationReport.totalRenewalAll}
                      </td>
                      <td className="py-2.5 px-3 text-center bg-[#E89D25]/30">
                        {compensationReport.totalCasesAll}
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-700">
                        {compensationReport.totalEstimatedPayAll.toLocaleString('en-US')}
                      </td>
                      <td className="py-2.5 px-3"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}

        {/* ฟอร์มสร้างคิวงานออกสัญญาใหม่ */}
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
                  วันครบกำหนด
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

        {/* Task List */}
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
                  {/* แถบเตือนพิเศษกรณีผู้เช่าเป็นชาวต่างชาติ (สังเกตง่ายทันที) */}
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

                  {/* ส่วนหัวการ์ด: โครงการ + ห้อง + ปุ่มแว่นขยายเปิดเต็มหน้าจอ + ปุ่มจัดการ */}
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

                        {/* ปุ่มสลับกลุ่มทรัพย์ Shop / นอก Shop และ ตกเบิกเดือนก่อน */}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleAssetTag(task, 'shop')}
                          title="คลิกเพื่อสลับ ทรัพย์ Shop / ทรัพย์นอก Shop ในตารางสรุป"
                          className={`px-3 py-1 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                            info.isShopAsset
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                          }`}
                        >
                          {info.isShopAsset ? '🏢 ทรัพย์ Shop' : '🏘️ ทรัพย์นอก Shop'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleAssetTag(task, 'carryover')}
                          title="คลิกเพื่อติ๊กว่าเป็นเคสตกเบิกจากเดือนก่อน"
                          className={`px-3 py-1 rounded-full text-xs font-bold border transition cursor-pointer ${
                            info.isCarryOver
                              ? 'bg-amber-200 text-amber-950 border-amber-400'
                              : 'bg-white text-slate-500 border-slate-200 hover:bg-amber-50'
                          }`}
                        >
                          {info.isCarryOver ? '✓ ตกเบิกเดือนก่อน' : '+ ตกเบิก'}
                        </button>
                      </div>

                      {/* แถวผู้รับผิดชอบ 3 ฝ่าย */}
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
                          📅 กำหนดนัด: {formatDisplayDate(task.due_date)}
                        </span>
                      </div>
                    </div>

                    {/* ปุ่มจัดการฝั่งขวา รวมปุ่มแว่นขยายเปิดเต็มหน้าจอ */}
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
                            className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs sm:text-sm font-bold transition disabled:opacity-50 cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* กล่องแสดงปัญหาที่แจ้งไปหา AG และสถานะตอบกลับ */}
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

                  {/* แถบปุ่มเปิดไฟล์สำคัญ */}
                  {(info.bookingSlipUrl || info.leaseContractUrl || info.inspectionUrl) && (
                    <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-xl bg-sky-50/70 border border-[#2596BE]/30">
                      <span className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
                        📁 ไฟล์เอกสารในเคสนี้:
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

                      {info.leaseContractUrl && (
                        <a
                          href={info.leaseContractUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B2545] hover:bg-[#143968] text-white text-xs sm:text-sm font-bold transition"
                        >
                          📑 เปิดไฟล์ PDF สัญญาเช่า ↗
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

                  {/* ตารางรายละเอียดข้อมูลสัญญา แบบ 2 คอลัมน์ ตัวหนังสือใหญ่และเรียงบรรทัดเรียบร้อย */}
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

                  {/* หมายเหตุเพิ่มเติม (ถ้ามี) */}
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

      {/* =====================================================================
          หน้าต่างอ่านรายละเอียดเต็มหน้าจอ (Full-Screen Detail View เมื่อกด 🔍)
         ===================================================================== */}
      {inspectTask && inspectedInfo && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs overflow-y-auto p-3 sm:p-6">
          <div className="max-w-5xl mx-auto bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-2">
            {/* Header ของหน้าต่างเต็มจอ */}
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

            {/* แถบเตือนต่างชาติขนาดใหญ่ในหน้าต่างเต็มจอ */}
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

            {/* เนื้อหาหลัก แยกเป็น 4 หมวดหมู่ชัดเจน ตัวอักษรใหญ่ (text-base) */}
            <div className="p-6 sm:p-8 space-y-6 bg-[#F8FAFD]">
              {/* หมวด 1: สรุปผู้รับผิดชอบ & สถานะงาน */}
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
                    <div className="text-xs font-bold text-slate-500">📅 กำหนดนัดทำสัญญา</div>
                    <div className="font-extrabold text-slate-900 mt-0.5">
                      {formatDisplayDate(inspectTask.due_date)}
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

              {/* หมวด 2: เงื่อนไขสัญญา & การลงนาม */}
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

              {/* หมวด 3: อัตราค่าเช่า เงินจอง และบัญชีรับค่าเช่า */}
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

              {/* หมวด 4: ข้อมูลคู่สัญญา (เจ้าของห้อง / ผู้เช่า / บุคคลอ้างอิง) */}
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

              {/* หมวด 5: ลิงก์ไฟล์เอกสารทั้งหมด & หมายเหตุ */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
                <h3 className="text-base font-extrabold text-[#0B2545] border-b border-slate-100 pb-2">
                  5. ไฟล์เอกสารที่แนบในเคส &amp; หมายเหตุเพิ่มเติม
                </h3>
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

                  {inspectedInfo.leaseContractUrl ? (
                    <a
                      href={inspectedInfo.leaseContractUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white text-sm font-bold"
                    >
                      📑 เปิดไฟล์ PDF สัญญาเช่า ↗
                    </a>
                  ) : (
                    <span className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-500 text-xs sm:text-sm font-semibold">
                      ยังไม่มีลิงก์ PDF สัญญาเช่า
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

              {/* แถบปุ่มสั่งการด้านล่างของหน้าต่างเต็มจอ */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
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

      {/* โมดอลแจ้งปัญหา (ติดอะไร) กลับไปหา AG */}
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

      {/* โมดอลแนบลิงก์ PDF สัญญาเช่า & ติดตามสถานะเอกสาร 3 ฝ่าย */}
      {docModalTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDocTracking}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#0B2545]">
                  📎 แนบไฟล์ PDF สัญญาเช่า &amp; ติดตามเอกสาร
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  แนบลิงก์ PDF สัญญาเช่าเพื่อให้ AG และทีมภาคสนามเปิดดูหรือสั่งปริ้นได้ทันที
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

            <div>
              <label className="block text-sm font-bold text-[#0B2545] mb-1">
                📑 ลิงก์ไฟล์ PDF สัญญาเช่า (ส่งให้ AG &amp; ภาคสนาม)
              </label>
              <input
                type="url"
                value={leasePdfUrlInput}
                onChange={(e) => setLeasePdfUrlInput(e.target.value)}
                placeholder="วางลิงก์ Google Drive / PDF สัญญาเช่าที่นี่..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#2596BE] bg-sky-50/30 text-slate-950 text-sm font-semibold placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
              />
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
