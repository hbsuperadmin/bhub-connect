'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '../../src/utils/supabase';

interface BHubUnit {
  id: string;
  bhub_code: string;
  project_name: string;
  project_name_raw?: string | null;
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

interface EmployeeRecord {
  display_name?: string | null;
  thai_nickname?: string | null;
  aliases?: string[] | null;
  employment_status?: string | null;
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
  source_tag?: string;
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
  source_tag?: string;
  created_at?: string;
}

interface SalesInvoiceRow {
  id: string;
  invoice_no: string;
  invoice_date?: string | null;
  customer_name?: string | null;
  project_raw?: string | null;
  project_normalized?: string | null;
  room_no?: string | null;
  deal_type?: string | null;
  sales_person_raw?: string | null;
  normalized_ag_name?: string | null;
  gross_amount?: number | null;
  net_amount?: number | null;
  payment_status?: string | null;
  remarks?: string | null;
  matched_unit_id?: string | null;
}

const PORTFOLIO_STATUS_OPTIONS = [
  'เช่าปกติ',
  'ครบกำหนดแล้วย้ายออก',
  'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)',
  'หลุดจากสต็อก',
] as const;

const PC_STATUS_OPTIONS = ['ยังทำงานอยู่', 'ลาออก (ส่งคลังกลาง)'] as const;
const OWNER_MODE_OPTIONS = ['เจ้าของคนเดียว', 'เปลี่ยนมือเจ้าของ'] as const;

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
  return `${Number(val).toLocaleString('th-TH')} ฿`;
}

function getStatusBadgeStyle(status: string): string {
  switch (status) {
    case 'เช่าปกติ':
      return 'bg-emerald-100/90 text-emerald-800 border-emerald-300';
    case 'ครบกำหนดแล้วย้ายออก':
      return 'bg-slate-200/80 text-slate-800 border-slate-300';
    case 'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case 'หลุดจากสต็อก':
      return 'bg-rose-100 text-rose-800 border-rose-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function getStatusSelectStyle(status: string): string {
  switch (status) {
    case 'เช่าปกติ':
      return 'bg-emerald-50 text-emerald-900 border-emerald-300 font-bold';
    case 'ครบกำหนดแล้วย้ายออก':
      return 'bg-slate-100 text-slate-800 border-slate-300 font-bold';
    case 'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)':
      return 'bg-amber-50 text-amber-900 border-amber-300 font-bold';
    case 'หลุดจากสต็อก':
      return 'bg-rose-50 text-rose-900 border-rose-300 font-bold';
    default:
      return 'bg-slate-50 text-slate-800 border-slate-200 font-semibold';
  }
}

function isInvoiceForUnit(inv: SalesInvoiceRow, unit: BHubUnit): boolean {
  if (inv.matched_unit_id && inv.matched_unit_id === unit.id) return true;
  const invRoom = (inv.room_no || '').trim().toLowerCase();
  const unitRoom = (unit.room_no || '').trim().toLowerCase();
  if (!invRoom || !unitRoom || invRoom !== unitRoom) return false;

  const invProj = `${inv.project_normalized || ''} ${inv.project_raw || ''}`.toLowerCase();
  const unitProj = (unit.project_name || '').toLowerCase();

  // ป้องกันการชนข้ามกันระหว่าง "พระราม 3" กับ "รัชวิภา"
  const unitIsRama3 = /พระราม\s*3|ริเวอร์ฟร้อนท์|riverfront/i.test(unitProj);
  const invIsRama3 = /พระราม\s*3|ริเวอร์ฟร้อนท์|riverfront/i.test(invProj);
  if (unitIsRama3 !== invIsRama3) return false;

  if (!unitProj) return true;

  const unitTokens = unitProj
    .replace(/คอนโด|โครงการ|อาคาร|ตึก|เรสซิเดนซ์|ยู\s*ดี\s*ไลท์|ยูดีไลท์/gi, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  if (unitTokens.length === 0) return true;
  return unitTokens.some((tok) => invProj.includes(tok));
}

export default function BHubAssistantPage() {
  const [units, setUnits] = useState<BHubUnit[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [resignedNamesSet, setResignedNamesSet] = useState<Set<string>>(new Set());
  const [leaseHistory, setLeaseHistory] = useState<LeaseHistoryRow[]>([]);
  const [careLogs, setCareLogs] = useState<UnitCareLogRow[]>([]);
  const [salesInvoices, setSalesInvoices] = useState<SalesInvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [employeeFilter, setEmployeeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [monthField, setMonthField] = useState<'LEASE_END' | 'ENTRY_DATE'>('LEASE_END');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [todayStr, setTodayStr] = useState('');

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'LEASES' | 'CARE'>('OVERVIEW');
  const [showAlertsDrawer, setShowAlertsDrawer] = useState(false);
  const [showAddLeaseForm, setShowAddLeaseForm] = useState(false);
  const [showAddCareForm, setShowAddCareForm] = useState(false);

  const [projectNameInput, setProjectNameInput] = useState('');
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
      const [
        { data: unitRows, error: unitErr },
        { data: leaseRows },
        { data: careRows },
        { data: invRows },
        { data: empRows },
      ] = await Promise.all([
        supabase.from('bhub_units').select('*').order('bhub_code', { ascending: true }),
        supabase
          .from('bhub_lease_history')
          .select('*')
          .order('lease_start_date', { ascending: false }),
        supabase
          .from('bhub_unit_care_logs')
          .select('*')
          .order('event_date', { ascending: false }),
        supabase
          .from('bhub_sales_invoices')
          .select('*')
          .order('invoice_date', { ascending: false }),
        supabase
          .from('bhub_employees')
          .select('display_name, thai_nickname, aliases, employment_status'),
      ]);

      const empList = (empRows || []) as EmployeeRecord[];
      setEmployees(empList);

      const resignedSet = new Set<string>();
      empList.forEach((emp) => {
        if (emp.employment_status === 'ลาออก') {
          if (emp.display_name) resignedSet.add(String(emp.display_name).trim().toLowerCase());
          if (emp.thai_nickname) resignedSet.add(String(emp.thai_nickname).trim().toLowerCase());
          (emp.aliases || []).forEach((al) => {
            if (al) resignedSet.add(String(al).trim().toLowerCase());
          });
        }
      });
      setResignedNamesSet(resignedSet);

      if (!unitErr && unitRows) {
        const list = (unitRows as BHubUnit[]).map((u) => {
          const agKey = (u.ag_pc || '').trim().toLowerCase();
          const isResigned =
            u.pc_status === 'ลาออก (ส่งคลังกลาง)' || (agKey && resignedSet.has(agKey));
          return {
            ...u,
            pc_status: isResigned ? 'ลาออก (ส่งคลังกลาง)' : u.pc_status || 'ยังทำงานอยู่',
          };
        });
        setUnits(list);
        if (list.length > 0) {
          setSelectedUnitId((prev) => prev || list[0].id);
        }
      }
      if (leaseRows) setLeaseHistory(leaseRows as LeaseHistoryRow[]);
      if (careRows) setCareLogs(careRows as UnitCareLogRow[]);
      if (invRows) setSalesInvoices(invRows as SalesInvoiceRow[]);
    } finally {
      setLoading(false);
    }
  }

  const availableProjects = useMemo(() => {
    const set = new Set<string>([
      'ยู ดีไลท์ เรสซิเดนซ์ ริเวอร์ฟร้อนท์ พระราม 3',
      'ยู ดีไลท์ รัชวิภา',
    ]);
    units.forEach((u) => {
      const p = (u.project_name || '').trim();
      if (p) set.add(p);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [units]);

  const availableEmployees = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((emp) => {
      if (emp.display_name && emp.display_name.trim()) set.add(emp.display_name.trim());
      if (emp.thai_nickname && emp.thai_nickname.trim()) set.add(emp.thai_nickname.trim());
    });
    units.forEach((u) => {
      if (u.ag_pc && u.ag_pc.trim()) set.add(u.ag_pc.trim());
      if (u.ag_fo && u.ag_fo.trim()) set.add(u.ag_fo.trim());
      if (u.field_inspector && u.field_inspector.trim()) set.add(u.field_inspector.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [employees, units]);

  const employeeNameGroups = useMemo(() => {
    const groups: string[][] = [];
    employees.forEach((emp) => {
      const names = [
        emp.display_name || '',
        emp.thai_nickname || '',
        ...(emp.aliases || []),
      ]
        .map((n) => String(n).trim().toLowerCase())
        .filter(Boolean);
      if (names.length > 0) {
        groups.push(Array.from(new Set(names)));
      }
    });
    return groups;
  }, [employees]);

  function matchesEmployeeQuery(unit: BHubUnit, rawQuery: string): boolean {
    const q = rawQuery.trim().toLowerCase();
    if (!q) return true;

    const unitStaffFields = [
      unit.ag_pc || '',
      unit.ag_fo || '',
      unit.field_inspector || '',
      unit.center_assignee || '',
    ].map((s) => s.toLowerCase());

    if (unitStaffFields.some((f) => f.includes(q))) {
      return true;
    }

    for (const grp of employeeNameGroups) {
      if (grp.some((alias) => alias.includes(q))) {
        if (grp.some((alias) => unitStaffFields.some((f) => f.includes(alias)))) {
          return true;
        }
      }
    }

    return false;
  }

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    units.forEach((u) => {
      if (u.latest_lease_end && u.latest_lease_end.length >= 7) {
        set.add(u.latest_lease_end.slice(0, 7));
      }
      if (u.system_entry_date && u.system_entry_date.length >= 7) {
        set.add(u.system_entry_date.slice(0, 7));
      }
    });
    return Array.from(set).sort().reverse();
  }, [units]);

  const filteredUnits = useMemo(() => {
    return units.filter((u) => {
      if (statusFilter !== 'ALL' && u.portfolio_status !== statusFilter) return false;

      if (projectFilter !== 'ALL') {
        const uProj = (u.project_name || '').trim().toLowerCase();
        if (uProj !== projectFilter.trim().toLowerCase()) return false;
      }

      if (employeeFilter !== 'ALL') {
        if (!matchesEmployeeQuery(u, employeeFilter)) return false;
      }

      if (monthFilter.trim()) {
        const targetField =
          monthField === 'LEASE_END' ? u.latest_lease_end : u.system_entry_date;
        if (!targetField || !targetField.startsWith(monthFilter.trim())) {
          return false;
        }
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const basicMatch =
          (u.bhub_code || '').toLowerCase().includes(q) ||
          (u.project_name || '').toLowerCase().includes(q) ||
          (u.zone_location || '').toLowerCase().includes(q) ||
          (u.room_no || '').toLowerCase().includes(q) ||
          (u.current_owner_name || '').toLowerCase().includes(q) ||
          (u.current_tenant_name || '').toLowerCase().includes(q) ||
          (u.latest_lease_end || '').toLowerCase().includes(q);

        if (!basicMatch && !matchesEmployeeQuery(u, q)) {
          return false;
        }
      }
      return true;
    });
  }, [
    units,
    search,
    projectFilter,
    employeeFilter,
    statusFilter,
    monthFilter,
    monthField,
    employeeNameGroups,
  ]);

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
    setProjectNameInput(activeUnit.project_name || '');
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

    const agKey = (activeUnit.ag_pc || '').trim().toLowerCase();
    const isResigned =
      activeUnit.pc_status === 'ลาออก (ส่งคลังกลาง)' || (agKey && resignedNamesSet.has(agKey));
    setPcStatus(isResigned ? 'ลาออก (ส่งคลังกลาง)' : 'ยังทำงานอยู่');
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
    setShowAddLeaseForm(false);
    setShowAddCareForm(false);
  }, [activeUnit?.id, resignedNamesSet]);

  const handoverRecommendation = useMemo(() => {
    if (!activeUnit) return null;

    const agKey = (activeUnit.ag_pc || '').trim().toLowerCase();
    const isResigned =
      pcStatus === 'ลาออก (ส่งคลังกลาง)' || (agKey && resignedNamesSet.has(agKey));

    if (!isResigned) return null;

    const activeAgCountMap = new Map<string, number>();
    units.forEach((u) => {
      const candidate = (u.ag_pc || '').trim();
      const cKey = candidate.toLowerCase();
      if (!candidate || resignedNamesSet.has(cKey)) return;
      if (u.portfolio_status === 'เช่าปกติ') {
        const sameProjOrZone =
          u.project_name === activeUnit.project_name ||
          (activeUnit.zone_location && u.zone_location === activeUnit.zone_location);
        if (sameProjOrZone) {
          activeAgCountMap.set(candidate, (activeAgCountMap.get(candidate) || 0) + 1);
        }
      }
    });

    const topActiveAg =
      Array.from(activeAgCountMap.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      'Center (ทีมดูแลกลาง)';

    const reasons: string[] = [];
    if (activeUnit.ag_pc) {
      reasons.push(`ผู้ดูแลเดิม (${activeUnit.ag_pc}) อยู่ในสถานะลาออก/พ้นหน้าที่`);
    } else {
      reasons.push('ห้องยังไม่มีผู้ดูแลหลักในระบบ');
    }

    if (portfolioStatus === 'เช่าปกติ') {
      reasons.push('ห้องยังอยู่ในสถานะเช่าปกติ มีฐานค่าเช่าและต้องดูแลต่อเนื่อง');
    } else if (portfolioStatus === 'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)') {
      reasons.push('เป็นเคสยกเลิก/มีปัญหาที่กำลังหาลูกค้าใหม่ ต้องเร่งประสานต่อทันที');
    } else if (portfolioStatus === 'ครบกำหนดแล้วย้ายออก') {
      reasons.push('ครบกำหนดย้ายออกแล้ว ต้องติดตามตรวจรับห้อง คืนเงินประกัน และหาผู้เช่ารอบใหม่');
    }

    const daysLeft = calculateDaysUntil(latestLeaseEnd || activeUnit.latest_lease_end, todayStr);
    if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 60) {
      reasons.push(`สัญญาจะครบกำหนดในอีก ${daysLeft} วัน`);
    }

    const notes: string[] = [];
    if (
      (currentTenantName || '').includes(',') ||
      (currentTenantName || '').includes('และ') ||
      ((currentTenantName || '').includes('คุณ') &&
        (currentTenantName || '').split('คุณ').length > 2)
    ) {
      notes.push(
        'ช่องผู้เช่าปัจจุบันมีหลายชื่อ — ควรแยกชื่อผู้เช่าหลักและผู้ร่วมเช่าให้ชัดเจนก่อนส่งต่อ'
      );
    }
    if (!currentOwnerPhone) {
      notes.push(
        'ยังไม่พบเบอร์ติดต่อเจ้าของในแฟ้ม — ควรตรวจเบอร์เจ้าของจากสัญญาหรือใบแจ้งหนี้ก่อนโทร'
      );
    }
    if (!tm30Ref || tm30Ref.includes('ยังไม่ได้')) {
      notes.push('ข้อมูล TM30 / รหัสผ่านยังไม่ได้บันทึกหรือยังไม่สมบูรณ์');
    }

    return {
      suggestedAssignee: topActiveAg,
      reasons,
      notes,
    };
  }, [
    activeUnit,
    pcStatus,
    resignedNamesSet,
    units,
    portfolioStatus,
    latestLeaseEnd,
    todayStr,
    currentTenantName,
    currentOwnerPhone,
    tm30Ref,
  ]);

  function handlePcStatusChange(nextStatus: string) {
    setPcStatus(nextStatus);
    if (nextStatus === 'ลาออก (ส่งคลังกลาง)' && !centerAssignee.trim() && handoverRecommendation) {
      setCenterAssignee(handoverRecommendation.suggestedAssignee);
    }
  }

  const activeUnitLeases = useMemo(() => {
    if (!activeUnit) return [];
    const directRows = leaseHistory
      .filter((r) => r.unit_id === activeUnit.id || r.bhub_code === activeUnit.bhub_code)
      .map((r) => ({ ...r, source_tag: r.source_tag || 'ประวัติรอบสัญญาในระบบ' }));

    const existingInvRefs = new Set(
      directRows
        .map((r) => {
          const m = (r.remarks || '').match(/INV\d+/i);
          return m ? m[0].toUpperCase() : '';
        })
        .filter(Boolean)
    );

    const invoiceLeaseRows: LeaseHistoryRow[] = salesInvoices
      .filter(
        (inv) =>
          inv.payment_status === 'เก็บเงินแล้ว' &&
          ['เช่าใหม่', 'ต่อสัญญา', 'ซื้อ-ขาย'].includes(inv.deal_type || '') &&
          isInvoiceForUnit(inv, activeUnit) &&
          !existingInvRefs.has(inv.invoice_no.toUpperCase())
      )
      .map((inv) => ({
        id: `inv-lease-${inv.id}`,
        unit_id: activeUnit.id,
        bhub_code: activeUnit.bhub_code,
        room_no: activeUnit.room_no,
        lease_type: `${inv.deal_type || 'เช่าใหม่'} (ใบแจ้งหนี้ ${inv.invoice_no})`,
        contract_date: inv.invoice_date || null,
        lease_start_date: inv.invoice_date || null,
        lease_end_date: null,
        prev_rent: inv.gross_amount ?? null,
        new_rent: inv.net_amount ?? inv.gross_amount ?? null,
        rent_diff_amount: 0,
        owner_in_period: activeUnit.current_owner_name || null,
        tenant_in_period: inv.customer_name || null,
        ref_contact: inv.invoice_no,
        ag_case_owner: inv.normalized_ag_name || inv.sales_person_raw || null,
        remarks: inv.remarks || `อ้างอิงเลขที่ ${inv.invoice_no}`,
        source_tag: 'รายงานใบแจ้งหนี้ (เก็บเงินแล้ว)',
      }));

    return [...directRows, ...invoiceLeaseRows];
  }, [leaseHistory, salesInvoices, activeUnit]);

  const activeUnitCareLogs = useMemo(() => {
    if (!activeUnit) return [];
    const directCare = careLogs
      .filter((r) => r.unit_id === activeUnit.id || r.bhub_code === activeUnit.bhub_code)
      .map((r) => ({ ...r, source_tag: r.source_tag || 'บันทึกการดูแลหน้างาน' }));

    const invoiceCareRows: UnitCareLogRow[] = salesInvoices
      .filter(
        (inv) =>
          isInvoiceForUnit(inv, activeUnit) &&
          Boolean((inv.remarks && inv.remarks.trim()) || inv.payment_status === 'ยกเลิก')
      )
      .map((inv) => {
        const remarkText = (inv.remarks || '').trim();
        const isRepairOrCost =
          /ซ่อม|แอร์|ม่าน|แม่บ้าน|ฟูก|กลอน|ไฟ|ทำความสะอาด|กรมที่ดิน/i.test(remarkText);
        const isDirectOwner = /เจ้าของ|โอนตรง|ชำระผ่านบัญชีเจ้าของ/i.test(remarkText);
        const category =
          inv.payment_status === 'ยกเลิก'
            ? 'ยกเลิก / คืนเงินหรือยึดมัดจำ (ใบแจ้งหนี้)'
            : isRepairOrCost
            ? 'ค่าใช้จ่าย / ซ่อมแซม / ดูแลห้อง'
            : isDirectOwner
            ? 'การชำระเงินผ่านบัญชีเจ้าของโดยตรง'
            : `บันทึกจากใบแจ้งหนี้ ${inv.invoice_no}`;

        return {
          id: `inv-care-${inv.id}`,
          unit_id: activeUnit.id,
          bhub_code: activeUnit.bhub_code,
          room_no: activeUnit.room_no,
          event_date: inv.invoice_date || todayStr || '-',
          category,
          inspector_or_staff: inv.normalized_ag_name || inv.sales_person_raw || '-',
          ag_pc_snapshot: inv.invoice_no,
          detail_summary:
            remarkText ||
            `สถานะใบแจ้งหนี้ ${inv.invoice_no}: ${inv.payment_status || '-'} (${formatMoney(
              inv.net_amount ?? inv.gross_amount
            )})`,
          source_tag: `ใบแจ้งหนี้ ${inv.invoice_no}`,
        };
      });

    return [...directCare, ...invoiceCareRows];
  }, [careLogs, salesInvoices, activeUnit, todayStr]);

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
      .map((c) => `- [${c.event_date}] ${c.category}: ${c.detail_summary || '-'}`)
      .join('\n');

    return [
      `[BHub Assistant • แฟ้มประวัติห้อง & ส่งกลับ AG เจ้าของเคส]`,
      `โครงการ: ${projectNameInput.trim() || activeUnit.project_name} | ห้อง ${activeUnit.room_no}${
        activeUnit.floor_no ? ` ชั้น ${activeUnit.floor_no}` : ''
      }`,
      `โซน: ${activeUnit.zone_location || '-'} | อยู่ในระบบ: ${yearsStr}`,
      `สถานะ: ${portfolioStatus} | ค่าเช่าปัจจุบัน: ${formatMoney(Number(currentRent || 0))}`,
      `เจ้าของ: ${currentOwnerName || '-'} (${currentOwnerPhone || '-'}) • ${ownerMode}`,
      `ผู้เช่า: ${currentTenantName || '-'} (${currentTenantPhone || '-'})`,
      `AG(PC): ${activeUnit.ag_pc || '-'} (${pcStatus})${
        centerAssignee.trim() ? ` -> Center จัดสรร: ${centerAssignee.trim()}` : ''
      }`,
      latestLeaseEnd
        ? `วันสิ้นสุดสัญญา: ${latestLeaseEnd}${daysLeft !== null ? ` (เหลืออีก ${daysLeft} วัน)` : ''}`
        : '',
      recentCare ? `ประวัติการดูแลล่าสุดโดย BHub:\n${recentCare}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, [
    activeUnit,
    projectNameInput,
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
  ]);

  async function handleSaveUnitSnapshot(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUnit) return;
    setSavingUnit(true);
    setStatusMessage(null);

    try {
      const rentNumber = currentRent.trim() === '' ? null : Number(currentRent);
      const effectiveAssignee =
        pcStatus === 'ลาออก (ส่งคลังกลาง)'
          ? centerAssignee.trim() ||
            handoverRecommendation?.suggestedAssignee ||
            'Center (ทีมดูแลกลาง)'
          : centerAssignee.trim() || null;

      const cleanProjectName = projectNameInput.trim() || activeUnit.project_name;

      const payload = {
        project_name: cleanProjectName,
        project_name_raw: activeUnit.project_name_raw || activeUnit.project_name,
        portfolio_status: portfolioStatus,
        owner_mode: ownerMode,
        current_owner_name: currentOwnerName.trim() || null,
        current_owner_phone: currentOwnerPhone.trim() || null,
        current_tenant_name: currentTenantName.trim() || null,
        current_tenant_phone: currentTenantPhone.trim() || null,
        current_rent: rentNumber,
        latest_lease_end: latestLeaseEnd || null,
        pc_status: pcStatus,
        center_assignee: effectiveAssignee,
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
        setCenterAssignee(effectiveAssignee || '');
        setUnits((prev) => prev.map((u) => (u.id === activeUnit.id ? (data as BHubUnit) : u)));
      }
      setStatusMessage('บันทึกการอัปเดตข้อมูลและชื่อโครงการเรียบร้อยแล้ว');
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
      setShowAddLeaseForm(false);
      setStatusMessage('เพิ่มประวัติรอบสัญญาใหม่เรียบร้อยแล้ว');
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
      setShowAddCareForm(false);
      setStatusMessage('เพิ่มบันทึกการดูแลเรียบร้อยแล้ว');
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

  const totalAlerts = alert30List.length + alert45List.length;
  const hasAnyFilter =
    Boolean(search.trim()) ||
    projectFilter !== 'ALL' ||
    employeeFilter !== 'ALL' ||
    Boolean(monthFilter);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 antialiased">
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-2.5 h-8 rounded-full bg-[#0B2545]" />
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#0B2545] tracking-tight">
                แฟ้มประวัติห้อง (BHub Assistant)
              </h1>
              <p className="text-xs text-slate-500">
                ฐานข้อมูลพอร์ทห้องเช่า • ประวัติสัญญา • บันทึกการดูแลหลังการเช่า
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowAlertsDrawer((prev) => !prev)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center gap-2 ${
                totalAlerts > 0
                  ? 'bg-amber-50/90 border-amber-200 text-amber-900 hover:bg-amber-100/80'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>🔔 เคสใกล้หมดสัญญา 45/30 วัน</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[11px] font-bold">
                {totalAlerts}
              </span>
            </button>

            <button
              type="button"
              onClick={loadAllTables}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              รีเฟรช
            </button>

            <Link
              href="/employees"
              className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold transition"
            >
              👥 พนักงาน & สถานะ
            </Link>

            <Link
              href="/executive"
              className="px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 hover:bg-sky-100 text-sky-900 text-xs font-semibold transition"
            >
              📊 ภาพรวมผู้บริหาร
            </Link>

            <Link
              href="/"
              className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white text-xs font-semibold transition"
            >
              ← Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              statusFilter === 'ALL'
                ? 'bg-[#0B2545] text-white border-[#0B2545]'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            ทั้งหมด ({units.length})
          </button>
          {PORTFOLIO_STATUS_OPTIONS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(statusFilter === st ? 'ALL' : st)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#0B2545] text-white border-[#0B2545]'
                  : `${getStatusBadgeStyle(st)} hover:opacity-90`
              }`}
            >
              {st} ({summaryCounts[st] ?? 0})
            </button>
          ))}
        </div>

        {showAlertsDrawer && (
          <div className="bg-white rounded-2xl border border-amber-200/80 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-slate-800">
                รายการห้องใกล้ครบสัญญา (คลิก &quot;เปิดแฟ้ม&quot; เพื่อส่งข้อมูลต่อให้ AG เจ้าของเคส)
              </div>
              <button
                type="button"
                onClick={() => setShowAlertsDrawer(false)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                ปิดหน้าต่างนี้ ✕
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-amber-50/40 border border-amber-200/70 space-y-2.5">
                <div className="font-bold text-amber-900">
                  เร่งด่วน: เหลือไม่เกิน 30 วัน ({alert30List.length} เคส)
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {alert30List.length === 0 ? (
                    <div className="text-slate-400">ไม่มีเคสในระยะนี้</div>
                  ) : (
                    alert30List.map(({ unit, daysLeft }) => (
                      <div
                        key={unit.id}
                        className="p-2.5 rounded-lg bg-white border border-amber-100 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">
                            {unit.project_name} • ห้อง {unit.room_no}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            PC: {unit.ag_pc || '-'} • เหลืออีก{' '}
                            <strong className="text-amber-700">{daysLeft} วัน</strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUnitId(unit.id);
                            setShowAlertsDrawer(false);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 font-semibold cursor-pointer"
                        >
                          เปิดแฟ้ม
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-sky-50/40 border border-sky-200/70 space-y-2.5">
                <div className="font-bold text-sky-900">
                  เตรียมติดตาม: ล่วงหน้า 31–45 วัน ({alert45List.length} เคส)
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {alert45List.length === 0 ? (
                    <div className="text-slate-400">ไม่มีเคสในระยะนี้</div>
                  ) : (
                    alert45List.map(({ unit, daysLeft }) => (
                      <div
                        key={unit.id}
                        className="p-2.5 rounded-lg bg-white border border-sky-100 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">
                            {unit.project_name} • ห้อง {unit.room_no}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            PC: {unit.ag_pc || '-'} • เหลืออีก{' '}
                            <strong className="text-sky-700">{daysLeft} วัน</strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUnitId(unit.id);
                            setShowAlertsDrawer(false);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-950 font-semibold cursor-pointer"
                        >
                          เปิดแฟ้ม
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {statusMessage && (
          <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center justify-between">
            <span>✓ {statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-3.5 border-b border-slate-100 bg-slate-50/70 space-y-2.5">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาเลขห้อง, โครงการ, เจ้าของ, ผู้เช่า, พนักงาน..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#2596BE]"
              />

              <div className="grid grid-cols-1 gap-2 text-xs">
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2596BE]"
                >
                  <option value="ALL">
                    🏢 ค้นหาโดยชื่อโครงการ: ทั้งหมด ({availableProjects.length})
                  </option>
                  {availableProjects.map((proj) => (
                    <option key={proj} value={proj}>
                      {proj}
                    </option>
                  ))}
                </select>

                <select
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2596BE]"
                >
                  <option value="ALL">
                    👤 ค้นหาโดยพนักงาน: ทั้งหมด ({availableEmployees.length})
                  </option>
                  {availableEmployees.map((empName) => (
                    <option key={empName} value={empName}>
                      {empName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-12 gap-2 text-xs">
                <select
                  value={monthField}
                  onChange={(e) =>
                    setMonthField(e.target.value as 'LEASE_END' | 'ENTRY_DATE')
                  }
                  className="col-span-5 px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2596BE]"
                >
                  <option value="LEASE_END">เดือนหมดสัญญา</option>
                  <option value="ENTRY_DATE">เดือนเริ่มในระบบ</option>
                </select>
                <input
                  type="month"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="col-span-7 px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-[#2596BE]"
                />
              </div>

              {availableMonths.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px]">
                  <span className="text-slate-400 shrink-0">เดือนในพอร์ท:</span>
                  {availableMonths.slice(0, 6).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMonthFilter(monthFilter === m ? '' : m)}
                      className={`px-2 py-0.5 rounded-md border shrink-0 cursor-pointer transition ${
                        monthFilter === m
                          ? 'bg-[#0B2545] text-white border-[#0B2545]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span>พบทั้งหมด {filteredUnits.length} ห้อง</span>
                {hasAnyFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setProjectFilter('ALL');
                      setEmployeeFilter('ALL');
                      setMonthFilter('');
                    }}
                    className="text-[#2596BE] hover:underline cursor-pointer"
                  >
                    ล้างตัวกรอง
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <div className="p-10 text-center text-xs text-slate-400">กำลังโหลดข้อมูล...</div>
            ) : filteredUnits.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                ไม่พบรายการที่ตรงกับเงื่อนไขการค้นหา
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[75vh] overflow-y-auto">
                {filteredUnits.map((u) => {
                  const isSel = activeUnit?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setSelectedUnitId(u.id)}
                      className={`w-full text-left px-4 py-3.5 transition cursor-pointer ${
                        isSel
                          ? 'bg-sky-50/70 border-l-4 border-l-[#0B2545]'
                          : 'hover:bg-slate-50/80 border-l-4 border-l-transparent'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-sm text-slate-800 leading-snug">
                          {u.project_name}
                        </div>
                        <span className="text-xs font-bold text-[#0B2545] bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                          ห้อง {u.room_no}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-500 mt-1.5">
                        <span>ค่าเช่า {formatMoney(u.current_rent)}</span>
                        <span>PC: {u.ag_pc || '-'}</span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getStatusBadgeStyle(
                            u.portfolio_status
                          )}`}
                        >
                          {u.portfolio_status}
                        </span>
                        {u.latest_lease_end && (
                          <span className="text-[11px] text-slate-400 shrink-0">
                            หมด {u.latest_lease_end}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-5">
            {!activeUnit ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-16 text-center text-sm text-slate-400">
                เลือกห้องจากรายการด้านซ้ายเพื่อดูข้อมูลและประวัติทั้งหมด
              </div>
            ) : (
              <>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-slate-400">
                        {activeUnit.zone_location || 'กรุงเทพฯ และปริมณฑล'} • อยู่ในระบบ{' '}
                        {calculateYearsInSystem(activeUnit.system_entry_date, todayStr)}
                      </div>
                      <h2 className="text-xl font-bold text-slate-900 mt-1">
                        {projectNameInput.trim() || activeUnit.project_name}{' '}
                        <span className="text-[#0B2545]">
                          • ห้อง {activeUnit.room_no}
                          {activeUnit.floor_no ? ` (ชั้น ${activeUnit.floor_no})` : ''}
                        </span>
                      </h2>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold border ${getStatusBadgeStyle(
                          portfolioStatus
                        )}`}
                      >
                        {portfolioStatus}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopySummary}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
                      >
                        {copied ? '✓ คัดลอกแล้ว' : 'คัดลอกสรุปส่ง AG'}
                      </button>
                    </div>
                  </div>

                  {handoverRecommendation && (
                    <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-rose-900">
                          ⚠️ บัญชีนี้ต้องโยกผู้ดูแล — แนะนำให้ส่งต่อ:{' '}
                          {handoverRecommendation.suggestedAssignee}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCenterAssignee(handoverRecommendation.suggestedAssignee)
                          }
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          ใช้ชื่อที่แนะนำ
                        </button>
                      </div>

                      <div className="text-rose-800 space-y-1">
                        <div className="font-semibold">เหตุผลที่ต้องโยก:</div>
                        <ul className="list-disc list-inside space-y-0.5 text-rose-900/90">
                          {handoverRecommendation.reasons.map((r, idx) => (
                            <li key={idx}>{r}</li>
                          ))}
                        </ul>
                      </div>

                      {handoverRecommendation.notes.length > 0 && (
                        <div className="pt-1.5 border-t border-rose-200/80 text-amber-950 bg-amber-50/90 p-2.5 rounded-lg">
                          <div className="font-bold text-amber-900 mb-1">
                            จุดสังเกตก่อนส่งต่อ:
                          </div>
                          <ul className="list-disc list-inside space-y-0.5">
                            {handoverRecommendation.notes.map((n, idx) => (
                              <li key={idx}>{n}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                    <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                      <div className="text-[11px] text-slate-400">ค่าเช่าปัจจุบัน</div>
                      <div className="text-sm font-bold text-slate-800 mt-0.5">
                        {formatMoney(Number(currentRent || 0))}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                      <div className="text-[11px] text-slate-400">วันสิ้นสุดสัญญา</div>
                      <div className="text-sm font-bold text-slate-800 mt-0.5">
                        {latestLeaseEnd || '-'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                      <div className="text-[11px] text-slate-400">AG(PC) ผู้ดูแล</div>
                      <div className="text-sm font-bold text-slate-800 mt-0.5 truncate">
                        {activeUnit.ag_pc || '-'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                      <div className="text-[11px] text-slate-400">ประวัติสัญญา / ดูแล</div>
                      <div className="text-sm font-bold text-slate-800 mt-0.5">
                        {activeUnitLeases.length} รอบ / {activeUnitCareLogs.length} ครั้ง
                      </div>
                    </div>
                  </div>

                  <div className="flex border-b border-slate-200 pt-2 gap-6 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setActiveTab('OVERVIEW')}
                      className={`pb-3 border-b-2 transition cursor-pointer ${
                        activeTab === 'OVERVIEW'
                          ? 'border-[#0B2545] text-[#0B2545]'
                          : 'border-transparent text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      1. ข้อมูลห้อง & ผู้ติดต่อ
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('LEASES')}
                      className={`pb-3 border-b-2 transition cursor-pointer ${
                        activeTab === 'LEASES'
                          ? 'border-[#0B2545] text-[#0B2545]'
                          : 'border-transparent text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      2. ประวัติรอบสัญญา ({activeUnitLeases.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('CARE')}
                      className={`pb-3 border-b-2 transition cursor-pointer ${
                        activeTab === 'CARE'
                          ? 'border-[#0B2545] text-[#0B2545]'
                          : 'border-transparent text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      3. ประวัติการดูแลหน้างาน ({activeUnitCareLogs.length})
                    </button>
                  </div>
                </div>

                {activeTab === 'OVERVIEW' && (
                  <form
                    onSubmit={handleSaveUnitSnapshot}
                    className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-5 text-xs"
                  >
                    {/* ช่องแก้ไขชื่อโครงการโดยตรง (พิมพ์เองหรือเลือกชื่อมาตรฐานได้) */}
                    <div className="p-4 rounded-xl bg-sky-50/40 border border-sky-200/80 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="font-bold text-slate-700">
                          ชื่อโครงการ (แก้ไขหรือเลือกชื่อให้ถูกต้องได้ทันที)
                        </label>
                        {activeUnit.project_name_raw && (
                          <span className="text-[11px] text-slate-400">
                            ชื่อต้นฉบับ: {activeUnit.project_name_raw}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <input
                          type="text"
                          value={projectNameInput}
                          onChange={(e) => setProjectNameInput(e.target.value)}
                          placeholder="ระบุชื่อโครงการที่ถูกต้อง"
                          className="sm:col-span-7 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 font-semibold focus:outline-none focus:border-[#2596BE]"
                        />
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) setProjectNameInput(e.target.value);
                          }}
                          className="sm:col-span-5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#2596BE]"
                        >
                          <option value="">-- เลือกจากรายชื่อโครงการมาตรฐาน --</option>
                          {availableProjects.map((proj) => (
                            <option key={proj} value={proj}>
                              {proj}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1.5">
                          สถานะห้องในพอร์ท
                        </label>
                        <select
                          value={portfolioStatus}
                          onChange={(e) => setPortfolioStatus(e.target.value)}
                          className={`w-full px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-[#2596BE] ${getStatusSelectStyle(
                            portfolioStatus
                          )}`}
                        >
                          {PORTFOLIO_STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-600 mb-1.5">
                          รูปแบบเจ้าของ
                        </label>
                        <select
                          value={ownerMode}
                          onChange={(e) => setOwnerMode(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                        >
                          {OWNER_MODE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-600 mb-1.5">
                          สถานะ AG(PC)
                        </label>
                        <select
                          value={pcStatus}
                          onChange={(e) => handlePcStatusChange(e.target.value)}
                          className={`w-full px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-[#2596BE] ${
                            pcStatus === 'ลาออก (ส่งคลังกลาง)'
                              ? 'bg-rose-50 text-rose-900 border-rose-300 font-bold'
                              : 'bg-emerald-50 text-emerald-900 border-emerald-300 font-semibold'
                          }`}
                        >
                          {PC_STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1.5">
                          ชื่อเจ้าของปัจจุบัน
                        </label>
                        <input
                          type="text"
                          value={currentOwnerName}
                          onChange={(e) => setCurrentOwnerName(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1.5">
                          เบอร์ติดต่อเจ้าของ
                        </label>
                        <input
                          type="text"
                          value={currentOwnerPhone}
                          onChange={(e) => setCurrentOwnerPhone(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1.5">
                          ชื่อผู้เช่าปัจจุบัน
                        </label>
                        <input
                          type="text"
                          value={currentTenantName}
                          onChange={(e) => setCurrentTenantName(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1.5">
                          เบอร์ติดต่อผู้เช่า
                        </label>
                        <input
                          type="text"
                          value={currentTenantPhone}
                          onChange={(e) => setCurrentTenantPhone(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1.5">
                          ค่าเช่าปัจจุบัน (บาท)
                        </label>
                        <input
                          type="number"
                          value={currentRent}
                          onChange={(e) => setCurrentRent(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1.5">
                          วันสิ้นสุดสัญญาล่าสุด
                        </label>
                        <input
                          type="date"
                          value={latestLeaseEnd}
                          onChange={(e) => setLatestLeaseEnd(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1.5">
                          Center จัดสรรผู้ดูแลต่อ
                        </label>
                        <input
                          type="text"
                          value={centerAssignee}
                          onChange={(e) => setCenterAssignee(e.target.value)}
                          placeholder={
                            handoverRecommendation
                              ? `แนะนำ: ${handoverRecommendation.suggestedAssignee}`
                              : 'กรอกเมื่อ AG(PC) ลาออก'
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-600 mb-1.5">
                        บันทึก TM30 / จุดอ้างอิงรหัสผ่าน
                      </label>
                      <input
                        type="text"
                        value={tm30Ref}
                        onChange={(e) => setTm30Ref(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                      />
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={savingUnit}
                        className="px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white font-semibold transition cursor-pointer disabled:opacity-50"
                      >
                        {savingUnit ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง'}
                      </button>
                    </div>
                  </form>
                )}

                {activeTab === 'LEASES' && (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-5 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800">
                          ไทม์ไลน์รอบสัญญาและการเปลี่ยนมือ
                        </h3>
                        <p className="text-slate-400 mt-0.5">
                          รวมประวัติรอบสัญญาจากระบบและใบแจ้งหนี้ที่เก็บเงินแล้วโดยไม่เขียนทับของเดิม
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddLeaseForm((prev) => !prev)}
                        className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white font-semibold transition cursor-pointer"
                      >
                        {showAddLeaseForm ? 'ปิดฟอร์ม' : '+ เพิ่มรอบสัญญาใหม่'}
                      </button>
                    </div>

                    {showAddLeaseForm && (
                      <form
                        onSubmit={handleAddLeaseHistory}
                        className="p-5 rounded-xl bg-slate-50/80 border border-slate-200 space-y-4"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              ประเภทสัญญา
                            </label>
                            <select
                              value={leaseType}
                              onChange={(e) => setLeaseType(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            >
                              {LEASE_TYPE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              ค่าเช่าเดิม (บาท)
                            </label>
                            <input
                              type="number"
                              value={prevRent}
                              onChange={(e) => setPrevRent(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              ค่าเช่าใหม่ (บาท)
                            </label>
                            <input
                              type="number"
                              value={newRent}
                              onChange={(e) => setNewRent(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              วันทำสัญญา / วันโอน
                            </label>
                            <input
                              type="date"
                              value={contractDate}
                              onChange={(e) => setContractDate(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              วันเริ่มสัญญา
                            </label>
                            <input
                              type="date"
                              value={leaseStartDate}
                              onChange={(e) => setLeaseStartDate(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              วันสิ้นสุดสัญญา
                            </label>
                            <input
                              type="date"
                              value={leaseEndDate}
                              onChange={(e) => setLeaseEndDate(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              เจ้าของช่วงนี้
                            </label>
                            <input
                              type="text"
                              value={ownerInPeriod}
                              onChange={(e) => setOwnerInPeriod(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              ผู้เช่าช่วงนี้
                            </label>
                            <input
                              type="text"
                              value={tenantInPeriod}
                              onChange={(e) => setTenantInPeriod(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              บุคคลอ้างอิง
                            </label>
                            <input
                              type="text"
                              value={refContact}
                              onChange={(e) => setRefContact(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              หมายเหตุ
                            </label>
                            <input
                              type="text"
                              value={leaseRemarks}
                              onChange={(e) => setLeaseRemarks(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={savingLease}
                            className="px-4 py-2 rounded-lg bg-[#2596BE] hover:bg-[#1E7FA2] text-white font-semibold cursor-pointer"
                          >
                            {savingLease ? 'กำลังบันทึก...' : 'บันทึกรอบสัญญา'}
                          </button>
                        </div>
                      </form>
                    )}

                    {activeUnitLeases.length === 0 ? (
                      <div className="py-10 text-center text-slate-400">
                        ยังไม่มีประวัติรอบสัญญาในห้องนี้
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeUnitLeases.map((lh) => (
                          <div
                            key={lh.id}
                            className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-800">{lh.lease_type}</span>
                                {lh.source_tag && (
                                  <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-[10px] font-semibold text-sky-800">
                                    {lh.source_tag}
                                  </span>
                                )}
                              </div>
                              <span className="font-semibold text-[#0B2545]">
                                ค่าเช่า {formatMoney(lh.new_rent)}
                                {lh.rent_diff_amount !== null &&
                                lh.rent_diff_amount !== undefined &&
                                Number(lh.rent_diff_amount) !== 0
                                  ? ` (${Number(lh.rent_diff_amount) > 0 ? '+' : ''}${Number(
                                      lh.rent_diff_amount
                                    ).toLocaleString('th-TH')} ฿)`
                                  : ''}
                              </span>
                            </div>
                            <div className="text-slate-600">
                              ระยะเวลา: {lh.lease_start_date || '-'} ถึง {lh.lease_end_date || '-'}
                            </div>
                            <div className="text-slate-500">
                              เจ้าของ: {lh.owner_in_period || '-'} • ผู้เช่า:{' '}
                              {lh.tenant_in_period || '-'}
                              {lh.ag_case_owner ? ` • ผู้รับผิดชอบ: ${lh.ag_case_owner}` : ''}
                            </div>
                            {lh.remarks && (
                              <div className="text-slate-400 pt-1">หมายเหตุ: {lh.remarks}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'CARE' && (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-5 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800">
                          แฟ้มการดูแล ส่งมอบ ซ่อมแซม และเอกสาร
                        </h3>
                        <p className="text-slate-400 mt-0.5">
                          รวมบันทึกการดูแลและหมายเหตุค่าใช้จ่าย/การชำระเงิน/การยกเลิกจากใบแจ้งหนี้
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddCareForm((prev) => !prev)}
                        className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white font-semibold transition cursor-pointer"
                      >
                        {showAddCareForm ? 'ปิดฟอร์ม' : '+ เพิ่มบันทึกการดูแล'}
                      </button>
                    </div>

                    {showAddCareForm && (
                      <form
                        onSubmit={handleAddCareLog}
                        className="p-5 rounded-xl bg-slate-50/80 border border-slate-200 space-y-4"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              วันที่เกิดเหตุการณ์
                            </label>
                            <input
                              type="date"
                              value={eventDate}
                              onChange={(e) => setEventDate(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              หมวดการดูแล
                            </label>
                            <select
                              value={careCategory}
                              onChange={(e) => setCareCategory(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            >
                              {CARE_CATEGORY_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              ผู้ตรวจห้อง / ผู้รับผิดชอบ
                            </label>
                            <input
                              type="text"
                              value={inspectorOrStaff}
                              onChange={(e) => setInspectorOrStaff(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              วันที่ส่งมอบห้อง
                            </label>
                            <input
                              type="date"
                              value={handoverDate}
                              onChange={(e) => setHandoverDate(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              วันที่รับห้องคืน
                            </label>
                            <input
                              type="date"
                              value={returnDate}
                              onChange={(e) => setReturnDate(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              ลิงก์รูปก่อนส่งมอบ
                            </label>
                            <input
                              type="text"
                              value={photoBefore}
                              onChange={(e) => setPhotoBefore(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              ลิงก์รูปรับห้องคืน
                            </label>
                            <input
                              type="text"
                              value={photoAfter}
                              onChange={(e) => setPhotoAfter(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              อ้างอิง TM30
                            </label>
                            <input
                              type="text"
                              value={careTm30Ref}
                              onChange={(e) => setCareTm30Ref(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block font-semibold text-slate-600 mb-1">
                              สรุปรายละเอียดการดูแล
                            </label>
                            <input
                              type="text"
                              value={detailSummary}
                              onChange={(e) => setDetailSummary(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={savingCare}
                            className="px-4 py-2 rounded-lg bg-[#0B2545] hover:bg-[#143968] text-white font-semibold cursor-pointer"
                          >
                            {savingCare ? 'กำลังบันทึก...' : 'บันทึกการดูแล'}
                          </button>
                        </div>
                      </form>
                    )}

                    {activeUnitCareLogs.length === 0 ? (
                      <div className="py-10 text-center text-slate-400">
                        ยังไม่มีบันทึกการดูแลหน้างานในห้องนี้
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeUnitCareLogs.map((cl) => (
                          <div
                            key={cl.id}
                            className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-800">{cl.category}</span>
                                {cl.source_tag && (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                                    {cl.source_tag}
                                  </span>
                                )}
                              </div>
                              <span className="text-slate-400">{cl.event_date}</span>
                            </div>
                            {cl.detail_summary && (
                              <div className="text-slate-700">{cl.detail_summary}</div>
                            )}
                            <div className="text-[11px] text-slate-500">
                              ผู้ดูแล: {cl.inspector_or_staff || '-'}
                              {cl.handover_date ? ` • ส่งมอบ: ${cl.handover_date}` : ''}
                              {cl.return_date ? ` • รับคืน: ${cl.return_date}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
