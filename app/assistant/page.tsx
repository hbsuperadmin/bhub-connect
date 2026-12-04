'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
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
  owner_name?: string | null;
  owner_phone?: string | null;
  tenant_name?: string | null;
  tenant_phone?: string | null;
  doc_status?: string;
  status?: string;
  notes?: string;
  created_at?: string;
}

const PORTFOLIO_STATUS_OPTIONS = [
  'เช่าปกติ',
  'ครบกำหนดแล้วย้ายออก',
  'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)',
  'หลุดจากสต็อก',
] as const;

const ACTIVITY_LOG_TYPES = [
  'ทำสัญญาเช่า',
  'ข้อร้องเรียน',
  'การซ่อมแซม',
  'ออกใบเตือน',
  'ออกหนังสือยกเลิกสัญญา',
  'ข้อพิพาท',
  'ออก TM30',
] as const;

const PC_STATUS_OPTIONS = [
  'AG(PC) ยังทำงานอยู่ (คงสิทธิ์ดูแลต่อ)',
  'AG(PC) ลาออก (ส่งกลับคลังกลางให้ Center ตัดสินใจ)',
] as const;

const OWNER_MODE_PRESETS = [
  'เจ้าของคนเดียว (ฝากเช่าต่อเนื่องกับบริษัท)',
  'เปลี่ยนมือเจ้าของ (ขายผ่าน AG บริษัท / โอนกรรมสิทธิ์แล้ว / ดูแลต่อเนื่อง)',
] as const;

function extractTag(notes: string | undefined | null, labels: string[]): string {
  if (!notes) return '';
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`${escaped}\\s*:?\\s*([^|•\\]\\n]+)`, 'i');
    const match = notes.match(regex);
    if (match && match[1].trim()) return match[1].trim();
  }
  return '';
}

function resolvePortfolioStatus(item: Appointment): string {
  const fromNote = extractTag(item.notes, ['สถานะพอร์ท', 'สถานะห้อง']);
  if (fromNote) return fromNote;
  if (item.status === 'ยกเลิก') return 'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)';
  return 'เช่าปกติ';
}

function getLeaseEndDateFromNotes(notes?: string | null): string {
  if (!notes) return '';
  const match = notes.match(
    /(?:วันสิ้นสุดสัญญา|หมดสัญญา|ครบกำหนดสัญญา)\s*:?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/i
  );
  if (!match) return '';
  const raw = match[1].trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parts = raw.split('/').map(Number);
  if (parts.length === 3) {
    const year = parts[2] > 2400 ? parts[2] - 543 : parts[2];
    return `${String(year).padStart(4, '0')}-${String(parts[1]).padStart(2, '0')}-${String(parts[0]).padStart(2, '0')}`;
  }
  return '';
}

function calculateDaysUntil(isoDateStr: string, referenceIsoDate: string): number | null {
  if (!isoDateStr || !referenceIsoDate) return null;
  const target = new Date(`${isoDateStr}T00:00:00`);
  const base = new Date(`${referenceIsoDate}T00:00:00`);
  if (Number.isNaN(target.getTime()) || Number.isNaN(base.getTime())) return null;
  return Math.round((target.getTime() - base.getTime()) / (1000 * 60 * 60 * 24));
}

function calculateYearsInSystem(startIsoDate?: string | null, referenceIsoDate?: string): string {
  if (!startIsoDate || !referenceIsoDate) return '-';
  const cleanDate = startIsoDate.slice(0, 10);
  const start = new Date(`${cleanDate}T00:00:00`);
  const now = new Date(`${referenceIsoDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(now.getTime())) return '-';
  const diffDays = Math.max(0, Math.round((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  const years = (diffDays / 365).toFixed(1);
  return `${years} ปี (${diffDays} วัน)`;
}

function extractFolderLines(notes?: string | null): string[] {
  if (!notes) return [];
  const matches = Array.from(notes.matchAll(/\[BHub Assistant:\s*([^\]]+)\]/g));
  const lines: string[] = [];
  matches.forEach((m) => {
    m[1]
      .split('|')
      .map((part) => part.trim())
      .filter(Boolean)
      .forEach((entry) => lines.push(entry));
  });
  return lines;
}

export default function BHubAssistantPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState<string>('');
  const [todayStr, setTodayStr] = useState('');

  // ข้อมูลหลักของห้อง (Operation)
  const [zoneLocation, setZoneLocation] = useState('บางซ่อน / เตาปูน');
  const [systemEntryDate, setSystemEntryDate] = useState('');
  const [portfolioStatus, setPortfolioStatus] = useState<string>(PORTFOLIO_STATUS_OPTIONS[0]);

  // ประวัติเจ้าของและผู้เช่า
  const [ownerHistoryNote, setOwnerHistoryNote] = useState<string>(OWNER_MODE_PRESETS[0]);
  const [tenantHistoryNote, setTenantHistoryNote] = useState(
    'ผู้เช่าลำดับ: คุณ A -> คุณ B -> คุณ C -> ผู้เช่ารายใหม่'
  );
  const [newTenantInfo, setNewTenantInfo] = useState('');

  // สิทธิ์ AG(PC) vs คลังกลาง (Center)
  const [pcStatus, setPcStatus] = useState<string>(PC_STATUS_OPTIONS[0]);
  const [centerAssignee, setCenterAssignee] = useState('');

  // ค่าเช่า สัญญา TM30 และประวัติการดูแล
  const [leaseEndInput, setLeaseEndInput] = useState('');
  const [rentDelta, setRentDelta] = useState('');
  const [logType, setLogType] = useState<string>(ACTIVITY_LOG_TYPES[0]);
  const [logDetail, setLogDetail] = useState('');
  const [tm30Ref, setTm30Ref] = useState('');

  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    setTodayStr(`${yyyy}-${mm}-${dd}`);
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('appointments')
        .select('*')
        .order('date', { ascending: false });

      if (!error && data) {
        const rows = data as Appointment[];
        setAppointments(rows);
        if (rows.length > 0) {
          setSelectedId((prev) => prev || rows[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  const filteredRows = useMemo(() => {
    return appointments.filter((item) => {
      const pStatus = resolvePortfolioStatus(item);
      if (statusFilter !== 'ALL' && pStatus !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          (item.project_name || '').toLowerCase().includes(q) ||
          (item.room_no || '').toLowerCase().includes(q) ||
          (item.owner_name || '').toLowerCase().includes(q) ||
          (item.tenant_name || '').toLowerCase().includes(q) ||
          (item.agent_name || '').toLowerCase().includes(q) ||
          (item.ag_pc || '').toLowerCase().includes(q) ||
          (item.ag_fo || '').toLowerCase().includes(q) ||
          (item.field_officer || '').toLowerCase().includes(q) ||
          (item.notes || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [appointments, search, statusFilter]);

  const activeItem = useMemo(() => {
    return (
      filteredRows.find((r) => r.id === selectedId) ||
      filteredRows[0] ||
      appointments.find((r) => r.id === selectedId) ||
      null
    );
  }, [filteredRows, appointments, selectedId]);

  useEffect(() => {
    if (!activeItem) return;
    setPortfolioStatus(resolvePortfolioStatus(activeItem));
    setSystemEntryDate(
      extractTag(activeItem.notes, ['เริ่มเข้าระบบ']) ||
        (activeItem.created_at ? activeItem.created_at.slice(0, 10) : activeItem.date || '')
    );
    setZoneLocation(extractTag(activeItem.notes, ['โซน/ทำเล', 'โซน']) || 'บางซ่อน / เตาปูน');
    setRentDelta(extractTag(activeItem.notes, ['ส่วนต่างค่าเช่า', 'ค่าเช่าเพิ่ม']) || '');
    setTm30Ref(extractTag(activeItem.notes, ['TM30']) || '');
    setLeaseEndInput(getLeaseEndDateFromNotes(activeItem.notes) || '');
    setNewTenantInfo('');
    setLogDetail('');
    setCenterAssignee('');
  }, [activeItem?.id]);

  const summaryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      'เช่าปกติ': 0,
      'ครบกำหนดแล้วย้ายออก': 0,
      'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)': 0,
      'หลุดจากสต็อก': 0,
    };
    appointments.forEach((item) => {
      const st = resolvePortfolioStatus(item);
      if (counts[st] !== undefined) counts[st] += 1;
      else counts['เช่าปกติ'] += 1;
    });
    return counts;
  }, [appointments]);

  const { alert45List, alert30List } = useMemo(() => {
    const list45: Array<{ item: Appointment; daysLeft: number }> = [];
    const list30: Array<{ item: Appointment; daysLeft: number }> = [];

    if (!todayStr) return { alert45List: list45, alert30List: list30 };

    appointments.forEach((item) => {
      if (item.status === 'ยกเลิก') return;
      const endIso = getLeaseEndDateFromNotes(item.notes);
      if (!endIso) return;
      const daysLeft = calculateDaysUntil(endIso, todayStr);
      if (daysLeft === null || daysLeft < 0) return;

      if (daysLeft <= 30) {
        list30.push({ item, daysLeft });
      } else if (daysLeft <= 45) {
        list45.push({ item, daysLeft });
      }
    });

    return { alert45List: list45, alert30List: list30 };
  }, [appointments, todayStr]);

  const folderHistoryLines = useMemo(() => {
    return extractFolderLines(activeItem?.notes);
  }, [activeItem?.notes]);

  const yearsInSystemText = useMemo(() => {
    return calculateYearsInSystem(systemEntryDate, todayStr);
  }, [systemEntryDate, todayStr]);

  const syncSummaryText = useMemo(() => {
    if (!activeItem) return '';
    const ownerText =
      activeItem.owner_name ||
      extractTag(activeItem.notes, ['เจ้าของ', 'ผู้ให้เช่า']) ||
      '-';
    const tenantText =
      activeItem.tenant_name ||
      extractTag(activeItem.notes, ['ผู้เช่า']) ||
      '-';
    const isSingleOwner =
      !ownerHistoryNote.trim() || ownerHistoryNote.includes('เจ้าของคนเดียว');

    const ownerLine = isSingleOwner
      ? `เจ้าของ: ${ownerText} (${activeItem.owner_phone || '-'}) • ${
          ownerHistoryNote.trim() || 'เจ้าของคนเดียว'
        }`
      : `เจ้าของปัจจุบัน: ${ownerText} (${activeItem.owner_phone || '-'}) • ประวัติเจ้าของ: ${ownerHistoryNote.trim()}`;

    return [
      `[BHub Assistant • แฟ้มประวัติห้อง & ส่งต่อ AG เจ้าของเคส]`,
      `ห้อง & ที่ตั้ง: ${activeItem.project_name || '-'} ห้อง ${activeItem.room_no || '-'} • โซน/ทำเล: ${zoneLocation || '-'}`,
      `อายุในระบบ: ${yearsInSystemText} • สถานะห้อง: ${portfolioStatus}`,
      ownerLine,
      `ผู้เช่าปัจจุบัน: ${tenantText} (${activeItem.tenant_phone || '-'})`,
      tenantHistoryNote.trim() ? `ประวัติผู้เช่า: ${tenantHistoryNote.trim()}` : '',
      newTenantInfo.trim() ? `ลูกค้าใหม่/ผู้เช่าแทน: ${newTenantInfo.trim()}` : '',
      `AG(PC): ${activeItem.ag_pc || activeItem.agent_name || '-'} | สถานะ PC: ${pcStatus}`,
      centerAssignee.trim() ? `Center จัดสรรผู้ดูแลต่อ/ผลประโยชน์: ${centerAssignee.trim()}` : '',
      `AG(FO): ${activeItem.ag_fo || '-'} | ผู้ตรวจห้อง/ภาคสนาม: ${activeItem.field_officer || 'รอรับงาน'}`,
      leaseEndInput.trim() ? `วันสิ้นสุดสัญญา: ${leaseEndInput.trim()}` : '',
      rentDelta.trim() ? `ค่าเช่าเพิ่ม/วิเคราะห์ทำเล: ${rentDelta.trim()}` : '',
      tm30Ref.trim() ? `อ้างอิง TM30: ${tm30Ref.trim()}` : '',
      logDetail.trim() ? `ประวัติ [${logType}]: ${logDetail.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, [
    activeItem,
    zoneLocation,
    yearsInSystemText,
    portfolioStatus,
    ownerHistoryNote,
    tenantHistoryNote,
    newTenantInfo,
    pcStatus,
    centerAssignee,
    leaseEndInput,
    rentDelta,
    tm30Ref,
    logType,
    logDetail,
  ]);

  async function handleSaveFolderRecord(e: React.FormEvent) {
    e.preventDefault();
    if (!activeItem) return;
    setSaving(true);
    setMessage(null);

    try {
      const stamp = new Date().toLocaleDateString('th-TH');
      const entries = [
        `สถานะพอร์ท: ${portfolioStatus}`,
        zoneLocation.trim() ? `โซน/ทำเล: ${zoneLocation.trim()}` : '',
        systemEntryDate.trim() ? `เริ่มเข้าระบบ: ${systemEntryDate.trim()}` : '',
        `สถานะ PC: ${pcStatus}`,
        centerAssignee.trim() ? `ผู้รับช่วงดูแล (Center): ${centerAssignee.trim()}` : '',
        ownerHistoryNote.trim() ? `ประวัติเจ้าของ: ${ownerHistoryNote.trim()}` : '',
        tenantHistoryNote.trim() ? `ประวัติผู้เช่า: ${tenantHistoryNote.trim()}` : '',
        newTenantInfo.trim() ? `ลูกค้าใหม่: ${newTenantInfo.trim()}` : '',
        leaseEndInput.trim() ? `วันสิ้นสุดสัญญา: ${leaseEndInput.trim()}` : '',
        rentDelta.trim() ? `ส่วนต่างค่าเช่า: ${rentDelta.trim()}` : '',
        tm30Ref.trim() ? `TM30: ${tm30Ref.trim()}` : '',
        logDetail.trim() ? `${logType} (${stamp}): ${logDetail.trim()}` : '',
      ].filter(Boolean);

      const nextNotes = `${String(activeItem.notes || '').trim()}\n[BHub Assistant: ${entries.join(' | ')}]`.trim();

      const { error } = await supabase
        .from('appointments')
        .update({ notes: nextNotes })
        .eq('id', activeItem.id);

      if (error) throw error;

      setAppointments((prev) =>
        prev.map((row) =>
          row.id === activeItem.id ? { ...row, notes: nextNotes } : row
        )
      );
      setMessage('บันทึกลงแฟ้มประวัติห้องเรียบร้อยแล้ว');
    } catch (err: any) {
      setMessage(err?.message || 'บันทึกข้อมูลไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  function handleCopySyncText() {
    if (!syncSummaryText) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(syncSummaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-slate-900 p-4 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="bg-[#0B2545] text-white p-6 rounded-2xl border-b-4 border-[#E89D25] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-[#F5B041]">
              BHub Assistant • แฟ้มประวัติห้อง (มุมมองฝ่าย Operation)
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-1">
              แฟ้มประวัติห้อง (BHub Assistant)
            </h1>
            <p className="text-xs text-sky-100/85 mt-1">
              ยึดตัวห้อง โซน/ทำเล และอายุในระบบเป็นหลัก เชื่อมผู้เช่า เจ้าของ (คนเดียวหรือเปลี่ยนมือ) AG(PC/FO) ผู้ตรวจห้อง และเตือนต่อสัญญา 45/30 วัน
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15"
            >
              ← กลับหน้า Dashboard
            </Link>
            <button
              type="button"
              onClick={loadData}
              className="px-4 py-2 rounded-xl bg-[#2596BE] hover:bg-[#1E7FA2] text-white text-xs font-bold cursor-pointer"
            >
              รีเฟรชแฟ้ม
            </button>
          </div>
        </div>

        {/* สรุปสถานะพอร์ท 4 กลุ่ม */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {PORTFOLIO_STATUS_OPTIONS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(statusFilter === st ? 'ALL' : st)}
              className={`text-left p-4 rounded-2xl bg-white border transition cursor-pointer ${
                statusFilter === st
                  ? 'border-[#0B2545] ring-2 ring-[#2596BE]/30'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-xs font-semibold text-slate-600 truncate">{st}</div>
              <div className="text-2xl font-extrabold text-[#0B2545] mt-1">
                {summaryCounts[st] ?? 0}
              </div>
            </button>
          ))}
        </div>

        {/* แจ้งเตือนต่อสัญญา 45 วัน และ 30 วัน ส่งกลับให้ AG เจ้าของเคส */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="text-sm font-extrabold text-[#0B2545]">
            แจ้งเตือนเคสต่อสัญญาเช่าที่ต้องติดต่อล่วงหน้า 45 วัน และ 30 วัน (ส่งกลับให้ AG เจ้าของเคส)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2">
              <div className="font-bold text-[#0B2545]">
                ล่วงหน้า 45 วัน ({alert45List.length} เคส)
              </div>
              {alert45List.length === 0 ? (
                <div className="text-slate-500">ไม่มีเคสในระยะ 31–45 วัน</div>
              ) : (
                alert45List.map(({ item, daysLeft }) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-lg bg-white border border-sky-200 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-[#0B2545]">
                        {item.project_name} ห้อง {item.room_no}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        AG: {item.ag_pc || item.agent_name || '-'} • เหลืออีก {daysLeft} วัน
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="px-2.5 py-1 rounded bg-sky-100 hover:bg-sky-200 text-[#0B2545] font-bold cursor-pointer"
                    >
                      เปิดแฟ้ม
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-300 space-y-2">
              <div className="font-bold text-amber-950">
                ล่วงหน้า 30 วัน ({alert30List.length} เคส)
              </div>
              {alert30List.length === 0 ? (
                <div className="text-slate-500">ไม่มีเคสในระยะไม่เกิน 30 วัน</div>
              ) : (
                alert30List.map(({ item, daysLeft }) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-lg bg-white border border-amber-300 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-[#0B2545]">
                        {item.project_name} ห้อง {item.room_no}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        AG: {item.ag_pc || item.agent_name || '-'} • เหลืออีก {daysLeft} วัน
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="px-2.5 py-1 rounded bg-amber-200 hover:bg-amber-300 text-[#0B2545] font-bold cursor-pointer"
                    >
                      เปิดแฟ้ม
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ค้นหาและกรองสถานะ */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาโครงการ, เลขห้อง (เช่น 973/031), ชื่อเจ้าของ/ผู้เช่า, AG (PC/FO), ผู้ตรวจห้อง..."
            className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F4F8FC] text-sm"
          />
          {statusFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0B2545] cursor-pointer"
            >
              แสดงทุกสถานะ
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* สารบัญแฟ้มประวัติห้อง */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-[#0B2545] text-white text-xs font-bold">
              สารบัญแฟ้มประวัติห้อง ({filteredRows.length})
            </div>
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">กำลังโหลดข้อมูล...</div>
            ) : filteredRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">ไม่พบแฟ้มที่ค้นหา</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[75vh] overflow-y-auto">
                {filteredRows.map((row) => {
                  const isSel = activeItem?.id === row.id;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => setSelectedId(row.id)}
                      className={`w-full text-left p-3.5 transition cursor-pointer ${
                        isSel ? 'bg-sky-50 border-l-4 border-l-[#2596BE]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold text-sm text-[#0B2545]">
                        {row.project_name || '-'} • ห้อง {row.room_no || '-'}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        สถานะ: <strong>{resolvePortfolioStatus(row)}</strong> • นัด {row.date || '-'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        PC: {row.ag_pc || row.agent_name || '-'} | FO: {row.ag_fo || '-'} | ตรวจ: {row.field_officer || '-'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* รายละเอียดแฟ้มห้องที่เลือก */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
            {!activeItem ? (
              <div className="py-12 text-center text-xs text-slate-500">
                เลือกแฟ้มห้องทางซ้ายเพื่อเปิดดูและบันทึกข้อมูล
              </div>
            ) : (
              <>
                <div className="border-b border-slate-200 pb-4 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#2596BE]">
                      แฟ้มประวัติห้อง • โซน/ทำเล: {zoneLocation || '-'} • อยู่ในระบบ: {yearsInSystemText}
                    </div>
                    <h2 className="text-lg font-extrabold text-[#0B2545] mt-0.5">
                      {activeItem.project_name || '-'} (ห้อง {activeItem.room_no || '-'})
                    </h2>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-100 text-[#0B2545]">
                    {resolvePortfolioStatus(activeItem)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F4F8FC] p-4 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-slate-500">เจ้าของ:</span>{' '}
                    <strong className="text-[#0B2545]">
                      {activeItem.owner_name || extractTag(activeItem.notes, ['เจ้าของ']) || '-'}
                    </strong>{' '}
                    ({activeItem.owner_phone || '-'})
                  </div>
                  <div>
                    <span className="text-slate-500">ผู้เช่า:</span>{' '}
                    <strong className="text-[#0B2545]">
                      {activeItem.tenant_name || extractTag(activeItem.notes, ['ผู้เช่า']) || '-'}
                    </strong>{' '}
                    ({activeItem.tenant_phone || '-'})
                  </div>
                  <div>
                    <span className="text-slate-500">AG (PC / FO):</span>{' '}
                    <strong className="text-[#0B2545]">
                      {activeItem.ag_pc || activeItem.agent_name || '-'} / {activeItem.ag_fo || '-'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">ผู้ตรวจห้อง / ภาคสนาม:</span>{' '}
                    <strong className="text-[#0B2545]">
                      {activeItem.field_officer || 'รอรับงาน'}
                    </strong>
                  </div>
                </div>

                <form onSubmit={handleSaveFolderRecord} className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        โซน / ทำเลที่ตั้งห้อง
                      </label>
                      <input
                        type="text"
                        value={zoneLocation}
                        onChange={(e) => setZoneLocation(e.target.value)}
                        placeholder="เช่น บางซ่อน / รัชวิภา"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        วันที่เริ่มเข้าสู่ระบบ
                      </label>
                      <input
                        type="date"
                        value={systemEntryDate}
                        onChange={(e) => setSystemEntryDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        สถานะห้องในพอร์ท
                      </label>
                      <select
                        value={portfolioStatus}
                        onChange={(e) => setPortfolioStatus(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                      >
                        {PORTFOLIO_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="font-bold text-[#0B2545]">
                          สถานะเจ้าของ (คนเดียวหรือเปลี่ยนมือ)
                        </label>
                        <select
                          value={
                            ownerHistoryNote.includes('เจ้าของคนเดียว')
                              ? OWNER_MODE_PRESETS[0]
                              : OWNER_MODE_PRESETS[1]
                          }
                          onChange={(e) => {
                            if (e.target.value === OWNER_MODE_PRESETS[0]) {
                              setOwnerHistoryNote(OWNER_MODE_PRESETS[0]);
                            } else {
                              setOwnerHistoryNote(
                                'เจ้าของคนที่ 1: คุณจ๋า -> ขายผ่าน AG บริษัท / โอนกรรมสิทธิ์ -> เจ้าของปัจจุบัน: คุณ SSS (ดูแลต่อเนื่อง)'
                              );
                            }
                          }}
                          className="px-2 py-0.5 rounded border border-slate-300 bg-slate-50 text-[11px]"
                        >
                          <option value={OWNER_MODE_PRESETS[0]}>เจ้าของคนเดียว</option>
                          <option value={OWNER_MODE_PRESETS[1]}>เปลี่ยนมือเจ้าของ</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={ownerHistoryNote}
                        onChange={(e) => setOwnerHistoryNote(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        ประวัติผู้เช่าตามลำดับ (A, B, C / รายใหม่)
                      </label>
                      <input
                        type="text"
                        value={tenantHistoryNote}
                        onChange={(e) => setTenantHistoryNote(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        สถานะ AG(PC) และกติกาสิทธิ์
                      </label>
                      <select
                        value={pcStatus}
                        onChange={(e) => setPcStatus(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                      >
                        {PC_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        ผู้ดูแลต่อ / ผลประโยชน์ (กรณี PC ลาออกให้ Center เลือก)
                      </label>
                      <input
                        type="text"
                        value={centerAssignee}
                        onChange={(e) => setCenterAssignee(e.target.value)}
                        placeholder="ระบุชื่อ AG/ทีม ที่ Center ตัดสินใจ"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        ลูกค้าใหม่ (กรณียกเลิก/หาคนใหม่)
                      </label>
                      <input
                        type="text"
                        value={newTenantInfo}
                        onChange={(e) => setNewTenantInfo(e.target.value)}
                        placeholder="ชื่อ-เบอร์โทรผู้เช่าใหม่"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        วันสิ้นสุดสัญญา (เตือน 45/30 วัน)
                      </label>
                      <input
                        type="date"
                        value={leaseEndInput}
                        onChange={(e) => setLeaseEndInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        ค่าเช่าเพิ่ม / วิเคราะห์ทำเลโซน
                      </label>
                      <input
                        type="text"
                        value={rentDelta}
                        onChange={(e) => setRentDelta(e.target.value)}
                        placeholder="เช่น +1,500 บาท/เดือน"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        ประเภทประวัติการดูแล
                      </label>
                      <select
                        value={logType}
                        onChange={(e) => setLogType(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                      >
                        {ACTIVITY_LOG_TYPES.map((tp) => (
                          <option key={tp} value={tp}>
                            {tp}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        ข้อมูลออก TM30 / จุดอ้างอิงรหัสผ่าน
                      </label>
                      <input
                        type="text"
                        value={tm30Ref}
                        onChange={(e) => setTm30Ref(e.target.value)}
                        placeholder="อ้างอิง TM30 หรือจุดเก็บรหัส"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        รายละเอียดการดูแลลูกค้า
                      </label>
                      <input
                        type="text"
                        value={logDetail}
                        onChange={(e) => setLogDetail(e.target.value)}
                        placeholder="เช่น ตรวจห้อง, ซ่อมแอร์, ออกใบเตือน..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0B2545]">
                        สรุปชุดข้อมูลพร้อมส่งต่อให้ AG เจ้าของเคส / B-Tenancy
                      </span>
                      <button
                        type="button"
                        onClick={handleCopySyncText}
                        className="px-3 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-[#0B2545] font-bold border border-[#E89D25] cursor-pointer"
                      >
                        {copied ? 'คัดลอกแล้ว' : 'คัดลอกสรุปส่ง AG'}
                      </button>
                    </div>
                    <textarea
                      rows={6}
                      readOnly
                      value={syncSummaryText}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-[#0B2545]">
                      รายการที่บันทึกไว้ในแฟ้มประวัติห้อง:
                    </div>
                    {folderHistoryLines.length === 0 ? (
                      <div className="text-slate-500">
                        {activeItem.notes || 'ยังไม่มีประวัติเพิ่มเติม'}
                      </div>
                    ) : (
                      <ul className="space-y-1 list-disc pl-5 text-slate-700">
                        {folderHistoryLines.map((line, idx) => (
                          <li key={`${line}-${idx}`}>{line}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {message && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-[#0B2545] font-bold">
                      {message}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'กำลังบันทึก...' : 'บันทึกลงแฟ้มประวัติห้อง'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
