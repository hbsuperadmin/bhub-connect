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

function getTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getCurrentMonthIso(): string {
  return getTodayIso().slice(0, 7);
}

function getCurrentYearStr(): string {
  return getTodayIso().slice(0, 4);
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

  // ตัวกรองรายงาน & ค้นหา (รายเดือน / รายปี / สถานะ / ห้อง / หมวด / ปัญหาที่พบบ่อย / คำค้นหา)
  const [reportScope, setReportScope] = useState<'MONTH' | 'YEAR' | 'ALL'>('MONTH');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthIso());
  const [selectedYear, setSelectedYear] = useState<string>(getCurrentYearStr());
  const [statusFilter, setStatusFilter] = useState<'ALL' | TrackStatus>('ALL');
  const [selectedIssueLabel, setSelectedIssueLabel] = useState<string>('ALL');
  const [selectedRoomId, setSelectedRoomId] = useState<string>('ALL');
  const [selectedTopic, setSelectedTopic] = useState<string>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [onlyDueTodayOrOverdue, setOnlyDueTodayOrOverdue] = useState<boolean>(false);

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

  // โมดอลอัปเดตสถานะ/วันเสร็จ/วันตามต่อ/เหตุผลยกเลิก บนรายการที่มีอยู่
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<TrackStatus>('FOLLOWUP');
  const [editFollowupDate, setEditFollowupDate] = useState<string>('');
  const [editCompletedDate, setEditCompletedDate] = useState<string>('');
  const [editCancelReason, setEditCancelReason] = useState<string>('');
  const [savingRowEdit, setSavingRowEdit] = useState<boolean>(false);

  // เครื่องคิดเลขค่าน้ำ / ค่าไฟ (เก่า vs ใหม่) พร้อมปุ่ม Reset
  const [meterBefore, setMeterBefore] = useState<string>('3456');
  const [meterOldEnd, setMeterOldEnd] = useState<string>('3457');
  const [meterLatest, setMeterLatest] = useState<string>('3557');
  const [ratePerUnit, setRatePerUnit] = useState<string>('18');

  // เครื่องคิดเลขประมาณการคืนเงินประกันตอนย้ายออก พร้อมปุ่ม Reset
  const [securityDeposit, setSecurityDeposit] = useState<string>('30000');
  const [repairDeduction, setRepairDeduction] = useState<string>('0');
  const [utilityDeduction, setUtilityDeduction] = useState<string>('0');
  const [refundDueDate, setRefundDueDate] = useState<string>('');

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const t = getTodayIso();
    setTodayIso(t);
    setReportedDate(t);
    setScheduledDate(t);
    setFollowupDate(t);
    setCompletedDate(t);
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
      const isDueOrOverdue = Boolean(
        todayIso && nextCheckDate && nextCheckDate <= todayIso
      );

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
    setReportScope('ALL');
    setStatusFilter('ALL');
    setSelectedIssueLabel('ALL');
    if (item.unitId) {
      setSelectedRoomId(item.unitId);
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

  // Dashboard จัดอันดับปัญหาที่พบบ่อยในช่วงเวลาที่เลือก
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
      if (selectedRoomId !== 'ALL' && item.unit_id !== selectedRoomId) return false;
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
    selectedRoomId,
    selectedTopic,
    onlyDueTodayOrOverdue,
    searchKeyword,
  ]);

  async function handleCreateFollowupLog(e: React.FormEvent) {
    e.preventDefault();
    if (!detailText.trim()) return;

    setSavingTask(true);
    try {
      const targetUnit = units.find((u) => u.id === formUnitId);
      const finalCategory = customTopicInput.trim() || formTopic;

      const fullSummary = buildUpdatedSummary({
        cleanText: detailText.trim(),
        status: formStatus,
        scheduledDate,
        followupDate,
        completedDate: completedDate || getTodayIso(),
        cancelReason: cancelReasonInput.trim(),
      });

      const { error } = await supabase.from('bhub_unit_care_logs').insert([
        {
          unit_id: targetUnit?.id || null,
          bhub_code: targetUnit?.bhub_code || null,
          room_no: targetUnit?.room_no || null,
          event_date: reportedDate || getTodayIso(),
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
    setEditingRowId(item.id);
    setEditStatus(item.status);
    setEditFollowupDate(item.followupDate || getTodayIso());
    setEditCompletedDate(item.completedDate || getTodayIso());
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
        completedDate: editCompletedDate || getTodayIso(),
        cancelReason: editCancelReason.trim(),
      });

      const { error } = await supabase
        .from('bhub_unit_care_logs')
        .update({ detail_summary: nextSummary })
        .eq('id', item.id);

      if (error) throw error;

      setEditingRowId(null);
      notify('success', 'อัปเดตสถานะและกำหนดการของรายการเรียบร้อยแล้ว');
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

  return (
    <div className="min-h-screen bg-[#F4F7FB] p-4 md:p-8 text-slate-900">
      <div className="max-w-6xl mx-auto space-y-6">
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-bold ${
              toast.type === 'success'
                ? 'bg-emerald-700 text-white'
                : 'bg-rose-700 text-white'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* ส่วนหัว + กระดิ่งแจ้งเตือนคำร้องจากแหล่งต่าง ๆ */}
        <div className="bg-[#0B2545] text-white p-6 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b-4 border-amber-400">
          <div>
            <div className="text-xs font-bold text-amber-300">
              BHub Care &amp; Follow-up Center • ติดตามงานรายห้อง • รายงานสรุปรายเดือน &amp; รายปี
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold text-white mt-0.5">
              ศูนย์ติดตามงานดูแลห้อง &amp; Dashboard ปัญหาที่พบบ่อย
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBellOpen(true)}
              className="relative px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-slate-950 text-xs font-extrabold cursor-pointer flex items-center gap-1.5"
            >
              <span>🔔 คำร้อง &amp; แจ้งเตือน</span>
              {unreadBellCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-extrabold">
                  {unreadBellCount}
                </span>
              )}
            </button>

            <Link
              href="/assistant"
              className="px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-extrabold"
            >
              แฟ้มประวัติห้อง
            </Link>
            <Link
              href="/my-work/portfolio"
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold"
            >
              พอร์ทลูกค้าเก่า
            </Link>
          </div>
        </div>

        {/* โมดอลกระดิ่งคำร้องจากแหล่งต่าง ๆ */}
        {bellOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-start justify-center pt-20 px-4">
            <div className="w-full max-w-xl rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-300 overflow-hidden">
              <div className="bg-[#0B2545] text-white px-4 py-3 flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-extrabold text-white">
                  🔔 คำร้อง &amp; แจ้งเตือนจากแหล่งต่าง ๆ ({trackerBellItems.length})
                </span>
                <div className="flex items-center gap-3">
                  {unreadBellCount > 0 && (
                    <button
                      type="button"
                      onClick={() => markBellRead(trackerBellItems.map((i) => i.id))}
                      className="text-xs font-bold text-amber-300 hover:underline cursor-pointer"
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
                        item.isUnread ? 'bg-amber-50' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
                          🏢 {item.roomLabel}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold shrink-0">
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

        {/* รายงานสรุป (เลือกได้ทั้ง รายเดือน / รายปี / ทั้งหมด) + Dashboard ปัญหาที่พบบ่อย */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-extrabold text-slate-900">
                📊 รายงานสรุปงานติดตาม:
              </span>
              <button
                type="button"
                onClick={() => setReportScope('MONTH')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  reportScope === 'MONTH'
                    ? 'bg-[#0B2545] text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                รายเดือน
              </button>
              <button
                type="button"
                onClick={() => setReportScope('YEAR')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  reportScope === 'YEAR'
                    ? 'bg-[#0B2545] text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                รายปี
              </button>
              <button
                type="button"
                onClick={() => setReportScope('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  reportScope === 'ALL'
                    ? 'bg-[#0B2545] text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                ทั้งหมด
              </button>
            </div>

            {reportScope === 'MONTH' && (
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
              />
            )}
            {reportScope === 'YEAR' && (
              <input
                type="number"
                min="2020"
                max="2100"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-28 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'DONE' ? 'ALL' : 'DONE')}
              className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                statusFilter === 'DONE'
                  ? 'bg-emerald-100 border-emerald-500 ring-2 ring-emerald-500/20'
                  : 'bg-emerald-50/70 border-emerald-200 hover:bg-emerald-50'
              }`}
            >
              <div className="font-bold text-emerald-900">✓ ทำเสร็จแล้ว</div>
              <div className="text-2xl font-extrabold text-emerald-800 mt-1">
                {summaryCounts.done} <span className="text-xs font-semibold">รายการ</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'FOLLOWUP' ? 'ALL' : 'FOLLOWUP')}
              className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                statusFilter === 'FOLLOWUP'
                  ? 'bg-amber-100 border-amber-500 ring-2 ring-amber-500/20'
                  : 'bg-amber-50/70 border-amber-200 hover:bg-amber-50'
              }`}
            >
              <div className="font-bold text-amber-950">⏰ ต้องติดตามต่อ</div>
              <div className="text-2xl font-extrabold text-amber-800 mt-1">
                {summaryCounts.followup} <span className="text-xs font-semibold">รายการ</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setStatusFilter(statusFilter === 'CANCELLED' ? 'ALL' : 'CANCELLED')
              }
              className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                statusFilter === 'CANCELLED'
                  ? 'bg-rose-100 border-rose-500 ring-2 ring-rose-500/20'
                  : 'bg-rose-50/70 border-rose-200 hover:bg-rose-50'
              }`}
            >
              <div className="font-bold text-rose-900">✕ ยกเลิก (แก้ไขไม่ได้ / ปิดเคส)</div>
              <div className="text-2xl font-extrabold text-rose-800 mt-1">
                {summaryCounts.cancelled} <span className="text-xs font-semibold">รายการ</span>
              </div>
            </button>
          </div>

          {/* Dashboard ปัญหาที่พบบ่อย (คลิกเพื่อกรองดูรายการได้ทันที) */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-slate-900">
                🔥 Dashboard ปัญหาที่พบบ่อย (คลิกเพื่อกรองดูรายการที่เกิดปัญหานี้)
              </span>
              {selectedIssueLabel !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedIssueLabel('ALL')}
                  className="text-rose-700 font-bold hover:underline cursor-pointer"
                >
                  ล้างตัวกรองปัญหา ✕
                </button>
              )}
            </div>

            {commonIssuesRanking.length === 0 ? (
              <div className="text-slate-500 font-medium">
                ยังไม่มีข้อมูลปัญหาในช่วงเวลาที่เลือก
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {commonIssuesRanking.map((iss, idx) => {
                  const isActive = selectedIssueLabel === iss.label;
                  const pct =
                    summaryCounts.total > 0
                      ? Math.round((iss.count / summaryCounts.total) * 100)
                      : 0;

                  return (
                    <button
                      key={iss.label}
                      type="button"
                      onClick={() =>
                        setSelectedIssueLabel(isActive ? 'ALL' : iss.label)
                      }
                      className={`p-3 rounded-xl border text-left transition cursor-pointer space-y-1.5 ${
                        isActive
                          ? 'bg-[#0B2545] text-white border-[#0B2545]'
                          : 'bg-slate-50 hover:bg-sky-50 text-slate-900 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold truncate">
                          #{idx + 1} {iss.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold shrink-0 ${
                            isActive
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-white text-slate-900 border border-slate-300'
                          }`}
                        >
                          {iss.count} เคส ({pct}%)
                        </span>
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          isActive ? 'text-amber-200' : 'text-slate-600'
                        }`}
                      >
                        ค้างตามต่อ: <strong>{iss.pendingCount}</strong> เคส
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* เครื่องมือคำนวณ 2 ชุด (พร้อมปุ่ม Reset) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">
                💧 คำนวณหน่วยค่าน้ำ / ค่าไฟ (ของเก่า vs ของใหม่)
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetMeterCalc}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={applyMeterCalcToDetail}
                  className="px-3 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-bold cursor-pointer"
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

            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-slate-900 flex flex-wrap justify-between gap-2">
              <span>
                รวม: <strong className="text-sky-900">{meterCalc.totalUnits}</strong> หน่วย (
                {meterCalc.totalAmount.toLocaleString('th-TH')} ฿)
              </span>
              <span>
                เก่า: <strong className="text-rose-700">{meterCalc.oldUnits}</strong> หน่วย (
                {meterCalc.oldAmount.toLocaleString('th-TH')} ฿)
              </span>
              <span>
                ใหม่: <strong className="text-emerald-800">{meterCalc.newUnits}</strong> หน่วย (
                {meterCalc.newAmount.toLocaleString('th-TH')} ฿)
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">
                🧾 ประมาณการคืนเงินประกันผู้เช่าย้ายออก
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetRefundCalc}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={applyRefundCalcToDetail}
                  className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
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

            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-slate-900 flex flex-wrap justify-between gap-2">
              <span>
                หักรวม:{' '}
                <strong className="text-rose-700">
                  {depositRefundCalc.totalDeduction.toLocaleString('th-TH')}
                </strong>{' '}
                ฿
              </span>
              <span>
                โอนคืนสุทธิ:{' '}
                <strong className="text-emerald-800 text-sm">
                  {depositRefundCalc.netRefund.toLocaleString('th-TH')} ฿
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* ฟอร์มลงรายการติดตามงาน */}
        <form
          onSubmit={handleCreateFollowupLog}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs text-xs"
        >
          <div className="font-extrabold text-sm text-slate-900">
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
                กำหนดหมวดเอง (ถ้าไม่อยู่ใน 6 หมวด)
              </label>
              <input
                type="text"
                value={customTopicInput}
                onChange={(e) => setCustomTopicInput(e.target.value)}
                placeholder="เช่น ตรวจรับโอนกรรมสิทธิ์ / แจ้งนิติฯ"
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
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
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
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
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
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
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
                  className="w-full px-3 py-2.5 rounded-xl border border-emerald-300 bg-white font-bold text-slate-900"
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
                  className="w-full px-3 py-2.5 rounded-xl border border-rose-300 bg-white font-semibold text-slate-900"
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
              placeholder="รายละเอียดงานที่ต้องทำหรือติดตาม..."
              className="md:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingTask}
              className="px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white font-extrabold cursor-pointer disabled:opacity-50"
            >
              {savingTask ? 'กำลังบันทึก...' : '+ บันทึกรายการติดตาม'}
            </button>
          </div>
        </form>

        {/* ค้นหาจาก เอเจ้นท์ / เลขห้อง / โครงการ + กรองหมวด + รายการที่ต้องติดตาม/แก้ไข */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs text-xs">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="ค้นหาชื่อ AG / เลขห้อง / โครงการ..."
              className="md:col-span-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900"
            />

            <select
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
            >
              <option value="ALL">ทุกห้อง ({roomOptions.length} ห้อง)</option>
              {roomOptions.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={selectedTopic}
              onChange={(e) => setSelectedTopic(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
            >
              <option value="ALL">ทุกหมวดหมู่</option>
              {availableCategories.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-slate-600 font-bold">
              แสดง {filteredLogs.length} รายการ
              {selectedIssueLabel !== 'ALL' && ` • ปัญหา: ${selectedIssueLabel}`}
              {statusFilter !== 'ALL' && ` • สถานะ: ${statusFilter}`}
            </div>
            <button
              type="button"
              onClick={() => setOnlyDueTodayOrOverdue((prev) => !prev)}
              className={`px-3.5 py-1.5 rounded-xl border font-extrabold cursor-pointer ${
                onlyDueTodayOrOverdue
                  ? 'bg-rose-700 text-white border-rose-700'
                  : 'bg-amber-50 text-amber-950 border-amber-300'
              }`}
            >
              {onlyDueTodayOrOverdue
                ? '✓ เฉพาะถึงกำหนดตาม/เลยนัด'
                : '🔔 กรองเฉพาะถึงกำหนดตาม'}
            </button>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-6 text-center text-slate-600 font-bold">กำลังโหลดรายการ...</div>
            ) : filteredLogs.length === 0 ? (
              <div className="p-6 text-center text-slate-600 font-semibold">
                ไม่พบรายการติดตามงานในเงื่อนไขที่เลือก
              </div>
            ) : (
              filteredLogs.map((row) => {
                const isEditing = editingRowId === row.id;
                return (
                  <div key={row.id} className="p-4 bg-white space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-sm text-slate-950">
                          🏢 {row.roomLabel}
                        </span>
                        <span className="text-xs font-bold text-slate-700">
                          • AG: {row.agName}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-bold">
                          {row.category}
                        </span>

                        {row.status === 'DONE' && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-extrabold">
                            ✓ ทำเสร็จแล้ว{row.completedDate ? ` (${row.completedDate})` : ''}
                          </span>
                        )}

                        {row.status === 'CANCELLED' && (
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-900 border border-rose-300 text-[11px] font-extrabold">
                            ✕ ยกเลิกแล้ว
                          </span>
                        )}

                        {row.status === 'FOLLOWUP' && (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                              row.isDueOrOverdue
                                ? 'bg-rose-100 text-rose-900 border-rose-300'
                                : 'bg-amber-100 text-amber-950 border-amber-300'
                            }`}
                          >
                            {row.isDueOrOverdue ? '🔔 ถึงกำหนดตาม / เลยวันนัด' : '⏰ ต้องติดตามต่อ'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-600">
                          ผู้รับผิดชอบ: {row.inspector_or_staff || '-'}
                        </span>
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingRowId(null) : startEditRow(row))}
                          className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-900 text-[11px] font-bold cursor-pointer"
                        >
                          {isEditing ? 'ปิด' : 'อัปเดตสถานะ'}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3 text-[11px] font-bold text-slate-800">
                      <span>📅 รับแจ้ง: {row.event_date || '-'}</span>
                      {row.scheduledDate && (
                        <span className="text-sky-800">🗓️ นัดจริง: {row.scheduledDate}</span>
                      )}
                      {row.status === 'FOLLOWUP' && row.followupDate && (
                        <span className="text-amber-900">⏰ ตามต่อ: {row.followupDate}</span>
                      )}
                      {row.status === 'DONE' && row.completedDate && (
                        <span className="text-emerald-800">✓ เสร็จจริง: {row.completedDate}</span>
                      )}
                      {row.status === 'CANCELLED' && row.cancelReason && (
                        <span className="text-rose-800">เหตุผล: {row.cancelReason}</span>
                      )}
                    </div>

                    <div className="text-xs font-semibold text-slate-900">
                      {row.cleanText || '-'}
                    </div>

                    {isEditing && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-300 space-y-2.5 mt-2">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block font-bold text-slate-800 mb-1">
                              เปลี่ยนสถานะ
                            </label>
                            <select
                              value={editStatus}
                              onChange={(e) => setEditStatus(e.target.value as TrackStatus)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900"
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
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900"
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
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900"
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
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-900"
                              />
                            </div>
                          )}
                        </div>

                        <div className="flex justify-end gap-2">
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
                            className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            {savingRowEdit ? 'กำลังบันทึก...' : 'บันทึกการอัปเดต'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
