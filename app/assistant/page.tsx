'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { supabase } from '../../src/utils/supabase';

interface ProjectOption {
  id: string;
  project_name_en: string;
  project_name_th?: string | null;
}

interface BookingReferenceRow {
  id: string;
  project_name: string;
  room_no: string;
  date?: string | null;
  case_type?: string | null;
  agent_name?: string | null;
}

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
  status_reason?: string | null;
  status_reason_note?: string | null;
  next_followup_date?: string | null;
  available_from_date?: string | null;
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
  has_resident_group?: boolean | null;
  resident_group_updated_at?: string | null;
  resident_group_by?: string | null;
  last_contact_note?: string | null;
  last_contact_at?: string | null;
  last_contact_by?: string | null;
}

interface UnitEditLogRow {
  id: string;
  unit_id?: string | null;
  bhub_code: string;
  room_no: string;
  edited_by: string;
  edit_reason: string;
  changes_summary?: string | null;
  edited_at: string;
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

interface AssistantBellItem {
  id: string;
  unitId: string;
  roomTitle: string;
  senderAg: string;
  actionText: string;
  suggestedStatus?: string;
  nextFollowupIso?: string;
  availableFromIso?: string;
  detailText: string;
  dateText: string;
  isUnread: boolean;
}

const PORTFOLIO_STATUS_OPTIONS = [
  'เช่าปกติ',
  'ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)',
  'ระงับชั่วคราว / ติดปัญหา',
  'เจ้าของอยู่เอง / เก็บไว้ใช้เอง',
  'เจ้าของดูแลผู้เช่าต่อเอง / ปล่อยกับเจ้าอื่น',
  'ขายห้องแล้ว / ยุติการดูแลถาวร',
] as const;

const STATUS_REASON_PRESETS = [
  'ไม่ต่อสัญญา — ทำการตลาดรอเลย',
  'ครบกำหนดแล้วย้ายออก (ห้องว่างพร้อมปล่อย)',
  'เจ้าของดูแลผู้เช่าต่อเอง (ไม่ต่อสัญญาผ่านบริษัท)',
  'เจ้าของปล่อยเช่ากับเจ้าอื่น / ปล่อยเองได้ผู้เช่าแล้ว',
  'เจ้าของไม่จ่ายค่าส่วนกลาง',
  'เจ้าของไม่ใช้บริการต่อ (เรื่องค่าบริการ / เงื่อนไข)',
  'เจ้าของขอกลับมาอยู่เอง / เก็บไว้ใช้เอง',
  'เจ้าของขายห้องแล้ว / เปลี่ยนเจ้าของใหม่',
  'ห้องรอซ่อมแซม / เคลียร์ปัญหาหน้างาน',
  'อื่นๆ (ระบุรายละเอียดเพิ่มเติม)',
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

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result.map((c) => c.trim());
}

function getTodayIso(referenceDate?: Date): string {
  const now = referenceDate ?? new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addMonthsIso(baseIso: string, months: number): string {
  const parts = baseIso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const dt = new Date(parts[0], parts[1] - 1 + months, parts[2]);
  return getTodayIso(dt);
}

function formatThaiSlashFromIso(dateIso?: string | null): string {
  if (!dateIso) return '-';
  const parts = dateIso.slice(0, 10).split('-');
  if (parts.length !== 3) return dateIso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function compactSearchText(text?: string | null): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s@/\-_.()]+/g, '');
}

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

function formatThaiDateTime(isoStr?: string | null): string {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusBadgeStyle(status: string): string {
  switch (status) {
    case 'เช่าปกติ':
      return 'bg-emerald-100/90 text-emerald-800 border-emerald-300';
    case 'ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)':
      return 'bg-sky-100 text-sky-900 border-sky-300';
    case 'ระงับชั่วคราว / ติดปัญหา':
      return 'bg-rose-100 text-rose-800 border-rose-300';
    case 'เจ้าของอยู่เอง / เก็บไว้ใช้เอง':
      return 'bg-indigo-100 text-indigo-900 border-indigo-300';
    case 'เจ้าของดูแลผู้เช่าต่อเอง / ปล่อยกับเจ้าอื่น':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case 'ขายห้องแล้ว / ยุติการดูแลถาวร':
      return 'bg-slate-200/80 text-slate-800 border-slate-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function getStatusSelectStyle(status: string): string {
  switch (status) {
    case 'เช่าปกติ':
      return 'bg-emerald-50 text-emerald-900 border-emerald-300 font-bold';
    case 'ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)':
      return 'bg-sky-50 text-sky-950 border-sky-300 font-bold';
    case 'ระงับชั่วคราว / ติดปัญหา':
      return 'bg-rose-50 text-rose-900 border-rose-300 font-bold';
    case 'เจ้าของอยู่เอง / เก็บไว้ใช้เอง':
      return 'bg-indigo-50 text-indigo-950 border-indigo-300 font-bold';
    case 'เจ้าของดูแลผู้เช่าต่อเอง / ปล่อยกับเจ้าอื่น':
      return 'bg-amber-50 text-amber-950 border-amber-300 font-bold';
    case 'ขายห้องแล้ว / ยุติการดูแลถาวร':
      return 'bg-slate-100 text-slate-800 border-slate-300 font-bold';
    default:
      return 'bg-slate-50 text-slate-800 border-slate-200 font-semibold';
  }
}

function inferSuggestedStatusFromAction(actionText?: string | null): string | undefined {
  const t = String(actionText || '');
  if (!t) return undefined;
  if (t.includes('ต่อสัญญา')) return 'เช่าปกติ';
  if (
    t.includes('ไม่ต่อสัญญา') ||
    t.includes('ย้ายออก') ||
    t.includes('พร้อมปล่อย') ||
    t.includes('ทำการตลาดรอ')
  ) {
    return 'ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)';
  }
  if (t.includes('ดูแลผู้เช่าต่อเอง') || t.includes('เจ้าอื่น') || t.includes('ไม่ใช้บริการต่อ')) {
    return 'เจ้าของดูแลผู้เช่าต่อเอง / ปล่อยกับเจ้าอื่น';
  }
  if (t.includes('ค่าส่วนกลาง') || t.includes('ซ่อมแซม') || t.includes('ปัญหา')) {
    return 'ระงับชั่วคราว / ติดปัญหา';
  }
  if (t.includes('อยู่เอง')) return 'เจ้าของอยู่เอง / เก็บไว้ใช้เอง';
  if (t.includes('ขายห้อง')) return 'ขายห้องแล้ว / ยุติการดูแลถาวร';
  return undefined;
}

function isInvoiceForUnit(inv: SalesInvoiceRow, unit: BHubUnit): boolean {
  if (inv.matched_unit_id && inv.matched_unit_id === unit.id) return true;
  const invRoom = (inv.room_no || '').trim().toLowerCase();
  const unitRoom = (unit.room_no || '').trim().toLowerCase();
  if (!invRoom || !unitRoom || invRoom !== unitRoom) return false;

  const invProj = `${inv.project_normalized || ''} ${inv.project_raw || ''}`.toLowerCase();
  const unitProj = (unit.project_name || '').toLowerCase();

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
  const projectDropdownRef = useRef<HTMLDivElement | null>(null);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);

  const [units, setUnits] = useState<BHubUnit[]>([]);
  const [masterProjects, setMasterProjects] = useState<ProjectOption[]>([]);
  const [bookingRows, setBookingRows] = useState<BookingReferenceRow[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [resignedNamesSet, setResignedNamesSet] = useState<Set<string>>(new Set());
  const [leaseHistory, setLeaseHistory] = useState<LeaseHistoryRow[]>([]);
  const [careLogs, setCareLogs] = useState<UnitCareLogRow[]>([]);
  const [editLogs, setEditLogs] = useState<UnitEditLogRow[]>([]);
  const [salesInvoices, setSalesInvoices] = useState<SalesInvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [importingCsv, setImportingCsv] = useState(false);

  const [currentAccountLabel, setCurrentAccountLabel] = useState<string>('ผู้ใช้งานในระบบ');

  const [bellOpen, setBellOpen] = useState(false);
  const [ackedBellIds, setAckedBellIds] = useState<string[]>([]);

  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [employeeFilter, setEmployeeFilter] = useState<string>('ALL');
  const [groupFilter, setGroupFilter] = useState<'ALL' | 'CREATED' | 'PENDING'>('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [winbackDueOnly, setWinbackDueOnly] = useState(false);
  const [awaitingQueueOnly, setAwaitingQueueOnly] = useState(false);
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [monthField, setMonthField] = useState<'LEASE_END' | 'ENTRY_DATE'>('LEASE_END');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [todayStr, setTodayStr] = useState('');

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'LEASES' | 'CARE' | 'EDITS'>('OVERVIEW');
  const [showAlertsDrawer, setShowAlertsDrawer] = useState(false);
  const [showTransferReport, setShowTransferReport] = useState(false);
  const [showAddLeaseForm, setShowAddLeaseForm] = useState(false);
  const [showAddCareForm, setShowAddCareForm] = useState(false);
  const [notifyingTransferId, setNotifyingTransferId] = useState<string | null>(null);

  const [projectNameInput, setProjectNameInput] = useState('');
  const [selectedMasterProject, setSelectedMasterProject] = useState<ProjectOption | null>(null);
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
  const [hasTypedProjectFilter, setHasTypedProjectFilter] = useState(false);

  const [roomNoInput, setRoomNoInput] = useState('');
  const [floorNoInput, setFloorNoInput] = useState('');
  const [agPcInput, setAgPcInput] = useState('');
  const [portfolioStatus, setPortfolioStatus] = useState<string>(PORTFOLIO_STATUS_OPTIONS[0]);
  const [statusReasonInput, setStatusReasonInput] = useState<string>('');
  const [statusReasonNoteInput, setStatusReasonNoteInput] = useState<string>('');
  const [availableFromDateInput, setAvailableFromDateInput] = useState<string>('');
  const [nextFollowupDateInput, setNextFollowupDateInput] = useState<string>('');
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

  const [editReasonInput, setEditReasonInput] = useState('');
  const [savingUnit, setSavingUnit] = useState(false);

  const [savingGroupFlag, setSavingGroupFlag] = useState(false);

  const [lastContactNoteInput, setLastContactNoteInput] = useState('');
  const [savingContactNote, setSavingContactNote] = useState(false);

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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const todayIso = getTodayIso(new Date());
    setTodayStr(todayIso);
    setEventDate(todayIso);
    detectCurrentAccount();
    loadAllTables();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem('bhub_assistant_bell_ack_v1');
      if (saved) setAckedBellIds(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        projectDropdownRef.current &&
        !projectDropdownRef.current.contains(event.target as Node)
      ) {
        setProjectDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function detectCurrentAccount() {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const email = user.email || '';
      const { data: userRow } = await supabase
        .from('bhub_users')
        .select('full_name, role')
        .eq('email', email)
        .maybeSingle();

      if (userRow?.full_name) {
        setCurrentAccountLabel(`${userRow.full_name} (${email})`);
      } else if (email) {
        setCurrentAccountLabel(email);
      }
    } catch {
      // ignore
    }
  }

  async function loadAllTables() {
    setLoading(true);
    try {
      const { data: unitRows, error: unitErr } = await supabase
        .from('bhub_units')
        .select('*')
        .order('bhub_code', { ascending: true });

      if (unitErr) {
        console.error('bhub_units error:', unitErr);
        setErrorMessage(`โหลดข้อมูลห้องไม่สำเร็จ: ${unitErr.message}`);
      }

      const { data: projectsData, error: projErr } = await supabase
        .from('projects')
        .select('id, project_name_en, project_name_th')
        .order('project_name_en', { ascending: true });

      if (!projErr && projectsData) {
        setMasterProjects(projectsData as ProjectOption[]);
      }

      let empList: EmployeeRecord[] = [];
      const { data: empRows, error: empErr } = await supabase
        .from('bhub_employees')
        .select('display_name, thai_nickname, aliases, employment_status');

      if (!empErr && empRows) {
        empList = empRows as EmployeeRecord[];
        setEmployees(empList);
      }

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

      const [
        { data: apptsData },
        { data: leaseRows },
        { data: careRows },
        { data: editRows },
        { data: invRows },
      ] = await Promise.all([
        supabase
          .from('appointments')
          .select('id, project_name, room_no, date, case_type, agent_name')
          .order('date', { ascending: false }),
        supabase
          .from('bhub_lease_history')
          .select('*')
          .order('lease_start_date', { ascending: false }),
        supabase
          .from('bhub_unit_care_logs')
          .select('*')
          .order('event_date', { ascending: false }),
        supabase
          .from('bhub_unit_edit_logs')
          .select('*')
          .order('edited_at', { ascending: false }),
        supabase
          .from('bhub_sales_invoices')
          .select('*')
          .order('invoice_date', { ascending: false }),
      ]);

      if (apptsData) setBookingRows(apptsData as BookingReferenceRow[]);
      if (leaseRows) setLeaseHistory(leaseRows as LeaseHistoryRow[]);
      if (careRows) setCareLogs(careRows as UnitCareLogRow[]);
      if (editRows) setEditLogs(editRows as UnitEditLogRow[]);
      if (invRows) setSalesInvoices(invRows as SalesInvoiceRow[]);
    } catch (err: any) {
      setErrorMessage(err?.message || 'เกิดข้อผิดพลาดในการโหลดข้อมูล');
    } finally {
      setLoading(false);
    }
  }

  function handleExportUnitsCsv(rows: BHubUnit[]) {
    setStatusMessage(null);
    setErrorMessage(null);
    if (!rows || rows.length === 0) {
      setErrorMessage('ไม่มีรายการห้องให้ Export ค่ะ');
      return;
    }

    const headers = [
      'id',
      'bhub_code',
      'room_no',
      'floor_no',
      'project_name',
      'project_name_raw',
      'ag_pc',
      'portfolio_status',
      'current_rent',
    ];

    const csvLines = [
      headers.join(','),
      ...rows.map((u) =>
        [
          escapeCsvCell(u.id),
          escapeCsvCell(u.bhub_code),
          escapeCsvCell(u.room_no),
          escapeCsvCell(u.floor_no || ''),
          escapeCsvCell(u.project_name),
          escapeCsvCell(u.project_name_raw || ''),
          escapeCsvCell(u.ag_pc || ''),
          escapeCsvCell(u.portfolio_status),
          escapeCsvCell(u.current_rent ?? ''),
        ].join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bhub-units-${getTodayIso(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMessage(`Export CSV สำเร็จ ${rows.length} ห้อง`);
  }

  async function handleImportUnitsCsv(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportingCsv(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length < 2) {
        setErrorMessage('ไฟล์ CSV ไม่มีข้อมูลแถวสำหรับอัปเดต');
        return;
      }

      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const idIdx = headers.indexOf('id');
      const codeIdx = headers.indexOf('bhub_code');
      const roomIdx = headers.indexOf('room_no');
      const projIdx = headers.indexOf('project_name');

      if (projIdx === -1 || (idIdx === -1 && codeIdx === -1 && roomIdx === -1)) {
        setErrorMessage('ไฟล์ CSV ต้องมีคอลัมน์ project_name และ id (หรือ bhub_code / room_no)');
        return;
      }

      const unitById = new Map(units.map((u) => [u.id, u]));
      const nowIso = new Date().toISOString();

      let updated = 0;
      let skipped = 0;
      let failed = 0;

      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const id = idIdx >= 0 ? cols[idIdx] : '';
        const code = codeIdx >= 0 ? cols[codeIdx] : '';
        const roomNo = roomIdx >= 0 ? cols[roomIdx] : '';
        const newProj = cols[projIdx] || '';

        if (!newProj || newProj === 'คอนโดอื่นๆ') {
          skipped++;
          continue;
        }

        const existingUnit = id ? unitById.get(id) : undefined;
        const patch: Record<string, any> = {
          project_name: newProj,
          updated_at: nowIso,
        };
        if (existingUnit && !existingUnit.project_name_raw) {
          patch.project_name_raw = existingUnit.project_name;
        }

        let query = supabase.from('bhub_units').update(patch);
        if (id) {
          query = query.eq('id', id);
        } else if (code) {
          query = query.eq('bhub_code', code);
        } else {
          query = query.eq('room_no', roomNo).eq('project_name', 'คอนโดอื่นๆ');
        }

        const { error } = await query;
        if (error) {
          failed++;
        } else {
          updated++;
        }
      }

      setStatusMessage(
        `Import CSV เสร็จสิ้น • อัปเดต ${updated} ห้อง • ข้าม ${skipped} แถว${
          failed > 0 ? ` • ไม่สำเร็จ ${failed} แถว` : ''
        }`
      );
      await loadAllTables();
    } catch (err: any) {
      setErrorMessage(`อ่านไฟล์ CSV ไม่สำเร็จ: ${err?.message || 'ไม่ทราบสาเหตุ'}`);
    } finally {
      setImportingCsv(false);
      if (csvFileInputRef.current) csvFileInputRef.current.value = '';
    }
  }

  const transferredRoomsSummary = useMemo(() => {
    return units
      .filter((u) => Boolean(u.center_assignee && u.center_assignee.trim()))
      .map((u) => {
        const relatedEdit = editLogs.find(
          (log) =>
            (log.unit_id === u.id || log.bhub_code === u.bhub_code) &&
            /โอน|center|ผู้ดูแล|โยก/i.test(`${log.edit_reason || ''} ${log.changes_summary || ''}`)
        );
        return {
          unit: u,
          unitId: u.id,
          roomLabel: `${u.project_name} • ห้อง ${u.room_no}`,
          fromAg: u.ag_pc || 'ไม่ระบุผู้โอนเดิม',
          toAssignee: u.center_assignee || '-',
          transferredAt: relatedEdit?.edited_at
            ? formatThaiDateTime(relatedEdit.edited_at)
            : u.last_contact_at
            ? formatThaiDateTime(u.last_contact_at)
            : 'อัปเดตในระบบแล้ว',
        };
      });
  }, [units, editLogs]);

  async function handleNotifyAdminTransfer(item: {
    unit: BHubUnit;
    unitId: string;
    roomLabel: string;
    fromAg: string;
    toAssignee: string;
    transferredAt: string;
  }) {
    setNotifyingTransferId(item.unitId);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const nowIso = new Date().toISOString();
      const noticeText = `แจ้งแอดมิน (บัญชีญดา): ห้อง ${item.roomLabel} โอนจาก "${item.fromAg}" ไปให้ "${item.toAssignee}" (ข้อมูลโอน: ${item.transferredAt})`;

      const { data: logData, error: logErr } = await supabase
        .from('bhub_unit_edit_logs')
        .insert([
          {
            unit_id: item.unit.id,
            bhub_code: item.unit.bhub_code,
            room_no: item.unit.room_no,
            edited_by: currentAccountLabel,
            edit_reason: noticeText,
            changes_summary: `โอนจาก ${item.fromAg} → ${item.toAssignee}`,
            edited_at: nowIso,
          },
        ])
        .select('*')
        .single();

      if (logErr) throw logErr;
      if (logData) {
        setEditLogs((prev) => [logData as UnitEditLogRow, ...prev]);
      }

      setStatusMessage(`บันทึกแจ้งประวัติการโอนของ ${item.roomLabel} ให้แอดมินเรียบร้อยแล้ว`);
    } catch (err: any) {
      setErrorMessage(err?.message || 'แจ้งประวัติการโอนไม่สำเร็จ');
    } finally {
      setNotifyingTransferId(null);
    }
  }

  const assistantBellItems = useMemo<AssistantBellItem[]>(() => {
    const unitById = new Map(units.map((u) => [u.id, u]));
    const unitByCode = new Map(
      units.map((u) => [String(u.bhub_code || '').trim().toLowerCase(), u])
    );

    const items: AssistantBellItem[] = [];

    careLogs.forEach((log) => {
      const summary = String(log.detail_summary || '');
      const agMatch = summary.match(/แจ้ง\s*BHub\s*โดย\s*AG:\s*([^(\n]+)/i);
      const isFromAg = Boolean(agMatch) || /\[แจ้ง\s*BHub:/i.test(summary);
      if (!isFromAg) return;

      const matchedUnit =
        (log.unit_id ? unitById.get(log.unit_id) : null) ||
        (log.bhub_code ? unitByCode.get(String(log.bhub_code).trim().toLowerCase()) : null);

      const roomTitle = matchedUnit
        ? `${matchedUnit.project_name} ห้อง ${matchedUnit.room_no}`
        : `${log.bhub_code || 'โครงการ'} ห้อง ${log.room_no || '-'}`;

      const senderAg = agMatch
        ? agMatch[1].trim()
        : matchedUnit?.ag_pc || 'AG ผู้ดูแลพอร์ท';

      const actionText = log.category || 'แจ้งอัปเดตสถานะลูกค้า';
      const nextFollowupMatch = summary.match(/นัดทักเจ้าของรอบหน้า:\s*(\d{2}\/\d{2}\/\d{4})/i);
      let nextFollowupIso = matchedUnit?.next_followup_date
        ? matchedUnit.next_followup_date.slice(0, 10)
        : '';
      if (nextFollowupMatch && nextFollowupMatch[1]) {
        const parts = nextFollowupMatch[1].split('/');
        if (parts.length === 3) {
          nextFollowupIso = `${parts[2]}-${parts[1]}-${parts[0]}`;
        }
      }

      const availMatch = summary.match(/ห้องว่างพร้อมปล่อยวันที่:\s*(\d{2}\/\d{2}\/\d{4})/i);
      let availableFromIso = matchedUnit?.available_from_date
        ? matchedUnit.available_from_date.slice(0, 10)
        : '';
      if (availMatch && availMatch[1]) {
        const parts = availMatch[1].split('/');
        if (parts.length === 3) {
          availableFromIso = `${parts[2]}-${parts[1]}-${parts[0]}`;
        }
      }

      const cleanDetail = summary
        .replace(/•?\s*แจ้ง\s*BHub\s*โดย\s*AG:\s*[^\n]+/i, '')
        .trim();

      const notifId = `ag-req:${log.id}:${log.event_date || ''}`;
      items.push({
        id: notifId,
        unitId: matchedUnit?.id || '',
        roomTitle,
        senderAg,
        actionText,
        suggestedStatus: inferSuggestedStatusFromAction(actionText),
        nextFollowupIso,
        availableFromIso,
        detailText: cleanDetail || summary,
        dateText: log.event_date || '-',
        isUnread: !ackedBellIds.includes(notifId),
      });
    });

    units.forEach((u) => {
      const note = String(u.last_contact_note || '');
      const tagMatch = note.match(/\[แจ้ง\s*BHub:\s*([^\]]+)\]/i);
      if (tagMatch && !items.some((it) => it.unitId === u.id)) {
        const notifId = `unit-req:${u.id}:${note}`;
        items.push({
          id: notifId,
          unitId: u.id,
          roomTitle: `${u.project_name} ห้อง ${u.room_no}`,
          senderAg: u.last_contact_by || u.ag_pc || 'AG ผู้ดูแลพอร์ท',
          actionText: tagMatch[1].trim(),
          suggestedStatus: inferSuggestedStatusFromAction(tagMatch[1]),
          nextFollowupIso: u.next_followup_date ? u.next_followup_date.slice(0, 10) : '',
          availableFromIso: u.available_from_date ? u.available_from_date.slice(0, 10) : '',
          detailText: note,
          dateText: u.last_contact_at ? u.last_contact_at.slice(0, 10) : '-',
          isUnread: !ackedBellIds.includes(notifId),
        });
      }
    });

    return items;
  }, [careLogs, units, ackedBellIds]);

  const unreadAssistantBellCount = useMemo(
    () => assistantBellItems.filter((i) => i.isUnread).length,
    [assistantBellItems]
  );

  function markAssistantBellIdsRead(ids: string[]) {
    const next = Array.from(new Set([...ackedBellIds, ...ids]));
    setAckedBellIds(next);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('bhub_assistant_bell_ack_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }

  function handleSelectBellItem(item: AssistantBellItem) {
    markAssistantBellIdsRead([item.id]);
    setBellOpen(false);
    if (item.unitId) {
      setStatusFilter('ALL');
      setWinbackDueOnly(false);
      setAwaitingQueueOnly(false);
      setProjectFilter('ALL');
      setEmployeeFilter('ALL');
      setGroupFilter('ALL');
      setMonthFilter('');
      setSearch('');
      setSelectedUnitId(item.unitId);
      setActiveTab('OVERVIEW');

      if (item.suggestedStatus) {
        setPortfolioStatus(item.suggestedStatus);
      }
      if (item.actionText && !statusReasonInput) {
        setStatusReasonInput(item.actionText);
      }
      if (item.availableFromIso) {
        setAvailableFromDateInput(item.availableFromIso);
      }
      if (item.nextFollowupIso) {
        setNextFollowupDateInput(item.nextFollowupIso);
      }
      if (!editReasonInput) {
        setEditReasonInput(
          `รับเรื่องจาก AG (${item.senderAg}): ${item.actionText} • ${item.detailText}`
        );
      }
    }
  }

  async function pushBhubActionNotificationToAg(
    targetUnit: BHubUnit,
    actionTitle: string,
    actionDetail: string
  ) {
    const nowIso = new Date().toISOString();
    const agNoticeNote = `[BHub ดำเนินการแล้ว: ${actionTitle}] ${actionDetail} (โดย ${currentAccountLabel})`;

    await supabase
      .from('bhub_units')
      .update({
        last_contact_note: agNoticeNote,
        last_contact_at: nowIso,
        last_contact_by: currentAccountLabel,
        updated_at: nowIso,
      })
      .eq('id', targetUnit.id);

    const { data: insertedLog } = await supabase
      .from('bhub_unit_care_logs')
      .insert([
        {
          unit_id: targetUnit.id,
          bhub_code: targetUnit.bhub_code || null,
          room_no: targetUnit.room_no || null,
          event_date: todayStr || nowIso.slice(0, 10),
          category: actionTitle,
          inspector_or_staff: currentAccountLabel,
          ag_pc_snapshot: targetUnit.ag_pc || '-',
          detail_summary: `${actionDetail} • ดำเนินการโดย BHub Assistant (${currentAccountLabel})`,
        },
      ])
      .select('*')
      .single();

    if (insertedLog) {
      setCareLogs((prev) => [insertedLog as UnitCareLogRow, ...prev]);
    }
    setUnits((prev) =>
      prev.map((u) =>
        u.id === targetUnit.id
          ? {
              ...u,
              last_contact_note: agNoticeNote,
              last_contact_at: nowIso,
              last_contact_by: currentAccountLabel,
            }
          : u
      )
    );
  }

  async function handleSyncBookingIntoUnitAndHistory(bk: BookingReferenceRow) {
    if (!activeUnit) return;
    setSavingUnit(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const nowIso = new Date().toISOString();

      if (activeUnit.current_tenant_name || activeUnit.current_rent) {
        const { data: oldHistRow } = await supabase
          .from('bhub_lease_history')
          .insert([
            {
              unit_id: activeUnit.id,
              bhub_code: activeUnit.bhub_code,
              room_no: activeUnit.room_no,
              lease_type: `ประวัติรอบก่อนหน้า (ก่อนอัปเดตจากคิว ${bk.date || '-'})`,
              contract_date: activeUnit.latest_lease_end || null,
              lease_start_date: null,
              lease_end_date: activeUnit.latest_lease_end || null,
              prev_rent: activeUnit.current_rent ?? 0,
              new_rent: activeUnit.current_rent ?? 0,
              owner_in_period: activeUnit.current_owner_name || null,
              tenant_in_period: activeUnit.current_tenant_name || null,
              ag_case_owner: activeUnit.ag_pc || null,
              remarks: `เก็บประวัติเดิมอัตโนมัติก่อนรับลูกค้าใหม่ (${bk.case_type || '-'})`,
            },
          ])
          .select('*')
          .single();

        if (oldHistRow) {
          setLeaseHistory((prev) => [oldHistRow as LeaseHistoryRow, ...prev]);
        }
      }

      const { data: fullAppt } = await supabase
        .from('appointments')
        .select('notes, date, agent_name, ag_pc')
        .eq('id', bk.id)
        .maybeSingle();

      const rawNotes = String(fullAppt?.notes || '');
      const rentMatch = rawNotes.match(/อัตราค่าเช่า:\s*([0-9,]+)/i);
      const parsedRent = rentMatch
        ? Number(rentMatch[1].replace(/,/g, ''))
        : activeUnit.current_rent;

      const tenant1Match = rawNotes.match(/ผู้เช่า\s*1:\s*([^|]+)/i);
      const parsedTenant = tenant1Match
        ? tenant1Match[1].trim()
        : activeUnit.current_tenant_name;

      const leaseEndMatch = rawNotes.match(
        /ระยะเวลาสัญญา:\s*[^–-]+[–-]\s*(\d{1,2}\/\d{1,2}\/\d{4})/i
      );
      let parsedLeaseEndIso = activeUnit.latest_lease_end || null;
      if (leaseEndMatch && leaseEndMatch[1]) {
        const parts = leaseEndMatch[1].split('/');
        if (parts.length === 3) {
          let y = Number(parts[2]);
          if (y >= 2400) y -= 543;
          parsedLeaseEndIso = `${y}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      }

      const nextAgPc =
        fullAppt?.ag_pc && fullAppt.ag_pc !== 'ไม่มี'
          ? fullAppt.ag_pc
          : bk.agent_name || activeUnit.ag_pc;

      const patchUnit = {
        project_name: bk.project_name || activeUnit.project_name,
        portfolio_status: 'เช่าปกติ',
        available_from_date: null,
        current_tenant_name: parsedTenant || null,
        current_rent: parsedRent ?? null,
        latest_lease_end: parsedLeaseEndIso,
        ag_pc: nextAgPc || null,
        updated_at: nowIso,
      };

      const { data: updatedUnit, error: updErr } = await supabase
        .from('bhub_units')
        .update(patchUnit)
        .eq('id', activeUnit.id)
        .select('*')
        .single();

      if (updErr) throw updErr;

      const { data: newHistRow } = await supabase
        .from('bhub_lease_history')
        .insert([
          {
            unit_id: activeUnit.id,
            bhub_code: activeUnit.bhub_code,
            room_no: activeUnit.room_no,
            lease_type: bk.case_type || 'ทำสัญญาเช่าใหม่',
            contract_date: bk.date || null,
            lease_start_date: bk.date || null,
            lease_end_date: parsedLeaseEndIso,
            prev_rent: activeUnit.current_rent ?? 0,
            new_rent: parsedRent ?? 0,
            owner_in_period: activeUnit.current_owner_name || null,
            tenant_in_period: parsedTenant || null,
            ag_case_owner: nextAgPc || null,
            remarks: `ซิงก์จากคิวลงระบบวันที่ ${bk.date || '-'}`,
          },
        ])
        .select('*')
        .single();

      if (newHistRow) {
        setLeaseHistory((prev) => [newHistRow as LeaseHistoryRow, ...prev]);
      }

      if (updatedUnit) {
        setUnits((prev) =>
          prev.map((u) => (u.id === activeUnit.id ? (updatedUnit as BHubUnit) : u))
        );
        setProjectNameInput((updatedUnit as BHubUnit).project_name);
        setPortfolioStatus('เช่าปกติ');
        setAvailableFromDateInput('');
        setCurrentTenantName((updatedUnit as BHubUnit).current_tenant_name || '');
        setCurrentRent(
          (updatedUnit as BHubUnit).current_rent !== null &&
            (updatedUnit as BHubUnit).current_rent !== undefined
            ? String((updatedUnit as BHubUnit).current_rent)
            : ''
        );
        setLatestLeaseEnd((updatedUnit as BHubUnit).latest_lease_end || '');
        setAgPcInput((updatedUnit as BHubUnit).ag_pc || '');
      }

      const { data: editLogRow } = await supabase
        .from('bhub_unit_edit_logs')
        .insert([
          {
            unit_id: activeUnit.id,
            bhub_code: activeUnit.bhub_code,
            room_no: activeUnit.room_no,
            edited_by: currentAccountLabel,
            edit_reason: `อัปเดตแฟ้มห้องเดิมด้วยข้อมูลลูกค้าใหม่จากคิว (${bk.project_name} • ${
              bk.date || '-'
            }) พร้อมเก็บประวัติรอบเก่า`,
            changes_summary: `ผู้เช่าใหม่: ${parsedTenant || '-'} | ค่าเช่า: ${formatMoney(
              parsedRent
            )} | สถานะ: เช่าปกติ`,
            edited_at: nowIso,
          },
        ])
        .select('*')
        .single();

      if (editLogRow) {
        setEditLogs((prev) => [editLogRow as UnitEditLogRow, ...prev]);
      }

      setStatusMessage(
        `อัปเดตข้อมูลรอบใหม่ในแฟ้มห้อง ${activeUnit.room_no} และเก็บประวัติรอบเดิมเรียบร้อยแล้วค่ะ`
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'ซิงก์ข้อมูลคิวลงแฟ้มห้องไม่สำเร็จ');
    } finally {
      setSavingUnit(false);
    }
  }

  const filteredMasterProjects = useMemo(() => {
    if (!hasTypedProjectFilter || !projectNameInput.trim()) {
      return masterProjects;
    }
    const qRaw = projectNameInput.trim().toLowerCase();
    const qCompact = compactSearchText(projectNameInput);

    return masterProjects.filter((p) => {
      const enRaw = p.project_name_en.toLowerCase();
      const thRaw = (p.project_name_th || '').toLowerCase();
      const enCompact = compactSearchText(p.project_name_en);
      const thCompact = compactSearchText(p.project_name_th);

      return (
        enRaw.includes(qRaw) ||
        thRaw.includes(qRaw) ||
        (qCompact.length >= 2 && (enCompact.includes(qCompact) || thCompact.includes(qCompact)))
      );
    });
  }, [masterProjects, projectNameInput, hasTypedProjectFilter]);

  const filterProjectOptions = useMemo(() => {
    const map = new Map<string, { key: string; label: string; en: string; th: string }>();

    masterProjects.forEach((p) => {
      const en = (p.project_name_en || '').trim();
      const th = (p.project_name_th || '').trim();
      if (!en) return;
      map.set(en.toLowerCase(), {
        key: en,
        label: th ? `${en} (${th})` : en,
        en: en.toLowerCase(),
        th: th.toLowerCase(),
      });
    });

    units.forEach((u) => {
      const raw = (u.project_name || '').trim();
      if (!raw) return;
      const lower = raw.toLowerCase();
      const alreadyExists = Array.from(map.values()).some(
        (item) => item.en === lower || item.th === lower
      );
      if (!alreadyExists) {
        map.set(lower, {
          key: raw,
          label: raw,
          en: lower,
          th: lower,
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'en'));
  }, [masterProjects, units]);

  function matchesProjectFilter(unitProjectName: string, filterKey: string): boolean {
    if (filterKey === 'ALL') return true;
    const uProj = (unitProjectName || '').trim().toLowerCase();
    const target = filterKey.trim().toLowerCase();
    if (uProj === target) return true;

    const matchedMaster = masterProjects.find(
      (p) =>
        p.project_name_en.trim().toLowerCase() === target ||
        (p.project_name_th && p.project_name_th.trim().toLowerCase() === target)
    );
    if (matchedMaster) {
      const en = matchedMaster.project_name_en.trim().toLowerCase();
      const th = (matchedMaster.project_name_th || '').trim().toLowerCase();
      return uProj === en || (Boolean(th) && uProj === th);
    }
    return false;
  }

  function matchesProjectSearchText(unitProjectName: string, query: string): boolean {
    const uProj = (unitProjectName || '').trim().toLowerCase();
    if (uProj.includes(query)) return true;

    const matchedMaster = masterProjects.find(
      (p) =>
        p.project_name_en.trim().toLowerCase() === uProj ||
        (p.project_name_th && p.project_name_th.trim().toLowerCase() === uProj)
    );
    if (matchedMaster) {
      if (matchedMaster.project_name_en.toLowerCase().includes(query)) return true;
      if (
        matchedMaster.project_name_th &&
        matchedMaster.project_name_th.toLowerCase().includes(query)
      ) {
        return true;
      }
    }
    return false;
  }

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

  const winbackDueUnits = useMemo(() => {
    if (!todayStr) return [];
    return units.filter((u) => {
      if (!u.next_followup_date) return false;
      const days = calculateDaysUntil(u.next_followup_date, todayStr);
      return days !== null && days <= 14;
    });
  }, [units, todayStr]);

  const awaitingQueueUnits = useMemo(() => {
    return units.filter(
      (u) =>
        u.portfolio_status === 'ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)' ||
        /ทำการตลาดรอ|รอการลงคิว|รอปิดเคส|หาผู้เช่าใหม่/i.test(
          `${u.status_reason || ''} ${u.last_contact_note || ''}`
        )
    );
  }, [units]);

  const filteredUnits = useMemo(() => {
    const isActivelySearching =
      Boolean(search.trim()) ||
      projectFilter !== 'ALL' ||
      statusFilter !== 'ALL' ||
      groupFilter !== 'ALL' ||
      winbackDueOnly ||
      awaitingQueueOnly ||
      Boolean(monthFilter.trim());

    return units.filter((u) => {
      const hasCenterAssignee = Boolean(u.center_assignee && u.center_assignee.trim());
      if (hasCenterAssignee) {
        if (employeeFilter !== 'ALL') {
          const matchesSelectedAssignee = String(u.center_assignee || '')
            .toLowerCase()
            .includes(employeeFilter.toLowerCase());
          if (!matchesSelectedAssignee) {
            return false;
          }
        } else if (!isActivelySearching) {
          return false;
        }
      }

      if (awaitingQueueOnly) {
        const isAwaiting =
          u.portfolio_status === 'ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)' ||
          /ทำการตลาดรอ|รอการลงคิว|รอปิดเคส|หาผู้เช่าใหม่/i.test(
            `${u.status_reason || ''} ${u.last_contact_note || ''}`
          );
        if (!isAwaiting) return false;
      }

      if (winbackDueOnly) {
        if (!u.next_followup_date) return false;
        const days = calculateDaysUntil(u.next_followup_date, todayStr);
        if (days === null || days > 14) return false;
      }

      if (statusFilter !== 'ALL' && u.portfolio_status !== statusFilter) return false;

      if (groupFilter === 'CREATED' && !u.has_resident_group) return false;
      if (groupFilter === 'PENDING' && u.has_resident_group) return false;

      if (projectFilter !== 'ALL') {
        if (!matchesProjectFilter(u.project_name || '', projectFilter)) return false;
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
          matchesProjectSearchText(u.project_name || '', q) ||
          (u.zone_location || '').toLowerCase().includes(q) ||
          (u.room_no || '').toLowerCase().includes(q) ||
          (u.current_owner_name || '').toLowerCase().includes(q) ||
          (u.current_tenant_name || '').toLowerCase().includes(q) ||
          (u.latest_lease_end || '').toLowerCase().includes(q) ||
          (u.available_from_date || '').toLowerCase().includes(q) ||
          (u.status_reason || '').toLowerCase().includes(q) ||
          (u.status_reason_note || '').toLowerCase().includes(q);

        if (!basicMatch && !matchesEmployeeQuery(u, q)) {
          return false;
        }
      }
      return true;
    });
  }, [
    units,
    masterProjects,
    search,
    projectFilter,
    employeeFilter,
    groupFilter,
    statusFilter,
    winbackDueOnly,
    awaitingQueueOnly,
    todayStr,
    monthFilter,
    monthField,
    employeeNameGroups,
  ]);

  const searchReportSummary = useMemo(() => {
    const projectMap = new Map<string, number>();
    const employeeMap = new Map<string, number>();
    let groupCreatedCount = 0;

    filteredUnits.forEach((u) => {
      const pName = (u.project_name || 'ไม่ระบุโครงการ').trim();
      projectMap.set(pName, (projectMap.get(pName) || 0) + 1);

      const empName = (u.ag_pc || 'ไม่ระบุ AG').trim();
      employeeMap.set(empName, (employeeMap.get(empName) || 0) + 1);

      if (u.has_resident_group) groupCreatedCount += 1;
    });

    const byProject = Array.from(projectMap.entries()).sort((a, b) => b[1] - a[1]);
    const byEmployee = Array.from(employeeMap.entries()).sort((a, b) => b[1] - a[1]);

    return {
      totalRooms: filteredUnits.length,
      groupCreatedCount,
      byProject,
      byEmployee,
    };
  }, [filteredUnits]);

  const activeUnit = useMemo(() => {
    return (
      filteredUnits.find((u) => u.id === selectedUnitId) ||
      filteredUnits[0] ||
      units.find((u) => u.id === selectedUnitId) ||
      null
    );
  }, [filteredUnits, units, selectedUnitId]);

  const matchingBookingsForRoom = useMemo(() => {
    if (!activeUnit) return [];
    const targetRoom = (roomNoInput || activeUnit.room_no || '').trim().toLowerCase();
    if (!targetRoom) return [];

    return bookingRows.filter(
      (b) => (b.room_no || '').trim().toLowerCase() === targetRoom
    );
  }, [activeUnit, roomNoInput, bookingRows]);

  useEffect(() => {
    if (!activeUnit) return;
    const rawProj = activeUnit.project_name || '';
    setProjectNameInput(rawProj);
    setHasTypedProjectFilter(false);

    const exactMaster = masterProjects.find(
      (p) =>
        p.project_name_en.trim().toLowerCase() === rawProj.trim().toLowerCase() ||
        (p.project_name_th &&
          p.project_name_th.trim().toLowerCase() === rawProj.trim().toLowerCase())
    );
    setSelectedMasterProject(exactMaster || null);
    setProjectDropdownOpen(false);

    setRoomNoInput(activeUnit.room_no || '');
    setFloorNoInput(activeUnit.floor_no || '');
    setAgPcInput(activeUnit.ag_pc || '');
    setPortfolioStatus(activeUnit.portfolio_status || PORTFOLIO_STATUS_OPTIONS[0]);
    setStatusReasonInput(activeUnit.status_reason || '');
    setStatusReasonNoteInput(activeUnit.status_reason_note || '');
    setAvailableFromDateInput(
      activeUnit.available_from_date ? activeUnit.available_from_date.slice(0, 10) : ''
    );
    setNextFollowupDateInput(
      activeUnit.next_followup_date ? activeUnit.next_followup_date.slice(0, 10) : ''
    );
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
    setEditReasonInput('');
    setLastContactNoteInput('');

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
  }, [activeUnit?.id, resignedNamesSet, masterProjects]);

  function handleSelectMasterProject(proj: ProjectOption) {
    setSelectedMasterProject(proj);
    setProjectNameInput(proj.project_name_en);
    setHasTypedProjectFilter(false);
    setProjectDropdownOpen(false);
  }

  function handleApplyProjectNameFromBooking(bookingProjName: string) {
    const clean = bookingProjName.trim();
    setProjectNameInput(clean);
    setHasTypedProjectFilter(false);
    setProjectDropdownOpen(false);

    const exact = masterProjects.find(
      (p) =>
        p.project_name_en.trim().toLowerCase() === clean.toLowerCase() ||
        (p.project_name_th && p.project_name_th.trim().toLowerCase() === clean.toLowerCase())
    );
    setSelectedMasterProject(exact || null);
    if (!editReasonInput.trim()) {
      setEditReasonInput(`ปรับชื่อโครงการให้ตรงกับข้อมูลลงคิวฝั่ง Booking (${clean})`);
    }
  }

  function handleProjectInputChange(value: string) {
    setProjectNameInput(value);
    setHasTypedProjectFilter(true);
    setProjectDropdownOpen(true);

    const clean = value.trim().toLowerCase();
    const exact = masterProjects.find(
      (p) =>
        p.project_name_en.trim().toLowerCase() === clean ||
        (p.project_name_th && p.project_name_th.trim().toLowerCase() === clean)
    );
    setSelectedMasterProject(exact || null);
  }

  function handleClearProjectSearch() {
    setProjectNameInput('');
    setSelectedMasterProject(null);
    setHasTypedProjectFilter(false);
    setProjectDropdownOpen(true);
  }

  const handoverRecommendation = useMemo(() => {
    if (!activeUnit) return null;

    const agKey = (agPcInput || activeUnit.ag_pc || '').trim().toLowerCase();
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
    if (agPcInput || activeUnit.ag_pc) {
      reasons.push(`ผู้ดูแลเดิม (${agPcInput || activeUnit.ag_pc}) อยู่ในสถานะลาออก/พ้นหน้าที่`);
    } else {
      reasons.push('ห้องยังไม่มีผู้ดูแลหลักในระบบ');
    }

    if (portfolioStatus === 'เช่าปกติ') {
      reasons.push('ห้องยังอยู่ในสถานะเช่าปกติ มีฐานค่าเช่าและต้องดูแลต่อเนื่อง');
    } else if (portfolioStatus === 'ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)') {
      reasons.push('ห้องว่างพร้อมปล่อย — ส่งต่อให้ทีมเช่า/ขายเปิดรับลูกค้าใหม่ได้ทันที');
    } else if (portfolioStatus === 'ระงับชั่วคราว / ติดปัญหา') {
      reasons.push('ห้องติดปัญหา/ระงับชั่วคราว — ต้องติดตามแก้ไขสาเหตุก่อนปล่อยเช่าต่อ');
    }

    return {
      suggestedAssignee: topActiveAg,
      reasons,
    };
  }, [activeUnit, agPcInput, pcStatus, resignedNamesSet, units, portfolioStatus]);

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

  const activeUnitEditLogs = useMemo(() => {
    if (!activeUnit) return [];
    return editLogs.filter(
      (r) => r.unit_id === activeUnit.id || r.bhub_code === activeUnit.bhub_code
    );
  }, [editLogs, activeUnit]);

  const summaryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      'เช่าปกติ': 0,
      'ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)': 0,
      'ระงับชั่วคราว / ติดปัญหา': 0,
      'เจ้าของอยู่เอง / เก็บไว้ใช้เอง': 0,
      'เจ้าของดูแลผู้เช่าต่อเอง / ปล่อยกับเจ้าอื่น': 0,
      'ขายห้องแล้ว / ยุติการดูแลถาวร': 0,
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
      if (u.portfolio_status === 'ขายห้องแล้ว / ยุติการดูแลถาวร') return;
      const daysLeft = calculateDaysUntil(u.latest_lease_end, todayStr);
      if (daysLeft === null || daysLeft < 0) return;
      if (daysLeft <= 30) list30.push({ unit: u, daysLeft });
      else if (daysLeft <= 45) list45.push({ unit: u, daysLeft });
    });

    return { alert45List: list45, alert30List: list30 };
  }, [units, todayStr]);

  async function handleToggleResidentGroup(nextVal: boolean) {
    if (!activeUnit) return;
    setSavingGroupFlag(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from('bhub_units')
        .update({
          has_resident_group: nextVal,
          resident_group_updated_at: nowIso,
          resident_group_by: currentAccountLabel,
          updated_at: nowIso,
        })
        .eq('id', activeUnit.id)
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setUnits((prev) => prev.map((u) => (u.id === activeUnit.id ? (data as BHubUnit) : u)));
      }

      const { data: logData } = await supabase
        .from('bhub_unit_edit_logs')
        .insert([
          {
            unit_id: activeUnit.id,
            bhub_code: activeUnit.bhub_code,
            room_no: activeUnit.room_no,
            edited_by: currentAccountLabel,
            edit_reason: nextVal
              ? 'ยืนยันสร้างกลุ่มลูกบ้านเรียบร้อยแล้ว'
              : 'ยกเลิกเครื่องหมายสร้างกลุ่มลูกบ้าน',
            changes_summary: `สถานะกลุ่มลูกบ้าน: ${nextVal ? 'สร้างกลุ่มแล้ว ✓' : 'ยังไม่สร้างกลุ่ม'}`,
            edited_at: nowIso,
          },
        ])
        .select('*')
        .single();

      if (logData) {
        setEditLogs((prev) => [logData as UnitEditLogRow, ...prev]);
      }

      await pushBhubActionNotificationToAg(
        activeUnit,
        'อัปเดตสถานะกลุ่มลูกบ้าน',
        nextVal ? 'สร้างกลุ่มลูกบ้านเรียบร้อยแล้ว' : 'ยกเลิกเครื่องหมายสร้างกลุ่มลูกบ้าน'
      );

      setStatusMessage(
        nextVal
          ? 'บันทึกสถานะ "สร้างกลุ่มลูกบ้านเรียบร้อยแล้ว" และแจ้ง AG แล้ว ✓'
          : 'อัปเดตสถานะกลุ่มลูกบ้านและแจ้ง AG เรียบร้อยแล้ว'
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'อัปเดตสถานะกลุ่มลูกบ้านไม่สำเร็จ');
    } finally {
      setSavingGroupFlag(false);
    }
  }

  async function handleSaveLatestContact() {
    if (!activeUnit) return;
    if (!lastContactNoteInput.trim()) {
      setErrorMessage('กรุณาระบุรายละเอียดการติดต่อก่อนกดบันทึกค่ะ');
      return;
    }

    setSavingContactNote(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const nowIso = new Date().toISOString();
      const noteText = lastContactNoteInput.trim();

      const { data: careData } = await supabase
        .from('bhub_unit_care_logs')
        .insert([
          {
            unit_id: activeUnit.id,
            bhub_code: activeUnit.bhub_code,
            room_no: activeUnit.room_no,
            event_date: todayStr || nowIso.slice(0, 10),
            category: 'BHub ดำเนินการอัปเดตลูกค้า',
            inspector_or_staff: currentAccountLabel,
            ag_pc_snapshot: `${activeUnit.ag_pc || '-'} (${pcStatus})`,
            detail_summary: `${noteText} • ดำเนินการโดย BHub Assistant (${currentAccountLabel})`,
          },
        ])
        .select('*')
        .single();

      if (careData) {
        setCareLogs((prev) => [careData as UnitCareLogRow, ...prev]);
      }

      const agNoticeNote = `[BHub ดำเนินการแล้ว: อัปเดตลูกค้า] ${noteText} (โดย ${currentAccountLabel})`;
      const { data, error } = await supabase
        .from('bhub_units')
        .update({
          last_contact_note: agNoticeNote,
          last_contact_at: nowIso,
          last_contact_by: currentAccountLabel,
          updated_at: nowIso,
        })
        .eq('id', activeUnit.id)
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setUnits((prev) => prev.map((u) => (u.id === activeUnit.id ? (data as BHubUnit) : u)));
      }

      setLastContactNoteInput('');
      setStatusMessage(
        `บันทึกการดำเนินการและส่งแจ้งเตือนไปที่กระดิ่งหน้าพอร์ท AG แล้ว (โดย ${currentAccountLabel})`
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'บันทึกการติดต่อไม่สำเร็จ');
    } finally {
      setSavingContactNote(false);
    }
  }

  async function handleSaveUnitSnapshot(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUnit) return;
    setStatusMessage(null);
    setErrorMessage(null);

    const cleanProjectName = selectedMasterProject
      ? selectedMasterProject.project_name_en.trim()
      : projectNameInput.trim() || activeUnit.project_name;
    const cleanRoomNo = roomNoInput.trim() || activeUnit.room_no;
    const cleanFloorNo = floorNoInput.trim() || null;
    const cleanAgPc = agPcInput.trim() || null;
    const cleanStatusReason = statusReasonInput.trim() || null;
    const cleanStatusReasonNote = statusReasonNoteInput.trim() || null;
    const cleanAvailableFrom = availableFromDateInput.trim() || null;
    const cleanNextFollowup = nextFollowupDateInput.trim() || null;
    const rentNumber = currentRent.trim() === '' ? null : Number(currentRent);
    const effectiveAssignee =
      pcStatus === 'ลาออก (ส่งคลังกลาง)'
        ? centerAssignee.trim() ||
          handoverRecommendation?.suggestedAssignee ||
          'Center (ทีมดูแลกลาง)'
        : centerAssignee.trim() || null;

    const diffs: string[] = [];
    if (cleanProjectName !== (activeUnit.project_name || '')) {
      diffs.push(`โครงการ: "${activeUnit.project_name || '-'}" → "${cleanProjectName}"`);
    }
    if (cleanRoomNo !== (activeUnit.room_no || '')) {
      diffs.push(`เลขห้อง: "${activeUnit.room_no || '-'}" → "${cleanRoomNo}"`);
    }
    if ((cleanFloorNo || '') !== (activeUnit.floor_no || '')) {
      diffs.push(`ชั้น: "${activeUnit.floor_no || '-'}" → "${cleanFloorNo || '-'}"`);
    }
    if ((cleanAgPc || '') !== (activeUnit.ag_pc || '')) {
      diffs.push(`AG(PC): "${activeUnit.ag_pc || '-'}" → "${cleanAgPc || '-'}"`);
    }
    if (portfolioStatus !== (activeUnit.portfolio_status || '')) {
      diffs.push(`สถานะพอร์ท: "${activeUnit.portfolio_status || '-'}" → "${portfolioStatus}"`);
    }
    if ((cleanStatusReason || '') !== (activeUnit.status_reason || '')) {
      diffs.push(`สาเหตุ: "${activeUnit.status_reason || '-'}" → "${cleanStatusReason || '-'}"`);
    }
    if ((cleanStatusReasonNote || '') !== (activeUnit.status_reason_note || '')) {
      diffs.push(
        `รายละเอียดสาเหตุ: "${activeUnit.status_reason_note || '-'}" → "${
          cleanStatusReasonNote || '-'
        }"`
      );
    }
    if (
      (cleanAvailableFrom || '') !== ((activeUnit.available_from_date || '').slice(0, 10))
    ) {
      diffs.push(
        `วันว่างทำการตลาดรอ: "${
          activeUnit.available_from_date
            ? formatThaiSlashFromIso(activeUnit.available_from_date)
            : '-'
        }" → "${cleanAvailableFrom ? formatThaiSlashFromIso(cleanAvailableFrom) : '-'}"`
      );
    }
    if ((cleanNextFollowup || '') !== (activeUnit.next_followup_date || '').slice(0, 10)) {
      diffs.push(
        `วันนัดทักเจ้าของรอบหน้า: "${
          activeUnit.next_followup_date ? formatThaiSlashFromIso(activeUnit.next_followup_date) : '-'
        }" → "${cleanNextFollowup ? formatThaiSlashFromIso(cleanNextFollowup) : '-'}"`
      );
    }
    if ((currentOwnerName.trim() || '') !== (activeUnit.current_owner_name || '')) {
      diffs.push(
        `เจ้าของ: "${activeUnit.current_owner_name || '-'}" → "${currentOwnerName.trim() || '-'}"`
      );
    }
    if ((currentOwnerPhone.trim() || '') !== (activeUnit.current_owner_phone || '')) {
      diffs.push(
        `เบอร์เจ้าของ: "${activeUnit.current_owner_phone || '-'}" → "${
          currentOwnerPhone.trim() || '-'
        }"`
      );
    }
    if ((currentTenantName.trim() || '') !== (activeUnit.current_tenant_name || '')) {
      diffs.push(
        `ผู้เช่า: "${activeUnit.current_tenant_name || '-'}" → "${currentTenantName.trim() || '-'}"`
      );
    }
    if ((currentTenantPhone.trim() || '') !== (activeUnit.current_tenant_phone || '')) {
      diffs.push(
        `เบอร์ผู้เช่า: "${activeUnit.current_tenant_phone || '-'}" → "${
          currentTenantPhone.trim() || '-'
        }"`
      );
    }
    if ((rentNumber ?? null) !== (activeUnit.current_rent ?? null)) {
      diffs.push(
        `ค่าเช่า: "${formatMoney(activeUnit.current_rent)}" → "${formatMoney(rentNumber)}"`
      );
    }
    if ((latestLeaseEnd || '') !== (activeUnit.latest_lease_end || '')) {
      diffs.push(
        `วันหมดสัญญา: "${activeUnit.latest_lease_end || '-'}" → "${latestLeaseEnd || '-'}"`
      );
    }
    if (pcStatus !== (activeUnit.pc_status || '')) {
      diffs.push(`สถานะ AG: "${activeUnit.pc_status || '-'}" → "${pcStatus}"`);
    }
    if ((effectiveAssignee || '') !== (activeUnit.center_assignee || '')) {
      diffs.push(
        `ผู้ดูแลรับช่วงต่อ: "${activeUnit.center_assignee || '-'}" → "${effectiveAssignee || '-'}"`
      );
    }
    if ((tm30Ref.trim() || '') !== (activeUnit.tm30_ref || '')) {
      diffs.push(`TM30/รหัส: "${activeUnit.tm30_ref || '-'}" → "${tm30Ref.trim() || '-'}"`);
    }

    if (diffs.length === 0 && !editReasonInput.trim()) {
      setErrorMessage('ยังไม่มีข้อมูลส่วนใดถูกแก้ไขค่ะ');
      return;
    }

    if (!editReasonInput.trim()) {
      setErrorMessage(
        'กรุณาระบุ "เหตุผลในการแก้ไขข้อมูล" ก่อนกดบันทึก เพื่อเก็บประวัติตรวจสอบย้อนหลังค่ะ'
      );
      return;
    }

    setSavingUnit(true);
    try {
      const nowIso = new Date().toISOString();
      const reasonClean = editReasonInput.trim();
      const payload: Record<string, any> = {
        project_name: cleanProjectName,
        project_name_raw: activeUnit.project_name_raw || activeUnit.project_name,
        room_no: cleanRoomNo,
        floor_no: cleanFloorNo,
        ag_pc: cleanAgPc,
        portfolio_status: portfolioStatus,
        status_reason: cleanStatusReason,
        status_reason_note: cleanStatusReasonNote,
        available_from_date: cleanAvailableFrom,
        next_followup_date: cleanNextFollowup,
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
        updated_at: nowIso,
      };

      const { data, error } = await supabase
        .from('bhub_units')
        .update(payload)
        .eq('id', activeUnit.id)
        .select('*')
        .single();

      if (error) {
        const fallbackPayload = { ...payload };
        delete fallbackPayload.status_reason;
        delete fallbackPayload.status_reason_note;
        delete fallbackPayload.available_from_date;
        delete fallbackPayload.next_followup_date;
        const fallbackRes = await supabase
          .from('bhub_units')
          .update(fallbackPayload)
          .eq('id', activeUnit.id)
          .select('*')
          .single();
        if (fallbackRes.error) throw fallbackRes.error;
        if (fallbackRes.data) {
          setUnits((prev) =>
            prev.map((u) =>
              u.id === activeUnit.id
                ? {
                    ...(fallbackRes.data as BHubUnit),
                    status_reason: cleanStatusReason,
                    status_reason_note: cleanStatusReasonNote,
                    available_from_date: cleanAvailableFrom,
                    next_followup_date: cleanNextFollowup,
                  }
                : u
            )
          );
        }
      } else if (data) {
        setCenterAssignee(effectiveAssignee || '');
        setUnits((prev) => prev.map((u) => (u.id === activeUnit.id ? (data as BHubUnit) : u)));
      }

      const { data: logData, error: logErr } = await supabase
        .from('bhub_unit_edit_logs')
        .insert([
          {
            unit_id: activeUnit.id,
            bhub_code: activeUnit.bhub_code,
            room_no: cleanRoomNo,
            edited_by: currentAccountLabel,
            edit_reason: reasonClean,
            changes_summary: diffs.length > 0 ? diffs.join(' | ') : 'ยืนยันตรวจสอบข้อมูลห้อง',
            edited_at: nowIso,
          },
        ])
        .select('*')
        .single();

      if (!logErr && logData) {
        setEditLogs((prev) => [logData as UnitEditLogRow, ...prev]);
      }

      await pushBhubActionNotificationToAg(
        { ...activeUnit, project_name: cleanProjectName, room_no: cleanRoomNo },
        'อัปเดตสถานะห้อง / การทำตลาดรอ',
        `${reasonClean}${
          cleanAvailableFrom ? ` • ว่างพร้อมปล่อยวันที่ ${formatThaiSlashFromIso(cleanAvailableFrom)}` : ''
        }${diffs.length > 0 ? ` (${diffs.join(', ')})` : ''}`
      );

      setEditReasonInput('');
      setStatusMessage(
        `บันทึกการแก้ไข แจ้งเตือน AG และเก็บประวัติเรียบร้อยแล้ว (แก้ไขโดย: ${currentAccountLabel})`
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'อัปเดตข้อมูลห้องไม่สำเร็จ');
    } finally {
      setSavingUnit(false);
    }
  }

  async function handleAddLeaseHistory(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUnit) return;
    setSavingLease(true);
    setStatusMessage(null);
    setErrorMessage(null);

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

      await pushBhubActionNotificationToAg(
        activeUnit,
        `อัปเดตรอบสัญญา (${leaseType})`,
        `ค่าเช่า ${formatMoney(newNum)}${
          leaseEndDate ? ` • สิ้นสุด ${leaseEndDate}` : ''
        }${leaseRemarks.trim() ? ` • ${leaseRemarks.trim()}` : ''}`
      );

      setLeaseRemarks('');
      setShowAddLeaseForm(false);
      setStatusMessage('เพิ่มประวัติรอบสัญญาใหม่และแจ้ง AG เรียบร้อยแล้ว');
    } catch (err: any) {
      setErrorMessage(err?.message || 'บันทึกประวัติรอบสัญญาไม่สำเร็จ');
    } finally {
      setSavingLease(false);
    }
  }

  async function handleAddCareLog(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUnit) return;
    setSavingCare(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const cleanDetail = detailSummary.trim() || 'บันทึกการดำเนินการเรียบร้อยแล้ว';
      const { data, error } = await supabase
        .from('bhub_unit_care_logs')
        .insert([
          {
            unit_id: activeUnit.id,
            bhub_code: activeUnit.bhub_code,
            room_no: activeUnit.room_no,
            event_date: eventDate || todayStr,
            category: careCategory,
            inspector_or_staff: inspectorOrStaff.trim() || currentAccountLabel,
            ag_pc_snapshot: `${activeUnit.ag_pc || '-'} (${pcStatus})`,
            tm30_or_access_ref: careTm30Ref.trim() || null,
            handover_date: handoverDate || null,
            return_date: returnDate || null,
            photo_before_handover: photoBefore.trim() || null,
            photo_after_return: photoAfter.trim() || null,
            detail_summary: `${cleanDetail} • ดำเนินการโดย BHub Assistant (${currentAccountLabel})`,
          },
        ])
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setCareLogs((prev) => [data as UnitCareLogRow, ...prev]);
      }

      const nowIso = new Date().toISOString();
      const agNoticeNote = `[BHub ดำเนินการแล้ว: ${careCategory}] ${cleanDetail} (โดย ${currentAccountLabel})`;
      await supabase
        .from('bhub_units')
        .update({
          last_contact_note: agNoticeNote,
          last_contact_at: nowIso,
          last_contact_by: currentAccountLabel,
          updated_at: nowIso,
        })
        .eq('id', activeUnit.id);

      setUnits((prev) =>
        prev.map((u) =>
          u.id === activeUnit.id
            ? {
                ...u,
                last_contact_note: agNoticeNote,
                last_contact_at: nowIso,
                last_contact_by: currentAccountLabel,
              }
            : u
        )
      );

      setDetailSummary('');
      setShowAddCareForm(false);
      setStatusMessage('เพิ่มบันทึกการดูแลและแจ้งเตือน AG เรียบร้อยแล้ว');
    } catch (err: any) {
      setErrorMessage(err?.message || 'บันทึกประวัติการดูแลไม่สำเร็จ');
    } finally {
      setSavingCare(false);
    }
  }

  const agSummaryText = useMemo(() => {
    if (!activeUnit) return '';
    const daysLeft = calculateDaysUntil(activeUnit.latest_lease_end, todayStr);
    const recentCare = activeUnitCareLogs
      .slice(0, 3)
      .map((c) => `- [${c.event_date}] ${c.category}: ${c.detail_summary || '-'}`)
      .join('\n');

    const projDisplay = selectedMasterProject?.project_name_th
      ? `${selectedMasterProject.project_name_en} (${selectedMasterProject.project_name_th})`
      : projectNameInput.trim() || activeUnit.project_name;

    return [
      `[BHub Assistant • แฟ้มประวัติห้อง & ส่งกลับ AG เจ้าของเคส]`,
      `โครงการ: ${projDisplay} | ห้อง ${roomNoInput.trim() || activeUnit.room_no}${
        floorNoInput.trim() ? ` ชั้น ${floorNoInput.trim()}` : ''
      }`,
      `กลุ่มลูกบ้าน: ${
        activeUnit.has_resident_group ? 'สร้างกลุ่มเรียบร้อยแล้ว ✓' : 'ยังไม่สร้างกลุ่ม'
      }`,
      `สถานะ: ${portfolioStatus} | ค่าเช่าปัจจุบัน: ${formatMoney(Number(currentRent || 0))}`,
      availableFromDateInput.trim()
        ? `🗓️ ห้องว่างพร้อมปล่อย / ทำการตลาดรอวันที่: ${formatThaiSlashFromIso(
            availableFromDateInput.trim()
          )}`
        : '',
      statusReasonInput.trim() ? `สาเหตุ: ${statusReasonInput.trim()}` : '',
      statusReasonNoteInput.trim() ? `รายละเอียดสาเหตุ: ${statusReasonNoteInput.trim()}` : '',
      nextFollowupDateInput.trim()
        ? `นัดทักเจ้าของรอบหน้า: ${formatThaiSlashFromIso(nextFollowupDateInput.trim())}`
        : '',
      `เจ้าของ: ${currentOwnerName || '-'} (${currentOwnerPhone || '-'}) • ${ownerMode}`,
      `ผู้เช่า: ${currentTenantName || '-'} (${currentTenantPhone || '-'})`,
      `AG(PC): ${agPcInput || activeUnit.ag_pc || '-'} (${pcStatus})${
        centerAssignee.trim() ? ` -> Center จัดสรร: ${centerAssignee.trim()}` : ''
      }`,
      latestLeaseEnd
        ? `วันสิ้นสุดสัญญา: ${latestLeaseEnd}${daysLeft !== null ? ` (เหลืออีก ${daysLeft} วัน)` : ''}`
        : '',
      tm30Ref.trim() ? `ข้อมูล TM30 / รหัสผ่าน: ${tm30Ref.trim()}` : '',
      activeUnit.last_contact_note
        ? `ติดต่อล่าสุด (${formatThaiDateTime(activeUnit.last_contact_at)} โดย ${
            activeUnit.last_contact_by || '-'
          }): ${activeUnit.last_contact_note}`
        : '',
      recentCare ? `ประวัติการดูแลล่าสุดโดย BHub:\n${recentCare}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, [
    activeUnit,
    selectedMasterProject,
    projectNameInput,
    roomNoInput,
    floorNoInput,
    agPcInput,
    todayStr,
    activeUnitCareLogs,
    portfolioStatus,
    availableFromDateInput,
    statusReasonInput,
    statusReasonNoteInput,
    nextFollowupDateInput,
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
    groupFilter !== 'ALL' ||
    winbackDueOnly ||
    awaitingQueueOnly ||
    Boolean(monthFilter);

  const isTm30Requested =
    /\[TM30:\s*ต้องทำ\]|Email เจ้าของ:|Email ผู้เช่า:|Password ผู้เช่า:/i.test(tm30Ref);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 antialiased">
      <header className="bg-white border-b border-slate-200/90 sticky top-0 z-20 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-2.5 h-9 rounded-full bg-[#0B2545]" />
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold text-[#0B2545] tracking-tight">
                  แฟ้มประวัติห้อง (BHub Assistant)
                </h1>
                <p className="text-xs text-slate-500">
                  บัญชีที่ใช้งานอยู่:{' '}
                  <strong className="text-slate-700">{currentAccountLabel}</strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={csvFileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleImportUnitsCsv}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => handleExportUnitsCsv(filteredUnits)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold transition cursor-pointer"
              >
                <span>⬇️</span>
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                disabled={importingCsv}
                onClick={() => csvFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0B2545] border border-[#2596BE] text-xs font-bold transition disabled:opacity-50 cursor-pointer"
              >
                <span>⬆️</span>
                <span>{importingCsv ? 'กำลังนำเข้า...' : 'Import CSV'}</span>
              </button>

              <button
                type="button"
                onClick={loadAllTables}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                <span>🔄</span>
                <span>รีเฟรชข้อมูล</span>
              </button>

              <Link
                href="/"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white text-xs font-bold shadow-2xs transition"
              >
                <span>←</span>
                <span>กลับ Dashboard</span>
              </Link>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/care-tracker"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow-2xs transition"
              >
                <span>🛠️</span>
                <span>ติดตามงาน &amp; คิดค่าน้ำ/ประกัน</span>
              </Link>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setBellOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 text-xs font-bold transition cursor-pointer"
                >
                  <span>🔔</span>
                  <span>แจ้งเตือนจาก AG</span>
                  {unreadAssistantBellCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold leading-none">
                      {unreadAssistantBellCount}
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-start justify-center pt-20 px-4">
                    <div className="w-full max-w-lg rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-300 overflow-hidden">
                      <div className="bg-[#0B2545] text-white px-4 py-3 flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-extrabold text-white">
                          🔔 รายการแจ้งเตือนจาก AG ({assistantBellItems.length})
                        </span>
                        <div className="flex items-center gap-3">
                          {unreadAssistantBellCount > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                markAssistantBellIdsRead(assistantBellItems.map((i) => i.id))
                              }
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
                        {assistantBellItems.length === 0 ? (
                          <div className="p-6 text-center text-xs sm:text-sm font-semibold text-slate-700">
                            ยังไม่มีรายการแจ้งสถานะหรือปัญหาจาก AG
                          </div>
                        ) : (
                          assistantBellItems.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSelectBellItem(item)}
                              className={`w-full text-left p-4 hover:bg-sky-50 transition cursor-pointer space-y-1.5 ${
                                item.isUnread ? 'bg-amber-50' : 'bg-white'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
                                  🏢 {item.roomTitle}
                                </span>
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-extrabold shrink-0">
                                  {item.actionText}
                                </span>
                              </div>
                              <div className="text-xs font-bold text-slate-900">
                                👤 ส่งโดย: {item.senderAg} • 📅 {item.dateText}
                                {item.availableFromIso
                                  ? ` • 🗓️ ว่าง: ${formatThaiSlashFromIso(item.availableFromIso)}`
                                  : ''}
                                {item.nextFollowupIso
                                  ? ` • 🔄 นัดทัก: ${formatThaiSlashFromIso(item.nextFollowupIso)}`
                                  : ''}
                              </div>
                              <div className="text-xs font-medium text-slate-700 whitespace-pre-line break-words">
                                {item.detailText}
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setAwaitingQueueOnly((prev) => !prev);
                  setStatusFilter('ALL');
                  setWinbackDueOnly(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  awaitingQueueOnly
                    ? 'bg-sky-700 text-white border-sky-700'
                    : 'bg-sky-50 hover:bg-sky-100 text-sky-950 border-sky-200'
                }`}
              >
                <span>📣</span>
                <span>ทำตลาดรอ / รอลงคิว AG</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                    awaitingQueueOnly ? 'bg-white text-sky-800' : 'bg-sky-700 text-white'
                  }`}
                >
                  {awaitingQueueUnits.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowAlertsDrawer((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  showAlertsDrawer
                    ? 'bg-amber-600 text-white border-amber-600'
                    : totalAlerts > 0
                    ? 'bg-amber-50/90 border-amber-200 text-amber-900 hover:bg-amber-100/80'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>⏳</span>
                <span>หมดสัญญา 45/30 วัน</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                    showAlertsDrawer
                      ? 'bg-white text-amber-700'
                      : 'bg-amber-500 text-white'
                  }`}
                >
                  {totalAlerts}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setWinbackDueOnly((prev) => !prev);
                  setAwaitingQueueOnly(false);
                  setStatusFilter('ALL');
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  winbackDueOnly
                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-950 border-indigo-200'
                }`}
              >
                <span>🔄</span>
                <span>ครบกำหนดทักเจ้าของเก่า</span>
                <span className="px-1.5 py-0.5 rounded-full bg-indigo-700 text-white text-[10px] font-extrabold leading-none">
                  {winbackDueUnits.length}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTransferReport((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  showTransferReport
                    ? 'bg-indigo-700 text-white border-indigo-700'
                    : 'bg-indigo-50 border-indigo-200 hover:bg-indigo-100 text-indigo-950'
                }`}
              >
                <span>📋</span>
                <span>ประวัติการโอนห้อง</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                    showTransferReport
                      ? 'bg-white text-indigo-800'
                      : 'bg-indigo-700 text-white'
                  }`}
                >
                  {transferredRoomsSummary.length}
                </span>
              </button>

              <Link
                href="/employees"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-950 text-xs font-bold transition"
              >
                <span>👥</span>
                <span>พนักงาน &amp; สถานะ</span>
              </Link>

              <Link
                href="/executive"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 hover:bg-sky-100 text-sky-950 text-xs font-bold transition"
              >
                <span>📊</span>
                <span>ภาพรวมผู้บริหาร</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-5">
        {showTransferReport && transferredRoomsSummary.length > 0 && (
          <div className="bg-white rounded-2xl border border-indigo-200 p-4 sm:p-5 shadow-xs space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-indigo-950">
                  🔄 รายการห้องที่มีการโอนดูแลต่อ (แจ้งแอดมิน • บัญชีญดา): โอนจากห้องไหน / จากใคร / เมื่อไหร่
                </h2>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  ห้องที่ถูกโอนไปให้ผู้ดูแลต่อแล้วจะถูกคัดออกจากรายการค้นหาที่ค้างจัดการ เพื่อให้เหลือเฉพาะห้องที่ยังไม่ได้โอน
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTransferReport(false)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                ซ่อนกล่องนี้ ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto">
              {transferredRoomsSummary.map((tr) => (
                <div
                  key={tr.unitId}
                  className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-200/80 flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="font-extrabold text-[#0B2545]">🏢 {tr.roomLabel}</div>
                    <div className="text-[11px] font-semibold text-slate-800">
                      โอนจาก: <span className="text-rose-700">{tr.fromAg}</span> → โอนให้:{' '}
                      <span className="text-emerald-800">{tr.toAssignee}</span>
                    </div>
                    <div className="text-[11px] text-slate-600">🕒 โอนเมื่อ: {tr.transferredAt}</div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUnitId(tr.unitId);
                        setActiveTab('EDITS');
                      }}
                      className="text-[11px] font-bold text-indigo-800 hover:underline cursor-pointer"
                    >
                      ดูประวัติแฟ้ม →
                    </button>
                    <button
                      type="button"
                      disabled={notifyingTransferId === tr.unitId}
                      onClick={() => handleNotifyAdminTransfer(tr)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {notifyingTransferId === tr.unitId ? 'กำลังแจ้ง...' : '✓ แจ้งแอดมิน (บัญชีญดา)'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('ALL');
              setWinbackDueOnly(false);
              setAwaitingQueueOnly(false);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              statusFilter === 'ALL' && !winbackDueOnly && !awaitingQueueOnly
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
              onClick={() => {
                setWinbackDueOnly(false);
                setAwaitingQueueOnly(false);
                setStatusFilter(statusFilter === st ? 'ALL' : st);
              }}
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

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-[#0B2545] text-sm">
                📋 สรุปผลการค้นหาปัจจุบัน: พบ {searchReportSummary.totalRooms} ห้อง
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-900 font-semibold">
                ห้องว่างพร้อมปล่อย: {summaryCounts['ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)'] ?? 0} ห้อง
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                ดูแลเอง / ปล่อยเจ้าอื่น: {summaryCounts['เจ้าของดูแลผู้เช่าต่อเอง / ปล่อยกับเจ้าอื่น'] ?? 0} ห้อง
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                สร้างกลุ่มลูกบ้านแล้ว {searchReportSummary.groupCreatedCount} /{' '}
                {searchReportSummary.totalRooms} ห้อง
              </span>
            </div>

            {hasAnyFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setProjectFilter('ALL');
                  setEmployeeFilter('ALL');
                  setGroupFilter('ALL');
                  setWinbackDueOnly(false);
                  setAwaitingQueueOnly(false);
                  setMonthFilter('');
                }}
                className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                ล้างตัวกรองทั้งหมด ✕
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
              <div className="font-bold text-slate-700">
                🏢 แยกตามโครงการ ({searchReportSummary.byProject.length} โครงการ)
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {searchReportSummary.byProject.map(([projName, count]) => (
                  <button
                    key={projName}
                    type="button"
                    onClick={() =>
                      setProjectFilter(projectFilter === projName ? 'ALL' : projName)
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                      projectFilter === projName
                        ? 'bg-[#0B2545] text-white border-[#0B2545]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-sky-50'
                    }`}
                  >
                    {projName} <strong>({count} ห้อง)</strong>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
              <div className="font-bold text-slate-700">
                👤 แยกตามพนักงานดูแล ({searchReportSummary.byEmployee.length} คน)
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {searchReportSummary.byEmployee.map(([empName, count]) => (
                  <button
                    key={empName}
                    type="button"
                    onClick={() =>
                      setEmployeeFilter(employeeFilter === empName ? 'ALL' : empName)
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                      employeeFilter === empName
                        ? 'bg-[#0B2545] text-white border-[#0B2545]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-sky-50'
                    }`}
                  >
                    {empName} <strong>({count} ห้อง)</strong>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(projectFilter !== 'ALL' || employeeFilter !== 'ALL' || search.trim() !== '') &&
            filteredUnits.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                  รายชื่อห้องที่พบ ({filteredUnits.length} ห้อง) — คลิกเลขห้องเพื่อเปิดแฟ้ม:
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {filteredUnits.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setSelectedUnitId(u.id)}
                      className={`px-2 py-0.5 rounded-md border text-[11px] cursor-pointer transition ${
                        activeUnit?.id === u.id
                          ? 'bg-sky-600 text-white border-sky-600 font-bold'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {u.project_name} • ห้อง {u.room_no}
                      {u.has_resident_group ? ' ✓' : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}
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

        {errorMessage && (
          <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center justify-between">
            <span>⚠️ {errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-rose-600 hover:text-rose-900 cursor-pointer"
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
                placeholder="ค้นหาเลขห้อง, โครงการ, เจ้าของ, สาเหตุ, พนักงาน..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#2596BE]"
              />

              <div className="grid grid-cols-1 gap-2 text-xs">
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2596BE]"
                >
                  <option value="ALL">
                    🏢 ค้นหาโดยชื่อโครงการมาตรฐาน: ทั้งหมด ({filterProjectOptions.length})
                  </option>
                  {filterProjectOptions.map((proj) => (
                    <option key={proj.key} value={proj.key}>
                      {proj.label}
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

                <select
                  value={groupFilter}
                  onChange={(e) =>
                    setGroupFilter(e.target.value as 'ALL' | 'CREATED' | 'PENDING')
                  }
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2596BE]"
                >
                  <option value="ALL">💬 สถานะกลุ่มลูกบ้าน: ทั้งหมด</option>
                  <option value="CREATED">✓ สร้างกลุ่มลูกบ้านเรียบร้อยแล้ว</option>
                  <option value="PENDING">⏳ ยังไม่สร้างกลุ่มลูกบ้าน</option>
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

              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span>พบทั้งหมด {filteredUnits.length} ห้อง</span>
                {hasAnyFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setProjectFilter('ALL');
                      setEmployeeFilter('ALL');
                      setGroupFilter('ALL');
                      setWinbackDueOnly(false);
                      setAwaitingQueueOnly(false);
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
                      <div className="mt-1.5 flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getStatusBadgeStyle(
                              u.portfolio_status
                            )}`}
                          >
                            {u.portfolio_status}
                          </span>
                          {u.has_resident_group && (
                            <span className="inline-block px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
                              ✓ กลุ่มลูกบ้าน
                            </span>
                          )}
                        </div>
                        {u.available_from_date ? (
                          <span className="text-[11px] font-extrabold text-sky-900 shrink-0">
                            🗓️ ว่าง {formatThaiSlashFromIso(u.available_from_date)}
                          </span>
                        ) : u.next_followup_date ? (
                          <span className="text-[11px] font-bold text-indigo-800 shrink-0">
                            🔄 ทัก {formatThaiSlashFromIso(u.next_followup_date)}
                          </span>
                        ) : (
                          u.latest_lease_end && (
                            <span className="text-[11px] text-slate-400 shrink-0">
                              หมด {u.latest_lease_end}
                            </span>
                          )
                        )}
                      </div>
                      {u.status_reason && (
                        <div className="text-[11px] font-semibold text-rose-800 mt-1 truncate">
                          สาเหตุ: {u.status_reason}
                        </div>
                      )}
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
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-medium text-slate-400">
                        {activeUnit.zone_location || 'กรุงเทพฯ และปริมณฑล'} • อยู่ในระบบ{' '}
                        {calculateYearsInSystem(activeUnit.system_entry_date, todayStr)}
                      </div>
                      <h2 className="text-xl font-bold text-slate-900 mt-1">
                        {selectedMasterProject
                          ? selectedMasterProject.project_name_en
                          : projectNameInput.trim() || activeUnit.project_name}{' '}
                        <span className="text-[#0B2545]">
                          • ห้อง {roomNoInput.trim() || activeUnit.room_no}
                          {floorNoInput.trim() ? ` (ชั้น ${floorNoInput.trim()})` : ''}
                        </span>
                      </h2>
                      {selectedMasterProject?.project_name_th && (
                        <div className="text-xs text-slate-500 mt-0.5">
                          ชื่อไทย: {selectedMasterProject.project_name_th}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <label
                        className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer transition select-none ${
                          activeUnit.has_resident_group
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(activeUnit.has_resident_group)}
                          disabled={savingGroupFlag}
                          onChange={(e) => handleToggleResidentGroup(e.target.checked)}
                          className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                        />
                        <span>สร้างกลุ่มลูกบ้านเรียบร้อยแล้ว</span>
                      </label>

                      {activeUnit.has_resident_group && activeUnit.resident_group_by && (
                        <div className="text-[11px] text-emerald-700">
                          ยืนยันโดย {activeUnit.resident_group_by} •{' '}
                          {formatThaiDateTime(activeUnit.resident_group_updated_at)}
                        </div>
                      )}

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
                  </div>

                  <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200/80 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-indigo-950">
                        📞 บันทึกการดำเนินการ / การติดต่อ (บันทึกแล้วจะแจ้งเตือนที่กระดิ่งหน้าพอร์ท AG)
                      </span>
                      {activeUnit.last_contact_by ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900 font-semibold text-[11px]">
                          อัปเดตล่าสุด: {activeUnit.last_contact_by} •{' '}
                          {formatThaiDateTime(activeUnit.last_contact_at)}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          ยังไม่มีบันทึกการติดต่อในแฟ้มนี้
                        </span>
                      )}
                    </div>

                    {activeUnit.last_contact_note && (
                      <div className="p-2.5 rounded-lg bg-white border border-indigo-100 text-slate-800">
                        <span className="font-semibold text-indigo-900">ข้อความล่าสุด: </span>
                        {activeUnit.last_contact_note}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={lastContactNoteInput}
                        onChange={(e) => setLastContactNoteInput(e.target.value)}
                        placeholder="พิมพ์รายละเอียดการดำเนินการกับลูกค้า/เจ้าของ (เช่น รับทราบเปิดทำตลาดรอวันที่ 2/1/70 รอลงคิวจาก AG)..."
                        className="flex-1 px-3.5 py-2 rounded-xl border border-indigo-200 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        disabled={savingContactNote}
                        onClick={handleSaveLatestContact}
                        className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-semibold transition cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {savingContactNote ? 'กำลังบันทึก...' : 'บันทึกและแจ้ง AG'}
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
                      <ul className="list-disc list-inside space-y-0.5 text-rose-900/90">
                        {handoverRecommendation.reasons.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                      <div className="text-[11px] text-slate-400">ค่าเช่าปัจจุบัน</div>
                      <div className="text-sm font-bold text-slate-800 mt-0.5">
                        {formatMoney(Number(currentRent || 0))}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200/80">
                      <div className="text-[11px] font-bold text-sky-900">วันว่าง / ทำตลาดรอ</div>
                      <div className="text-sm font-extrabold text-sky-950 mt-0.5">
                        {availableFromDateInput
                          ? formatThaiSlashFromIso(availableFromDateInput)
                          : latestLeaseEnd || '-'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                      <div className="text-[11px] text-slate-400">นัดทักเจ้าของรอบหน้า</div>
                      <div className="text-sm font-bold text-indigo-900 mt-0.5">
                        {nextFollowupDateInput ? formatThaiSlashFromIso(nextFollowupDateInput) : '-'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                      <div className="text-[11px] text-slate-400">ประวัติสัญญา / แก้ไขแฟ้ม</div>
                      <div className="text-sm font-bold text-slate-800 mt-0.5">
                        {activeUnitLeases.length} รอบ / {activeUnitEditLogs.length} ครั้ง
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap border-b border-slate-200 pt-2 gap-6 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setActiveTab('OVERVIEW')}
                      className={`pb-3 border-b-2 transition cursor-pointer ${
                        activeTab === 'OVERVIEW'
                          ? 'border-[#0B2545] text-[#0B2545]'
                          : 'border-transparent text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      1. ข้อมูลห้อง &amp; แก้ไขแฟ้ม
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
                    <button
                      type="button"
                      onClick={() => setActiveTab('EDITS')}
                      className={`pb-3 border-b-2 transition cursor-pointer ${
                        activeTab === 'EDITS'
                          ? 'border-[#0B2545] text-[#0B2545]'
                          : 'border-transparent text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      4. ประวัติการแก้ไขแฟ้ม ({activeUnitEditLogs.length})
                    </button>
                  </div>
                </div>

                {activeTab === 'OVERVIEW' && (
                  <form
                    onSubmit={handleSaveUnitSnapshot}
                    className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-5 text-xs"
                  >
                    <div className="p-4 rounded-xl bg-sky-50/40 border border-sky-200/80 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-800">
                          ข้อมูลโครงสร้างห้อง (ดึงรายชื่อโครงการมาตรฐานชุดเดียวกับหน้า Booking)
                        </span>
                        {activeUnit.project_name_raw && (
                          <span className="text-[11px] text-slate-400">
                            ชื่อโครงการต้นฉบับ: {activeUnit.project_name_raw}
                          </span>
                        )}
                      </div>

                      {matchingBookingsForRoom.length > 0 && (
                        <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-1.5">
                          <div className="font-bold text-emerald-950">
                            📌 พบประวัติลงคิวฝั่ง Booking ของห้อง {roomNoInput || activeUnit.room_no}:
                          </div>
                          <div className="space-y-1.5">
                            {matchingBookingsForRoom.slice(0, 3).map((bk) => (
                              <div
                                key={bk.id}
                                className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-emerald-200"
                              >
                                <div>
                                  <span className="font-bold text-[#0B2545]">
                                    {bk.project_name}
                                  </span>
                                  <span className="text-[11px] text-slate-500 ml-2">
                                    ({bk.case_type || '-'} • {bk.date || '-'} • AG:{' '}
                                    {bk.agent_name || '-'})
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleApplyProjectNameFromBooking(bk.project_name)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    ใช้ชื่อนี้จาก Booking
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingUnit}
                                    onClick={() => handleSyncBookingIntoUnitAndHistory(bk)}
                                    className="px-2.5 py-1 rounded-lg bg-[#0B2545] hover:bg-[#143968] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    อัปเดตผู้เช่าใหม่ลงแฟ้ม &amp; เก็บประวัติเก่า
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div ref={projectDropdownRef} className="relative">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <label className="block font-bold text-slate-700">
                            ชื่อโครงการ <span className="text-rose-600">*</span>
                          </label>
                          <div className="flex items-center gap-2">
                            {selectedMasterProject ? (
                              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                ✓ ชื่อโครงการมาตรฐาน ({masterProjects.length} โครงการ)
                              </span>
                            ) : projectNameInput.trim() ? (
                              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                                ชื่อโครงการนอกลิสต์ — คลิกช่องหรือกดล้างเพื่อเลือกชื่อจากหน้า Booking
                              </span>
                            ) : null}

                            {projectNameInput && (
                              <button
                                type="button"
                                onClick={handleClearProjectSearch}
                                className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                              >
                                ✕ ล้างชื่อเดิม
                              </button>
                            )}
                          </div>
                        </div>

                        <input
                          type="text"
                          required
                          value={projectNameInput}
                          onFocus={() => setProjectDropdownOpen(true)}
                          onClick={() => setProjectDropdownOpen(true)}
                          onChange={(e) => handleProjectInputChange(e.target.value)}
                          placeholder="คลิกเพื่อดูรายการ หรือพิมพ์ค้นหาชื่อโครงการ (ไทย หรือ อังกฤษ)..."
                          autoComplete="off"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-sky-300 bg-white text-sm text-slate-900 font-bold placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25"
                        />

                        {selectedMasterProject?.project_name_th && (
                          <div className="text-[11px] text-slate-600 mt-1">
                            ชื่อไทย:{' '}
                            <strong className="text-slate-900">
                              {selectedMasterProject.project_name_th}
                            </strong>
                          </div>
                        )}

                        {projectDropdownOpen && (
                          <div className="absolute z-30 mt-1.5 w-full max-h-72 overflow-y-auto rounded-xl bg-white border border-slate-300 shadow-lg divide-y divide-slate-100">
                            <div className="px-3.5 py-2 bg-slate-50 text-[11px] font-semibold text-slate-500 flex items-center justify-between sticky top-0">
                              <span>
                                รายชื่อโครงการมาตรฐานจากหน้า Booking ({filteredMasterProjects.length}{' '}
                                จาก {masterProjects.length} โครงการ)
                              </span>
                              <button
                                type="button"
                                onClick={() => setProjectDropdownOpen(false)}
                                className="text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                ปิด ✕
                              </button>
                            </div>

                            {filteredMasterProjects.length === 0 ? (
                              <div className="px-4 py-4 text-xs text-slate-500 flex items-center justify-between">
                                <span>ไม่พบชื่อโครงการที่ตรงกับคำค้น &quot;{projectNameInput}&quot;</span>
                                <button
                                  type="button"
                                  onClick={handleClearProjectSearch}
                                  className="px-2.5 py-1 rounded-lg bg-sky-100 text-[#0B2545] font-bold cursor-pointer"
                                >
                                  แสดงทั้งหมด
                                </button>
                              </div>
                            ) : (
                              filteredMasterProjects.map((proj) => {
                                const isCurrent = selectedMasterProject?.id === proj.id;
                                return (
                                  <button
                                    key={proj.id}
                                    type="button"
                                    onClick={() => handleSelectMasterProject(proj)}
                                    className={`w-full text-left px-4 py-2.5 transition cursor-pointer ${
                                      isCurrent
                                        ? 'bg-sky-50 text-[#0B2545]'
                                        : 'hover:bg-slate-50 text-slate-900'
                                    }`}
                                  >
                                    <div className="text-xs font-bold text-[#0B2545]">
                                      {proj.project_name_en}
                                    </div>
                                    {proj.project_name_th && (
                                      <div className="text-[11px] text-slate-600 mt-0.5">
                                        {proj.project_name_th}
                                      </div>
                                    )}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">
                            เลขที่ห้อง
                          </label>
                          <input
                            type="text"
                            value={roomNoInput}
                            onChange={(e) => setRoomNoInput(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 font-semibold focus:outline-none focus:border-[#2596BE]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">ชั้น</label>
                          <input
                            type="text"
                            value={floorNoInput}
                            onChange={(e) => setFloorNoInput(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-[#2596BE]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">
                            AG(PC) ผู้ดูแล
                          </label>
                          <input
                            type="text"
                            value={agPcInput}
                            onChange={(e) => setAgPcInput(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 font-semibold focus:outline-none focus:border-[#2596BE]"
                          />
                        </div>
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

                    <div className="p-4 rounded-xl bg-amber-50/40 border border-amber-200/80 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#0B2545]">
                          📌 วันว่างทำการตลาดรอ / สาเหตุสถานะ / นัดทักเจ้าของกลับรอบหน้า
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setNextFollowupDateInput(
                              addMonthsIso(todayStr || getTodayIso(new Date()), 10)
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-indigo-100 hover:bg-indigo-200 text-indigo-950 text-[11px] font-bold cursor-pointer"
                        >
                          + ตั้งวันทักล่วงหน้า 10 เดือน
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            สาเหตุหลัก (เลือกหรือพิมพ์เอง)
                          </label>
                          <input
                            type="text"
                            list="status-reason-presets"
                            value={statusReasonInput}
                            onChange={(e) => setStatusReasonInput(e.target.value)}
                            placeholder="เช่น ไม่ต่อสัญญา — ทำการตลาดรอเลย..."
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold"
                          />
                          <datalist id="status-reason-presets">
                            {STATUS_REASON_PRESETS.map((preset) => (
                              <option key={preset} value={preset} />
                            ))}
                          </datalist>
                        </div>

                        <div>
                          <label className="block font-bold text-sky-900 mb-1">
                            🗓️ วันที่ห้องว่าง / ทำการตลาดรอ
                          </label>
                          <input
                            type="date"
                            value={availableFromDateInput}
                            onChange={(e) => setAvailableFromDateInput(e.target.value)}
                            className="w-full px-3.5 py-2 rounded-xl border border-sky-400 bg-sky-50/50 text-slate-900 font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            🔄 วันที่นัดทักเจ้าของกลับรอบถัดไป
                          </label>
                          <input
                            type="date"
                            value={nextFollowupDateInput}
                            onChange={(e) => setNextFollowupDateInput(e.target.value)}
                            className="w-full px-3.5 py-2 rounded-xl border border-indigo-300 bg-white text-slate-900 font-semibold"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          รายละเอียดสาเหตุ / เงื่อนไขเพิ่มเติม (เพื่อใช้ทำตลาดรอหรือติดตามปีหน้า)
                        </label>
                        <input
                          type="text"
                          value={statusReasonNoteInput}
                          onChange={(e) => setStatusReasonNoteInput(e.target.value)}
                          placeholder="เช่น ลูกค้าแจ้งย้ายออกวันที่ 2/1/70 ทำการตลาดเปิดรับลูกค้าใหม่รอได้เลย / รอการลงคิวจาก AG..."
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
                        />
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

                    <div className="p-4 rounded-xl bg-sky-50/50 border border-sky-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 font-bold text-[#0B2545] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isTm30Requested}
                            onChange={(e) => {
                              if (e.target.checked) {
                                if (!/\[TM30:\s*ต้องทำ\]/i.test(tm30Ref)) {
                                  setTm30Ref((prev) =>
                                    `[TM30: ต้องทำ] ${prev}`.trim()
                                  );
                                }
                              } else {
                                setTm30Ref((prev) =>
                                  prev
                                    .replace(/\[TM30:\s*ต้องทำ\]/gi, '')
                                    .replace(/Email เจ้าของ:\s*[^|\n]+\|?/gi, '')
                                    .replace(/Email ผู้เช่า:\s*[^|\n]+\|?/gi, '')
                                    .replace(/Password ผู้เช่า:\s*[^|\n]+\|?/gi, '')
                                    .trim()
                                );
                              }
                            }}
                            className="w-4 h-4 accent-[#0B2545] rounded cursor-pointer"
                          />
                          <span>
                            🌏 ขอทำ TM30 (ผู้เช่าชาวต่างชาติ — บันทึก Email เจ้าของ / ผู้เช่า / Password)
                          </span>
                        </label>
                      </div>

                      {isTm30Requested && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Email เจ้าของ
                            </label>
                            <input
                              type="email"
                              value={
                                tm30Ref.match(/Email เจ้าของ:\s*([^|\n]+)/i)?.[1]?.trim() || ''
                              }
                              onChange={(e) => {
                                const val = e.target.value.trim();
                                setTm30Ref((prev) => {
                                  const cleaned = prev
                                    .replace(/\|?\s*Email เจ้าของ:\s*[^|\n]+/gi, '')
                                    .trim();
                                  return val
                                    ? `${cleaned} | Email เจ้าของ: ${val}`.replace(/^\|\s*/, '')
                                    : cleaned;
                                });
                              }}
                              placeholder="owner@email.com"
                              className="w-full px-3.5 py-2 rounded-xl border border-sky-300 bg-white text-slate-900 font-semibold"
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Email ผู้เช่า
                            </label>
                            <input
                              type="email"
                              value={
                                tm30Ref.match(/Email ผู้เช่า:\s*([^|\n]+)/i)?.[1]?.trim() || ''
                              }
                              onChange={(e) => {
                                const val = e.target.value.trim();
                                setTm30Ref((prev) => {
                                  const cleaned = prev
                                    .replace(/\|?\s*Email ผู้เช่า:\s*[^|\n]+/gi, '')
                                    .trim();
                                  return val
                                    ? `${cleaned} | Email ผู้เช่า: ${val}`.replace(/^\|\s*/, '')
                                    : cleaned;
                                });
                              }}
                              placeholder="tenant@email.com"
                              className="w-full px-3.5 py-2 rounded-xl border border-sky-300 bg-white text-slate-900 font-semibold"
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Password ผู้เช่า
                            </label>
                            <input
                              type="text"
                              value={
                                tm30Ref.match(/Password ผู้เช่า:\s*([^|\n]+)/i)?.[1]?.trim() || ''
                              }
                              onChange={(e) => {
                                const val = e.target.value.trim();
                                setTm30Ref((prev) => {
                                  const cleaned = prev
                                    .replace(/\|?\s*Password ผู้เช่า:\s*[^|\n]+/gi, '')
                                    .trim();
                                  return val
                                    ? `${cleaned} | Password ผู้เช่า: ${val}`.replace(/^\|\s*/, '')
                                    : cleaned;
                                });
                              }}
                              placeholder="รหัสผ่าน / Password ผู้เช่า"
                              className="w-full px-3.5 py-2 rounded-xl border border-sky-300 bg-white text-slate-900 font-semibold"
                            />
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">
                          บันทึก TM30 / จุดอ้างอิงรหัสผ่าน
                        </label>
                        <input
                          type="text"
                          value={tm30Ref}
                          onChange={(e) => setTm30Ref(e.target.value)}
                          placeholder="เช่น ยื่น TM30 เรียบร้อยแล้ว / อ้างอิงรหัสผ่าน..."
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-[#2596BE]"
                        />
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-300 space-y-2">
                      <label className="block font-bold text-amber-950">
                        ✍️ เหตุผลในการแก้ไขข้อมูลแฟ้ม (บังคับระบุก่อนบันทึก • ระบบจะบันทึกชื่อ{' '}
                        {currentAccountLabel} และแจ้ง AG อัตโนมัติ)
                      </label>
                      <input
                        type="text"
                        value={editReasonInput}
                        onChange={(e) => setEditReasonInput(e.target.value)}
                        placeholder="เช่น รับทราบไม่ต่อสัญญา เปิดทำตลาดรอวันที่ 2/1/70 รอการลงคิวจาก AG..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-amber-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-amber-600"
                      />
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={savingUnit}
                        className="px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white font-semibold transition cursor-pointer disabled:opacity-50"
                      >
                        {savingUnit ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข แจ้ง AG และเก็บประวัติ'}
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
                          แฟ้มการดูแล ส่งมอบ ซ่อมแซม และบันทึกการติดต่อ
                        </h3>
                        <p className="text-slate-400 mt-0.5">
                          รวมบันทึกการดูแลหน้างาน การติดต่อลูกค้า และหมายเหตุจากใบแจ้งหนี้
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
                              ผู้ดูแล/ผู้บันทึก: {cl.inspector_or_staff || '-'}
                              {cl.handover_date ? ` • ส่งมอบ: ${cl.handover_date}` : ''}
                              {cl.return_date ? ` • รับคืน: ${cl.return_date}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'EDITS' && (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4 text-xs">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800">
                        ประวัติการแก้ไขข้อมูลแฟ้มห้อง (Audit Log)
                      </h3>
                      <p className="text-slate-400 mt-0.5">
                        บันทึกทุกครั้งที่มีการแก้ไขชื่อโครงการ เลขห้อง ผู้ติดต่อ การโอน หรือสถานะกลุ่มลูกบ้าน
                      </p>
                    </div>

                    {activeUnitEditLogs.length === 0 ? (
                      <div className="py-10 text-center text-slate-400">
                        ยังไม่มีประวัติการแก้ไขข้อมูลในห้องนี้
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeUnitEditLogs.map((log) => (
                          <div
                            key={log.id}
                            className="p-4 rounded-xl bg-amber-50/40 border border-amber-200/80 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">
                                👤 แก้ไขโดย: {log.edited_by}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500">
                                🕒 {formatThaiDateTime(log.edited_at)}
                              </span>
                            </div>
                            <div className="text-amber-950 font-semibold">
                              เหตุผล: {log.edit_reason}
                            </div>
                            {log.changes_summary && (
                              <div className="text-[11px] text-slate-600 bg-white p-2.5 rounded-lg border border-amber-100">
                                รายละเอียดที่เปลี่ยน: {log.changes_summary}
                              </div>
                            )}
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
