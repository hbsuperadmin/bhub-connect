'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../src/utils/supabase';

const TIME_SLOTS = [
  { id: 'รอบเช้า 1', label: 'รอบเช้า 1', time: '09:00 - 10:30' },
  { id: 'รอบสาย 2', label: 'รอบสาย 2', time: '11:00 - 12:30' },
  { id: 'รอบบ่าย 3', label: 'รอบบ่าย 3', time: '13:30 - 15:00' },
  { id: 'รอบเย็น 4', label: 'รอบเย็น 4', time: '15:30 - 17:00' },
  { id: 'รอบค่ำ 5', label: 'รอบค่ำ 5', time: '17:30 - 19:00' },
];

const MEETING_PARTIES_OPTIONS = [
  'ผู้เช่า',
  'ผู้เช่า+เจ้าของ',
  'ผู้เช่า+ตัวแทนเจ้าของ',
  'ตรวจเอง (ไม่มีลูกค้า)',
  'ผู้เช่าคนเดียว',
  'ยังไม่แน่ใจ',
] as const;

const OFFICER_COLOR_PALETTE = [
  'bg-sky-100 text-sky-900 border-sky-300',
  'bg-emerald-100 text-emerald-900 border-emerald-300',
  'bg-violet-100 text-violet-900 border-violet-300',
  'bg-amber-100 text-amber-950 border-amber-300',
  'bg-rose-100 text-rose-900 border-rose-300',
  'bg-teal-100 text-teal-900 border-teal-300',
  'bg-indigo-100 text-indigo-900 border-indigo-300',
  'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300',
] as const;

function getOfficerBadgeColor(nameKey: string): string {
  let hash = 0;
  for (let i = 0; i < nameKey.length; i++) {
    hash = (hash * 31 + nameKey.charCodeAt(i)) >>> 0;
  }
  return OFFICER_COLOR_PALETTE[hash % OFFICER_COLOR_PALETTE.length];
}

const CASE_TYPES = [
  'ทำสัญญาเช่าใหม่ (ออกสัญญา + นัดหน้างาน)',
  'ต่อสัญญาเช่ารายปี (ออกสัญญาต่ออายุ)',
  'ตรวจรับห้อง (เข้าอยู่ / ก่อนส่งมอบ)',
  'ย้ายออก / ตรวจรับคืนห้อง (ครบกำหนดสัญญา)',
  'ย้ายออก / ตรวจรับคืนห้อง (ออกก่อนกำหนด / ยกเลิกสัญญา)',
  'งานดูแลหลังการเช่า / นัดหน้างานอื่นๆ (BHub Service)',
] as const;

const CONTRACT_TYPES = [
  'สัญญาเช่าใหม่ (1 ปี)',
  'สัญญาเช่าระยะสั้น (ต่ำกว่า 1 ปี)',
  'สัญญาเช่าระยะยาว (มากกว่า 1 ปี)',
  'ต่อสัญญาเช่า',
  'บันทึกแก้ไข/เพิ่มเติมสัญญา',
] as const;

const TERMINATION_REASONS = [
  'ครบกำหนดสัญญา — ผู้เช่าย้ายงาน / ย้ายทำเล',
  'ครบกำหนดสัญญา — ผู้เช่าซื้อบ้าน / คอนโดเอง',
  'ครบกำหนดสัญญา — เจ้าของต้องการขายห้อง / ใช้ห้องเอง',
  'ครบกำหนดสัญญา — ไม่ตกลงเรื่องราคาค่าเช่าใหม่',
  'ครบกำหนดสัญญา — ทางเราหาลูกค้าใหม่ต่อ (รอหาลูกค้าใหม่)',
  'ครบกำหนดสัญญา — ทางเราหาลูกค้าใหม่ต่อ (ได้ลูกค้าแล้ว)',
  'ยกเลิกก่อนกำหนด — ผู้เช่าขอออกก่อนครบสัญญา',
  'ยกเลิกก่อนกำหนด — ปัญหาการดูแล / ซ่อมแซม / นิติบุคคล',
  'อื่นๆ (ระบุในหมายเหตุ)',
] as const;

const DOCUMENT_ISSUERS = [
  'B-Tenancy',
  'ออกโดยธุรการ',
  'สัญญาเจ้าของ',
  'สัญญาเอเจ้นท์',
] as const;

const THAI_BANKS = [
  'ธนาคารกรุงเทพ',
  'ธนาคารกสิกรไทย',
  'ธนาคารกรุงไทย',
  'ธนาคารทหารไทยธนชาต',
  'ธนาคารไทยพาณิชย์',
  'ธนาคารซิตี้แบงก์',
  'ธนาคารสแตนดาร์ดชาร์เตอร์ด',
  'ธนาคารซีไอเอ็มบีไทย',
  'ธนาคารยูโอบี',
  'ธนาคารกรุงศรีอยุธยา',
  'ธนาคารออมสิน',
  'ธนาคารอาคารสงเคราะห์',
  'ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร',
  'ธนาคารเพื่อการส่งออกและนำเข้าแห่งประเทศไทย',
  'ธนาคารมิซูโฮ',
  'ธนาคารบีเอ็นพี พารีบาส์',
  'ธนาคารแห่งประเทศจีน (ไทย)',
  'ธนาคารอิสลามแห่งประเทศไทย',
  'ธนาคารทิสโก้',
  'ธนาคารเกียรตินาคินภัทร',
  'ธนาคารไอซีบีซี (ไทย)',
  'ธนาคารไทยเครดิต',
  'ธนาคารแลนด์ แอนด์ เฮ้าส์',
  'ธนาคารพัฒนาวิสาหกิจขนาดกลางและขนาดย่อมแห่งประเทศไทย',
] as const;

const SIGNING_MODES = [
  {
    value: 'เซ็นสดทั้งสองฝ่าย (สั่งปริ้นครบชุด)',
    label: 'เซ็นสดทั้งสองฝ่าย',
    printNote: 'สั่งปริ้นครบชุด',
  },
  {
    value: 'เซ็นออนไลน์ฝ่ายใดฝ่ายหนึ่ง (สั่งปริ้นครบชุด)',
    label: 'เซ็นออนไลน์ฝ่ายใดฝ่ายหนึ่ง',
    printNote: 'สั่งปริ้นครบชุด',
  },
  {
    value: 'เซ็นออนไลน์ทั้งสองฝ่าย (สั่งปริ้นเฉพาะชุดของบริษัท)',
    label: 'เซ็นออนไลน์ทั้งสองฝ่าย',
    printNote: 'สั่งปริ้นเฉพาะชุดของบริษัท',
  },
] as const;

const TM30_HANDLERS = ['เจ้าของ', 'BHub', 'Co-Agent'] as const;

const ADMIN_DASHBOARD_ROLES = new Set([
  'superadmin',
  'admin',
  'bhubadmin',
  'bhub',
]);

interface ProjectOption {
  id: string;
  project_name_en: string;
  project_name_th?: string | null;
}

interface OfficerAvailability {
  id: string;
  available_date?: string;
  date?: string;
  officer_name?: string;
  user_name?: string;
  name?: string;
  shift_period?: string;
  time_slot?: string;
  time_slots?: string[];
  preferred_zone?: string;
  zone?: string;
  zones?: string;
  status?: string;
}

interface AgentOption {
  id: string;
  displayName: string;
}

type CoAgentMode = 'none' | 'self' | 'other';
type TenantCountMode = '1' | '2';
type TenantNationality = 'thai' | 'foreigner';
type DocumentIssuer = (typeof DOCUMENT_ISSUERS)[number];
type SigningModeValue = (typeof SIGNING_MODES)[number]['value'];
type Tm30Handler = (typeof TM30_HANDLERS)[number];
type CommonFeeMode = 'included' | 'excluded';
type ParkingFeeMode = 'included' | 'excluded';
type MeetingPartyOption = (typeof MEETING_PARTIES_OPTIONS)[number];

const INPUT_CLASS =
  'w-full px-4 py-3 rounded-xl border border-slate-400 bg-white text-black font-semibold text-base placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25 transition';

const SELECT_CLASS =
  'w-full px-4 py-3 rounded-xl border border-slate-400 bg-white text-black font-semibold text-base focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25 transition';

function isContractCaseType(caseTypeLabel: string): boolean {
  const clean = String(caseTypeLabel || '').trim();
  return (
    clean === 'ทำสัญญาเช่าใหม่ (ออกสัญญา + นัดหน้างาน)' ||
    clean === 'ต่อสัญญาเช่ารายปี (ออกสัญญาต่ออายุ)'
  );
}

function getTodayIsoDate(): string {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getHomeRouteByRole(role?: string | null): string {
  const r = String(role || '').trim().toLowerCase();
  if (ADMIN_DASHBOARD_ROLES.has(r)) {
    return '/';
  }
  if (
    r === 'bhub_contract' ||
    r === 'contract_admin' ||
    r === 'admin_staff' ||
    r === 'staff'
  ) {
    return '/queue';
  }
  if (r === 'bhubfo' || r === 'bhubfield') return '/field';
  if (r === 'agent' || r === 'ag') return '/my-work';
  return '/my-work';
}

function extractStartTimeForDb(
  slotText: string,
  hasFieldSlot: boolean,
  exactTime?: string
): string | null {
  const cleanExact = String(exactTime || '').trim();
  if (cleanExact) {
    const exactMatch = cleanExact.match(/(\d{1,2}):(\d{2})/);
    if (exactMatch) {
      return `${exactMatch[1].padStart(2, '0')}:${exactMatch[2].padStart(2, '0')}:00`;
    }
  }
  if (!hasFieldSlot || !slotText) return null;
  const match = slotText.match(/(\d{1,2}:\d{2})/);
  if (!match) return null;
  const [hh, mm] = match[1].split(':');
  return `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}:00`;
}

function formatThaiDateFromIso(isoStr?: string): string {
  if (!isoStr) return '-';
  const parts = isoStr.split('-');
  if (parts.length !== 3) return isoStr;
  const yearNum = Number(parts[0]);
  const buddhistYear = yearNum < 2400 ? yearNum + 543 : yearNum;
  return `${Number(parts[2])}/${Number(parts[1])}/${buddhistYear}`;
}

function formatContactSummary(name: string, phone: string, lineId: string): string {
  const parts: string[] = [];
  if (name.trim()) parts.push(name.trim());
  if (phone.trim()) parts.push(`โทร: ${phone.trim()}`);
  if (lineId.trim()) parts.push(`LINE: ${lineId.trim()}`);
  return parts.join(' | ');
}

function buildStandardUnitKey(projectNameEn: string, roomNo: string): string {
  const cleanProject = projectNameEn.trim().replace(/\s+/g, ' ').toUpperCase();
  const cleanRoom = roomNo.trim().replace(/\s+/g, '').toUpperCase();
  if (!cleanProject || !cleanRoom) return '';
  return `${cleanProject}|${cleanRoom}`;
}

function parseNumericRentAmount(rawText: string): number | null {
  if (!rawText.trim()) return null;
  const cleaned = rawText.replace(/,/g, '');
  const match = cleaned.match(/\d+(\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function calculateContractDuration(
  startIso?: string,
  endIso?: string
): {
  days: number | null;
  years: number;
  months: number;
  remDays: number;
  summary: string;
} {
  if (!startIso || !endIso) {
    return { days: null, years: 0, months: 0, remDays: 0, summary: '' };
  }

  const startParts = startIso.split('-').map(Number);
  const endParts = endIso.split('-').map(Number);

  if (
    startParts.length !== 3 ||
    endParts.length !== 3 ||
    startParts.some(Number.isNaN) ||
    endParts.some(Number.isNaN)
  ) {
    return { days: null, years: 0, months: 0, remDays: 0, summary: '' };
  }

  const [sYear, sMonth, sDay] = startParts;
  const [eYear, eMonth, eDay] = endParts;

  const startUtc = Date.UTC(sYear, sMonth - 1, sDay);
  const endUtc = Date.UTC(eYear, eMonth - 1, eDay);

  if (Number.isNaN(startUtc) || Number.isNaN(endUtc)) {
    return { days: null, years: 0, months: 0, remDays: 0, summary: '' };
  }

  const totalDays = Math.round((endUtc - startUtc) / 86400000) + 1;

  if (totalDays <= 0) {
    return {
      days: totalDays,
      years: 0,
      months: 0,
      remDays: 0,
      summary: 'วันสิ้นสุดต้องไม่น้อยกว่าวันเริ่มต้น',
    };
  }

  const incEnd = new Date(Date.UTC(eYear, eMonth - 1, eDay + 1));
  const incYear = incEnd.getUTCFullYear();
  const incMonth = incEnd.getUTCMonth() + 1;
  const incDay = incEnd.getUTCDate();

  let years = incYear - sYear;
  let months = incMonth - sMonth;
  let remDays = incDay - sDay;

  if (remDays < 0) {
    months -= 1;
    const daysInPrevMonth = new Date(Date.UTC(incYear, incMonth - 1, 0)).getUTCDate();
    remDays += daysInPrevMonth;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const ymdParts: string[] = [];
  if (years > 0) ymdParts.push(`${years} ปี`);
  if (months > 0) ymdParts.push(`${months} เดือน`);
  if (remDays > 0) ymdParts.push(`${remDays} วัน`);

  const ymdText = ymdParts.length > 0 ? ymdParts.join(' ') : '0 วัน';
  const summary = `${ymdText} (${totalDays.toLocaleString('en-US')} วัน)`;

  return {
    days: totalDays,
    years,
    months,
    remDays,
    summary,
  };
}

export default function BookingPage() {
  const router = useRouter();
  const projectDropdownRef = useRef<HTMLDivElement | null>(null);

  const [userRole, setUserRole] = useState<string>('agent');
  const [agentName, setAgentName] = useState<string>('');
  const [agentOptions, setAgentOptions] = useState<AgentOption[]>([]);

  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  const [selectedProject, setSelectedProject] = useState<ProjectOption | null>(null);
  const [projectQuery, setProjectQuery] = useState<string>('');
  const [projectDropdownOpen, setProjectDropdownOpen] = useState<boolean>(false);

  const [roomNo, setRoomNo] = useState<string>('');
  const [buildingNo, setBuildingNo] = useState<string>('');
  const [floorNo, setFloorNo] = useState<string>('');
  const [caseType, setCaseType] = useState<string>(CASE_TYPES[0]);
  const [renewalNeedsField, setRenewalNeedsField] = useState<boolean>(false);
  const [renewalSeparateFieldSchedule, setRenewalSeparateFieldSchedule] =
    useState<boolean>(false);
  const [fieldVisitDate, setFieldVisitDate] = useState<string>('');
  const [fieldVisitSlot, setFieldVisitSlot] = useState<string>('09:00 - 10:30');
  const [terminationReason, setTerminationReason] = useState<string>(
    TERMINATION_REASONS[0]
  );

  const [agPcMode, setAgPcMode] = useState<CoAgentMode>('none');
  const [agPcCustom, setAgPcCustom] = useState<string>('');

  const [agFoMode, setAgFoMode] = useState<CoAgentMode>('none');
  const [agFoCustom, setAgFoCustom] = useState<string>('');

  // วันนัดทำสัญญา
  const [date, setDate] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<string>('09:00 - 10:30');
  const [actualClientTime, setActualClientTime] = useState<string>('');
  const [isClientTimeConfirmed, setIsClientTimeConfirmed] = useState<boolean>(false);
  const [meetingParties, setMeetingParties] =
    useState<MeetingPartyOption>('ผู้เช่า+เจ้าของ');
  const [notes, setNotes] = useState<string>('');

  const [contractType, setContractType] = useState<string>(CONTRACT_TYPES[0]);
  const [documentIssuer, setDocumentIssuer] = useState<DocumentIssuer>('B-Tenancy');
  const [contractStartDate, setContractStartDate] = useState<string>('');
  const [contractEndDate, setContractEndDate] = useState<string>('');

  const [bookingSlipUrl, setBookingSlipUrl] = useState<string>('');

  const [rentPricePerMonth, setRentPricePerMonth] = useState<string>('');
  const [commonFeeMode, setCommonFeeMode] = useState<CommonFeeMode>('included');
  const [parkingFeeMode, setParkingFeeMode] = useState<ParkingFeeMode>('included');
  const [bookingPaymentDate, setBookingPaymentDate] = useState<string>('');
  const [bookingDepositAmount, setBookingDepositAmount] = useState<string>('');
  const [contractPaymentCustom, setContractPaymentCustom] = useState<string>('');
  const [isCustomContractPayment, setIsCustomContractPayment] = useState<boolean>(false);
  const [rentPaymentNote, setRentPaymentNote] = useState<string>('');

  const [landlordName, setLandlordName] = useState<string>('');
  const [landlordPhone, setLandlordPhone] = useState<string>('');
  const [landlordLineId, setLandlordLineId] = useState<string>('');

  const [tenantCountMode, setTenantCountMode] = useState<TenantCountMode>('1');
  const [tenant1Name, setTenant1Name] = useState<string>('');
  const [tenant1Phone, setTenant1Phone] = useState<string>('');
  const [tenant1LineId, setTenant1LineId] = useState<string>('');

  const [tenant2Name, setTenant2Name] = useState<string>('');
  const [tenant2Phone, setTenant2Phone] = useState<string>('');
  const [tenant2LineId, setTenant2LineId] = useState<string>('');

  const [tenantNationality, setTenantNationality] = useState<TenantNationality>('thai');
  const [tm30Handler, setTm30Handler] = useState<Tm30Handler>('เจ้าของ');
  const [tm30HandlerNote, setTm30HandlerNote] = useState<string>('');
  const [tm30DocsRequired, setTm30DocsRequired] = useState<string>('');

  const [referenceName, setReferenceName] = useState<string>('');
  const [referenceStatus, setReferenceStatus] = useState<string>('');
  const [referencePhone, setReferencePhone] = useState<string>('');

  const [bankName, setBankName] = useState<string>('');
  const [bankAccountNumber, setBankAccountNumber] = useState<string>('');
  const [bankAccountHolder, setBankAccountHolder] = useState<string>('');

  const [signingMode, setSigningMode] = useState<SigningModeValue>(
    SIGNING_MODES[0].value
  );
  const [signingPrintDetail, setSigningPrintDetail] = useState<string>('');

  const [occupantsCount, setOccupantsCount] = useState<string>('2 คน');
  const [adminNotes, setAdminNotes] = useState<string>('');

  const [availabilities, setAvailabilities] = useState<OfficerAvailability[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [successOpen, setSuccessOpen] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    const today = getTodayIsoDate();
    setDate(today);
    setFieldVisitDate(today);
    loadInitialData();
  }, []);

  const hasContractAdminStep = useMemo(() => isContractCaseType(caseType), [caseType]);
  const isRenewalCase = caseType === 'ต่อสัญญาเช่ารายปี (ออกสัญญาต่ออายุ)';
  const isMoveOutCase = caseType.startsWith('ย้ายออก / ตรวจรับคืนห้อง');
  const isEarlyTerminationMoveOut =
    caseType === 'ย้ายออก / ตรวจรับคืนห้อง (ออกก่อนกำหนด / ยกเลิกสัญญา)';

  const needsFieldOfficer = useMemo(() => {
    if (!hasContractAdminStep) return true;
    if (isRenewalCase) {
      return renewalNeedsField || renewalSeparateFieldSchedule;
    }
    return true;
  }, [
    hasContractAdminStep,
    isRenewalCase,
    renewalNeedsField,
    renewalSeparateFieldSchedule,
  ]);

  const effectiveFieldDate = useMemo(() => {
    if (isRenewalCase && renewalSeparateFieldSchedule) {
      return fieldVisitDate || date;
    }
    return date;
  }, [isRenewalCase, renewalSeparateFieldSchedule, fieldVisitDate, date]);

  const effectiveFieldSlot = useMemo(() => {
    if (isRenewalCase && renewalSeparateFieldSchedule) {
      return fieldVisitSlot;
    }
    return selectedSlot;
  }, [isRenewalCase, renewalSeparateFieldSchedule, fieldVisitSlot, selectedSlot]);

  useEffect(() => {
    if (effectiveFieldDate) {
      fetchFieldAvailability(effectiveFieldDate);
    }
  }, [effectiveFieldDate]);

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

  const filteredProjects = useMemo(() => {
    const q = projectQuery.trim().toLowerCase();
    if (!q) return projectOptions.slice(0, 50);
    return projectOptions
      .filter(
        (p) =>
          p.project_name_en.toLowerCase().includes(q) ||
          (p.project_name_th && p.project_name_th.toLowerCase().includes(q))
      )
      .slice(0, 50);
  }, [projectOptions, projectQuery]);

  const resolvedProjectNameEn = useMemo(() => {
    if (selectedProject) return selectedProject.project_name_en.trim();
    return projectQuery.trim();
  }, [selectedProject, projectQuery]);

  const generatedUnitKey = useMemo(
    () => buildStandardUnitKey(resolvedProjectNameEn, roomNo),
    [resolvedProjectNameEn, roomNo]
  );

  const formattedBuildingFloor = useMemo(() => {
    const parts: string[] = [];
    if (buildingNo.trim()) parts.push(`ตึก ${buildingNo.trim()}`);
    if (floorNo.trim()) parts.push(`ชั้น ${floorNo.trim()}`);
    return parts.join(' ');
  }, [buildingNo, floorNo]);

  const durationInfo = useMemo(
    () => calculateContractDuration(contractStartDate, contractEndDate),
    [contractStartDate, contractEndDate]
  );

  const numericRentPrice = useMemo(
    () => parseNumericRentAmount(rentPricePerMonth),
    [rentPricePerMonth]
  );

  const numericDepositAmount = useMemo(
    () => parseNumericRentAmount(bookingDepositAmount),
    [bookingDepositAmount]
  );

  const autoContractRemainingAmount = useMemo(() => {
    if (numericRentPrice === null) return null;
    const totalMoveIn = numericRentPrice * 3;
    const deposit = numericDepositAmount ?? 0;
    return Math.max(0, totalMoveIn - deposit);
  }, [numericRentPrice, numericDepositAmount]);

  const resolvedContractRemainingAmount = useMemo(() => {
    if (isCustomContractPayment) {
      return parseNumericRentAmount(contractPaymentCustom);
    }
    return autoContractRemainingAmount;
  }, [isCustomContractPayment, contractPaymentCustom, autoContractRemainingAmount]);

  const commonFeeLabel =
    commonFeeMode === 'included' ? 'รวมค่าส่วนกลาง' : 'ไม่รวมค่าส่วนกลาง';

  const parkingFeeLabel =
    parkingFeeMode === 'included' ? 'รวมค่าที่จอดรถ' : 'ไม่รวมค่าที่จอดรถ';

  const formattedRentSummary = useMemo(() => {
    const parts: string[] = [];
    if (numericRentPrice !== null) {
      parts.push(`อัตราค่าเช่า: ${numericRentPrice.toLocaleString('en-US')} บาท/เดือน`);
    } else if (rentPricePerMonth.trim()) {
      parts.push(`อัตราค่าเช่า: ${rentPricePerMonth.trim()}`);
    }
    parts.push(commonFeeLabel);
    parts.push(parkingFeeLabel);

    if (bookingPaymentDate) {
      parts.push(`วันที่ชำระเงินจอง: ${formatThaiDateFromIso(bookingPaymentDate)}`);
    }
    if (numericDepositAmount !== null) {
      parts.push(`จำนวนเงินจอง: ${numericDepositAmount.toLocaleString('en-US')} บาท`);
    }
    if (resolvedContractRemainingAmount !== null) {
      const customTag = isCustomContractPayment ? ' (กำหนดเอง)' : '';
      parts.push(
        `ชำระเงิน ณ วันทำสัญญาคงเหลือ: ${resolvedContractRemainingAmount.toLocaleString('en-US')} บาท${customTag}`
      );
    }
    if (bookingSlipUrl.trim()) {
      parts.push(`ลิงก์ใบจอง: ${bookingSlipUrl.trim()}`);
    }
    if (rentPaymentNote.trim()) {
      parts.push(`หมายเหตุการชำระเงิน: ${rentPaymentNote.trim()}`);
    }
    return parts.join(' | ');
  }, [
    numericRentPrice,
    rentPricePerMonth,
    commonFeeLabel,
    parkingFeeLabel,
    bookingPaymentDate,
    numericDepositAmount,
    resolvedContractRemainingAmount,
    isCustomContractPayment,
    bookingSlipUrl,
    rentPaymentNote,
  ]);

  const isForeignTenant = tenantNationality === 'foreigner';
  const hasTwoTenants = tenantCountMode === '2';

  const selectedSigningMeta = useMemo(
    () => SIGNING_MODES.find((item) => item.value === signingMode) || SIGNING_MODES[0],
    [signingMode]
  );

  const canBackToMainDashboard = useMemo(() => {
    const r = String(userRole || '').trim().toLowerCase();
    return (
      ADMIN_DASHBOARD_ROLES.has(r) ||
      r === 'bhub_contract' ||
      r === 'contract_admin' ||
      r === 'admin_staff' ||
      r === 'staff'
    );
  }, [userRole]);

  async function loadInitialData() {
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
        .select('name, full_name, role')
        .eq('id', user.id)
        .maybeSingle();

      const resolvedRole = String(
        profile?.role || user.user_metadata?.role || 'agent'
      )
        .trim()
        .toLowerCase();

      if (resolvedRole === 'bhubfo' || resolvedRole === 'bhubfield') {
        router.replace('/field');
        return;
      }

      const resolvedName =
        profile?.full_name ||
        profile?.name ||
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'Agent';

      setAgentName(resolvedName);
      setUserRole(resolvedRole);

      const [{ data: usersData }, { data: projectsData }] = await Promise.all([
        supabase
          .from('users')
          .select('id, name, full_name, role')
          .order('name', { ascending: true }),
        supabase
          .from('projects')
          .select('id, project_name_en, project_name_th')
          .eq('is_active', true)
          .order('project_name_en', { ascending: true }),
      ]);

      if (usersData) {
        const options = usersData
          .filter((u: any) => {
            const r = String(u.role || '').trim().toLowerCase();
            return r !== 'bhubfo' && r !== 'bhubfield';
          })
          .map((u: any) => ({
            id: u.id,
            displayName: (u.full_name || u.name || '').trim(),
          }))
          .filter((u: AgentOption) => u.displayName.length > 0);
        setAgentOptions(options);
      }

      if (projectsData) {
        setProjectOptions(projectsData as ProjectOption[]);
      }
    } catch (err) {
      console.error('Error loading initial data:', err);
    }
  }

  async function fetchFieldAvailability(targetDate: string) {
    try {
      const { data, error } = await supabase
        .from('officer_availability')
        .select('*')
        .eq('available_date', targetDate);

      if (!error && data) {
        setAvailabilities(data);
        return;
      }

      const fallback = await supabase
        .from('field_availability')
        .select('*')
        .eq('date', targetDate);

      setAvailabilities(fallback.data || []);
    } catch {
      setAvailabilities([]);
    }
  }

  function handleSelectProject(project: ProjectOption) {
    setSelectedProject(project);
    setProjectQuery(project.project_name_en);
    setProjectDropdownOpen(false);
  }

  function handleProjectInputChange(value: string) {
    setProjectQuery(value);
    setProjectDropdownOpen(true);

    const exactMatch = projectOptions.find(
      (p) => p.project_name_en.toLowerCase() === value.trim().toLowerCase()
    );
    setSelectedProject(exactMatch || null);
  }

  function handleCaseTypeChange(nextCaseType: string) {
    setCaseType(nextCaseType);
    if (nextCaseType === 'ต่อสัญญาเช่ารายปี (ออกสัญญาต่ออายุ)') {
      setContractType('ต่อสัญญาเช่า');
      setRenewalNeedsField(false);
      setRenewalSeparateFieldSchedule(false);
    } else if (nextCaseType === 'ทำสัญญาเช่าใหม่ (ออกสัญญา + นัดหน้างาน)') {
      setContractType('สัญญาเช่าใหม่ (1 ปี)');
      setRenewalSeparateFieldSchedule(false);
    } else if (nextCaseType === 'ย้ายออก / ตรวจรับคืนห้อง (ออกก่อนกำหนด / ยกเลิกสัญญา)') {
      setRenewalSeparateFieldSchedule(false);
      setTerminationReason('ยกเลิกก่อนกำหนด — ผู้เช่าขอออกก่อนครบสัญญา');
    } else if (nextCaseType === 'ย้ายออก / ตรวจรับคืนห้อง (ครบกำหนดสัญญา)') {
      setRenewalSeparateFieldSchedule(false);
      setTerminationReason('ครบกำหนดสัญญา — ผู้เช่าย้ายงาน / ย้ายทำเล');
    } else {
      setRenewalSeparateFieldSchedule(false);
    }
  }

  const matchingAvailabilities = useMemo(() => {
    const matched = availabilities.filter((item) => {
      const slot = (item.shift_period || item.time_slot || 'ทั้งวัน').trim();
      if (!slot || slot.includes('ทั้งวัน')) return true;
      if (slot === effectiveFieldSlot || slot.includes(effectiveFieldSlot)) return true;
      if (Array.isArray(item.time_slots) && item.time_slots.includes(effectiveFieldSlot)) {
        return true;
      }
      return false;
    });

    const seen = new Set<string>();
    return matched.filter((item) => {
      const nameKey = (item.officer_name || item.user_name || item.name || item.id).trim();
      if (seen.has(nameKey)) return false;
      seen.add(nameKey);
      return true;
    });
  }, [availabilities, effectiveFieldSlot]);

  const formattedThaiDate = useMemo(() => {
    if (!date) return '';
    const parts = date.split('-');
    if (parts.length !== 3) return date;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }, [date]);

  const formattedThaiFieldDate = useMemo(() => {
    if (!effectiveFieldDate) return '';
    const parts = effectiveFieldDate.split('-');
    if (parts.length !== 3) return effectiveFieldDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }, [effectiveFieldDate]);

  const resolvedAgPc = useMemo(() => {
    if (agPcMode === 'none') return 'ไม่มี';
    if (agPcMode === 'self') return agentName.trim() || 'ไม่มี';
    return agPcCustom.trim() || 'ไม่มี';
  }, [agPcMode, agPcCustom, agentName]);

  const resolvedAgFo = useMemo(() => {
    if (agFoMode === 'none') return 'ไม่มี';
    if (agFoMode === 'self') return agentName.trim() || 'ไม่มี';
    return agFoCustom.trim() || 'ไม่มี';
  }, [agFoMode, agFoCustom, agentName]);

  const dashboardHref = useMemo(() => getHomeRouteByRole(userRole), [userRole]);

  const formattedContractTerm = useMemo(() => {
    if (!contractStartDate && !contractEndDate) return '';
    const startText = contractStartDate ? formatThaiDateFromIso(contractStartDate) : '-';
    const endText = contractEndDate ? formatThaiDateFromIso(contractEndDate) : '-';
    const durText = durationInfo.summary ? ` [รวม ${durationInfo.summary}]` : '';
    return `${startText} – ${endText}${durText}`;
  }, [contractStartDate, contractEndDate, durationInfo.summary]);

  const formattedLandlord = useMemo(
    () => formatContactSummary(landlordName, landlordPhone, landlordLineId),
    [landlordName, landlordPhone, landlordLineId]
  );

  const formattedTenant1 = useMemo(
    () => formatContactSummary(tenant1Name, tenant1Phone, tenant1LineId),
    [tenant1Name, tenant1Phone, tenant1LineId]
  );

  const formattedTenant2 = useMemo(
    () =>
      hasTwoTenants
        ? formatContactSummary(tenant2Name, tenant2Phone, tenant2LineId)
        : '',
    [hasTwoTenants, tenant2Name, tenant2Phone, tenant2LineId]
  );

  const combinedTenantsText = useMemo(() => {
    if (formattedTenant1 && formattedTenant2) {
      return `ผู้เช่า 1: ${formattedTenant1} || ผู้เช่า 2: ${formattedTenant2}`;
    }
    if (formattedTenant1) return formattedTenant1;
    if (formattedTenant2) return `ผู้เช่า 2: ${formattedTenant2}`;
    return '';
  }, [formattedTenant1, formattedTenant2]);

  const formattedReferenceSummary = useMemo(() => {
    const parts: string[] = [];
    if (referenceName.trim()) {
      const statusSuffix = referenceStatus.trim() ? ` (${referenceStatus.trim()})` : '';
      parts.push(`${referenceName.trim()}${statusSuffix}`);
    } else if (referenceStatus.trim()) {
      parts.push(`สถานะ: ${referenceStatus.trim()}`);
    }
    if (referencePhone.trim()) {
      parts.push(`โทร: ${referencePhone.trim()}`);
    }
    return parts.join(' | ');
  }, [referenceName, referenceStatus, referencePhone]);

  const formattedBankAccountSummary = useMemo(() => {
    const parts: string[] = [];
    if (bankName.trim()) parts.push(bankName.trim());
    if (bankAccountNumber.trim()) parts.push(`เลขที่บัญชี: ${bankAccountNumber.trim()}`);
    if (bankAccountHolder.trim()) parts.push(`ชื่อบัญชี: ${bankAccountHolder.trim()}`);
    return parts.join(' | ');
  }, [bankName, bankAccountNumber, bankAccountHolder]);

  const combinedSigningText = useMemo(() => {
    const base = `${selectedSigningMeta.label} (${selectedSigningMeta.printNote})`;
    if (signingPrintDetail.trim()) {
      return `${base} — ${signingPrintDetail.trim()}`;
    }
    return base;
  }, [selectedSigningMeta, signingPrintDetail]);

  function buildContractSummaryBlock(): string {
    const lines: string[] = [];

    if (!hasContractAdminStep) {
      if (formattedBuildingFloor) lines.push(`ตำแหน่งห้อง: ${formattedBuildingFloor}`);
      lines.push(`ประเภทงานภาคสนาม: ${caseType}`);
      lines.push(`ภาคสนามพบ: ${meetingParties}`);
      if (isMoveOutCase && terminationReason) {
        lines.push(`เหตุผลย้ายออก/ไม่ต่อสัญญา: ${terminationReason}`);
      }
      if (lines.length === 0) return '';
      return `[ข้อมูลภาคสนามจาก AG: ${lines.join(' | ')}]`;
    }

    if (formattedBuildingFloor) {
      lines.push(`ตำแหน่งห้อง: ${formattedBuildingFloor}`);
    }
    if (date) {
      lines.push(`วันที่นัดทำสัญญา: ${formatThaiDateFromIso(date)}`);
    }
    lines.push(`วันนัดพบ: ${meetingParties}`);
    if (contractType.trim()) lines.push(`ประเภทสัญญา: ${contractType.trim()}`);
    if (isRenewalCase) {
      if (renewalSeparateFieldSchedule) {
        lines.push(
          `โหมดต่อสัญญา: เซ็นออนไลน์ทั้งคู่ แต่แยกวันนัดภาคสนามเป็น ${formatThaiDateFromIso(
            effectiveFieldDate
          )} รอบ ${effectiveFieldSlot}`
        );
      } else {
        lines.push(
          `ภาคสนามหน้างาน: ${
            needsFieldOfficer ? 'นัดภาคสนามร่วมด้วย' : 'ไม่ลงภาคสนาม (ธุรการอย่างเดียว)'
          }`
        );
      }
    }
    lines.push(`เอกสารที่ออก: ${documentIssuer}`);
    if (formattedContractTerm) lines.push(`ระยะเวลาสัญญา: ${formattedContractTerm}`);
    if (formattedRentSummary) lines.push(formattedRentSummary);
    if (formattedLandlord) lines.push(`เจ้าของ: ${formattedLandlord}`);

    lines.push(`จำนวนผู้เช่าทำสัญญา: ${hasTwoTenants ? '2 คน' : '1 คน'}`);
    if (combinedTenantsText) lines.push(`ผู้เช่า: ${combinedTenantsText}`);

    lines.push(`สัญชาติผู้เช่า: ${isForeignTenant ? 'ชาวต่างชาติ' : 'คนไทย'}`);

    if (isForeignTenant) {
      const handlerLabel = tm30HandlerNote.trim()
        ? `${tm30Handler} (${tm30HandlerNote.trim()})`
        : tm30Handler;
      lines.push(`TM30: ต้องทำ TM30 | ผู้ทำ TM30: ${handlerLabel}`);
      if (tm30DocsRequired.trim()) {
        lines.push(`เอกสารเพิ่มเติม TM30: ${tm30DocsRequired.trim()}`);
      }
    } else {
      lines.push('TM30: ไม่ต้องทำ (ผู้เช่าคนไทย)');
    }

    if (formattedReferenceSummary) {
      lines.push(`บุคคลอ้างอิง: ${formattedReferenceSummary}`);
    }
    if (formattedBankAccountSummary) {
      lines.push(`บัญชีรับค่าเช่า: ${formattedBankAccountSummary}`);
    }
    lines.push(`การลงนาม/สั่งปริ้น: ${combinedSigningText}`);
    if (occupantsCount.trim()) lines.push(`ผู้พักอาศัย: ${occupantsCount.trim()}`);
    if (adminNotes.trim()) lines.push(`หมายเหตุถึงแอดมิน: ${adminNotes.trim()}`);

    if (lines.length === 0) return '';
    return `[ข้อมูลออกสัญญาจาก AG: ${lines.join(' | ')}]`;
  }

  function resetBookingForm() {
    const today = getTodayIsoDate();
    setSelectedProject(null);
    setProjectQuery('');
    setRoomNo('');
    setBuildingNo('');
    setFloorNo('');
    setCaseType(CASE_TYPES[0]);
    setRenewalNeedsField(false);
    setRenewalSeparateFieldSchedule(false);
    setFieldVisitDate(today);
    setFieldVisitSlot('09:00 - 10:30');
    setContractType(CONTRACT_TYPES[0]);
    setTerminationReason(TERMINATION_REASONS[0]);
    setAgPcMode('none');
    setAgPcCustom('');
    setAgFoMode('none');
    setAgFoCustom('');
    setDate(today);
    setSelectedSlot('09:00 - 10:30');
    setActualClientTime('');
    setIsClientTimeConfirmed(false);
    setMeetingParties('ผู้เช่า+เจ้าของ');
    setNotes('');
    setDocumentIssuer('B-Tenancy');
    setContractStartDate('');
    setContractEndDate('');
    setBookingSlipUrl('');
    setRentPricePerMonth('');
    setCommonFeeMode('included');
    setParkingFeeMode('included');
    setBookingPaymentDate('');
    setBookingDepositAmount('');
    setContractPaymentCustom('');
    setIsCustomContractPayment(false);
    setRentPaymentNote('');
    setLandlordName('');
    setLandlordPhone('');
    setLandlordLineId('');
    setTenantCountMode('1');
    setTenant1Name('');
    setTenant1Phone('');
    setTenant1LineId('');
    setTenant2Name('');
    setTenant2Phone('');
    setTenant2LineId('');
    setTenantNationality('thai');
    setTm30Handler('เจ้าของ');
    setTm30HandlerNote('');
    setTm30DocsRequired('');
    setReferenceName('');
    setReferenceStatus('');
    setReferencePhone('');
    setBankName('');
    setBankAccountNumber('');
    setBankAccountHolder('');
    setSigningMode(SIGNING_MODES[0].value);
    setSigningPrintDetail('');
    setOccupantsCount('2 คน');
    setAdminNotes('');
    setSuccessOpen(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (!resolvedProjectNameEn || !roomNo.trim() || !date) {
      setErrorMsg('กรุณาระบุชื่อโครงการ เลขห้อง และวันนัดทำสัญญาให้ครบถ้วน');
      return;
    }

    if (isRenewalCase && renewalSeparateFieldSchedule && !fieldVisitDate) {
      setErrorMsg('กรุณาระบุวันที่นัดภาคสนามที่แยกจากวันทำสัญญา');
      return;
    }

    if (needsFieldOfficer && !effectiveFieldSlot) {
      setErrorMsg('กรุณาเลือกรอบเวลาภาคสนาม');
      return;
    }

    if (agPcMode === 'other' && !agPcCustom.trim()) {
      setErrorMsg('กรุณาระบุชื่อ AG (PC — ผู้หา Lead) หรือกดเลือก "ไม่มี"');
      return;
    }

    if (agFoMode === 'other' && !agFoCustom.trim()) {
      setErrorMsg('กรุณาระบุชื่อ AG (FO — ผู้พาเยี่ยมชม) หรือกดเลือก "ไม่มี"');
      return;
    }

    setSubmitting(true);
    try {
      const resolvedSlotText = needsFieldOfficer ? effectiveFieldSlot : 'ไม่ลงคิวภาคสนาม';
      const cleanExactTime = actualClientTime.trim();
      const timeStatusLabel =
        cleanExactTime && isClientTimeConfirmed
          ? 'ยืนยันเวลานัดแล้ว'
          : 'รอยืนยันเวลานัดจริง';

      const dbStartTime = extractStartTimeForDb(
        effectiveFieldSlot,
        needsFieldOfficer,
        cleanExactTime
      );

      const locationTag = formattedBuildingFloor ? `${formattedBuildingFloor} | ` : '';
      const separateFieldTag =
        isRenewalCase && renewalSeparateFieldSchedule
          ? ` | เซ็นออนไลน์ทั้งคู่ • นัดภาคสนามแยก: ${formatThaiDateFromIso(
              effectiveFieldDate
            )} (${effectiveFieldSlot})`
          : '';

      const moveOutTag = isMoveOutCase
        ? ` | ประเภทย้ายออก: ${
            isEarlyTerminationMoveOut ? 'ออกก่อนกำหนด / ยกเลิกสัญญา' : 'ครบกำหนดสัญญา'
          }`
        : '';

      const tagText = !hasContractAdminStep
        ? `[${locationTag}AG(PC): ${resolvedAgPc} | AG(FO): ${resolvedAgFo} | พบ: ${meetingParties}${moveOutTag} | เฉพาะภาคสนาม (ไม่มีงานธุรการ) | ส่งงาน: เจ้าหน้าที่ BHub ภาคสนาม]`
        : needsFieldOfficer
        ? `[${locationTag}AG(PC): ${resolvedAgPc} | AG(FO): ${resolvedAgFo} | พบ: ${meetingParties} | เอกสาร: ${documentIssuer}${separateFieldTag} | ส่งงาน: แอดมินฝ่ายออกสัญญา & เจ้าหน้าที่ BHub | สถานะสัญญา: รอแอดมินยืนยันรับงาน]`
        : `[${locationTag}AG(PC): ${resolvedAgPc} | AG(FO): ${resolvedAgFo} | พบ: ${meetingParties} | เอกสาร: ${documentIssuer} | ส่งงาน: แอดมินฝ่ายออกสัญญาอย่างเดียว (ไม่ลงภาคสนาม) | สถานะสัญญา: รอแอดมินยืนยันรับงาน]`;

      const timeTags = [
        cleanExactTime ? `[เวลานัดจริง: ${cleanExactTime}]` : '',
        `[สถานะเวลา: ${timeStatusLabel}]`,
      ]
        .filter(Boolean)
        .join('\n');

      const summaryBlock = buildContractSummaryBlock();
      const combinedNotes = [tagText, timeTags, summaryBlock, notes.trim()]
        .filter(Boolean)
        .join('\n');

      const basePayload = {
        project_id: selectedProject?.id || null,
        project_name: resolvedProjectNameEn,
        room_no: roomNo.trim(),
        unit_key: generatedUnitKey || null,
        case_type: caseType,
        contract_type: hasContractAdminStep ? contractType.trim() || null : null,
        contract_start_date: hasContractAdminStep ? contractStartDate || null : null,
        contract_end_date: hasContractAdminStep ? contractEndDate || null : null,
        rent_amount: hasContractAdminStep ? numericRentPrice : null,
        tenant_nationality: isForeignTenant ? 'ชาวต่างชาติ' : 'คนไทย',
        requires_tm30: hasContractAdminStep ? isForeignTenant : false,
        termination_reason: isMoveOutCase ? terminationReason : null,
        date: effectiveFieldDate,
        time: dbStartTime,
        time_slot: resolvedSlotText,
        agent_name: agentName.trim() || 'Agent',
        ag_pc: resolvedAgPc,
        ag_fo: resolvedAgFo,
        field_officer: needsFieldOfficer ? null : 'ไม่ลงภาคสนาม',
        notes: combinedNotes,
        doc_status: hasContractAdminStep
          ? 'รอแอดมินยืนยันรับงาน'
          : 'งานภาคสนาม (ไม่ผ่านฝ่ายออกสัญญา)',
        assign_status: needsFieldOfficer ? 'รอรับงาน' : 'ไม่ลงภาคสนาม',
        status: 'รอดำเนินการ',
      };

      const fullPayload = {
        ...basePayload,
        building_no: buildingNo.trim() || null,
        floor_no: floorNo.trim() || null,
        actual_time: cleanExactTime || null,
        time_confirmed: Boolean(cleanExactTime && isClientTimeConfirmed),
        booking_slip_url: hasContractAdminStep ? bookingSlipUrl.trim() || null : null,
      };

      let createdAppt: { id: string } | null = null;
      const firstInsert = await supabase
        .from('appointments')
        .insert([fullPayload])
        .select('id')
        .single();

      if (firstInsert.error) {
        const fallbackInsert = await supabase
          .from('appointments')
          .insert([basePayload])
          .select('id')
          .single();
        if (fallbackInsert.error) throw fallbackInsert.error;
        createdAppt = fallbackInsert.data;
      } else {
        createdAppt = firstInsert.data;
      }

      if (hasContractAdminStep) {
        const queueNotes = [
          `${resolvedProjectNameEn} ห้อง ${roomNo.trim()}${
            formattedBuildingFloor ? ` (${formattedBuildingFloor})` : ''
          }`,
          isRenewalCase
            ? renewalSeparateFieldSchedule
              ? `ต่อสัญญา (เซ็นออนไลน์ทั้งคู่ • นัดภาคสนามแยก ${formatThaiDateFromIso(
                  effectiveFieldDate
                )} รอบ ${effectiveFieldSlot})`
              : 'ต่อสัญญาเช่ารายปี'
            : 'ทำสัญญาเช่าใหม่',
          needsFieldOfficer ? `รอบภาคสนาม ${effectiveFieldSlot}` : 'ไม่ลงภาคสนาม',
          cleanExactTime ? `นัดจริง ${cleanExactTime} น. (${timeStatusLabel})` : timeStatusLabel,
          `พบ: ${meetingParties}`,
          `AG: ${agentName.trim() || 'Agent'} (PC: ${resolvedAgPc} | FO: ${resolvedAgFo})`,
          summaryBlock,
        ]
          .filter(Boolean)
          .join(' • ');

        const { error: queueError } = await supabase.from('task_queue').insert([
          {
            appointment_id: createdAppt?.id || null,
            assigned_to: null,
            task_type: 'contract_sign',
            priority: 'normal',
            status: 'queued',
            due_date: date || null,
            notes: queueNotes,
          },
        ]);

        if (queueError) {
          console.error('Error creating admin task_queue item:', queueError);
        }
      }

      try {
        const targets = [
          ...(hasContractAdminStep ? ['CONTRACT_ADMIN'] : []),
          ...(needsFieldOfficer ? ['BHUB_FIELD'] : []),
        ];

        await fetch('/api/line-notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: !hasContractAdminStep ? 'NEW_FIELD_ONLY_BOOKING' : 'NEW_BOOKING_DISPATCH',
            targets,
            meeting_parties: meetingParties,
            contract_admin_status: hasContractAdminStep ? 'รอแอดมินยืนยันรับงาน' : null,
            bhub_field_status: needsFieldOfficer ? 'รอรับงาน' : 'ไม่ลงภาคสนาม',
            contract_signing_appointment_date: hasContractAdminStep ? date : null,
            separate_field_visit_date:
              isRenewalCase && renewalSeparateFieldSchedule ? effectiveFieldDate : null,
            ...fullPayload,
          }),
        });
      } catch {
        // ข้ามหากยังไม่ได้เปิดใช้งาน LINE API
      }

      setSuccessOpen(true);
    } catch (err: any) {
      setErrorMsg(err?.message || 'บันทึกคิวไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  function handleBackToDashboard() {
    router.push(dashboardHref);
  }

  return (
    <div className="min-h-screen bg-[#F3F7FB] text-slate-950">
      <header className="bg-[#0B2545] text-white border-b-3 border-[#E89D25] px-4 py-3.5 shadow-xs">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/bhub-logo.jpeg"
              alt="BHub Logo"
              className="w-10 h-10 rounded-full object-cover border-2 border-[#E89D25] bg-white shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#F5B041] leading-tight">
                BHub Connect • AG
              </div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                ลงคิวงาน &amp; ทำสัญญาใหม่
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canBackToMainDashboard && (
              <button
                type="button"
                onClick={handleBackToDashboard}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#2596BE]/25 hover:bg-[#2596BE]/40 text-white border border-[#2596BE]/50 text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer"
              >
                <span>←</span>
                <span>กลับหน้าหลัก</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => router.push('/my-work')}
              className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer"
            >
              รายการงานของฉัน
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/25 text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>
      </header>

      <div className="py-6 px-4">
        <div className="max-w-4xl mx-auto space-y-6">
          {errorMsg && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-300 text-base text-rose-800 font-semibold">
              ⚠️ {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* หมวด 1: ข้อมูลห้อง & ประเภทเคส */}
            <div className="bg-white rounded-2xl border border-[#0B2545]/15 p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-extrabold text-[#0B2545]">
                  1. ข้อมูลห้องและประเภทเคส
                </h2>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#0B2545] text-[#F5B041] border border-[#E89D25]">
                  BHub Connect • AG
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div ref={projectDropdownRef} className="md:col-span-6 relative">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-sm font-bold text-black">
                      ชื่อโครงการ <span className="text-rose-600">*</span>
                    </label>
                    {selectedProject ? (
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        ✓ ชื่อโครงการมาตรฐาน
                      </span>
                    ) : projectQuery.trim() ? (
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        ชื่อโครงการนอกลิสต์
                      </span>
                    ) : null}
                  </div>

                  <input
                    type="text"
                    required
                    value={projectQuery}
                    onFocus={() => setProjectDropdownOpen(true)}
                    onChange={(e) => handleProjectInputChange(e.target.value)}
                    placeholder="พิมพ์ค้นหาชื่อโครงการ (ไทย หรือ อังกฤษ)..."
                    className={INPUT_CLASS}
                    autoComplete="off"
                  />

                  {selectedProject?.project_name_th && (
                    <div className="text-xs text-slate-700 mt-1.5">
                      ชื่อไทย:{' '}
                      <span className="font-bold text-black">
                        {selectedProject.project_name_th}
                      </span>
                    </div>
                  )}

                  {projectDropdownOpen && filteredProjects.length > 0 && (
                    <div className="absolute z-30 mt-1.5 w-full max-h-64 overflow-y-auto rounded-xl bg-white border border-slate-300 shadow-lg divide-y divide-slate-100">
                      {filteredProjects.map((proj) => {
                        const isCurrent = selectedProject?.id === proj.id;
                        return (
                          <button
                            key={proj.id}
                            type="button"
                            onClick={() => handleSelectProject(proj)}
                            className={`w-full text-left px-4 py-3 transition cursor-pointer ${
                              isCurrent
                                ? 'bg-sky-50 text-[#0B2545]'
                                : 'hover:bg-slate-50 text-black'
                            }`}
                          >
                            <div className="text-sm font-bold text-[#0B2545]">
                              {proj.project_name_en}
                            </div>
                            {proj.project_name_th && (
                              <div className="text-xs text-slate-600 mt-0.5">
                                {proj.project_name_th}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-bold text-black mb-1.5">
                    เลขห้อง <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={roomNo}
                    onChange={(e) => setRoomNo(e.target.value)}
                    placeholder="เช่น 888/1"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-bold text-black mb-1.5">
                    ตึก / อาคาร
                  </label>
                  <input
                    type="text"
                    value={buildingNo}
                    onChange={(e) => setBuildingNo(e.target.value)}
                    placeholder="เช่น A / B1"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-bold text-black mb-1.5">
                    ชั้น
                  </label>
                  <input
                    type="text"
                    value={floorNo}
                    onChange={(e) => setFloorNo(e.target.value)}
                    placeholder="เช่น 12A"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-black mb-1.5">
                  ประเภทเคส <span className="text-rose-600">*</span>
                </label>
                <select
                  value={caseType}
                  onChange={(e) => handleCaseTypeChange(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {CASE_TYPES.map((type) => (
                    <option key={type} value={type} className="text-black bg-white">
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              {!hasContractAdminStep ? (
                <div className="p-4 rounded-xl bg-sky-50 border border-[#2596BE]/40 text-sm text-[#0B2545] font-semibold">
                  🛠️ <strong>งานภาคสนามโดยตรง:</strong> ระบบตัดส่วนงานและคิวของฝ่ายออกสัญญา (ธุรการ) ออกเรียบร้อยแล้ว เพื่อส่งตรงเข้ากระดานภาคสนามค่ะ
                </div>
              ) : isRenewalCase ? (
                <div className="p-4 rounded-xl bg-amber-50/70 border border-[#E89D25] space-y-3">
                  <div className="text-sm font-bold text-[#0B2545]">
                    🔄 เคสต่อสัญญาเช่ารายปี — เลือกรูปแบบการดำเนินการและนัดภาคสนาม:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRenewalNeedsField(false);
                        setRenewalSeparateFieldSchedule(false);
                      }}
                      className={`p-3 rounded-xl border text-left text-sm font-bold transition cursor-pointer ${
                        !renewalNeedsField && !renewalSeparateFieldSchedule
                          ? 'bg-[#0B2545] text-white border-[#0B2545]'
                          : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                      }`}
                    >
                      📄 ฝ่ายออกสัญญาอย่างเดียว
                      <div className="text-[11px] font-normal mt-0.5 opacity-85">
                        ไม่นัดภาคสนาม
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRenewalNeedsField(true);
                        setRenewalSeparateFieldSchedule(false);
                      }}
                      className={`p-3 rounded-xl border text-left text-sm font-bold transition cursor-pointer ${
                        renewalNeedsField && !renewalSeparateFieldSchedule
                          ? 'bg-[#2596BE] text-white border-[#2596BE]'
                          : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                      }`}
                    >
                      🤝 ออกสัญญา + นัดภาคสนามวันเดียวกัน
                      <div className="text-[11px] font-normal mt-0.5 opacity-85">
                        ใช้วันและรอบเดียวกัน
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRenewalNeedsField(false);
                        setRenewalSeparateFieldSchedule(true);
                        setSigningMode('เซ็นออนไลน์ทั้งสองฝ่าย (สั่งปริ้นเฉพาะชุดของบริษัท)');
                        if (!fieldVisitDate && date) {
                          setFieldVisitDate(date);
                        }
                      }}
                      className={`p-3 rounded-xl border text-left text-sm font-bold transition cursor-pointer ${
                        renewalSeparateFieldSchedule
                          ? 'bg-[#E89D25] text-black border-[#D48817]'
                          : 'bg-white text-black border-slate-300 hover:bg-amber-50'
                      }`}
                    >
                      🗓️ เซ็นออนไลน์ทั้งคู่ + นัดภาคสนามวัน/เวลาอื่น
                      <div className="text-[11px] font-normal mt-0.5">
                        แยกวันและรอบภาคสนามต่างหาก
                      </div>
                    </button>
                  </div>

                  {renewalSeparateFieldSchedule && (
                    <div className="p-3.5 rounded-xl bg-white border border-[#E89D25] grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-black mb-1">
                          วันที่นัดภาคสนาม (แยกจากวันนัดทำสัญญา) <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="date"
                          required
                          value={fieldVisitDate}
                          onChange={(e) => setFieldVisitDate(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-black mb-1">
                          รอบเวลาภาคสนามที่นัดแยก <span className="text-rose-600">*</span>
                        </label>
                        <select
                          value={fieldVisitSlot}
                          onChange={(e) => setFieldVisitSlot(e.target.value)}
                          className={SELECT_CLASS}
                        >
                          {TIME_SLOTS.map((slot) => (
                            <option key={slot.id} value={slot.time} className="text-black bg-white">
                              {slot.label} ({slot.time})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-300 text-sm text-emerald-950 font-semibold">
                  📋 <strong>ทำสัญญาเช่าใหม่:</strong> ระบบส่งงานให้ทั้ง <strong>ฝ่ายออกสัญญา (ธุรการ)</strong> และ <strong>เจ้าหน้าที่ BHub ภาคสนาม</strong> พร้อมกันค่ะ
                </div>
              )}

              {isMoveOutCase && (
                <div
                  className={`p-4 rounded-xl border space-y-2 ${
                    isEarlyTerminationMoveOut
                      ? 'bg-rose-50/70 border-rose-300'
                      : 'bg-amber-50/70 border-[#E89D25]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-sm font-bold text-[#0B2545]">
                      {isEarlyTerminationMoveOut
                        ? '⚠️ สาเหตุการออกก่อนกำหนด / ยกเลิกสัญญา (ตรวจเช็กเงื่อนไขเงินประกัน & ค่าปรับ)'
                        : '📊 สาเหตุการย้ายออกตามกำหนดสัญญา (บันทึกเพื่อวิเคราะห์ความยั่งยืน)'}
                    </label>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                        isEarlyTerminationMoveOut
                          ? 'bg-rose-100 text-rose-800 border-rose-300'
                          : 'bg-white text-amber-800 border-amber-300'
                      }`}
                    >
                      {isEarlyTerminationMoveOut ? 'ออกก่อนกำหนด / ยกเลิกสัญญา' : 'ออกครบกำหนดสัญญา'}
                    </span>
                  </div>
                  <select
                    value={terminationReason}
                    onChange={(e) => setTerminationReason(e.target.value)}
                    className={SELECT_CLASS}
                  >
                    {TERMINATION_REASONS.map((reason) => (
                      <option key={reason} value={reason} className="text-black bg-white">
                        {reason}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="p-4 rounded-xl bg-amber-50/40 border border-[#E89D25] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-sm font-extrabold text-[#0B2545] block">
                      👑 AG (PC) • ผู้หา Lead / เจ้าของห้อง
                    </label>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#E89D25] text-[#0B2545]">
                      {resolvedAgPc}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setAgPcMode('none')}
                      className={`py-2.5 px-2 rounded-lg text-sm font-bold border transition cursor-pointer ${
                        agPcMode === 'none'
                          ? 'bg-[#0B2545] text-white border-[#0B2545]'
                          : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                      }`}
                    >
                      ไม่มี
                    </button>

                    <button
                      type="button"
                      onClick={() => setAgPcMode('self')}
                      className={`py-2.5 px-2 rounded-lg text-sm font-bold border transition truncate cursor-pointer ${
                        agPcMode === 'self'
                          ? 'bg-[#2596BE] text-white border-[#2596BE]'
                          : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                      }`}
                      title={`ใส่ชื่อฉัน (${agentName})`}
                    >
                      + ฉันเอง
                    </button>

                    <button
                      type="button"
                      onClick={() => setAgPcMode('other')}
                      className={`py-2.5 px-2 rounded-lg text-sm font-bold border transition cursor-pointer ${
                        agPcMode === 'other'
                          ? 'bg-[#E89D25] text-black border-[#D48817]'
                          : 'bg-white text-black border-slate-300 hover:bg-amber-50'
                      }`}
                    >
                      ระบุชื่ออื่น
                    </button>
                  </div>

                  {agPcMode === 'other' && (
                    <div>
                      <input
                        type="text"
                        list="agent-list-pc"
                        value={agPcCustom}
                        onChange={(e) => setAgPcCustom(e.target.value)}
                        placeholder="เลือกหรือพิมพ์ชื่อ AG (PC) ผู้หา Lead..."
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-400 bg-white text-black font-semibold text-sm placeholder:text-slate-400 focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25"
                      />
                      <datalist id="agent-list-pc">
                        {agentOptions.map((ag) => (
                          <option key={ag.id} value={ag.displayName} />
                        ))}
                      </datalist>
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#2596BE]/40 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-sm font-extrabold text-[#0B2545] block">
                      🚶 AG (FO) • ผู้พาเยี่ยมชม / ผู้เช่า
                    </label>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-sky-100 text-[#0B2545]">
                      {resolvedAgFo}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setAgFoMode('none')}
                      className={`py-2.5 px-2 rounded-lg text-sm font-bold border transition cursor-pointer ${
                        agFoMode === 'none'
                          ? 'bg-[#0B2545] text-white border-[#0B2545]'
                          : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                      }`}
                    >
                      ไม่มี
                    </button>

                    <button
                      type="button"
                      onClick={() => setAgFoMode('self')}
                      className={`py-2.5 px-2 rounded-lg text-sm font-bold border transition truncate cursor-pointer ${
                        agFoMode === 'self'
                          ? 'bg-[#2596BE] text-white border-[#2596BE]'
                          : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                      }`}
                      title={`ใส่ชื่อฉัน (${agentName})`}
                    >
                      + ฉันเอง
                    </button>

                    <button
                      type="button"
                      onClick={() => setAgFoMode('other')}
                      className={`py-2.5 px-2 rounded-lg text-sm font-bold border transition cursor-pointer ${
                        agFoMode === 'other'
                          ? 'bg-[#E89D25] text-black border-[#D48817]'
                          : 'bg-white text-black border-slate-300 hover:bg-amber-50'
                      }`}
                    >
                      ระบุชื่ออื่น
                    </button>
                  </div>

                  {agFoMode === 'other' && (
                    <div>
                      <input
                        type="text"
                        list="agent-list-fo"
                        value={agFoCustom}
                        onChange={(e) => setAgFoCustom(e.target.value)}
                        placeholder="เลือกหรือพิมพ์ชื่อ AG (FO) ผู้พาเยี่ยมชม..."
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-400 bg-white text-black font-semibold text-sm placeholder:text-slate-400 focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25"
                      />
                      <datalist id="agent-list-fo">
                        {agentOptions.map((ag) => (
                          <option key={ag.id} value={ag.displayName} />
                        ))}
                      </datalist>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* หมวด 2: ข้อมูลสำหรับ Admin ฝ่ายออกสัญญา */}
            {hasContractAdminStep && (
              <div className="bg-white rounded-2xl border border-[#0B2545]/15 p-6 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#0B2545]">
                      2. ข้อมูลสำหรับ Admin ฝ่ายออกสัญญา &amp; การส่งเอกสาร
                    </h2>
                    <p className="text-sm text-slate-700 mt-0.5">
                      ระบุรายละเอียดสัญญาและแนบลิงก์ใบจองเพื่อให้แอดมินออกสัญญาได้ถูกต้อง
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-50 text-[#0B2545] border border-[#2596BE]/40 w-fit">
                    ฝ่ายออกสัญญา • AG
                  </span>
                </div>

                {/* วันนัดทำสัญญา */}
                <div className="p-4 rounded-xl bg-amber-50/60 border border-[#E89D25] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-sm font-bold text-[#0B2545]">
                      🗓️ วันนัดทำสัญญา (ใช้เป็นวันที่นัดออกสัญญาของฝ่ายธุรการ)
                    </label>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-white text-[#0B2545] border border-[#E89D25]">
                      {date ? `วันนัดทำสัญญา: ${formatThaiDateFromIso(date)}` : 'ยังไม่ได้ระบุวัน'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className={INPUT_CLASS}
                    />
                    <p className="text-xs text-slate-700 leading-relaxed">
                      <strong>หมายเหตุ:</strong> ช่องนี้คือ <strong>วันนัดทำสัญญา</strong> (ไม่ใช่ วันเริ่มสัญญา) หากต่อสัญญาเซ็นออนไลน์ทั้งคู่และนัดภาคสนามแยกวัน สามารถระบุวันที่ภาคสนามด้านบนหรือด้านล่างได้ค่ะ
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-black mb-1.5">
                      📋 ประเภทสัญญา
                    </label>
                    <select
                      value={contractType}
                      onChange={(e) => setContractType(e.target.value)}
                      className={SELECT_CLASS}
                    >
                      {CONTRACT_TYPES.map((ct) => (
                        <option key={ct} value={ct} className="text-black bg-white">
                          {ct}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-black mb-1.5">
                      👥 ผู้พักอาศัย
                    </label>
                    <input
                      type="text"
                      value={occupantsCount}
                      onChange={(e) => setOccupantsCount(e.target.value)}
                      placeholder="เช่น 2 คน"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-bold text-[#0B2545]">
                      📄 เอกสารที่ออก (เลือกออกเอกสารโดย)
                    </label>
                    <span className="text-xs font-semibold text-slate-700">
                      เลือกแล้ว: <strong className="text-[#0B2545]">{documentIssuer}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {DOCUMENT_ISSUERS.map((issuer) => {
                      const active = documentIssuer === issuer;
                      return (
                        <button
                          key={issuer}
                          type="button"
                          onClick={() => setDocumentIssuer(issuer)}
                          className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition cursor-pointer ${
                            active
                              ? 'bg-[#0B2545] text-white border-[#0B2545] shadow-xs'
                              : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                          }`}
                        >
                          {issuer}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
                    <label className="text-sm font-bold text-[#0B2545]">
                      📅 ระยะเวลาสัญญา (วันเริ่มสัญญา – วันสิ้นสุดสัญญา)
                    </label>
                    {durationInfo.summary && (
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold w-fit ${
                          durationInfo.days && durationInfo.days > 0
                            ? 'bg-sky-100 text-[#0B2545] border border-[#2596BE]/50'
                            : 'bg-rose-100 text-rose-800 border border-rose-300'
                        }`}
                      >
                        ระยะเวลา: {durationInfo.summary}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        วันเริ่มสัญญา (วันเริ่มต้นตามสัญญาเช่า)
                      </label>
                      <input
                        type="date"
                        value={contractStartDate}
                        onChange={(e) => setContractStartDate(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        วันสิ้นสุดสัญญา
                      </label>
                      <input
                        type="date"
                        value={contractEndDate}
                        onChange={(e) => setContractEndDate(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-sm font-bold text-[#0B2545]">
                      💰 อัตราค่าเช่า &amp; เงื่อนไขการชำระเงิน
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-white text-[#0B2545] border border-slate-300">
                        {commonFeeLabel}
                      </span>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-white text-[#0B2545] border border-slate-300">
                        {parkingFeeLabel}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        อัตราค่าเช่า (บาท)/เดือน
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={rentPricePerMonth}
                        onChange={(e) => setRentPricePerMonth(e.target.value)}
                        placeholder="เช่น 10000"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        ค่าเช่า (รวม / ไม่รวมค่าส่วนกลาง)
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCommonFeeMode('included')}
                          className={`py-3 px-2 rounded-xl text-xs sm:text-sm font-bold border transition cursor-pointer ${
                            commonFeeMode === 'included'
                              ? 'bg-[#0B2545] text-white border-[#0B2545]'
                              : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                          }`}
                        >
                          รวมส่วนกลาง
                        </button>
                        <button
                          type="button"
                          onClick={() => setCommonFeeMode('excluded')}
                          className={`py-3 px-2 rounded-xl text-xs sm:text-sm font-bold border transition cursor-pointer ${
                            commonFeeMode === 'excluded'
                              ? 'bg-[#E89D25] text-black border-[#D48817]'
                              : 'bg-white text-black border-slate-300 hover:bg-amber-50'
                          }`}
                        >
                          ไม่รวมส่วนกลาง
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        ค่าเช่า (รวม / ไม่รวมค่าที่จอดรถ)
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setParkingFeeMode('included')}
                          className={`py-3 px-2 rounded-xl text-xs sm:text-sm font-bold border transition cursor-pointer ${
                            parkingFeeMode === 'included'
                              ? 'bg-[#0B2545] text-white border-[#0B2545]'
                              : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                          }`}
                        >
                          รวมที่จอดรถ
                        </button>
                        <button
                          type="button"
                          onClick={() => setParkingFeeMode('excluded')}
                          className={`py-3 px-2 rounded-xl text-xs sm:text-sm font-bold border transition cursor-pointer ${
                            parkingFeeMode === 'excluded'
                              ? 'bg-[#E89D25] text-black border-[#D48817]'
                              : 'bg-white text-black border-slate-300 hover:bg-amber-50'
                          }`}
                        >
                          ไม่รวมที่จอดรถ
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80">
                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        วันที่ชำระเงินจอง
                      </label>
                      <input
                        type="date"
                        value={bookingPaymentDate}
                        onChange={(e) => setBookingPaymentDate(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        จำนวนเงินจอง (บาท)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={bookingDepositAmount}
                        onChange={(e) => setBookingDepositAmount(e.target.value)}
                        placeholder="เช่น 5000"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-black">
                          ชำระเงิน ณ วันทำสัญญาคงเหลือ (บาท)
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomContractPayment((prev) => !prev);
                            if (!isCustomContractPayment && autoContractRemainingAmount !== null) {
                              setContractPaymentCustom(String(autoContractRemainingAmount));
                            }
                          }}
                          className="text-xs font-bold text-[#2596BE] hover:underline cursor-pointer"
                        >
                          {isCustomContractPayment ? 'ใช้สูตรคำนวณ' : 'แก้ไขเอง'}
                        </button>
                      </div>

                      {isCustomContractPayment ? (
                        <input
                          type="text"
                          inputMode="decimal"
                          value={contractPaymentCustom}
                          onChange={(e) => setContractPaymentCustom(e.target.value)}
                          placeholder="ระบุยอดชำระวันทำสัญญา"
                          className={INPUT_CLASS}
                        />
                      ) : (
                        <div className="w-full px-4 py-3 rounded-xl border border-[#2596BE]/50 bg-sky-50/80 text-[#0B2545] font-extrabold text-base flex items-center justify-between">
                          <span>
                            {autoContractRemainingAmount !== null
                              ? `${autoContractRemainingAmount.toLocaleString('en-US')} บาท`
                              : 'รอระบุค่าเช่า'}
                          </span>
                          {numericRentPrice !== null && (
                            <span className="text-xs font-semibold text-slate-600">
                              ({numericRentPrice.toLocaleString('en-US')}×3 −{' '}
                              {(numericDepositAmount ?? 0).toLocaleString('en-US')})
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-amber-50/70 border border-[#E89D25] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <label className="text-sm font-bold text-[#0B2545]">
                        🧾 ลิงก์ใบจอง (แนบให้ Admin ฝ่ายออกสัญญาตรวจสอบ)
                      </label>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-white text-amber-900 border border-amber-300">
                        แสดงในหน้าธุรการทันที
                      </span>
                    </div>
                    <input
                      type="url"
                      value={bookingSlipUrl}
                      onChange={(e) => setBookingSlipUrl(e.target.value)}
                      placeholder="วางลิงก์ใบจอง (Google Drive / รูปสลิปใบจอง) เช่น https://drive.google.com/..."
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-black mb-1">
                      หมายเหตุการชำระเงิน (เช่น กรณีชำระเงินเป็นรายวัน หรือเงื่อนไขพิเศษ)
                    </label>
                    <input
                      type="text"
                      value={rentPaymentNote}
                      onChange={(e) => setRentPaymentNote(e.target.value)}
                      placeholder="เช่น คิดค่าเช่ารายวัน 5 วัน หรือเงื่อนไขการชำระเงินเพิ่มเติม..."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-bold text-[#0B2545]">
                      👤 ข้อมูลเจ้าของห้อง
                    </label>
                    <span className="text-xs font-semibold text-slate-600">
                      แยกช่องชื่อ เบอร์โทร และ LINE ID
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        ชื่อ-นามสกุล / ชื่อเล่นเจ้าของ
                      </label>
                      <input
                        type="text"
                        value={landlordName}
                        onChange={(e) => setLandlordName(e.target.value)}
                        placeholder="เช่น นางทิพาภรณ์ (คุณทิพย์)"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        เบอร์โทรเจ้าของ
                      </label>
                      <input
                        type="tel"
                        value={landlordPhone}
                        onChange={(e) => setLandlordPhone(e.target.value)}
                        placeholder="เช่น 081-300-9566"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        LINE ID เจ้าของ
                      </label>
                      <input
                        type="text"
                        value={landlordLineId}
                        onChange={(e) => setLandlordLineId(e.target.value)}
                        placeholder="เช่น @thip_owner หรือเบอร์โทร"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <label className="text-sm font-bold text-[#0B2545]">
                      👤 ผู้เช่าทำสัญญา (แจ้งแอดมินตั้งแต่แรกหากมี 2 คน)
                    </label>
                    <div className="inline-flex rounded-xl bg-white p-1 border border-slate-300 w-fit">
                      <button
                        type="button"
                        onClick={() => {
                          setTenantCountMode('1');
                          setTenant2Name('');
                          setTenant2Phone('');
                          setTenant2LineId('');
                        }}
                        className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer ${
                          !hasTwoTenants
                            ? 'bg-[#0B2545] text-white'
                            : 'text-black hover:bg-sky-50'
                        }`}
                      >
                        ผู้เช่า 1 คน
                      </button>
                      <button
                        type="button"
                        onClick={() => setTenantCountMode('2')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer ${
                          hasTwoTenants
                            ? 'bg-[#E89D25] text-black'
                            : 'text-black hover:bg-amber-50'
                        }`}
                      >
                        ผู้เช่า 2 คน
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {hasTwoTenants && (
                      <div className="text-sm font-bold text-[#0B2545]">
                        ผู้เช่าคนที่ 1
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-black mb-1">
                          {hasTwoTenants ? 'ชื่อผู้เช่าคนที่ 1' : 'ชื่อ-นามสกุลผู้เช่า'}
                        </label>
                        <input
                          type="text"
                          value={tenant1Name}
                          onChange={(e) => setTenant1Name(e.target.value)}
                          placeholder="เช่น Yu Zunzhi (คุณหยู)"
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-black mb-1">
                          เบอร์โทรผู้เช่า{hasTwoTenants ? ' (คนที่ 1)' : ''}
                        </label>
                        <input
                          type="tel"
                          value={tenant1Phone}
                          onChange={(e) => setTenant1Phone(e.target.value)}
                          placeholder="เช่น 080-957-5750"
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-black mb-1">
                          LINE ID ผู้เช่า{hasTwoTenants ? ' (คนที่ 1)' : ''}
                        </label>
                        <input
                          type="text"
                          value={tenant1LineId}
                          onChange={(e) => setTenant1LineId(e.target.value)}
                          placeholder="เช่น yuzunzhi_th"
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>
                  </div>

                  {hasTwoTenants && (
                    <div className="pt-3 border-t border-amber-300/70 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[#0B2545]">
                          ผู้เช่าคนที่ 2 (ร่วมทำสัญญา)
                        </span>
                        <span className="text-xs font-bold text-amber-800">
                          แจ้งแอดมินว่าเคสนี้มีผู้เช่า 2 คน
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-black mb-1">
                            ชื่อผู้เช่าคนที่ 2
                          </label>
                          <input
                            type="text"
                            value={tenant2Name}
                            onChange={(e) => setTenant2Name(e.target.value)}
                            placeholder="ชื่อ-นามสกุลผู้เช่าคนที่ 2"
                            className="w-full px-4 py-3 rounded-xl border border-[#E89D25] bg-white text-black font-semibold text-base placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E89D25]/30"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-black mb-1">
                            เบอร์โทรผู้เช่า (คนที่ 2)
                          </label>
                          <input
                            type="tel"
                            value={tenant2Phone}
                            onChange={(e) => setTenant2Phone(e.target.value)}
                            placeholder="เช่น 089-xxx-xxxx"
                            className="w-full px-4 py-3 rounded-xl border border-[#E89D25] bg-white text-black font-semibold text-base placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E89D25]/30"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-black mb-1">
                            LINE ID ผู้เช่า (คนที่ 2)
                          </label>
                          <input
                            type="text"
                            value={tenant2LineId}
                            onChange={(e) => setTenant2LineId(e.target.value)}
                            placeholder="เช่น tenant2_line"
                            className="w-full px-4 py-3 rounded-xl border border-[#E89D25] bg-white text-black font-semibold text-base placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E89D25]/30"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <label className="text-sm font-bold text-[#0B2545]">
                      🌏 ผู้เช่าเป็นคนไทย หรือ ต่างชาติ
                    </label>
                    <span className="text-xs font-semibold text-slate-700">
                      {isForeignTenant ? 'ต้องแจ้งทำ TM30' : 'ไม่ต้องทำ TM30'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setTenantNationality('thai');
                        setTm30HandlerNote('');
                        setTm30DocsRequired('');
                      }}
                      className={`py-3 px-3 rounded-xl text-sm font-bold border transition cursor-pointer ${
                        !isForeignTenant
                          ? 'bg-[#0B2545] text-white border-[#0B2545]'
                          : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                      }`}
                    >
                      คนไทย
                    </button>

                    <button
                      type="button"
                      onClick={() => setTenantNationality('foreigner')}
                      className={`py-3 px-3 rounded-xl text-sm font-bold border transition cursor-pointer ${
                        isForeignTenant
                          ? 'bg-[#E89D25] text-black border-[#D48817]'
                          : 'bg-white text-black border-slate-300 hover:bg-amber-50'
                      }`}
                    >
                      ชาวต่างชาติ (ต้องทำ TM30)
                    </button>
                  </div>

                  {isForeignTenant && (
                    <div className="pt-2 space-y-3 border-t border-amber-300/80">
                      <div className="p-3.5 rounded-xl bg-amber-50 border border-[#E89D25] text-sm text-black font-semibold">
                        ⚠️ ผู้เช่าเป็นชาวต่างชาติ — เคสนี้ต้องทำ <strong>TM30</strong> กรุณาแจ้งแอดมินว่าใครเป็นผู้ทำ TM30
                      </div>

                      <div>
                        <label className="block text-sm font-bold text-black mb-1.5">
                          ผู้ทำ TM30 <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-3 gap-2.5">
                          {TM30_HANDLERS.map((handler) => {
                            const active = tm30Handler === handler;
                            return (
                              <button
                                key={handler}
                                type="button"
                                onClick={() => setTm30Handler(handler)}
                                className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition cursor-pointer ${
                                  active
                                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                                    : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                                }`}
                              >
                                {handler}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-black mb-1">
                          รายละเอียดเพิ่มเติมผู้ทำ TM30 (ถ้ามี)
                        </label>
                        <input
                          type="text"
                          value={tm30HandlerNote}
                          onChange={(e) => setTm30HandlerNote(e.target.value)}
                          placeholder="เช่น ชื่อ Co-Agent หรือรายละเอียดการประสานงาน..."
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-black mb-1">
                          เอกสารเพิ่มเติมสำหรับ TM30 (ถ้ามี)
                        </label>
                        <textarea
                          rows={2}
                          value={tm30DocsRequired}
                          onChange={(e) => setTm30DocsRequired(e.target.value)}
                          placeholder="เช่น สำเนาพาสปอร์ต/วีซ่าผู้เช่า, เอกสารสิทธิ์ห้อง, หนังสือมอบอำนาจ..."
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-bold text-[#0B2545]">
                      📞 บุคคลอ้างอิง
                    </label>
                    <span className="text-xs font-semibold text-slate-600">
                      แยกช่องชื่อ สถานะ และเบอร์โทร
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        ชื่อบุคคลอ้างอิง
                      </label>
                      <input
                        type="text"
                        value={referenceName}
                        onChange={(e) => setReferenceName(e.target.value)}
                        placeholder="เช่น นายสมชาย ใจดี"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        สถานะ / ความสัมพันธ์
                      </label>
                      <input
                        type="text"
                        value={referenceStatus}
                        onChange={(e) => setReferenceStatus(e.target.value)}
                        placeholder="เช่น บิดา, คู่สมรส, เพื่อน, หัวหน้างาน"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        เบอร์โทรบุคคลอ้างอิง
                      </label>
                      <input
                        type="tel"
                        value={referencePhone}
                        onChange={(e) => setReferencePhone(e.target.value)}
                        placeholder="เช่น 081-234-5678"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-bold text-[#0B2545]">
                      🏦 บัญชีรับค่าเช่า
                    </label>
                    <span className="text-xs font-semibold text-slate-600">
                      เลือกธนาคารและระบุเลขที่บัญชี
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        ชื่อธนาคาร
                      </label>
                      <select
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className={SELECT_CLASS}
                      >
                        <option value="">-- เลือกธนาคาร --</option>
                        {THAI_BANKS.map((bank) => (
                          <option key={bank} value={bank} className="text-black bg-white">
                            {bank}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        เลขที่บัญชีธนาคาร
                      </label>
                      <input
                        type="text"
                        value={bankAccountNumber}
                        onChange={(e) => setBankAccountNumber(e.target.value)}
                        placeholder="เช่น 123-4-56789-0"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-black mb-1">
                        ชื่อบัญชี
                      </label>
                      <input
                        type="text"
                        value={bankAccountHolder}
                        onChange={(e) => setBankAccountHolder(e.target.value)}
                        placeholder="เช่น นางทิพาภรณ์ ..."
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
                    <label className="text-sm font-bold text-[#0B2545]">
                      ✍️ การลงนาม (มีผลต่อการสั่งปริ้น)
                    </label>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-black border border-[#E89D25] w-fit">
                      การปริ้น: {selectedSigningMeta.printNote}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {SIGNING_MODES.map((mode) => {
                      const active = signingMode === mode.value;
                      return (
                        <button
                          key={mode.value}
                          type="button"
                          onClick={() => setSigningMode(mode.value)}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#0B2545] text-white border-[#0B2545] shadow-xs'
                              : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                          }`}
                        >
                          <div className="text-sm font-bold">{mode.label}</div>
                          <div
                            className={`text-xs mt-0.5 ${
                              active ? 'text-[#F5B041] font-semibold' : 'text-slate-600'
                            }`}
                          >
                            ({mode.printNote})
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-black mb-1">
                      รายละเอียดการเซ็น / การสั่งปริ้นเพิ่มเติม (ถ้ามี)
                    </label>
                    <input
                      type="text"
                      value={signingPrintDetail}
                      onChange={(e) => setSigningPrintDetail(e.target.value)}
                      placeholder="เช่น ผู้เช่าเซ็นสด เจ้าของเซ็นออนไลน์..."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-black mb-1.5">
                    หมายเหตุถึงแอดมินฝ่ายออกสัญญา (เผื่อมีรายละเอียดเพิ่มเติมอยากแจ้ง)
                  </label>
                  <textarea
                    rows={2}
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="เช่น ฝากแอดมินเช็กเงื่อนไขพิเศษในสัญญา หรือแจ้งเตือนจุดสำคัญ..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            )}

            {/* หมวด 3: นัดวันและลงคิวเวลา (B-HUB Slot) */}
            <div className="bg-white rounded-2xl border border-[#0B2545]/15 p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-extrabold text-[#0B2545]">
                    {!hasContractAdminStep
                      ? '2. นัดวันและลงคิวเวลาภาคสนาม (B-HUB Slot)'
                      : needsFieldOfficer
                      ? renewalSeparateFieldSchedule
                        ? '3. คิวเวลาภาคสนามที่นัดแยก & ยืนยันลงคิว'
                        : '3. วันนัดทำสัญญาและลงคิวเวลา (B-HUB Slot)'
                      : '3. วันนัดทำสัญญาต่ออายุ & ยืนยันลงคิว'}
                  </h2>
                  <p className="text-sm text-slate-700 mt-0.5">
                    {!hasContractAdminStep
                      ? 'ส่งคิวเข้ากระดานให้เจ้าหน้าที่ BHub ภาคสนามกดรับงานโดยตรง (ไม่ผ่านฝ่ายออกสัญญา)'
                      : renewalSeparateFieldSchedule
                      ? 'ออกสัญญาออนไลน์ตามวันนัดทำสัญญา และส่งคิวภาคสนามลงหน้างานตามวัน/รอบเวลาที่นัดแยก'
                      : needsFieldOfficer
                      ? 'ส่งงานให้แอดมิน (ฝ่ายออกสัญญา) ยืนยันรับงาน และส่งเข้ากระดานให้เจ้าหน้าที่ BHub กดยืนยันรับงาน'
                      : 'ส่งงานให้แอดมิน (ฝ่ายออกสัญญา) ออกสัญญาต่ออายุโดยตรง (ไม่ลงคิวภาคสนาม)'}
                  </p>
                </div>

                {needsFieldOfficer && (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold bg-sky-50 text-[#0B2545] border border-[#2596BE]/50 w-fit">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#2596BE]" />
                    เจ้าหน้าที่ BHub ว่างรอบนี้ {matchingAvailabilities.length} คน
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-black mb-1.5">
                    {renewalSeparateFieldSchedule
                      ? 'วันที่นัดภาคสนาม (แยกจากวันทำสัญญา)'
                      : hasContractAdminStep
                      ? 'วันนัดทำสัญญา'
                      : 'วันที่นัดหมาย'}{' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={renewalSeparateFieldSchedule ? fieldVisitDate : date}
                    onChange={(e) =>
                      renewalSeparateFieldSchedule
                        ? setFieldVisitDate(e.target.value)
                        : setDate(e.target.value)
                    }
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-black mb-1.5">
                    เซลล์ผู้ลงคิว (AG) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-[#2596BE]/50 bg-sky-50/70 text-[#0B2545] text-base font-extrabold focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-bold text-[#0B2545]">
                    🤝 วันนัดหน้างานพบใครบ้าง
                  </label>
                  <span className="text-xs font-bold text-[#0B2545]">
                    {meetingParties}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {MEETING_PARTIES_OPTIONS.map((party) => {
                    const active = meetingParties === party;
                    return (
                      <button
                        key={party}
                        type="button"
                        onClick={() => setMeetingParties(party)}
                        className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[#0B2545] text-white border-[#0B2545] shadow-xs'
                            : 'bg-white text-black border-slate-300 hover:bg-sky-50'
                        }`}
                      >
                        {party}
                      </button>
                    );
                  })}
                </div>
              </div>

              {needsFieldOfficer && (
                <>
                  <div>
                    <label className="block text-sm font-bold text-black mb-2">
                      เลือกรอบเวลาภาคสนาม (B-HUB Slot) <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      {TIME_SLOTS.map((slot) => {
                        const isSelected = effectiveFieldSlot === slot.time;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() =>
                              renewalSeparateFieldSchedule
                                ? setFieldVisitSlot(slot.time)
                                : setSelectedSlot(slot.time)
                            }
                            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                              isSelected
                                ? 'bg-[#0B2545] border-[#0B2545] text-white shadow-sm'
                                : 'bg-white border-slate-300 text-black hover:border-[#2596BE] hover:bg-sky-50/50'
                            }`}
                          >
                            <div
                              className={`text-xs font-semibold ${
                                isSelected ? 'text-[#F5B041]' : 'text-slate-600'
                              }`}
                            >
                              {slot.label}
                            </div>
                            <div className="text-sm font-extrabold mt-0.5">
                              {slot.time}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* ส่วนระบุเวลานัดจริงกับลูกค้า & สถานะการยืนยันเวลา */}
                  <div className="p-4 rounded-xl bg-amber-50/50 border border-[#E89D25] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-sm font-extrabold text-[#0B2545]">
                        🕒 เวลานัดจริงกับลูกค้า &amp; สถานะยืนยันเวลา (ช่วยให้ภาคสนามบริหารเวลาได้แม่นยำ)
                      </label>
                      <span
                        className={`px-3 py-0.5 rounded-full text-xs font-bold border ${
                          actualClientTime.trim() && isClientTimeConfirmed
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            : 'bg-amber-100 text-amber-900 border-amber-300'
                        }`}
                      >
                        {actualClientTime.trim() && isClientTimeConfirmed
                          ? `✓ ยืนยันนัดจริง ${actualClientTime.trim()} น.`
                          : actualClientTime.trim()
                          ? `⏳ นัดคร่าวๆ ${actualClientTime.trim()} น. (รอยืนยัน)`
                          : '⏳ รอยืนยันเวลานัดจริง'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className="block text-xs font-bold text-black mb-1">
                          เวลานัดจริงกับลูกค้า (เช่น 15:00)
                        </label>
                        <input
                          type="time"
                          value={actualClientTime}
                          onChange={(e) => setActualClientTime(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div className="sm:col-span-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setIsClientTimeConfirmed(true)}
                          className={`p-3 rounded-xl border text-left text-xs font-bold transition cursor-pointer ${
                            isClientTimeConfirmed
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-black border-slate-300 hover:bg-emerald-50'
                          }`}
                        >
                          ✓ ยืนยันเวลานัดแล้ว
                          <div
                            className={`text-[10px] font-normal mt-0.5 ${
                              isClientTimeConfirmed ? 'text-emerald-100' : 'text-slate-600'
                            }`}
                          >
                            ทราบวันและเวลาชัวร์ๆ แล้ว
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setIsClientTimeConfirmed(false)}
                          className={`p-3 rounded-xl border text-left text-xs font-bold transition cursor-pointer ${
                            !isClientTimeConfirmed
                              ? 'bg-[#E89D25] text-black border-[#D48817]'
                              : 'bg-white text-black border-slate-300 hover:bg-amber-50'
                          }`}
                        >
                          ⏳ รอยืนยันเวลานัดจริง
                          <div
                            className={`text-[10px] font-normal mt-0.5 ${
                              !isClientTimeConfirmed ? 'text-slate-900' : 'text-slate-600'
                            }`}
                          >
                            ลงคร่าวๆ ไว้ก่อน ค่อยคอนเฟิร์มใน My Work
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-2.5">
                    <div className="text-sm font-bold text-[#0B2545]">
                      รายชื่อเจ้าหน้าที่ BHub ที่ว่าง ({formattedThaiFieldDate || '-'} • รอบ {effectiveFieldSlot}):
                    </div>

                    {matchingAvailabilities.length === 0 ? (
                      <div className="text-sm text-slate-700">
                        ยังไม่มีเจ้าหน้าที่ BHub ลงวันว่างตรงกับวันที่และรอบเวลานี้ (สามารถลงคิวไว้ก่อนได้ค่ะ)
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {matchingAvailabilities.map((item) => {
                          const officer =
                            item.officer_name || item.user_name || item.name || 'เจ้าหน้าที่ BHub';
                          const zoneText =
                            item.preferred_zone || item.zone || item.zones || 'ทุกโซน';
                          const slotText =
                            item.shift_period || item.time_slot || 'ทั้งวัน';
                          const badgeColorClass = getOfficerBadgeColor(officer.trim());
                          return (
                            <span
                              key={item.id}
                              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold border ${badgeColorClass}`}
                            >
                              • {officer} ({slotText}) • โซน: {zoneText}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-bold text-black mb-1.5">
                  หมายเหตุเพิ่มเติม (ถ้ามี)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="เช่น จุดรับกุญแจ/คีย์การ์ด, รายการที่ต้องตรวจเช็กเป็นพิเศษ..."
                  className={INPUT_CLASS}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 rounded-xl bg-[#0B2545] hover:bg-[#133866] text-white border-b-2 border-[#E89D25] text-base font-extrabold tracking-wide shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? 'กำลังบันทึกและส่งคิวงาน...'
                  : !hasContractAdminStep
                  ? 'ยืนยันลงคิวภาคสนาม (ส่งงานให้เจ้าหน้าที่ BHub โดยตรง)'
                  : renewalSeparateFieldSchedule
                  ? 'ยืนยันลงคิว (ออกสัญญาออนไลน์ & นัดภาคสนามวัน/เวลาแยก)'
                  : needsFieldOfficer
                  ? 'ยืนยันลงคิว (ส่งงานให้ฝ่ายออกสัญญา & เจ้าหน้าที่ BHub)'
                  : 'ยืนยันลงคิวต่อสัญญา (ส่งงานให้ฝ่ายออกสัญญาอย่างเดียว)'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {successOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#2596BE]/40 max-w-md w-full p-6 text-center space-y-4 shadow-xl">
            <div className="w-12 h-12 rounded-full bg-sky-50 text-[#2596BE] border-2 border-[#E89D25] flex items-center justify-center mx-auto text-2xl font-bold">
              ✓
            </div>
            <h3 className="text-lg font-bold text-[#0B2545]">
              ลงคิวและส่งงานเรียบร้อยแล้ว!
            </h3>
            <p className="text-sm text-slate-800 leading-relaxed">
              โครงการ <span className="font-bold text-[#0B2545]">{resolvedProjectNameEn}</span> ห้อง{' '}
              <span className="font-bold text-[#0B2545]">{roomNo}</span>
              {formattedBuildingFloor ? ` (${formattedBuildingFloor})` : ''}
              <br />
              วันนัดทำสัญญา {formattedThaiDate}
              {renewalSeparateFieldSchedule
                ? ` • นัดภาคสนามแยก ${formattedThaiFieldDate} รอบ ${effectiveFieldSlot}`
                : needsFieldOfficer
                ? ` รอบ ${effectiveFieldSlot}`
                : ''}
              {actualClientTime.trim()
                ? ` • นัดจริง ${actualClientTime.trim()} น. (${
                    isClientTimeConfirmed ? 'ยืนยันแล้ว' : 'รอยืนยัน'
                  })`
                : ''}
              {` • พบ: ${meetingParties}`}
              <br />
              {!hasContractAdminStep ? (
                <>
                  ส่งคิวให้ <strong className="text-[#2596BE]">เจ้าหน้าที่ BHub ภาคสนาม</strong> โดยตรงแล้วค่ะ (ไม่ผ่านฝ่ายออกสัญญา)
                </>
              ) : renewalSeparateFieldSchedule ? (
                <>
                  ส่งงานให้ <strong className="text-[#0B2545]">ฝ่ายออกสัญญา (เซ็นออนไลน์ทั้งคู่)</strong> และนัดคิว <strong className="text-[#2596BE]">เจ้าหน้าที่ BHub ภาคสนาม</strong> ตามวัน/เวลาที่แยกไว้แล้วค่ะ
                </>
              ) : needsFieldOfficer ? (
                <>
                  ส่งงานให้ <strong className="text-[#0B2545]">แอดมิน (ฝ่ายออกสัญญา)</strong> ยืนยันรับงาน และ{' '}
                  <strong className="text-[#2596BE]">เจ้าหน้าที่ BHub</strong> แล้วค่ะ
                </>
              ) : (
                <>
                  ส่งงานให้ <strong className="text-[#0B2545]">แอดมิน (ฝ่ายออกสัญญา)</strong> ออกสัญญาต่ออายุเรียบร้อยแล้วค่ะ
                </>
              )}
            </p>
            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={handleBackToDashboard}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#0B2545] hover:bg-[#133866] text-white text-sm font-bold transition cursor-pointer"
              >
                กลับหน้าหลักของฉัน
              </button>
              <button
                type="button"
                onClick={resetBookingForm}
                className="py-2.5 px-4 rounded-xl border border-[#E89D25] bg-amber-50 hover:bg-amber-100 text-[#0B2545] text-sm font-bold transition cursor-pointer"
              >
                ลงคิวเพิ่มอีกเคส
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
