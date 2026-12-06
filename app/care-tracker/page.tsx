'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../src/utils/supabase';

interface BHubUnitLite {
  id: string;
  bhub_code: string;
  project_name: string;
  room_no: string;
  current_owner_name?: string | null;
  current_tenant_name?: string | null;
  current_rent?: number | null;
  ag_pc?: string | null;
  last_contact_note?: string | null;
  last_contact_at?: string | null;
  last_contact_by?: string | null;
}

interface CareTrackerRow {
  id: string;
  unit_id?: string | null;
  bhub_code?: string | null;
  room_no?: string | null;
  event_date: string;
  scheduled_date?: string | null;
  followup_date?: string | null;
  category: string;
  inspector_or_staff?: string | null;
  detail_summary?: string | null;
}

interface TrackerBellItem {
  id: string;
  sourceLabel: string;
  roomLabel: string;
  title: string;
  detail: string;
  dateText: string;
  unitId?: string | null;
  categoryFilter?: string;
  onlyDue?: boolean;
  isUnread: boolean;
}

type TrackStatus = 'FOLLOWUP' | 'DONE' | 'CANCELLED';

const CARE_MAIN_CATEGORIES = [
  '1. กลุ่มลูกบ้าน & ส่งมอบตรวจเช็คห้อง',
  '2. แจ้งซ่อม & ปัญหาหน้างาน/จิปาถะ',
  '3. TM30 & เอกสารสัญญา',
  '4. ใบแจ้งเตือน & ติดตามทวงถาม',
  '5. ค่าน้ำ/ค่าไฟ & แจ้งรับชำระเงิน',
  '6. ย้ายออก & ประเมินคืนเงินประกัน',
] as const;

const COMMON_ISSUE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'นัดแม่บ้าน / ล้างแอร์ / ตรวจห้อง', regex: /แม่บ้าน|ล้างแอร์|ตรวจห้อง|ส่งมอบ/i },
  { label: 'ตาม TM30 / อีเมล์ / เอกสารเจ้าของ', regex: /tm30|อีเมล์|อีเมล|เอกสาร|สำเนา/i },
  { label: 'ซ่อมแซม / ช่างหน้างาน', regex: /ซ่อม|ช่าง|รั่ว|แอร์เสีย|ไฟเสีย|กลอน/i },
  { label: 'ค่าน้ำ / ค่าไฟ (เก่า vs ใหม่)', regex: /มิเตอร์|ค่าน้ำ|ค่าไฟ|หน่วย/i },
  { label: 'ย้ายออก / คืนเงินประกัน', regex: /ย้ายออก|เงินประกัน|มัดจำ|คืนเงิน/i },
  { label: 'ใบแจ้งเตือน / ทวงถาม / รับชำระเงิน', regex: /ใบเตือน|ทวง|ค้าง|ชำระเงิน|โอนเงิน/i },
  { label: 'กลุ่มลูกบ้าน / นัดหมายคลาดเคลื่อน', regex: /กลุ่มลูกบ้าน|เลื่อน|ยกเลิก|แก้ไขไม่ได้/i },
];

function getTodayIso(referenceDate?: Date): string {
  const now = referenceDate ?? new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getCurrentMonthIso(referenceDate?: Date): string {
  return getTodayIso(referenceDate).slice(0, 7);
}

function getCurrentYearStr(referenceDate?: Date): string {
  return getTodayIso(referenceDate).slice(0, 4);
}

function detectCommonIssueLabel(category: string, text: string): string {
  const combined = `${category} ${text}`;
  for (const pat of COMMON_ISSUE_PATTERNS) {
    if (pat.regex.test(combined)) {
      return pat.label;
    }
  }
  return category || 'ปัญหาจิปาถะอื่น ๆ';
}

function parseTrackerSummary(summary?: string | null): {
  status: TrackStatus;
  scheduledDate: string;
  followupDate: string;
  completedDate: string;
  cancelReason: string;
  cleanText: string;
} {
  const raw = String(summary || '');
  const statusMatch = raw.match(/\[สถานะ:\s*(FOLLOWUP|DONE|CANCELLED)\]/i);
  const schedMatch = raw.match(/\[นัดจริง:\s*([^\]]+)\]/i);
  const followMatch = raw.match(/\[FollowUp:\s*([^\]]+)\]/i);
  const doneMatch = raw.match(/\[เสร็จเมื่อ:\s*([^\]]+)\]/i);
  const cancelMatch = raw.match(/\[เหตุผลยกเลิก:\s*([^\]]+)\]/i);

  let status: TrackStatus = statusMatch
    ? (statusMatch[1].toUpperCase() as TrackStatus)
    : 'FOLLOWUP';

  if (!statusMatch) {
    if (/เสร็จสิ้น|เรียบร้อยแล้ว|โอนคืนแล้ว|ปิดงานแล้ว/i.test(raw)) {
      status = 'DONE';
    } else if (/\[ยกเลิก\]|ยกเลิกเคส/i.test(raw)) {
      status = 'CANCELLED';
    }
  }

  const cleanText = raw
    .replace(/\[สถานะ:\s*[^\]]+\]/gi, '')
    .replace(/\[นัดจริง:\s*[^\]]+\]/gi, '')
    .replace(/\[FollowUp:\s*[^\]]+\]/gi, '')
    .replace(/\[เสร็จเมื่อ:\s*[^\]]+\]/gi, '')
    .replace(/\[เหตุผลยกเลิก:\s*[^\]]+\]/gi, '')
    .replace(/\[ยกเลิก\]/gi, '')
    .trim();

  return {
    status,
    scheduledDate: schedMatch ? schedMatch[1].trim() : '',
    followupDate: followMatch ? followMatch[1].trim() : '',
    completedDate: doneMatch ? doneMatch[1].trim() : '',
    cancelReason: cancelMatch ? cancelMatch[1].trim() : '',
    cleanText,
  };
}

function buildUpdatedSummary(params: {
  cleanText: string;
  status: TrackStatus;
  scheduledDate: string;
  followupDate: string;
  completedDate: string;
  cancelReason: string;
}): string {
  const tags = [
    `[สถานะ: ${params.status}]`,
    params.scheduledDate ? `[นัดจริง: ${params.scheduledDate}]` : '',
    params.status === 'FOLLOWUP' && params.followupDate ? `[FollowUp: ${params.followupDate}]` : '',
    params.status === 'DONE' && params.completedDate ? `[เสร็จเมื่อ: ${params.completedDate}]` : '',
    params.status === 'CANCELLED' && params.cancelReason
      ? `[เหตุผลยกเลิก: ${params.cancelReason}]`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  return [params.cleanText.trim(), tags].filter(Boolean).join(' ');
}

export default function BHubCareTrackerPage() {
  const [units, setUnits] = useState<BHubUnitLite[]>([]);
  const [logs, setLogs] = useState<CareTrackerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [todayIso, setTodayIso] = useState('');

  // กระดิ่งแจ้งเตือนคำร้องจากแหล่งต่าง ๆ
  const [bellOpen, setBellOpen] = useState(false);
  const [ackedBellIds, setAckedBellIds] = useState<string[]>([]);

  // แท็บหลักในแผ่นรายงาน: 'LOGS' (รายการติดตาม) | 'ISSUES' (ปัญหาที่พบบ่อย)
  const [activeSheetTab, setActiveSheetTab] = useState<'LOGS' | 'ISSUES'>('LOGS');

  // ตัวกรองรายงาน & ค้นหา
  const [reportScope, setReportScope] = useState<'MONTH' | 'YEAR' | 'ALL'>('MONTH');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TrackStatus>('ALL');
  const [selectedIssueLabel, setSelectedIssueLabel] = useState<string>('ALL');
  const [selectedRoomKey, setSelectedRoomKey] = useState<string>('ALL');
  const [selectedTopic, setSelectedTopic] = useState<string>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [onlyDueTodayOrOverdue, setOnlyDueTodayOrOverdue] = useState<boolean>(false);
  const [appliedTimestamp, setAppliedTimestamp] = useState<string>('');

  // ฟอร์มเพิ่มรายการติดตามงาน
  const [formUnitId, setFormUnitId] = useState<string>('');
  const [formTopic, setFormTopic] = useState<string>(CARE_MAIN_CATEGORIES[0]);
  const [customTopicInput, setCustomTopicInput] = useState<string>('');
  const [formStatus, setFormStatus] = useState<TrackStatus>('FOLLOWUP');
  const [reportedDate, setReportedDate] = useState<string>('');
  const [scheduledDate, setScheduledDate] = useState<string>('');
  const [followupDate, setFollowupDate] = useState<string>('');
  const [completedDate, setCompletedDate] = useState<string>('');
  const [cancelReasonInput, setCancelReasonInput] = useState<string>('');
  const [staffName, setStaffName] = useState<string>('');
  const [detailText, setDetailText] = useState<string>('');
  const [savingTask, setSavingTask] = useState<boolean>(false);

  // อัปเดตสถานะของแต่ละรายการในลิสต์
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<TrackStatus>('FOLLOWUP');
  const [editFollowupDate, setEditFollowupDate] = useState<string>('');
  const [editCompletedDate, setEditCompletedDate] = useState<string>('');
  const [editCancelReason, setEditCancelReason] = useState<string>('');
  const [savingRowEdit, setSavingRowEdit] = useState<boolean>(false);

  // เครื่องคิดเลขคำนวณค่าน้ำ/ค่าไฟ (เก่า vs ใหม่)
  const [meterBefore, setMeterBefore] = useState<string>('3456');
  const [meterOldEnd, setMeterOldEnd] = useState<string>('3457');
  const [meterLatest, setMeterLatest] = useState<string>('3557');
  const [ratePerUnit, setRatePerUnit] = useState<string>('18');

  // เครื่องคิดเลขประมาณการคืนเงินประกันตอนย้ายออก
  const [securityDeposit, setSecurityDeposit] = useState<string>('30000');
  const [repairDeduction, setRepairDeduction] = useState<string>('0');
  const [utilityDeduction, setUtilityDeduction] = useState<string>('0');
  const [refundDueDate, setRefundDueDate] = useState<string>('');

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const now = new Date();
    const t = getTodayIso(now);
    setTodayIso(t);
    setSelectedMonth(getCurrentMonthIso(now));
    setSelectedYear(getCurrentYearStr(now));
    setReportedDate(t);
    setScheduledDate(t);
    setFollowupDate(t);
    setCompletedDate(t);
    setAppliedTimestamp(now.toLocaleString('th-TH'));
    loadTrackerData();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem('bhub_care_tracker_bell_ack_v1');
      if (saved) setAckedBellIds(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  function notify(type: 'success' | 'error', text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  }

  async function loadTrackerData() {
    setLoading(true);
    try {
      const [{ data: unitRows }, { data: logRows }] = await Promise.all([
        supabase
          .from('bhub_units')
          .select(
            'id, bhub_code, project_name, room_no, current_owner_name, current_tenant_name, current_rent, ag_pc, last_contact_note, last_contact_at, last_contact_by'
          )
          .order('project_name', { ascending: true }),
        supabase
          .from('bhub_unit_care_logs')
          .select(
            'id, unit_id, bhub_code, room_no, event_date, category, inspector_or_staff, detail_summary'
          )
          .order('event_date', { ascending: false }),
      ]);

      const uList = (unitRows as BHubUnitLite[]) || [];
      setUnits(uList);
      if (uList.length > 0 && !formUnitId) {
        setFormUnitId(uList[0].id);
      }
      setLogs((logRows as CareTrackerRow[]) || []);
    } catch (err: any) {
      notify('error', err?.message || 'โหลดข้อมูลติดตามงานไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }

  function handleResetMeterCalc() {
    setMeterBefore('');
    setMeterOldEnd('');
    setMeterLatest('');
    setRatePerUnit('18');
  }

  function handleResetRefundCalc() {
    setSecurityDeposit('');
    setRepairDeduction('0');
    setUtilityDeduction('0');
    setRefundDueDate('');
  }

  const meterCalc = useMemo(() => {
    const before = Math.max(0, Number(meterBefore) || 0);
    const oldEnd = Math.max(before, Number(meterOldEnd) || before);
    const latest = Math.max(oldEnd, Number(meterLatest) || oldEnd);
    const rate = Math.max(0, Number(ratePerUnit) || 0);

    const oldUnits = Math.max(0, oldEnd - before);
    const newUnits = Math.max(0, latest - oldEnd);
    const totalUnits = oldUnits + newUnits;

    return {
      totalUnits,
      oldUnits,
      newUnits,
      oldAmount: Number((oldUnits * rate).toFixed(2)),
      newAmount: Number((newUnits * rate).toFixed(2)),
      totalAmount: Number((totalUnits * rate).toFixed(2)),
    };
  }, [meterBefore, meterOldEnd, meterLatest, ratePerUnit]);

  const depositRefundCalc = useMemo(() => {
    const deposit = Math.max(0, Number(securityDeposit) || 0);
    const repair = Math.max(0, Number(repairDeduction) || 0);
    const util = Math.max(0, Number(utilityDeduction) || 0);
    const netRefund = Math.max(0, deposit - repair - util);
    return {
      deposit,
      totalDeduction: repair + util,
      netRefund,
    };
  }, [securityDeposit, repairDeduction, utilityDeduction]);

  const roomOptions = useMemo(() => {
    const map = new Map<string, string>();
    units.forEach((u) => {
      map.set(u.id, `${u.project_name} • ห้อง ${u.room_no}`);
    });
    return Array.from(map.entries());
  }, [units]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(CARE_MAIN_CATEGORIES);
    logs.forEach((l) => {
      if (l.category && l.category.trim()) {
        set.add(l.category.trim());
      }
    });
    return Array.from(set);
  }, [logs]);

  const enrichedLogs = useMemo(() => {
    const unitMap = new Map(units.map((u) => [u.id, u]));
    return logs.map((row) => {
      const parsed = parseTrackerSummary(row.detail_summary);
      const u = row.unit_id ? unitMap.get(row.unit_id) : undefined;
      const roomLabel = u
        ? `${u.project_name} • ห้อง ${u.room_no}`
        : `${row.bhub_code || 'โครงการ'} • ห้อง ${row.room_no || '-'}`;

      const agName = u?.ag_pc || '-';
      const issueLabel = detectCommonIssueLabel(row.category || '', parsed.cleanText || '');
      const nextCheckDate =
        parsed.status === 'FOLLOWUP'
          ? parsed.followupDate || parsed.scheduledDate || ''
          : '';
      const isDueOrOverdue = Boolean(todayIso && nextCheckDate && nextCheckDate <= todayIso);

      return {
        ...row,
        roomLabel,
        agName,
        issueLabel,
        status: parsed.status,
        scheduledDate: parsed.scheduledDate,
        followupDate: parsed.followupDate,
        completedDate: parsed.completedDate,
        cancelReason: parsed.cancelReason,
        cleanText: parsed.cleanText,
        isDueOrOverdue,
      };
    });
  }, [logs, units, todayIso]);

  const trackerBellItems = useMemo<TrackerBellItem[]>(() => {
    const list: TrackerBellItem[] = [];

    units.forEach((u) => {
      const note = String(u.last_contact_note || '').trim();
      if (!note) return;
      if (/แจ้ง\s*BHub|ซ่อม|TM30|ยกเลิก|ต่อสัญญา|แม่บ้าน|ล้างแอร์/i.test(note)) {
        const id = `unit-req:${u.id}:${note}`;
        list.push({
          id,
          sourceLabel: 'คำร้องจาก AG / แฟ้มห้อง',
          roomLabel: `${u.project_name} • ห้อง ${u.room_no}`,
          title: `ผู้แจ้ง: ${u.last_contact_by || u.ag_pc || 'AG'}`,
          detail: note,
          dateText: u.last_contact_at ? u.last_contact_at.slice(0, 10) : '-',
          unitId: u.id,
          isUnread: !ackedBellIds.includes(id),
        });
      }
    });

    enrichedLogs.forEach((row) => {
      const isFromFieldOrCare = /ภาคสนาม|ซ่อม|TM30|แจ้ง/i.test(
        `${row.inspector_or_staff || ''} ${row.category || ''} ${row.cleanText || ''}`
      );
      if (row.isDueOrOverdue || isFromFieldOrCare) {
        const id = `care-req:${row.id}:${row.status}:${row.followupDate || row.scheduledDate || ''}`;
        list.push({
          id,
          sourceLabel: row.isDueOrOverdue ? 'ถึงกำหนดตาม / วันนัด' : 'แจ้งจากหน้างาน / ภาคสนาม',
          roomLabel: row.roomLabel,
          title: `${row.category} (${row.inspector_or_staff || '-'})`,
          detail: row.cleanText || '-',
          dateText: row.followupDate || row.scheduledDate || row.event_date || '-',
          unitId: row.unit_id,
          categoryFilter: row.category,
          onlyDue: row.isDueOrOverdue,
          isUnread: !ackedBellIds.includes(id),
        });
      }
    });

    return list.slice(0, 40);
  }, [units, enrichedLogs, ackedBellIds]);

  const unreadBellCount = useMemo(
    () => trackerBellItems.filter((i) => i.isUnread).length,
    [trackerBellItems]
  );

  function markBellRead(ids: string[]) {
    const next = Array.from(new Set([...ackedBellIds, ...ids]));
    setAckedBellIds(next);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('bhub_care_tracker_bell_ack_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }

  function handleSelectBell(item: TrackerBellItem) {
    markBellRead([item.id]);
    setBellOpen(false);
    setActiveSheetTab('LOGS');
    setReportScope('ALL');
    setStatusFilter('ALL');
    setSelectedIssueLabel('ALL');
    if (item.unitId) {
      setSelectedRoomKey(item.unitId);
    }
    if (item.categoryFilter) {
      setSelectedTopic(item.categoryFilter);
    }
    if (item.onlyDue) {
      setOnlyDueTodayOrOverdue(true);
    }
  }

  const scopedPeriodLogs = useMemo(() => {
    return enrichedLogs.filter((item) => {
      const refDate = String(item.event_date || '');
      if (reportScope === 'MONTH' && selectedMonth) {
        return refDate.startsWith(selectedMonth);
      }
      if (reportScope === 'YEAR' && selectedYear) {
        return refDate.startsWith(selectedYear);
      }
      return true;
    });
  }, [enrichedLogs, reportScope, selectedMonth, selectedYear]);

  const summaryCounts = useMemo(() => {
    let done = 0;
    let followup = 0;
    let cancelled = 0;
    scopedPeriodLogs.forEach((item) => {
      if (item.status === 'DONE') done += 1;
      else if (item.status === 'CANCELLED') cancelled += 1;
      else followup += 1;
    });
    return {
      total: scopedPeriodLogs.length,
      done,
      followup,
      cancelled,
    };
  }, [scopedPeriodLogs]);

  const commonIssuesRanking = useMemo(() => {
    const map = new Map<string, { label: string; count: number; pendingCount: number }>();
    scopedPeriodLogs.forEach((item) => {
      const current = map.get(item.issueLabel) || {
        label: item.issueLabel,
        count: 0,
        pendingCount: 0,
      };
      current.count += 1;
      if (item.status === 'FOLLOWUP') {
        current.pendingCount += 1;
      }
      map.set(item.issueLabel, current);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [scopedPeriodLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase();
    return scopedPeriodLogs.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (selectedIssueLabel !== 'ALL' && item.issueLabel !== selectedIssueLabel) return false;
      if (selectedRoomKey !== 'ALL' && item.unit_id !== selectedRoomKey) return false;
      if (selectedTopic !== 'ALL' && item.category !== selectedTopic) return false;
      if (onlyDueTodayOrOverdue && !item.isDueOrOverdue) return false;

      if (q) {
        const hay = `${item.roomLabel} ${item.room_no || ''} ${item.agName} ${
          item.inspector_or_staff || ''
        } ${item.category} ${item.issueLabel} ${item.cleanText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    scopedPeriodLogs,
    statusFilter,
    selectedIssueLabel,
    selectedRoomKey,
    selectedTopic,
    onlyDueTodayOrOverdue,
    searchKeyword,
  ]);

  function handleApplyFilter() {
    setAppliedTimestamp(new Date().toLocaleString('th-TH'));
    loadTrackerData();
  }

  function handleExportCsv() {
    const headers = [
      'วันที่รับแจ้ง',
      'ห้อง/โครงการ',
      'AG',
      'หมวดหมู่',
      'ปัญหาที่พบบ่อย',
      'สถานะ',
      'วันนัดจริง',
      'วันตามต่อ/เสร็จจริง',
      'รายละเอียด',
    ];
    const rows = filteredLogs.map((r) => [
      r.event_date || '',
      r.roomLabel,
      r.agName,
      r.category,
      r.issueLabel,
      r.status,
      r.scheduledDate || '',
      r.status === 'DONE' ? r.completedDate || '' : r.followupDate || '',
      r.cleanText || '',
    ]);
    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((line) =>
          line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
        )
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bhub-care-report-${todayIso || 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCreateFollowupLog(e: React.FormEvent) {
    e.preventDefault();
    if (!detailText.trim()) return;

    setSavingTask(true);
    try {
      const now = new Date();
      const targetUnit = units.find((u) => u.id === formUnitId);
      const finalCategory = customTopicInput.trim() || formTopic;

      const fullSummary = buildUpdatedSummary({
        cleanText: detailText.trim(),
        status: formStatus,
        scheduledDate,
        followupDate,
        completedDate: completedDate || getTodayIso(now),
        cancelReason: cancelReasonInput.trim(),
      });

      const { error } = await supabase.from('bhub_unit_care_logs').insert([
        {
          unit_id: targetUnit?.id || null,
          bhub_code: targetUnit?.bhub_code || null,
          room_no: targetUnit?.room_no || null,
          event_date: reportedDate || getTodayIso(now),
          category: finalCategory,
          inspector_or_staff: staffName.trim() || 'แอดมิน BHub',
          detail_summary: fullSummary,
        },
      ]);

      if (error) throw error;

      setDetailText('');
      setCustomTopicInput('');
      setCancelReasonInput('');
      notify('success', 'บันทึกรายการติดตามงานเรียบร้อยแล้ว');
      await loadTrackerData();
    } catch (err: any) {
      notify('error', err?.message || 'บันทึกรายการไม่สำเร็จ');
    } finally {
      setSavingTask(false);
    }
  }

  function startEditRow(item: (typeof enrichedLogs)[number]) {
    const t = getTodayIso(new Date());
    setEditingRowId(item.id);
    setEditStatus(item.status);
    setEditFollowupDate(item.followupDate || t);
    setEditCompletedDate(item.completedDate || t);
    setEditCancelReason(item.cancelReason || '');
  }

  async function handleSaveRowEdit(item: (typeof enrichedLogs)[number]) {
    setSavingRowEdit(true);
    try {
      const nextSummary = buildUpdatedSummary({
        cleanText: item.cleanText,
        status: editStatus,
        scheduledDate: item.scheduledDate,
        followupDate: editFollowupDate,
        completedDate: editCompletedDate || getTodayIso(new Date()),
        cancelReason: editCancelReason.trim(),
      });

      const { error } = await supabase
        .from('bhub_unit_care_logs')
        .update({ detail_summary: nextSummary })
        .eq('id', item.id);

      if (error) throw error;

      setEditingRowId(null);
      notify('success', 'อัปเดตสถานะและกำหนดการเรียบร้อยแล้ว');
      await loadTrackerData();
    } catch (err: any) {
      notify('error', err?.message || 'อัปเดตรายการไม่สำเร็จ');
    } finally {
      setSavingRowEdit(false);
    }
  }

  function applyMeterCalcToDetail() {
    const line = `คำนวณมิเตอร์: ก่อนเข้า ${meterBefore || 0} → จุดแบ่ง ${
      meterOldEnd || 0
    } → ล่าสุด ${meterLatest || 0} | รวม ${meterCalc.totalUnits} หน่วย (ของเก่า ${
      meterCalc.oldUnits
    } หน่วย = ${meterCalc.oldAmount.toLocaleString('th-TH')} ฿, ของใหม่ ${
      meterCalc.newUnits
    } หน่วย = ${meterCalc.newAmount.toLocaleString('th-TH')} ฿)`;
    setFormTopic(CARE_MAIN_CATEGORIES[4]);
    setDetailText((prev) => (prev ? `${prev} | ${line}` : line));
  }

  function applyRefundCalcToDetail() {
    const line = `ประมาณการคืนเงินประกัน: มัดจำ ${depositRefundCalc.deposit.toLocaleString(
      'th-TH'
    )} ฿ - หักซ่อม/ค่าน้ำไฟ ${depositRefundCalc.totalDeduction.toLocaleString(
      'th-TH'
    )} ฿ = คืนสุทธิ ${depositRefundCalc.netRefund.toLocaleString('th-TH')} ฿${
      refundDueDate ? ` (กำหนดโอนคืน ${refundDueDate})` : ''
    }`;
    setFormTopic(CARE_MAIN_CATEGORIES[5]);
    setDetailText((prev) => (prev ? `${prev} | ${line}` : line));
  }

  const periodLabelText =
    reportScope === 'MONTH'
      ? `เดือน ${selectedMonth || 'ปัจจุบัน'}`
      : reportScope === 'YEAR'
      ? `ปี ${selectedYear || 'ปัจจุบัน'}`
      : 'ทุกช่วงเวลา';

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900 pb-12">
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-bold ${
            toast.type === 'success'
              ? 'bg-[#0B2545] text-white border-b-2 border-[#E89D25]'
              : 'bg-rose-700 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* แถบหัวรายงานสไตล์สะอาด + โทนสีระบบ BHub */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-8 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/assistant"
              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-sky-50 text-[#0B2545] flex items-center justify-center text-sm font-bold border border-slate-200"
              title="กลับหน้าแฟ้มประวัติห้อง"
            >
              ‹
            </Link>
            <div>
              <div className="text-[11px] font-bold text-[#2596BE]">
                BHub Care Tracker &amp; Issue Summary Report
              </div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#0B2545]">
                รายงานสรุปการติดตามงาน &amp; ปัญหาที่พบบ่อย
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setBellOpen(true)}
              className="relative px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-[#0B2545] border border-[#E89D25] font-bold cursor-pointer flex items-center gap-1.5"
            >
              <span>🔔 คำร้อง</span>
              {unreadBellCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold">
                  {unreadBellCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold cursor-pointer"
            >
              ดาวน์โหลด CSV ▾
            </button>

            <button
              type="button"
              onClick={() => typeof window !== 'undefined' && window.print()}
              className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold cursor-pointer"
            >
              พิมพ์รายงาน
            </button>

            <Link
              href="/my-work/portfolio"
              className="px-3.5 py-2 rounded-lg bg-[#E89D25] hover:bg-[#d88e19] text-[#0B2545] font-extrabold"
            >
              พอร์ทลูกค้าเก่า
            </Link>
          </div>
        </div>
      </div>

      {/* โมดอลกระดิ่งคำร้องจากแหล่งต่าง ๆ */}
      {bellOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-start justify-center pt-20 px-4">
          <div className="w-full max-w-xl rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-300 overflow-hidden">
            <div className="bg-[#0B2545] text-white px-4 py-3 flex items-center justify-between gap-2 border-b-2 border-[#E89D25]">
              <span className="text-xs sm:text-sm font-extrabold">
                🔔 คำร้อง &amp; แจ้งเตือนจากแหล่งต่าง ๆ ({trackerBellItems.length})
              </span>
              <div className="flex items-center gap-3">
                {unreadBellCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markBellRead(trackerBellItems.map((i) => i.id))}
                    className="text-xs font-bold text-[#F5B041] hover:underline cursor-pointer"
                  >
                    อ่านทั้งหมด
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBellOpen(false)}
                  className="text-xs font-bold text-slate-200 hover:text-white cursor-pointer"
                >
                  ปิด ✕
                </button>
              </div>
            </div>

            <div className="max-h-96 overflow-y-auto divide-y divide-slate-200 bg-white">
              {trackerBellItems.length === 0 ? (
                <div className="p-6 text-center text-xs sm:text-sm font-semibold text-slate-700">
                  ยังไม่มีคำร้องหรือรายการถึงกำหนดติดตามในขณะนี้
                </div>
              ) : (
                trackerBellItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectBell(item)}
                    className={`w-full text-left p-4 hover:bg-sky-50 transition cursor-pointer space-y-1 ${
                      item.isUnread ? 'bg-amber-50/70' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
                        🏢 {item.roomLabel}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E89D25] text-[#0B2545] text-[10px] font-extrabold shrink-0">
                        {item.sourceLabel}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-900">
                      {item.title} • 📅 {item.dateText}
                    </div>
                    <div className="text-xs font-medium text-slate-700 break-words">
                      {item.detail}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-6 space-y-5">
        {/* แถบตัวกรองแบบแถวเดียว + ปุ่ม "แสดงผล" */}
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs flex flex-wrap items-center gap-2 text-xs">
          <select
            value={reportScope}
            onChange={(e) => setReportScope(e.target.value as 'MONTH' | 'YEAR' | 'ALL')}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold text-[#0B2545]"
          >
            <option value="MONTH">เดือนที่เลือก</option>
            <option value="YEAR">ปีที่เลือก</option>
            <option value="ALL">ทุกช่วงเวลา</option>
          </select>

          {reportScope === 'MONTH' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-900"
            />
          )}

          {reportScope === 'YEAR' && (
            <input
              type="number"
              min="2020"
              max="2100"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-24 px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-900"
            />
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TrackStatus)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-800"
          >
            <option value="ALL">สถานะทั้งหมด</option>
            <option value="DONE">✓ ทำเสร็จแล้ว</option>
            <option value="FOLLOWUP">⏰ ต้องติดตามต่อ</option>
            <option value="CANCELLED">✕ ยกเลิก</option>
          </select>

          <select
            value={selectedRoomKey}
            onChange={(e) => setSelectedRoomKey(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-800 max-w-[220px]"
          >
            <option value="ALL">ทุกห้อง ({roomOptions.length})</option>
            {roomOptions.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={selectedTopic}
            onChange={(e) => setSelectedTopic(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-800 max-w-[210px]"
          >
            <option value="ALL">ทุกหมวดหมู่</option>
            {availableCategories.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            placeholder="ค้นหา AG / เลขห้อง / โครงการ..."
            className="flex-1 min-w-[170px] px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-900"
          />

          <button
            type="button"
            onClick={() => setOnlyDueTodayOrOverdue((prev) => !prev)}
            className={`px-3 py-2 rounded-lg border font-bold cursor-pointer ${
              onlyDueTodayOrOverdue
                ? 'bg-rose-700 text-white border-rose-700'
                : 'bg-amber-50 text-[#0B2545] border-amber-300'
            }`}
          >
            {onlyDueTodayOrOverdue ? '✓ ถึงกำหนดตาม' : 'ถึงกำหนดตาม'}
          </button>

          <button
            type="button"
            onClick={handleApplyFilter}
            className="px-4 py-2 rounded-lg bg-[#0B2545] hover:bg-[#143968] text-white font-extrabold cursor-pointer"
          >
            แสดงผล
          </button>
        </div>

        {/* แผ่นกระดาษสรุปยอดแบบรายงาน */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1 text-xs">
              <h2 className="text-lg font-extrabold text-[#0B2545]">
                ไฮฟ์ บิซ ลิฟวิ่ง ดิเวลลอปเม้นท์ จำกัด — BHub Care
              </h2>
              <div className="grid grid-cols-[95px_1fr] gap-y-0.5 text-slate-600 pt-1">
                <span>ณ วันที่</span>
                <span className="font-semibold text-slate-800">
                  {appliedTimestamp || todayIso || '-'}
                </span>
                <span>ช่วงเวลา</span>
                <span className="font-semibold text-slate-800">{periodLabelText}</span>
                <span>จำนวนทั้งหมด</span>
                <span className="font-bold text-[#0B2545]">{summaryCounts.total} รายการ</span>
              </div>
            </div>

            <div className="text-xs space-y-1.5 min-w-[230px]">
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'DONE' ? 'ALL' : 'DONE')}
                className="w-full flex items-center justify-between gap-4 py-0.5 hover:bg-emerald-50/70 rounded px-1 cursor-pointer"
              >
                <span className="text-slate-600 font-semibold">ทำเสร็จแล้ว</span>
                <span className="font-extrabold text-emerald-700 text-sm">
                  {summaryCounts.done} รายการ
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setStatusFilter(statusFilter === 'FOLLOWUP' ? 'ALL' : 'FOLLOWUP')
                }
                className="w-full flex items-center justify-between gap-4 py-0.5 hover:bg-amber-50/70 rounded px-1 cursor-pointer"
              >
                <span className="text-slate-600 font-semibold">ต้องติดตามต่อ</span>
                <span className="font-extrabold text-[#9A5B00] text-sm">
                  {summaryCounts.followup} รายการ
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setStatusFilter(statusFilter === 'CANCELLED' ? 'ALL' : 'CANCELLED')
                }
                className="w-full flex items-center justify-between gap-4 py-0.5 hover:bg-rose-50/70 rounded px-1 cursor-pointer"
              >
                <span className="text-slate-600 font-semibold">ยกเลิก (แก้ไขไม่ได้)</span>
                <span className="font-extrabold text-rose-700 text-sm">
                  {summaryCounts.cancelled} รายการ
                </span>
              </button>
            </div>
          </div>

          {/* แท็บสลับมุมมองสไตล์รายงาน: รายการติดตามงาน | ปัญหาที่พบบ่อย */}
          <div className="flex items-center gap-2 border-b border-slate-200">
            <button
              type="button"
              onClick={() => setActiveSheetTab('LOGS')}
              className={`px-4 py-2.5 text-xs font-extrabold border-b-2 transition cursor-pointer ${
                activeSheetTab === 'LOGS'
                  ? 'border-[#2596BE] text-[#0B2545] bg-sky-50/60 rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-[#0B2545]'
              }`}
            >
              รายการติดตามงาน ({filteredLogs.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveSheetTab('ISSUES')}
              className={`px-4 py-2.5 text-xs font-extrabold border-b-2 transition cursor-pointer ${
                activeSheetTab === 'ISSUES'
                  ? 'border-[#E89D25] text-[#0B2545] bg-amber-50/60 rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-[#0B2545]'
              }`}
            >
              ปัญหาที่พบบ่อย ({commonIssuesRanking.length})
            </button>
          </div>

          {activeSheetTab === 'LOGS' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600 font-bold bg-slate-50/70">
                    <th className="py-2.5 px-3">วันที่รับแจ้ง</th>
                    <th className="py-2.5 px-3">ห้อง / โครงการ</th>
                    <th className="py-2.5 px-3">AG</th>
                    <th className="py-2.5 px-3">หมวดหมู่ / รายละเอียด</th>
                    <th className="py-2.5 px-3">กำหนดนัด / ตามต่อ</th>
                    <th className="py-2.5 px-3">สถานะ</th>
                    <th className="py-2.5 px-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 font-semibold">
                        กำลังโหลดข้อมูล...
                      </td>
                    </tr>
                  ) : filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        ไม่พบรายการที่ตรงกับเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((row) => {
                      const isEditing = editingRowId === row.id;
                      return (
                        <React.Fragment key={row.id}>
                          <tr className="hover:bg-sky-50/40 align-top">
                            <td className="py-3 px-3 font-semibold text-slate-800 whitespace-nowrap">
                              {row.event_date || '-'}
                            </td>
                            <td className="py-3 px-3 font-bold text-[#0B2545]">
                              {row.roomLabel}
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-700 whitespace-nowrap">
                              {row.agName}
                            </td>
                            <td className="py-3 px-3 space-y-1">
                              <div className="inline-block px-2 py-0.5 rounded bg-sky-50 text-[#0B2545] border border-sky-200 text-[11px] font-bold">
                                {row.category}
                              </div>
                              <div className="text-slate-900 font-medium">
                                {row.cleanText || '-'}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-[11px] font-semibold space-y-0.5 whitespace-nowrap">
                              {row.scheduledDate && (
                                <div className="text-[#2596BE]">นัดจริง: {row.scheduledDate}</div>
                              )}
                              {row.status === 'FOLLOWUP' && row.followupDate && (
                                <div className="text-[#9A5B00]">ตามต่อ: {row.followupDate}</div>
                              )}
                              {row.status === 'DONE' && row.completedDate && (
                                <div className="text-emerald-700">เสร็จ: {row.completedDate}</div>
                              )}
                              {row.status === 'CANCELLED' && row.cancelReason && (
                                <div className="text-rose-700">{row.cancelReason}</div>
                              )}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              {row.status === 'DONE' && (
                                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                                  ✓ ทำเสร็จแล้ว
                                </span>
                              )}
                              {row.status === 'CANCELLED' && (
                                <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[11px] font-bold">
                                  ✕ ยกเลิก
                                </span>
                              )}
                              {row.status === 'FOLLOWUP' && (
                                <span
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                    row.isDueOrOverdue
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-amber-100 text-[#9A5B00]'
                                  }`}
                                >
                                  {row.isDueOrOverdue ? '🔔 ถึงกำหนดตาม' : '⏰ ต้องติดตามต่อ'}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  isEditing ? setEditingRowId(null) : startEditRow(row)
                                }
                                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-[11px] font-bold cursor-pointer"
                              >
                                {isEditing ? 'ปิด' : 'อัปเดต'}
                              </button>
                            </td>
                          </tr>

                          {isEditing && (
                            <tr className="bg-slate-50">
                              <td colSpan={7} className="p-4">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                                  <div>
                                    <label className="block font-bold text-slate-800 mb-1">
                                      เปลี่ยนสถานะ
                                    </label>
                                    <select
                                      value={editStatus}
                                      onChange={(e) =>
                                        setEditStatus(e.target.value as TrackStatus)
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                                    >
                                      <option value="FOLLOWUP">ต้องติดตามต่อ</option>
                                      <option value="DONE">ทำเสร็จแล้ว</option>
                                      <option value="CANCELLED">ยกเลิก</option>
                                    </select>
                                  </div>

                                  {editStatus === 'FOLLOWUP' && (
                                    <div>
                                      <label className="block font-bold text-slate-800 mb-1">
                                        ตามต่อครั้งถัดไปเมื่อไหร่
                                      </label>
                                      <input
                                        type="date"
                                        value={editFollowupDate}
                                        onChange={(e) => setEditFollowupDate(e.target.value)}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                                      />
                                    </div>
                                  )}

                                  {editStatus === 'DONE' && (
                                    <div>
                                      <label className="block font-bold text-slate-800 mb-1">
                                        เสร็จเมื่อไหร่
                                      </label>
                                      <input
                                        type="date"
                                        value={editCompletedDate}
                                        onChange={(e) => setEditCompletedDate(e.target.value)}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                                      />
                                    </div>
                                  )}

                                  {editStatus === 'CANCELLED' && (
                                    <div>
                                      <label className="block font-bold text-slate-800 mb-1">
                                        สาเหตุที่ยกเลิก (เช่น แก้ไขไม่ได้)
                                      </label>
                                      <input
                                        type="text"
                                        value={editCancelReason}
                                        onChange={(e) => setEditCancelReason(e.target.value)}
                                        placeholder="ระบุสาเหตุ..."
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                                      />
                                    </div>
                                  )}
                                </div>

                                <div className="flex justify-end gap-2 mt-3 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => setEditingRowId(null)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold cursor-pointer"
                                  >
                                    ยกเลิก
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingRowEdit}
                                    onClick={() => handleSaveRowEdit(row)}
                                    className="px-4 py-1.5 rounded-lg bg-[#0B2545] hover:bg-[#143968] text-white font-extrabold cursor-pointer disabled:opacity-50"
                                  >
                                    {savingRowEdit ? 'กำลังบันทึก...' : 'บันทึกการอัปเดต'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600 font-bold bg-slate-50/70">
                    <th className="py-2.5 px-3">ลำดับ</th>
                    <th className="py-2.5 px-3">กลุ่มปัญหาที่พบบ่อย</th>
                    <th className="py-2.5 px-3 text-right">จำนวนเคส</th>
                    <th className="py-2.5 px-3 text-right">สัดส่วน</th>
                    <th className="py-2.5 px-3 text-right">ค้างตามต่อ</th>
                    <th className="py-2.5 px-3 text-right">ดูรายการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {commonIssuesRanking.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        ยังไม่มีข้อมูลปัญหาในช่วงเวลาที่เลือก
                      </td>
                    </tr>
                  ) : (
                    commonIssuesRanking.map((iss, idx) => {
                      const pct =
                        summaryCounts.total > 0
                          ? Math.round((iss.count / summaryCounts.total) * 100)
                          : 0;
                      const isSelected = selectedIssueLabel === iss.label;
                      return (
                        <tr
                          key={iss.label}
                          className={isSelected ? 'bg-amber-50/70' : 'hover:bg-sky-50/40'}
                        >
                          <td className="py-3 px-3 font-bold text-slate-500">#{idx + 1}</td>
                          <td className="py-3 px-3 font-extrabold text-[#0B2545]">{iss.label}</td>
                          <td className="py-3 px-3 text-right font-extrabold text-slate-900">
                            {iss.count}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold text-[#2596BE]">
                            {pct}%
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-[#9A5B00]">
                            {iss.pendingCount}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedIssueLabel(iss.label);
                                setActiveSheetTab('LOGS');
                              }}
                              className="px-3 py-1 rounded-lg bg-[#0B2545] hover:bg-[#143968] text-white text-[11px] font-bold cursor-pointer"
                            >
                              กรองดูเคส
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* เครื่องมือคำนวณ 2 ชุด (พร้อมปุ่ม Reset) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-[#0B2545]">
                💧 คำนวณหน่วยค่าน้ำ / ค่าไฟ (ของเก่า vs ของใหม่)
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetMeterCalc}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={applyMeterCalcToDetail}
                  className="px-3 py-1 rounded-lg bg-[#2596BE] hover:bg-[#1E7FA2] text-white text-[11px] font-bold cursor-pointer"
                >
                  + ส่งลงฟอร์ม
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">จดก่อนเข้า</label>
                <input
                  type="number"
                  value={meterBefore}
                  onChange={(e) => setMeterBefore(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">เลขแบ่งของเก่า</label>
                <input
                  type="number"
                  value={meterOldEnd}
                  onChange={(e) => setMeterOldEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">เลขบิลล่าสุด</label>
                <input
                  type="number"
                  value={meterLatest}
                  onChange={(e) => setMeterLatest(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">ราคา/หน่วย (฿)</label>
                <input
                  type="number"
                  value={ratePerUnit}
                  onChange={(e) => setRatePerUnit(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-sky-50/80 border border-sky-200 text-xs font-bold text-[#0B2545] flex flex-wrap justify-between gap-2">
              <span>
                รวม: <strong>{meterCalc.totalUnits}</strong> หน่วย (
                {meterCalc.totalAmount.toLocaleString('th-TH')} ฿)
              </span>
              <span>
                เก่า: <strong className="text-rose-700">{meterCalc.oldUnits}</strong> หน่วย (
                {meterCalc.oldAmount.toLocaleString('th-TH')} ฿)
              </span>
              <span>
                ใหม่: <strong className="text-emerald-700">{meterCalc.newUnits}</strong> หน่วย (
                {meterCalc.newAmount.toLocaleString('th-TH')} ฿)
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-[#0B2545]">
                🧾 ประมาณการคืนเงินประกันผู้เช่าย้ายออก
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetRefundCalc}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={applyRefundCalcToDetail}
                  className="px-3 py-1 rounded-lg bg-[#0B2545] hover:bg-[#143968] text-white text-[11px] font-bold cursor-pointer"
                >
                  + ส่งลงฟอร์ม
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">เงินประกัน (฿)</label>
                <input
                  type="number"
                  value={securityDeposit}
                  onChange={(e) => setSecurityDeposit(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">หักค่าซ่อม (฿)</label>
                <input
                  type="number"
                  value={repairDeduction}
                  onChange={(e) => setRepairDeduction(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">หักน้ำ/ไฟ/อื่น (฿)</label>
                <input
                  type="number"
                  value={utilityDeduction}
                  onChange={(e) => setUtilityDeduction(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">วันที่กำหนดคืน</label>
                <input
                  type="date"
                  value={refundDueDate}
                  onChange={(e) => setRefundDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs font-bold text-[#0B2545] flex flex-wrap justify-between gap-2">
              <span>
                หักรวม:{' '}
                <strong className="text-rose-700">
                  {depositRefundCalc.totalDeduction.toLocaleString('th-TH')}
                </strong>{' '}
                ฿
              </span>
              <span>
                โอนคืนสุทธิ:{' '}
                <strong className="text-emerald-700 text-sm">
                  {depositRefundCalc.netRefund.toLocaleString('th-TH')} ฿
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* ฟอร์มลงรายการติดตามงานใหม่ */}
        <form
          onSubmit={handleCreateFollowupLog}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs text-xs"
        >
          <div className="font-extrabold text-sm text-[#0B2545]">
            + ลงรายการติดตามงานใหม่
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-800 mb-1">เลือกห้อง</label>
              <select
                value={formUnitId}
                onChange={(e) => setFormUnitId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
              >
                {roomOptions.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">หมวดหมู่งาน</label>
              <select
                value={formTopic}
                onChange={(e) => setFormTopic(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
              >
                {CARE_MAIN_CATEGORIES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                กำหนดหมวดเอง (ถ้ามีเพิ่มเติม)
              </label>
              <input
                type="text"
                value={customTopicInput}
                onChange={(e) => setCustomTopicInput(e.target.value)}
                placeholder="เช่น แจ้งนิติฯ / ตรวจรับโอนกรรมสิทธิ์"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-800 mb-1">สถานะงาน</label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as TrackStatus)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
              >
                <option value="FOLLOWUP">ต้องติดตามต่อ</option>
                <option value="DONE">ทำเสร็จแล้ว</option>
                <option value="CANCELLED">ยกเลิก</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">วันที่รับแจ้ง</label>
              <input
                type="date"
                value={reportedDate}
                onChange={(e) => setReportedDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                วันนัดจริง (แม่บ้าน/ช่าง/นัด)
              </label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
              />
            </div>

            {formStatus === 'FOLLOWUP' && (
              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  วันที่ต้อง Follow-up ต่อ
                </label>
                <input
                  type="date"
                  value={followupDate}
                  onChange={(e) => setFollowupDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
            )}

            {formStatus === 'DONE' && (
              <div>
                <label className="block font-bold text-emerald-900 mb-1">วันที่เสร็จเรียบร้อย</label>
                <input
                  type="date"
                  value={completedDate}
                  onChange={(e) => setCompletedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white font-bold text-slate-900"
                />
              </div>
            )}

            {formStatus === 'CANCELLED' && (
              <div>
                <label className="block font-bold text-rose-900 mb-1">
                  เหตุผลที่ยกเลิก (เช่น แก้ไขไม่ได้)
                </label>
                <input
                  type="text"
                  value={cancelReasonInput}
                  onChange={(e) => setCancelReasonInput(e.target.value)}
                  placeholder="ระบุเหตุผล..."
                  className="w-full px-3 py-2 rounded-xl border border-rose-300 bg-white font-semibold text-slate-900"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="ผู้รับผิดชอบ / ผู้แจ้ง"
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900"
            />
            <input
              type="text"
              required
              value={detailText}
              onChange={(e) => setDetailText(e.target.value)}
              placeholder="รายละเอียด เช่น นัดแม่บ้านทำความสะอาด / ตาม TM30 / ออกใบเตือน / แจ้งรับชำระค่าเช่า..."
              className="md:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingTask}
              className="px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] font-extrabold cursor-pointer disabled:opacity-50"
            >
              {savingTask ? 'กำลังบันทึก...' : '+ บันทึกรายการติดตาม'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
