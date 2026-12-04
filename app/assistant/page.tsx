'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '../../src/utils/supabase';

interface BHubUnit {
  id: string;
  bhub_code: string;
  project_name: string;
  zone_location?: string | null;
  room_no: string;
  floor_no?: string | null;
  system_entry_date?: string | null;
  portfolio_status: string;
  current_owner_name?: string | null;
  current_owner_phone?: string | null;
  owner_mode?: string | null;
  current_tenant_name?: string | null;
  current_tenant_phone?: string | null;
  current_rent?: number | null;
  latest_lease_end?: string | null;
  ag_pc?: string | null;
  ag_fo?: string | null;
  field_inspector?: string | null;
  pc_status: string;
  center_assignee?: string | null;
  tm30_ref?: string | null;
}

interface LeaseHistoryRow {
  id: string;
  unit_id?: string | null;
  bhub_code: string;
  room_no: string;
  lease_type: string;
  contract_date?: string | null;
  lease_start_date?: string | null;
  lease_end_date?: string | null;
  prev_rent?: number | null;
  new_rent?: number | null;
  rent_diff_amount?: number | null;
  owner_in_period?: string | null;
  tenant_in_period?: string | null;
  ref_contact?: string | null;
  ag_case_owner?: string | null;
  remarks?: string | null;
  created_at?: string;
}

interface UnitCareLogRow {
  id: string;
  unit_id?: string | null;
  bhub_code: string;
  room_no: string;
  event_date: string;
  category: string;
  inspector_or_staff?: string | null;
  ag_pc_snapshot?: string | null;
  tm30_or_access_ref?: string | null;
  photo_before_handover?: string | null;
  handover_date?: string | null;
  return_date?: string | null;
  photo_after_return?: string | null;
  detail_summary?: string | null;
  created_at?: string;
}

const PORTFOLIO_STATUS_OPTIONS = [
  'เช่าปกติ',
  'ครบกำหนดแล้วย้ายออก',
  'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)',
  'หลุดจากสต็อก',
] as const;

const PC_STATUS_OPTIONS = [
  'ยังทำงานอยู่',
  'ลาออก (ส่งคลังกลาง)',
] as const;

const OWNER_MODE_OPTIONS = [
  'เจ้าของคนเดียว',
  'เปลี่ยนมือเจ้าของ',
] as const;

const LEASE_TYPE_OPTIONS = [
  'สัญญาปีที่ 1',
  'ต่อสัญญาปีที่ 2',
  'ต่อสัญญาปีที่ 3',
  'ต่อสัญญาปีที่ 4',
  'ต่อสัญญาปีที่ 5',
  'เปลี่ยนผู้เช่าใหม่',
  'เปลี่ยนเจ้าของ + หาผู้เช่าใหม่',
] as const;

const CARE_CATEGORY_OPTIONS = [
  'ทำสัญญาเช่า',
  'ส่งมอบห้อง',
  'รับห้องคืน',
  'ข้อร้องเรียน',
  'การซ่อมแซม',
  'ออกใบเตือน',
  'ออกหนังสือยกเลิกสัญญา',
  'ข้อพิพาท',
  'ออก TM30',
] as const;

function calculateDaysUntil(isoDateStr?: string | null, referenceIsoDate?: string): number | null {
  if (!isoDateStr || !referenceIsoDate) return null;
  const cleanDate = isoDateStr.slice(0, 10);
  const target = new Date(`${cleanDate}T00:00:00`);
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
  return `${(diffDays / 365).toFixed(1)} ปี (${diffDays} วัน)`;
}

function formatMoney(val?: number | null): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '-';
  return `${Number(val).toLocaleString('th-TH')} บาท`;
}

export default function BHubAssistantPage() {
  const [units, setUnits] = useState<BHubUnit[]>([]);
  const [leaseHistory, setLeaseHistory] = useState<LeaseHistoryRow[]>([]);
  const [careLogs, setCareLogs] = useState<UnitCareLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [todayStr, setTodayStr] = useState('');

  // ฟอร์มอัปเดตสถานะห้องและสิทธิ์ AG/Center (bhub_units)
  const [portfolioStatus, setPortfolioStatus] = useState<string>(PORTFOLIO_STATUS_OPTIONS[0]);
  const [ownerMode, setOwnerMode] = useState<string>(OWNER_MODE_OPTIONS[0]);
  const [currentOwnerName, setCurrentOwnerName] = useState('');
  const [currentOwnerPhone, setCurrentOwnerPhone] = useState('');
  const [currentTenantName, setCurrentTenantName] = useState('');
  const [currentTenantPhone, setCurrentTenantPhone] = useState('');
  const [currentRent, setCurrentRent] = useState<string>('');
  const [latestLeaseEnd, setLatestLeaseEnd] = useState<string>('');
  const [pcStatus, setPcStatus] = useState<string>(PC_STATUS_OPTIONS[0]);
  const [centerAssignee, setCenterAssignee] = useState('');
  const [tm30Ref, setTm30Ref] = useState('');
  const [savingUnit, setSavingUnit] = useState(false);

  // ฟอร์มเพิ่มประวัติรอบสัญญา / เปลี่ยนเจ้าของหรือผู้เช่า (bhub_lease_history)
  const [leaseType, setLeaseType] = useState<string>(LEASE_TYPE_OPTIONS[0]);
  const [contractDate, setContractDate] = useState('');
  const [leaseStartDate, setLeaseStartDate] = useState('');
  const [leaseEndDate, setLeaseEndDate] = useState('');
  const [prevRent, setPrevRent] = useState<string>('');
  const [newRent, setNewRent] = useState<string>('');
  const [ownerInPeriod, setOwnerInPeriod] = useState('');
  const [tenantInPeriod, setTenantInPeriod] = useState('');
  const [refContact, setRefContact] = useState('');
  const [leaseRemarks, setLeaseRemarks] = useState('');
  const [savingLease, setSavingLease] = useState(false);

  // ฟอร์มเพิ่มประวัติการดูแล / ส่งมอบ / ซ่อม / ใบเตือน / TM30 (bhub_unit_care_logs)
  const [eventDate, setEventDate] = useState('');
  const [careCategory, setCareCategory] = useState<string>(CARE_CATEGORY_OPTIONS[0]);
  const [inspectorOrStaff, setInspectorOrStaff] = useState('');
  const [careTm30Ref, setCareTm30Ref] = useState('');
  const [handoverDate, setHandoverDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [photoBefore, setPhotoBefore] = useState('');
  const [photoAfter, setPhotoAfter] = useState('');
  const [detailSummary, setDetailSummary] = useState('');
  const [savingCare, setSavingCare] = useState(false);

  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const todayIso = `${yyyy}-${mm}-${dd}`;
    setTodayStr(todayIso);
    setEventDate(todayIso);
    loadAllTables();
  }, []);

  async function loadAllTables() {
    setLoading(true);
    try {
      const [{ data: unitRows, error: unitErr }, { data: leaseRows }, { data: careRows }] =
        await Promise.all([
          supabase.from('bhub_units').select('*').order('bhub_code', { ascending: true }),
          supabase
            .from('bhub_lease_history')
            .select('*')
            .order('created_at', { ascending: false }),
          supabase
            .from('bhub_unit_care_logs')
            .select('*')
            .order('event_date', { ascending: false }),
        ]);

      if (!unitErr && unitRows) {
        const list = unitRows as BHubUnit[];
        setUnits(list);
        if (list.length > 0) {
          setSelectedUnitId((prev) => prev || list[0].id);
        }
      }
      if (leaseRows) setLeaseHistory(leaseRows as LeaseHistoryRow[]);
      if (careRows) setCareLogs(careRows as UnitCareLogRow[]);
    } finally {
      setLoading(false);
    }
  }

  const filteredUnits = useMemo(() => {
    return units.filter((u) => {
      if (statusFilter !== 'ALL' && u.portfolio_status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          (u.bhub_code || '').toLowerCase().includes(q) ||
          (u.project_name || '').toLowerCase().includes(q) ||
          (u.zone_location || '').toLowerCase().includes(q) ||
          (u.room_no || '').toLowerCase().includes(q) ||
          (u.current_owner_name || '').toLowerCase().includes(q) ||
          (u.current_tenant_name || '').toLowerCase().includes(q) ||
          (u.ag_pc || '').toLowerCase().includes(q) ||
          (u.ag_fo || '').toLowerCase().includes(q) ||
          (u.field_inspector || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [units, search, statusFilter]);

  const activeUnit = useMemo(() => {
    return (
      filteredUnits.find((u) => u.id === selectedUnitId) ||
      filteredUnits[0] ||
      units.find((u) => u.id === selectedUnitId) ||
      null
    );
  }, [filteredUnits, units, selectedUnitId]);

  useEffect(() => {
    if (!activeUnit) return;
    setPortfolioStatus(activeUnit.portfolio_status || PORTFOLIO_STATUS_OPTIONS[0]);
    setOwnerMode(activeUnit.owner_mode || OWNER_MODE_OPTIONS[0]);
    setCurrentOwnerName(activeUnit.current_owner_name || '');
    setCurrentOwnerPhone(activeUnit.current_owner_phone || '');
    setCurrentTenantName(activeUnit.current_tenant_name || '');
    setCurrentTenantPhone(activeUnit.current_tenant_phone || '');
    setCurrentRent(
      activeUnit.current_rent !== null && activeUnit.current_rent !== undefined
        ? String(activeUnit.current_rent)
        : ''
    );
    setLatestLeaseEnd(activeUnit.latest_lease_end || '');
    setPcStatus(activeUnit.pc_status || PC_STATUS_OPTIONS[0]);
    setCenterAssignee(activeUnit.center_assignee || '');
    setTm30Ref(activeUnit.tm30_ref || '');

    setOwnerInPeriod(activeUnit.current_owner_name || '');
    setTenantInPeriod(activeUnit.current_tenant_name || '');
    setPrevRent(
      activeUnit.current_rent !== null && activeUnit.current_rent !== undefined
        ? String(activeUnit.current_rent)
        : ''
    );
    setNewRent('');
    setLeaseRemarks('');
    setCareTm30Ref(activeUnit.tm30_ref || '');
    setInspectorOrStaff(activeUnit.field_inspector || '');
    setDetailSummary('');
    setHandoverDate('');
    setReturnDate('');
    setPhotoBefore('');
    setPhotoAfter('');
  }, [activeUnit?.id]);

  const activeUnitLeases = useMemo(() => {
    if (!activeUnit) return [];
    return leaseHistory.filter(
      (r) => r.unit_id === activeUnit.id || r.bhub_code === activeUnit.bhub_code
    );
  }, [leaseHistory, activeUnit]);

  const activeUnitCareLogs = useMemo(() => {
    if (!activeUnit) return [];
    return careLogs.filter(
      (r) => r.unit_id === activeUnit.id || r.bhub_code === activeUnit.bhub_code
    );
  }, [careLogs, activeUnit]);

  const summaryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      'เช่าปกติ': 0,
      'ครบกำหนดแล้วย้ายออก': 0,
      'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)': 0,
      'หลุดจากสต็อก': 0,
    };
    units.forEach((u) => {
      if (counts[u.portfolio_status] !== undefined) counts[u.portfolio_status] += 1;
      else counts['เช่าปกติ'] += 1;
    });
    return counts;
  }, [units]);

  const { alert45List, alert30List } = useMemo(() => {
    const list45: Array<{ unit: BHubUnit; daysLeft: number }> = [];
    const list30: Array<{ unit: BHubUnit; daysLeft: number }> = [];
    if (!todayStr) return { alert45List: list45, alert30List: list30 };

    units.forEach((u) => {
      if (u.portfolio_status === 'หลุดจากสต็อก') return;
      const daysLeft = calculateDaysUntil(u.latest_lease_end, todayStr);
      if (daysLeft === null || daysLeft < 0) return;
      if (daysLeft <= 30) list30.push({ unit: u, daysLeft });
      else if (daysLeft <= 45) list45.push({ unit: u, daysLeft });
    });

    return { alert45List: list45, alert30List: list30 };
  }, [units, todayStr]);

  const agSummaryText = useMemo(() => {
    if (!activeUnit) return '';
    const yearsStr = calculateYearsInSystem(activeUnit.system_entry_date, todayStr);
    const daysLeft = calculateDaysUntil(activeUnit.latest_lease_end, todayStr);
    const recentCare = activeUnitCareLogs
      .slice(0, 3)
      .map((c) => `- [${c.event_date}] ${c.category}: ${c.detail_summary || '-'} (${c.inspector_or_staff || '-'})`)
      .join('\n');

    return [
      `[BHub Assistant • แฟ้มประวัติห้อง & ส่งกลับ AG เจ้าของเคส]`,
      `รหัส BHub: ${activeUnit.bhub_code} | ${activeUnit.project_name} ห้อง ${activeUnit.room_no}${
        activeUnit.floor_no ? ` ชั้น ${activeUnit.floor_no}` : ''
      }`,
      `โซน/ทำเล: ${activeUnit.zone_location || '-'} | อยู่ในระบบ: ${yearsStr}`,
      `สถานะห้อง: ${portfolioStatus} | ค่าเช่าปัจจุบัน: ${formatMoney(Number(currentRent || 0))}`,
      `เจ้าของ: ${currentOwnerName || '-'} (${currentOwnerPhone || '-'}) • ${ownerMode}`,
      `ผู้เช่า: ${currentTenantName || '-'} (${currentTenantPhone || '-'})`,
      `AG(PC): ${activeUnit.ag_pc || '-'} (สถานะ: ${pcStatus})${
        centerAssignee.trim() ? ` -> Center จัดสรร: ${centerAssignee.trim()}` : ''
      } | AG(FO): ${activeUnit.ag_fo || '-'} | ผู้ตรวจห้อง: ${activeUnit.field_inspector || '-'}`,
      latestLeaseEnd
        ? `วันสิ้นสุดสัญญา: ${latestLeaseEnd}${daysLeft !== null ? ` (เหลืออีก ${daysLeft} วัน)` : ''}`
        : '',
      tm30Ref.trim() ? `TM30 / รหัสอ้างอิง: ${tm30Ref.trim()}` : '',
      recentCare ? `ประวัติการดูแลล่าสุดโดย BHub Assistant:\n${recentCare}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, [
    activeUnit,
    todayStr,
    activeUnitCareLogs,
    portfolioStatus,
    currentRent,
    currentOwnerName,
    currentOwnerPhone,
    ownerMode,
    currentTenantName,
    currentTenantPhone,
    pcStatus,
    centerAssignee,
    latestLeaseEnd,
    tm30Ref,
  ]);

  async function handleSaveUnitSnapshot(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUnit) return;
    setSavingUnit(true);
    setStatusMessage(null);

    try {
      const rentNumber = currentRent.trim() === '' ? null : Number(currentRent);
      const payload = {
        portfolio_status: portfolioStatus,
        owner_mode: ownerMode,
        current_owner_name: currentOwnerName.trim() || null,
        current_owner_phone: currentOwnerPhone.trim() || null,
        current_tenant_name: currentTenantName.trim() || null,
        current_tenant_phone: currentTenantPhone.trim() || null,
        current_rent: rentNumber,
        latest_lease_end: latestLeaseEnd || null,
        pc_status: pcStatus,
        center_assignee: centerAssignee.trim() || null,
        tm30_ref: tm30Ref.trim() || null,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from('bhub_units')
        .update(payload)
        .eq('id', activeUnit.id)
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setUnits((prev) => prev.map((u) => (u.id === activeUnit.id ? (data as BHubUnit) : u)));
      }
      setStatusMessage('อัปเดตทะเบียนห้องและสถานะปัจจุบันเรียบร้อยแล้ว');
    } catch (err: any) {
      setStatusMessage(err?.message || 'อัปเดตข้อมูลห้องไม่สำเร็จ');
    } finally {
      setSavingUnit(false);
    }
  }

  async function handleAddLeaseHistory(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUnit) return;
    setSavingLease(true);
    setStatusMessage(null);

    try {
      const prevNum = prevRent.trim() === '' ? 0 : Number(prevRent);
      const newNum = newRent.trim() === '' ? prevNum : Number(newRent);

      const { data, error } = await supabase
        .from('bhub_lease_history')
        .insert([
          {
            unit_id: activeUnit.id,
            bhub_code: activeUnit.bhub_code,
            room_no: activeUnit.room_no,
            lease_type: leaseType,
            contract_date: contractDate || null,
            lease_start_date: leaseStartDate || null,
            lease_end_date: leaseEndDate || null,
            prev_rent: prevNum,
            new_rent: newNum,
            owner_in_period: ownerInPeriod.trim() || null,
            tenant_in_period: tenantInPeriod.trim() || null,
            ref_contact: refContact.trim() || null,
            ag_case_owner:
              pcStatus === 'ลาออก (ส่งคลังกลาง)' && centerAssignee.trim()
                ? `${activeUnit.ag_pc || '-'} (ลาออก) -> ${centerAssignee.trim()}`
                : activeUnit.ag_pc || activeUnit.ag_fo || null,
            remarks: leaseRemarks.trim() || null,
          },
        ])
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setLeaseHistory((prev) => [data as LeaseHistoryRow, ...prev]);
      }

      // อัปเดตค่าเช่าล่าสุดและวันสิ้นสุดสัญญาในทะเบียนห้องอัตโนมัติ
      const unitUpdate: Record<string, any> = {
        current_rent: newNum,
        updated_at: new Date().toISOString(),
      };
      if (leaseEndDate) unitUpdate.latest_lease_end = leaseEndDate;
      if (tenantInPeriod.trim()) unitUpdate.current_tenant_name = tenantInPeriod.trim();

      const { data: updatedUnit } = await supabase
        .from('bhub_units')
        .update(unitUpdate)
        .eq('id', activeUnit.id)
        .select('*')
        .single();

      if (updatedUnit) {
        setUnits((prev) =>
          prev.map((u) => (u.id === activeUnit.id ? (updatedUnit as BHubUnit) : u))
        );
        setCurrentRent(String(newNum));
        if (leaseEndDate) setLatestLeaseEnd(leaseEndDate);
      }

      setLeaseRemarks('');
      setStatusMessage('บันทึกรอบสัญญาและประวัติการเปลี่ยนมือลงตารางประวัติเรียบร้อยแล้ว');
    } catch (err: any) {
      setStatusMessage(err?.message || 'บันทึกประวัติรอบสัญญาไม่สำเร็จ');
    } finally {
      setSavingLease(false);
    }
  }

  async function handleAddCareLog(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUnit) return;
    setSavingCare(true);
    setStatusMessage(null);

    try {
      const { data, error } = await supabase
        .from('bhub_unit_care_logs')
        .insert([
          {
            unit_id: activeUnit.id,
            bhub_code: activeUnit.bhub_code,
            room_no: activeUnit.room_no,
            event_date: eventDate || todayStr,
            category: careCategory,
            inspector_or_staff: inspectorOrStaff.trim() || null,
            ag_pc_snapshot: `${activeUnit.ag_pc || '-'} (${pcStatus})`,
            tm30_or_access_ref: careTm30Ref.trim() || null,
            handover_date: handoverDate || null,
            return_date: returnDate || null,
            photo_before_handover: photoBefore.trim() || null,
            photo_after_return: photoAfter.trim() || null,
            detail_summary: detailSummary.trim() || null,
          },
        ])
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setCareLogs((prev) => [data as UnitCareLogRow, ...prev]);
      }

      setDetailSummary('');
      setStatusMessage('บันทึกประวัติการดูแล / ส่งมอบ / ซ่อม / TM30 เรียบร้อยแล้ว');
    } catch (err: any) {
      setStatusMessage(err?.message || 'บันทึกประวัติการดูแลไม่สำเร็จ');
    } finally {
      setSavingCare(false);
    }
  }

  function handleCopySummary() {
    if (!agSummaryText) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(agSummaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-slate-900 p-4 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* ส่วนหัว */}
        <div className="bg-[#0B2545] text-white p-6 rounded-2xl border-b-4 border-[#E89D25] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-[#F5B041]">
              BHub Assistant • แฟ้มประวัติห้อง (เชื่อมต่อ Supabase 3 ตาราง)
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-1">
              แฟ้มประวัติห้อง (BHub Assistant)
            </h1>
            <p className="text-xs text-sky-100/85 mt-1">
              เชื่อม bhub_units, bhub_lease_history และ bhub_unit_care_logs • เตือนต่อสัญญา 45/30 วัน • กติกา AG(PC) อยู่ vs ลาออกส่งคลังกลางให้ Center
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
              onClick={loadAllTables}
              className="px-4 py-2 rounded-xl bg-[#2596BE] hover:bg-[#1E7FA2] text-white text-xs font-bold cursor-pointer"
            >
              รีเฟรชข้อมูล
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
            เคสต่อสัญญาเช่าที่ต้องติดต่อล่วงหน้า 45 วัน และ 30 วัน (ส่งกลับให้ AG เจ้าของเคส)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2">
              <div className="font-bold text-[#0B2545]">
                ล่วงหน้า 45 วัน ({alert45List.length} เคส)
              </div>
              {alert45List.length === 0 ? (
                <div className="text-slate-500">ไม่มีเคสในระยะ 31–45 วัน</div>
              ) : (
                alert45List.map(({ unit, daysLeft }) => (
                  <div
                    key={unit.id}
                    className="p-2.5 rounded-lg bg-white border border-sky-200 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-[#0B2545]">
                        [{unit.bhub_code}] {unit.project_name} ห้อง {unit.room_no}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        AG(PC): {unit.ag_pc || '-'} ({unit.pc_status}) • เหลืออีก {daysLeft} วัน
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedUnitId(unit.id)}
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
                alert30List.map(({ unit, daysLeft }) => (
                  <div
                    key={unit.id}
                    className="p-2.5 rounded-lg bg-white border border-amber-300 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-[#0B2545]">
                        [{unit.bhub_code}] {unit.project_name} ห้อง {unit.room_no}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        AG(PC): {unit.ag_pc || '-'} ({unit.pc_status}) • เหลืออีก {daysLeft} วัน
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedUnitId(unit.id)}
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
            placeholder="ค้นหารหัส BHub (เช่น 973/031, 973/283), โครงการ, โซน, เลขห้อง, เจ้าของ, ผู้เช่า, AG..."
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

        {statusMessage && (
          <div className="px-4 py-3 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-[#0B2545]">
            {statusMessage}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* สารบัญแฟ้มห้อง */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-[#0B2545] text-white text-xs font-bold">
              สารบัญแฟ้มห้อง ({filteredUnits.length})
            </div>
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">กำลังโหลดข้อมูล...</div>
            ) : filteredUnits.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                ยังไม่มีข้อมูลในตาราง bhub_units หรือไม่พบรายการที่ค้นหา
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[80vh] overflow-y-auto">
                {filteredUnits.map((u) => {
                  const isSel = activeUnit?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setSelectedUnitId(u.id)}
                      className={`w-full text-left p-3.5 transition cursor-pointer ${
                        isSel ? 'bg-sky-50 border-l-4 border-l-[#2596BE]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold text-sm text-[#0B2545]">
                        [{u.bhub_code}] {u.project_name} • ห้อง {u.room_no}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        สถานะ: <strong>{u.portfolio_status}</strong> • ค่าเช่า {formatMoney(u.current_rent)}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        PC: {u.ag_pc || '-'} ({u.pc_status}) • โซน: {u.zone_location || '-'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* เนื้อหาแฟ้มประวัติห้อง */}
          <div className="lg:col-span-8 space-y-6">
            {!activeUnit ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-500">
                เลือกแฟ้มห้องทางซ้ายเพื่อดูและบันทึกข้อมูล
              </div>
            ) : (
              <>
                {/* 1. สถานะปัจจุบัน & กติกา AG(PC) / คลังกลาง */}
                <form
                  onSubmit={handleSaveUnitSnapshot}
                  className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 text-xs"
                >
                  <div className="border-b border-slate-200 pb-3 flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#2596BE]">
                        รหัส {activeUnit.bhub_code} • โซน/ทำเล: {activeUnit.zone_location || '-'} • อยู่ในระบบ: {calculateYearsInSystem(activeUnit.system_entry_date, todayStr)}
                      </div>
                      <h2 className="text-lg font-extrabold text-[#0B2545] mt-0.5">
                        {activeUnit.project_name} (ห้อง {activeUnit.room_no}
                        {activeUnit.floor_no ? ` ชั้น ${activeUnit.floor_no}` : ''})
                      </h2>
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-100 text-[#0B2545]">
                      {portfolioStatus}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">สถานะห้องในพอร์ท</label>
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

                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">รูปแบบเจ้าของ</label>
                      <select
                        value={ownerMode}
                        onChange={(e) => setOwnerMode(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                      >
                        {OWNER_MODE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">สถานะ AG(PC)</label>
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
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">เจ้าของปัจจุบัน</label>
                      <input
                        type="text"
                        value={currentOwnerName}
                        onChange={(e) => setCurrentOwnerName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">เบอร์เจ้าของ</label>
                      <input
                        type="text"
                        value={currentOwnerPhone}
                        onChange={(e) => setCurrentOwnerPhone(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">ผู้เช่าปัจจุบัน</label>
                      <input
                        type="text"
                        value={currentTenantName}
                        onChange={(e) => setCurrentTenantName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">เบอร์ผู้เช่า</label>
                      <input
                        type="text"
                        value={currentTenantPhone}
                        onChange={(e) => setCurrentTenantPhone(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">ค่าเช่าปัจจุบัน (บาท)</label>
                      <input
                        type="number"
                        value={currentRent}
                        onChange={(e) => setCurrentRent(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">วันสิ้นสุดสัญญาล่าสุด</label>
                      <input
                        type="date"
                        value={latestLeaseEnd}
                        onChange={(e) => setLatestLeaseEnd(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        Center จัดสรรผู้ดูแลต่อ/ผลประโยชน์
                      </label>
                      <input
                        type="text"
                        value={centerAssignee}
                        onChange={(e) => setCenterAssignee(e.target.value)}
                        placeholder="กรอกเมื่อ AG(PC) ลาออก"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-[#0B2545] mb-1">
                      TM30 / จุดอ้างอิงรหัสผ่าน
                    </label>
                    <input
                      type="text"
                      value={tm30Ref}
                      onChange={(e) => setTm30Ref(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingUnit}
                      className="px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {savingUnit ? 'กำลังบันทึก...' : 'อัปเดตสถานะห้องล่าสุด'}
                    </button>
                  </div>
                </form>

                {/* 2. เพิ่มประวัติรอบสัญญา / การเปลี่ยนมือ (bhub_lease_history) */}
                <form
                  onSubmit={handleAddLeaseHistory}
                  className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 text-xs"
                >
                  <div className="font-extrabold text-sm text-[#0B2545]">
                    เพิ่มประวัติรอบสัญญา / เปลี่ยนเจ้าของหรือผู้เช่า (ไม่ทับของเดิม)
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">ประเภทสัญญา / เหตุการณ์</label>
                      <select
                        value={leaseType}
                        onChange={(e) => setLeaseType(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                      >
                        {LEASE_TYPE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">ค่าเช่าเดิม (บาท)</label>
                      <input
                        type="number"
                        value={prevRent}
                        onChange={(e) => setPrevRent(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">ค่าเช่าใหม่ (บาท)</label>
                      <input
                        type="number"
                        value={newRent}
                        onChange={(e) => setNewRent(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">วันทำสัญญา / วันโอน</label>
                      <input
                        type="date"
                        value={contractDate}
                        onChange={(e) => setContractDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">วันเริ่มสัญญา</label>
                      <input
                        type="date"
                        value={leaseStartDate}
                        onChange={(e) => setLeaseStartDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">วันสิ้นสุดสัญญา</label>
                      <input
                        type="date"
                        value={leaseEndDate}
                        onChange={(e) => setLeaseEndDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        เจ้าของช่วงนี้ / ลำดับการเปลี่ยนมือ
                      </label>
                      <input
                        type="text"
                        value={ownerInPeriod}
                        onChange={(e) => setOwnerInPeriod(e.target.value)}
                        placeholder="เช่น คุณจ๋า -> ขายผ่าน AG -> คุณ SSS"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">
                        ผู้เช่าช่วงนี้ / ลำดับผู้เช่า (A, B, C)
                      </label>
                      <input
                        type="text"
                        value={tenantInPeriod}
                        onChange={(e) => setTenantInPeriod(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">บุคคลอ้างอิง</label>
                      <input
                        type="text"
                        value={refContact}
                        onChange={(e) => setRefContact(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">หมายเหตุรอบสัญญา</label>
                      <input
                        type="text"
                        value={leaseRemarks}
                        onChange={(e) => setLeaseRemarks(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingLease}
                      className="px-4 py-2 rounded-xl bg-[#2596BE] hover:bg-[#1E7FA2] text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {savingLease ? 'กำลังบันทึก...' : 'เพิ่มประวัติรอบสัญญา'}
                    </button>
                  </div>

                  {activeUnitLeases.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 space-y-2">
                      <div className="font-bold text-[#0B2545]">
                        ประวัติรอบสัญญาที่บันทึกไว้ ({activeUnitLeases.length} รายการ):
                      </div>
                      {activeUnitLeases.map((lh) => (
                        <div
                          key={lh.id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                        >
                          <div className="font-bold text-[#0B2545]">
                            {lh.lease_type} • ค่าเช่า {formatMoney(lh.new_rent)} (ส่วนต่าง{' '}
                            {lh.rent_diff_amount !== null && lh.rent_diff_amount !== undefined
                              ? `${Number(lh.rent_diff_amount) >= 0 ? '+' : ''}${Number(
                                  lh.rent_diff_amount
                                ).toLocaleString('th-TH')} บาท`
                              : '-'}
                            )
                          </div>
                          <div className="text-slate-600">
                            เจ้าของ: {lh.owner_in_period || '-'} • ผู้เช่า: {lh.tenant_in_period || '-'} • สัญญา{' '}
                            {lh.lease_start_date || '-'} ถึง {lh.lease_end_date || '-'}
                          </div>
                          {lh.remarks && <div className="text-slate-500">{lh.remarks}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </form>

                {/* 3. ประวัติการดูแล / ส่งมอบ / ซ่อม / ใบเตือน / TM30 (bhub_unit_care_logs) */}
                <form
                  onSubmit={handleAddCareLog}
                  className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 text-xs"
                >
                  <div className="font-extrabold text-sm text-[#0B2545]">
                    แฟ้มดูแลและส่งมอบห้อง (ซ่อมแซม / ร้องเรียน / ใบเตือน / ยกเลิก / ข้อพิพาท / TM30)
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">วันที่เกิดเหตุการณ์</label>
                      <input
                        type="date"
                        value={eventDate}
                        onChange={(e) => setEventDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">หมวดการดูแล</label>
                      <select
                        value={careCategory}
                        onChange={(e) => setCareCategory(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                      >
                        {CARE_CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">ผู้ตรวจห้อง / ผู้รับผิดชอบ</label>
                      <input
                        type="text"
                        value={inspectorOrStaff}
                        onChange={(e) => setInspectorOrStaff(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">วันที่ส่งมอบห้อง</label>
                      <input
                        type="date"
                        value={handoverDate}
                        onChange={(e) => setHandoverDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">วันที่รับห้องคืน</label>
                      <input
                        type="date"
                        value={returnDate}
                        onChange={(e) => setReturnDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">ลิงก์รูปก่อนส่งมอบห้อง</label>
                      <input
                        type="text"
                        value={photoBefore}
                        onChange={(e) => setPhotoBefore(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">ลิงก์รูปรับห้องคืน</label>
                      <input
                        type="text"
                        value={photoAfter}
                        onChange={(e) => setPhotoAfter(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-[#0B2545] mb-1">อ้างอิง TM30 / รหัสผ่าน</label>
                      <input
                        type="text"
                        value={careTm30Ref}
                        onChange={(e) => setCareTm30Ref(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-[#0B2545] mb-1">
                        รายละเอียดการดูแลลูกค้า (ให้ AG เจ้าของเคสเห็นว่า BHub ช่วยอะไรไปแล้วบ้าง)
                      </label>
                      <input
                        type="text"
                        value={detailSummary}
                        onChange={(e) => setDetailSummary(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingCare}
                      className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {savingCare ? 'กำลังบันทึก...' : 'เพิ่มประวัติการดูแล'}
                    </button>
                  </div>

                  {activeUnitCareLogs.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 space-y-2">
                      <div className="font-bold text-[#0B2545]">
                        ประวัติการดูแลและส่งมอบที่บันทึกไว้ ({activeUnitCareLogs.length} รายการ):
                      </div>
                      {activeUnitCareLogs.map((cl) => (
                        <div
                          key={cl.id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                        >
                          <div className="font-bold text-[#0B2545]">
                            [{cl.event_date}] {cl.category} • ผู้ดูแล/ตรวจ: {cl.inspector_or_staff || '-'}
                          </div>
                          {cl.detail_summary && <div className="text-slate-700">{cl.detail_summary}</div>}
                          <div className="text-[11px] text-slate-500">
                            {cl.ag_pc_snapshot ? `PC: ${cl.ag_pc_snapshot} • ` : ''}
                            {cl.tm30_or_access_ref ? `TM30: ${cl.tm30_or_access_ref} • ` : ''}
                            {cl.handover_date ? `ส่งมอบ: ${cl.handover_date} • ` : ''}
                            {cl.return_date ? `รับคืน: ${cl.return_date}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </form>

                {/* 4. ชุดข้อความสรุปพร้อมคัดลอกส่งให้ AG เจ้าของเคส */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0B2545]">
                      สรุปข้อมูลสำหรับส่งกลับให้ AG เจ้าของเคส (รวมเตือน 45/30 วัน และประวัติการดูแล)
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="px-3 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-[#0B2545] font-bold border border-[#E89D25] cursor-pointer"
                    >
                      {copied ? 'คัดลอกแล้ว' : 'คัดลอกสรุปส่ง AG'}
                    </button>
                  </div>
                  <textarea
                    rows={7}
                    readOnly
                    value={agSummaryText}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
