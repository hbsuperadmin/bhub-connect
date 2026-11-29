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

const CASE_TYPES = [
  'เข้าอยู่ใหม่ (เซ็นสัญญา + ตรวจห้อง)',
  'เซ็นสัญญาอย่างเดียว',
  'ตรวจรับห้องอย่างเดียว',
  'ต่อสัญญาเช่า',
  'ย้ายออก / คืนห้อง',
  'งานดูแลหลังการเช่า (BHub Service)',
];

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
    value: 'เซ็นสดทั้งหมด (สั่งปริ้นครบชุด)',
    label: 'เซ็นสดทั้งหมด',
    printNote: 'สั่งปริ้นครบชุด',
  },
  {
    value: 'เซ็นออนไลน์คู่ (ปริ้นเฉพาะชุดที่อยู่กับบริษัท)',
    label: 'เซ็นออนไลน์คู่',
    printNote: 'ปริ้นเฉพาะชุดที่อยู่กับบริษัท',
  },
  {
    value: 'ผสม: บางคนเซ็นสด / บางคนเซ็นออนไลน์',
    label: 'บางคนเซ็นสด / บางคนเซ็นออนไลน์',
    printNote: 'แยกสั่งปริ้นเฉพาะคนที่เซ็นสด',
  },
  {
    value: 'เซ็นออนไลน์ทั้งหมด',
    label: 'เซ็นออนไลน์ทั้งหมด',
    printNote: 'ไม่ต้องสั่งปริ้นเอกสารกระดาษ',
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

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-medium text-sm placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25 transition';

const SELECT_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-medium text-sm focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25 transition';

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
  if (r === 'bhubfo') return '/field';
  if (r === 'agent' || r === 'ag') return '/my-work';
  return '/my-work';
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
  const [caseType, setCaseType] = useState<string>(CASE_TYPES[0]);
  const [terminationReason, setTerminationReason] = useState<string>(
    TERMINATION_REASONS[0]
  );

  const [agPcMode, setAgPcMode] = useState<CoAgentMode>('none');
  const [agPcCustom, setAgPcCustom] = useState<string>('');

  const [agFoMode, setAgFoMode] = useState<CoAgentMode>('none');
  const [agFoCustom, setAgFoCustom] = useState<string>('');

  const [date, setDate] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<string>('09:00 - 10:30');
  const [notes, setNotes] = useState<string>('');

  // วันที่นัดทำสัญญา (สำหรับแอดมินนำไปจัดลำดับงาน)
  const [contractSigningAppointmentDate, setContractSigningAppointmentDate] =
    useState<string>('');
  const [hasCustomSigningDate, setHasCustomSigningDate] = useState<boolean>(false);

  const [contractType, setContractType] = useState<string>(CONTRACT_TYPES[0]);
  const [documentIssuer, setDocumentIssuer] = useState<DocumentIssuer>('B-Tenancy');
  const [contractStartDate, setContractStartDate] = useState<string>('');
  const [contractEndDate, setContractEndDate] = useState<string>('');

  // อัตราค่าเช่า & เงื่อนไขการชำระเงิน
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

  const [availabilities, setAvailabilities] = useState<FieldAvailability[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [successOpen, setSuccessOpen] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    const today = getTodayIsoDate();
    setDate(today);
    setContractSigningAppointmentDate(today);
    loadInitialData();
  }, []);

  useEffect(() => {
    if (date) {
      fetchFieldAvailability(date);
      if (!hasCustomSigningDate) {
        setContractSigningAppointmentDate(date);
      }
    }
  }, [date, hasCustomSigningDate]);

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

  const isMoveOutCase = caseType === 'ย้ายออก / คืนห้อง';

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
    rentPaymentNote,
  ]);

  const isForeignTenant = tenantNationality === 'foreigner';
  const hasTwoTenants = tenantCountMode === '2';

  const selectedSigningMeta = useMemo(
    () => SIGNING_MODES.find((item) => item.value === signingMode) || SIGNING_MODES[0],
    [signingMode]
  );

  const canBackToMainDashboard = useMemo(() => {
    return ADMIN_DASHBOARD_ROLES.has(String(userRole || '').trim().toLowerCase());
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

      if (resolvedRole === 'bhubfo') {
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
          .filter((u: any) => String(u.role || '').trim().toLowerCase() !== 'bhubfo')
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
      const { data } = await supabase
        .from('field_availability')
        .select('*')
        .eq('date', targetDate);

      setAvailabilities(data || []);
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

  const matchingAvailabilities = useMemo(() => {
    return availabilities.filter((item) => {
      const slot = (item.time_slot || 'ทั้งวัน').trim();
      if (!slot || slot === 'ทั้งวัน') return true;
      if (slot === selectedSlot) return true;
      if (Array.isArray(item.time_slots) && item.time_slots.includes(selectedSlot)) {
        return true;
      }
      return false;
    });
  }, [availabilities, selectedSlot]);

  const formattedThaiDate = useMemo(() => {
    if (!date) return '';
    const parts = date.split('-');
    if (parts.length !== 3) return date;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }, [date]);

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
    if (contractSigningAppointmentDate) {
      lines.push(
        `วันที่นัดทำสัญญา: ${formatThaiDateFromIso(contractSigningAppointmentDate)}`
      );
    }
    if (contractType.trim()) lines.push(`ประเภทสัญญา: ${contractType.trim()}`);
    if (isMoveOutCase && terminationReason) {
      lines.push(`เหตุผลย้ายออก/ไม่ต่อสัญญา: ${terminationReason}`);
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
    setCaseType(CASE_TYPES[0]);
    setContractType(CONTRACT_TYPES[0]);
    setTerminationReason(TERMINATION_REASONS[0]);
    setAgPcMode('none');
    setAgPcCustom('');
    setAgFoMode('none');
    setAgFoCustom('');
    setDate(today);
    setContractSigningAppointmentDate(today);
    setHasCustomSigningDate(false);
    setSelectedSlot('09:00 - 10:30');
    setNotes('');
    setDocumentIssuer('B-Tenancy');
    setContractStartDate('');
    setContractEndDate('');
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

    if (!resolvedProjectNameEn || !roomNo.trim() || !date || !selectedSlot) {
      setErrorMsg('กรุณาระบุชื่อโครงการ เลขห้อง วันที่ และรอบเวลาให้ครบถ้วน');
      return;
    }

    if (agPcMode === 'other' && !agPcCustom.trim()) {
      setErrorMsg('กรุณาระบุชื่อ AG (PC) หรือกดเลือก "ไม่มี"');
      return;
    }

    if (agFoMode === 'other' && !agFoCustom.trim()) {
      setErrorMsg('กรุณาระบุชื่อ AG (FO) หรือกดเลือก "ไม่มี"');
      return;
    }

    setSubmitting(true);
    try {
      const tagText = `[AG(PC): ${resolvedAgPc} | AG(FO): ${resolvedAgFo} | เอกสาร: ${documentIssuer} | ส่งงาน: แอดมินฝ่ายออกสัญญา & เจ้าหน้าที่ BHub | สถานะสัญญา: รอแอดมินยืนยันรับงาน]`;
      const contractSummary = buildContractSummaryBlock();
      const combinedNotes = [tagText, contractSummary, notes.trim()]
        .filter(Boolean)
        .join('\n');

      const payload = {
        project_id: selectedProject?.id || null,
        project_name: resolvedProjectNameEn,
        room_no: roomNo.trim(),
        unit_key: generatedUnitKey || null,
        case_type: caseType,
        contract_type: contractType.trim() || null,
        contract_start_date: contractStartDate || null,
        contract_end_date: contractEndDate || null,
        rent_amount: numericRentPrice,
        tenant_nationality: isForeignTenant ? 'ชาวต่างชาติ' : 'คนไทย',
        requires_tm30: isForeignTenant,
        termination_reason: isMoveOutCase ? terminationReason : null,
        date,
        time: selectedSlot,
        time_slot: selectedSlot,
        agent_name: agentName.trim() || 'Agent',
        ag_pc: resolvedAgPc,
        ag_fo: resolvedAgFo,
        notes: combinedNotes,
        doc_status: 'รอแอดมินยืนยันรับงาน',
        assign_status: 'รอรับงาน',
        status: 'รอดำเนินการ',
      };

      const { data: createdAppt, error } = await supabase
        .from('appointments')
        .insert([payload])
        .select('id')
        .single();
      if (error) throw error;

      // เชื่อมงานเข้าคิวธุรการ (task_queue) อัตโนมัติ
      const mappedTaskType =
        caseType === 'ย้ายออก / คืนห้อง'
          ? 'check_out'
          : caseType === 'ตรวจรับห้องอย่างเดียว'
          ? 'field_visit'
          : 'contract_sign';

      const queueNotes = [
        `${resolvedProjectNameEn} ห้อง ${roomNo.trim()}`,
        `รอบ ${selectedSlot}`,
        `AG: ${agentName.trim() || 'Agent'} (PC: ${resolvedAgPc} | FO: ${resolvedAgFo})`,
        contractSummary,
      ]
        .filter(Boolean)
        .join(' • ');

      const { error: queueError } = await supabase.from('task_queue').insert([
        {
          appointment_id: createdAppt?.id || null,
          assigned_to: null,
          task_type: mappedTaskType,
          priority: 'normal',
          status: 'queued',
          due_date: contractSigningAppointmentDate || date || null,
          notes: queueNotes,
        },
      ]);

      if (queueError) {
        console.error('Error creating admin task_queue item:', queueError);
      }

      try {
        await fetch('/api/line-notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'NEW_BOOKING_DISPATCH',
            targets: ['CONTRACT_ADMIN', 'BHUB_FIELD'],
            contract_admin_status: 'รอแอดมินยืนยันรับงาน',
            bhub_field_status: 'รอรับงาน',
            contract_signing_appointment_date:
              contractSigningAppointmentDate || date,
            contract_details: {
              contract_signing_appointment_date:
                contractSigningAppointmentDate || date,
              project_name_en: resolvedProjectNameEn,
              project_name_th: selectedProject?.project_name_th || '',
              unit_key: generatedUnitKey,
              contract_type: contractType.trim(),
              termination_reason: isMoveOutCase ? terminationReason : '',
              document_issuer: documentIssuer,
              contract_start_date: contractStartDate,
              contract_end_date: contractEndDate,
              contract_duration_days: durationInfo.days,
              contract_duration_years: durationInfo.years,
              contract_duration_months: durationInfo.months,
              contract_duration_rem_days: durationInfo.remDays,
              contract_duration_summary: durationInfo.summary,
              rent_amount: numericRentPrice,
              rent_summary: formattedRentSummary,
              common_fee_included: commonFeeMode === 'included',
              common_fee_label: commonFeeLabel,
              parking_fee_included: parkingFeeMode === 'included',
              parking_fee_label: parkingFeeLabel,
              booking_payment_date: bookingPaymentDate || null,
              booking_deposit_amount: numericDepositAmount,
              contract_payment_remaining: resolvedContractRemainingAmount,
              rent_payment_note: rentPaymentNote.trim(),
              landlord_name: landlordName.trim(),
              landlord_phone: landlordPhone.trim(),
              landlord_line_id: landlordLineId.trim(),
              landlord: formattedLandlord,
              tenant_count: hasTwoTenants ? 2 : 1,
              tenant_name: tenant1Name.trim(),
              tenant_phone: tenant1Phone.trim(),
              tenant_line_id: tenant1LineId.trim(),
              tenant: formattedTenant1,
              second_tenant_name: hasTwoTenants ? tenant2Name.trim() : '',
              second_tenant_phone: hasTwoTenants ? tenant2Phone.trim() : '',
              second_tenant_line_id: hasTwoTenants ? tenant2LineId.trim() : '',
              second_tenant: formattedTenant2,
              tenant_nationality: isForeignTenant ? 'ชาวต่างชาติ' : 'คนไทย',
              requires_tm30: isForeignTenant,
              tm30_handler: isForeignTenant ? tm30Handler : null,
              tm30_handler_note: isForeignTenant ? tm30HandlerNote.trim() : '',
              tm30_docs_required: isForeignTenant ? tm30DocsRequired.trim() : '',
              reference_name: referenceName.trim(),
              reference_status: referenceStatus.trim(),
              reference_phone: referencePhone.trim(),
              reference: formattedReferenceSummary,
              bank_name: bankName.trim(),
              bank_account_number: bankAccountNumber.trim(),
              bank_account_holder: bankAccountHolder.trim(),
              payment_account: formattedBankAccountSummary,
              signing_mode: selectedSigningMeta.label,
              signing_print_rule: selectedSigningMeta.printNote,
              signing_print_detail: signingPrintDetail.trim(),
              occupants_count: occupantsCount.trim(),
              admin_notes: adminNotes.trim(),
            },
            ...payload,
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
    <div className="min-h-screen bg-[#F3F7FB] text-slate-900">
      <header className="bg-[#0B2545] text-white border-b-3 border-[#E89D25] px-4 py-3 shadow-xs">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/bhub-logo.jpeg"
              alt="BHub Logo"
              className="w-9 h-9 rounded-full object-cover border-2 border-[#E89D25] bg-white shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-[#F5B041] leading-tight">
                BHub Connect • AG
              </div>
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                ลงคิวทำสัญญาใหม่
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canBackToMainDashboard && (
              <button
                type="button"
                onClick={handleBackToDashboard}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2596BE]/25 hover:bg-[#2596BE]/40 text-white border border-[#2596BE]/50 text-xs font-bold whitespace-nowrap transition cursor-pointer"
              >
                <span>←</span>
                <span>Dashboard</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => router.push('/my-work')}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold whitespace-nowrap transition cursor-pointer"
            >
              รายการงานของฉัน
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/25 text-xs font-semibold whitespace-nowrap transition cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>
      </header>

      <div className="py-6 px-4">
        <div className="max-w-3xl mx-auto space-y-6">
          {errorMsg && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-300 text-sm text-rose-800 font-semibold">
              ⚠️ {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#0B2545]/15 p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-[#0B2545]">
                  1. ข้อมูลห้องและประเภทเคส
                </h2>
                <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#0B2545] text-[#F5B041] border border-[#E89D25]">
                  BHub Connect • AG
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div ref={projectDropdownRef} className="relative">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-800">
                      ชื่อโครงการ <span className="text-rose-600">*</span>
                    </label>
                    {selectedProject ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        ✓ ชื่อโครงการมาตรฐาน
                      </span>
                    ) : projectQuery.trim() ? (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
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
                    <div className="text-[11px] text-slate-500 mt-1">
                      ชื่อไทย:{' '}
                      <span className="font-semibold text-slate-700">
                        {selectedProject.project_name_th}
                      </span>
                    </div>
                  )}

                  {projectDropdownOpen && filteredProjects.length > 0 && (
                    <div className="absolute z-30 mt-1.5 w-full max-h-60 overflow-y-auto rounded-xl bg-white border border-slate-300 shadow-lg divide-y divide-slate-100">
                      {filteredProjects.map((proj) => {
                        const isCurrent = selectedProject?.id === proj.id;
                        return (
                          <button
                            key={proj.id}
                            type="button"
                            onClick={() => handleSelectProject(proj)}
                            className={`w-full text-left px-3.5 py-2.5 transition cursor-pointer ${
                              isCurrent
                                ? 'bg-sky-50 text-[#0B2545]'
                                : 'hover:bg-slate-50 text-slate-900'
                            }`}
                          >
                            <div className="text-xs font-bold text-[#0B2545]">
                              {proj.project_name_en}
                            </div>
                            {proj.project_name_th && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {proj.project_name_th}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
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
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  ประเภทเคส <span className="text-rose-600">*</span>
                </label>
                <select
                  value={caseType}
                  onChange={(e) => setCaseType(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {CASE_TYPES.map((type) => (
                    <option key={type} value={type} className="text-slate-950 bg-white">
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              {isMoveOutCase && (
                <div className="p-4 rounded-xl bg-amber-50/70 border border-[#E89D25] space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#0B2545]">
                      📊 สาเหตุการย้ายออก / ไม่ต่อสัญญา (บันทึกเพื่อวิเคราะห์ความยั่งยืน)
                    </label>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-amber-800 border border-amber-300">
                      Retention Tracking
                    </span>
                  </div>
                  <select
                    value={terminationReason}
                    onChange={(e) => setTerminationReason(e.target.value)}
                    className={SELECT_CLASS}
                  >
                    {TERMINATION_REASONS.map((reason) => (
                      <option key={reason} value={reason} className="text-slate-950 bg-white">
                        {reason}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="p-3.5 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#0B2545]">
                      AG (PC) • ฝั่งเจ้าของห้อง
                    </label>
                    <span className="text-[11px] font-semibold text-slate-600">
                      ค่าที่บันทึก:{' '}
                      <span className="text-[#0B2545] font-bold">{resolvedAgPc}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAgPcMode('none')}
                      className={`py-2 px-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        agPcMode === 'none'
                          ? 'bg-[#0B2545] text-white border-[#0B2545]'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-sky-50'
                      }`}
                    >
                      ไม่มี
                    </button>

                    <button
                      type="button"
                      onClick={() => setAgPcMode('self')}
                      className={`py-2 px-2 rounded-lg text-xs font-bold border transition truncate cursor-pointer ${
                        agPcMode === 'self'
                          ? 'bg-[#2596BE] text-white border-[#2596BE]'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-sky-50'
                      }`}
                      title={`ใส่ชื่อฉัน (${agentName})`}
                    >
                      + ฉันเอง
                    </button>

                    <button
                      type="button"
                      onClick={() => setAgPcMode('other')}
                      className={`py-2 px-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        agPcMode === 'other'
                          ? 'bg-[#E89D25] text-slate-950 border-[#D48817]'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-amber-50'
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
                        placeholder="เลือกหรือพิมพ์ชื่อ AG (PC)..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-950 font-medium text-xs placeholder:text-slate-400 focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25"
                      />
                      <datalist id="agent-list-pc">
                        {agentOptions.map((ag) => (
                          <option key={ag.id} value={ag.displayName} />
                        ))}
                      </datalist>
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#0B2545]">
                      AG (FO) • ฝั่งผู้เช่า/ลูกค้า
                    </label>
                    <span className="text-[11px] font-semibold text-slate-600">
                      ค่าที่บันทึก:{' '}
                      <span className="text-[#0B2545] font-bold">{resolvedAgFo}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAgFoMode('none')}
                      className={`py-2 px-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        agFoMode === 'none'
                          ? 'bg-[#0B2545] text-white border-[#0B2545]'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-sky-50'
                      }`}
                    >
                      ไม่มี
                    </button>

                    <button
                      type="button"
                      onClick={() => setAgFoMode('self')}
                      className={`py-2 px-2 rounded-lg text-xs font-bold border transition truncate cursor-pointer ${
                        agFoMode === 'self'
                          ? 'bg-[#2596BE] text-white border-[#2596BE]'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-sky-50'
                      }`}
                      title={`ใส่ชื่อฉัน (${agentName})`}
                    >
                      + ฉันเอง
                    </button>

                    <button
                      type="button"
                      onClick={() => setAgFoMode('other')}
                      className={`py-2 px-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        agFoMode === 'other'
                          ? 'bg-[#E89D25] text-slate-950 border-[#D48817]'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-amber-50'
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
                        placeholder="เลือกหรือพิมพ์ชื่อ AG (FO)..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-950 font-medium text-xs placeholder:text-slate-400 focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25"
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

            <div className="bg-white rounded-2xl border border-[#0B2545]/15 p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#0B2545]">
                    2. ข้อมูลสำหรับ Admin ฝ่ายออกสัญญา (ขอเพิ่มจาก AG)
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    ระบุวันที่นัดทำสัญญาและรายละเอียดสัญญา เพื่อให้แอดมินนำไปจัดลำดับคิวงานและเตรียมเอกสารได้ตรงรอบค่ะ
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-50 text-[#0B2545] border border-[#2596BE]/40 w-fit">
                  ฝ่ายออกสัญญา • AG
                </span>
              </div>

              <div className="p-4 rounded-xl bg-amber-50/60 border border-[#E89D25] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[#0B2545]">
                    🗓️ วันที่นัดทำสัญญา (สำหรับแอดมินจัดลำดับงาน)
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white text-[#0B2545] border border-[#E89D25]">
                      {contractSigningAppointmentDate
                        ? `นัดทำสัญญา: ${formatThaiDateFromIso(contractSigningAppointmentDate)}`
                        : 'ยังไม่ได้ระบุวัน'}
                    </span>
                    {hasCustomSigningDate && (
                      <button
                        type="button"
                        onClick={() => {
                          setHasCustomSigningDate(false);
                          setContractSigningAppointmentDate(date);
                        }}
                        className="text-[10px] font-bold text-[#2596BE] hover:underline cursor-pointer"
                      >
                        ซิงก์ตามวันนัดคิว
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <input
                    type="date"
                    value={contractSigningAppointmentDate}
                    onChange={(e) => {
                      setHasCustomSigningDate(true);
                      setContractSigningAppointmentDate(e.target.value);
                    }}
                    className={INPUT_CLASS}
                  />
                  <p className="text-[11px] text-slate-600">
                    ระบบจะดึงวันเดียวกับคิวนัดหมายให้อัตโนมัติ หรือเลือกปรับวันแยกได้หากแอดมินต้องจัดลำดับเตรียมเอกสารล่วงหน้า
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    📋 ประเภทสัญญา
                  </label>
                  <select
                    value={contractType}
                    onChange={(e) => setContractType(e.target.value)}
                    className={SELECT_CLASS}
                  >
                    {CONTRACT_TYPES.map((ct) => (
                      <option key={ct} value={ct} className="text-slate-950 bg-white">
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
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
                  <label className="text-xs font-bold text-[#0B2545]">
                    📄 เอกสารที่ออก (เลือกออกเอกสารโดย)
                  </label>
                  <span className="text-[11px] font-semibold text-slate-600">
                    เลือกแล้ว: <strong className="text-[#0B2545]">{documentIssuer}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DOCUMENT_ISSUERS.map((issuer) => {
                    const active = documentIssuer === issuer;
                    return (
                      <button
                        key={issuer}
                        type="button"
                        onClick={() => setDocumentIssuer(issuer)}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[#0B2545] text-white border-[#0B2545] shadow-xs'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-sky-50'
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
                  <label className="text-xs font-bold text-[#0B2545]">
                    📅 ระยะเวลาสัญญา (วันเริ่มต้น – วันสิ้นสุด)
                  </label>
                  {durationInfo.summary && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold w-fit ${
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
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      วันเริ่มสัญญา
                    </label>
                    <input
                      type="date"
                      value={contractStartDate}
                      onChange={(e) => setContractStartDate(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                  <label className="text-xs font-bold text-[#0B2545]">
                    💰 อัตราค่าเช่า &amp; เงื่อนไขการชำระเงิน
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white text-[#0B2545] border border-slate-300">
                      {commonFeeLabel}
                    </span>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white text-[#0B2545] border border-slate-300">
                      {parkingFeeLabel}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      ค่าเช่า (รวม / ไม่รวมค่าส่วนกลาง)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCommonFeeMode('included')}
                        className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          commonFeeMode === 'included'
                            ? 'bg-[#0B2545] text-white border-[#0B2545]'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-sky-50'
                        }`}
                      >
                        รวมส่วนกลาง
                      </button>
                      <button
                        type="button"
                        onClick={() => setCommonFeeMode('excluded')}
                        className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          commonFeeMode === 'excluded'
                            ? 'bg-[#E89D25] text-slate-950 border-[#D48817]'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-amber-50'
                        }`}
                      >
                        ไม่รวมส่วนกลาง
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      ค่าเช่า (รวม / ไม่รวมค่าที่จอดรถ)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setParkingFeeMode('included')}
                        className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          parkingFeeMode === 'included'
                            ? 'bg-[#0B2545] text-white border-[#0B2545]'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-sky-50'
                        }`}
                      >
                        รวมที่จอดรถ
                      </button>
                      <button
                        type="button"
                        onClick={() => setParkingFeeMode('excluded')}
                        className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          parkingFeeMode === 'excluded'
                            ? 'bg-[#E89D25] text-slate-950 border-[#D48817]'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-amber-50'
                        }`}
                      >
                        ไม่รวมที่จอดรถ
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                      <label className="block text-[11px] font-bold text-slate-700">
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
                        className="text-[10px] font-bold text-[#2596BE] hover:underline cursor-pointer"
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
                      <div className="w-full px-3.5 py-2.5 rounded-xl border border-[#2596BE]/50 bg-sky-50/80 text-[#0B2545] font-extrabold text-sm flex items-center justify-between">
                        <span>
                          {autoContractRemainingAmount !== null
                            ? `${autoContractRemainingAmount.toLocaleString('en-US')} บาท`
                            : 'รอระบุค่าเช่า'}
                        </span>
                        {numericRentPrice !== null && (
                          <span className="text-[10px] font-semibold text-slate-500">
                            ({numericRentPrice.toLocaleString('en-US')}×3 −{' '}
                            {(numericDepositAmount ?? 0).toLocaleString('en-US')})
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                  <label className="text-xs font-bold text-[#0B2545]">
                    👤 ข้อมูลเจ้าของห้อง
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500">
                    แยกช่องชื่อ เบอร์โทร และ LINE ID
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                  <label className="text-xs font-bold text-[#0B2545]">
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
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        !hasTwoTenants
                          ? 'bg-[#0B2545] text-white'
                          : 'text-slate-700 hover:bg-sky-50'
                      }`}
                    >
                      ผู้เช่า 1 คน
                    </button>
                    <button
                      type="button"
                      onClick={() => setTenantCountMode('2')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        hasTwoTenants
                          ? 'bg-[#E89D25] text-slate-950'
                          : 'text-slate-700 hover:bg-amber-50'
                      }`}
                    >
                      ผู้เช่า 2 คน
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {hasTwoTenants && (
                    <div className="text-xs font-bold text-[#0B2545]">
                      ผู้เช่าคนที่ 1
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                      <span className="text-xs font-bold text-[#0B2545]">
                        ผู้เช่าคนที่ 2 (ร่วมทำสัญญา)
                      </span>
                      <span className="text-[11px] font-bold text-amber-800">
                        แจ้งแอดมินว่าเคสนี้มีผู้เช่า 2 คน
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-800 mb-1">
                          ชื่อผู้เช่าคนที่ 2
                        </label>
                        <input
                          type="text"
                          value={tenant2Name}
                          onChange={(e) => setTenant2Name(e.target.value)}
                          placeholder="ชื่อ-นามสกุลผู้เช่าคนที่ 2"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E89D25] bg-white text-slate-950 font-medium text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E89D25]/30"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-800 mb-1">
                          เบอร์โทรผู้เช่า (คนที่ 2)
                        </label>
                        <input
                          type="tel"
                          value={tenant2Phone}
                          onChange={(e) => setTenant2Phone(e.target.value)}
                          placeholder="เช่น 089-xxx-xxxx"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E89D25] bg-white text-slate-950 font-medium text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E89D25]/30"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-800 mb-1">
                          LINE ID ผู้เช่า (คนที่ 2)
                        </label>
                        <input
                          type="text"
                          value={tenant2LineId}
                          onChange={(e) => setTenant2LineId(e.target.value)}
                          placeholder="เช่น tenant2_line"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E89D25] bg-white text-slate-950 font-medium text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E89D25]/30"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <label className="text-xs font-bold text-[#0B2545]">
                    🌏 ผู้เช่าเป็นคนไทย หรือ ต่างชาติ
                  </label>
                  <span className="text-[11px] font-semibold text-slate-600">
                    {isForeignTenant ? 'ต้องแจ้งทำ TM30' : 'ไม่ต้องทำ TM30'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTenantNationality('thai');
                      setTm30HandlerNote('');
                      setTm30DocsRequired('');
                    }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      !isForeignTenant
                        ? 'bg-[#0B2545] text-white border-[#0B2545]'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-sky-50'
                    }`}
                  >
                    คนไทย
                  </button>

                  <button
                    type="button"
                    onClick={() => setTenantNationality('foreigner')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      isForeignTenant
                        ? 'bg-[#E89D25] text-slate-950 border-[#D48817]'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-amber-50'
                    }`}
                  >
                    ชาวต่างชาติ (ต้องทำ TM30)
                  </button>
                </div>

                {isForeignTenant && (
                  <div className="pt-2 space-y-3 border-t border-amber-300/80">
                    <div className="p-3 rounded-xl bg-amber-50 border border-[#E89D25] text-xs text-slate-900 font-semibold">
                      ⚠️ ผู้เช่าเป็นชาวต่างชาติ — เคสนี้ต้องทำ <strong>TM30</strong> กรุณาแจ้งแอดมินว่าใครเป็นผู้ทำ TM30
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1.5">
                        ผู้ทำ TM30 <span className="text-rose-600">*</span>
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {TM30_HANDLERS.map((handler) => {
                          const active = tm30Handler === handler;
                          return (
                            <button
                              key={handler}
                              type="button"
                              onClick={() => setTm30Handler(handler)}
                              className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                active
                                  ? 'bg-[#0B2545] text-white border-[#0B2545]'
                                  : 'bg-white text-slate-800 border-slate-300 hover:bg-sky-50'
                              }`}
                            >
                              {handler}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">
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
                      <label className="block text-xs font-bold text-slate-800 mb-1">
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
                  <label className="text-xs font-bold text-[#0B2545]">
                    📞 บุคคลอ้างอิง
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500">
                    แยกช่องชื่อ สถานะ และเบอร์โทร
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                  <label className="text-xs font-bold text-[#0B2545]">
                    🏦 บัญชีรับค่าเช่า
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500">
                    เลือกธนาคารและระบุเลขที่บัญชี
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      ชื่อธนาคาร
                    </label>
                    <select
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className={SELECT_CLASS}
                    >
                      <option value="">-- เลือกธนาคาร --</option>
                      {THAI_BANKS.map((bank) => (
                        <option key={bank} value={bank} className="text-slate-950 bg-white">
                          {bank}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                  <label className="text-xs font-bold text-[#0B2545]">
                    ✍️ การลงนาม (มีผลต่อการสั่งปริ้น)
                  </label>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-slate-900 border border-[#E89D25] w-fit">
                    การปริ้น: {selectedSigningMeta.printNote}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SIGNING_MODES.map((mode) => {
                    const active = signingMode === mode.value;
                    return (
                      <button
                        key={mode.value}
                        type="button"
                        onClick={() => setSigningMode(mode.value)}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? 'bg-[#0B2545] text-white border-[#0B2545]'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-sky-50'
                        }`}
                      >
                        <div className="text-xs font-bold">{mode.label}</div>
                        <div
                          className={`text-[11px] mt-0.5 ${
                            active ? 'text-sky-200' : 'text-slate-600'
                          }`}
                        >
                          {mode.printNote}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    รายละเอียดการเซ็น / การสั่งปริ้นเพิ่มเติม (ถ้ามี)
                  </label>
                  <input
                    type="text"
                    value={signingPrintDetail}
                    onChange={(e) => setSigningPrintDetail(e.target.value)}
                    placeholder="เช่น ผู้เช่าคนที่ 1 เซ็นสด ปริ้น 2 ชุด / ผู้เช่าคนที่ 2 เซ็นออนไลน์ ไม่ต้องปริ้นเพิ่ม..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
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

            <div className="bg-white rounded-2xl border border-[#0B2545]/15 p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#0B2545]">
                    3. นัดวันทำสัญญาและลงคิวเวลา (B-HUB Slot)
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    ส่งงานให้แอดมิน (ฝ่ายออกสัญญา) ยืนยันรับงานก่อน และส่งเข้ากระดานให้เจ้าหน้าที่ BHub กดยืนยันรับงาน
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-50 text-[#0B2545] border border-[#2596BE]/50 w-fit">
                  <span className="w-2 h-2 rounded-full bg-[#2596BE]" />
                  เจ้าหน้าที่ BHub ว่างรอบนี้ {matchingAvailabilities.length} คน
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    วันที่นัดทำสัญญา <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    เซลล์ผู้ลงคิว (AG) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#2596BE]/50 bg-sky-50/70 text-[#0B2545] text-sm font-bold focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-2">
                  เลือกรอบเวลาทำสัญญา (B-HUB Slot) <span className="text-rose-600">*</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {TIME_SLOTS.map((slot) => {
                    const isSelected = selectedSlot === slot.time;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setSelectedSlot(slot.time)}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          isSelected
                            ? 'bg-[#0B2545] border-[#0B2545] text-white shadow-sm'
                            : 'bg-white border-slate-300 text-slate-800 hover:border-[#2596BE] hover:bg-sky-50/50'
                        }`}
                      >
                        <div
                          className={`text-[11px] font-semibold ${
                            isSelected ? 'text-[#F5B041]' : 'text-slate-500'
                          }`}
                        >
                          {slot.label}
                        </div>
                        <div className="text-xs sm:text-sm font-bold mt-0.5">
                          {slot.time}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#0B2545]/15 space-y-2">
                <div className="text-xs font-bold text-[#0B2545]">
                  รายชื่อเจ้าหน้าที่ BHub ที่ว่าง ({formattedThaiDate || '-'} • รอบ {selectedSlot}):
                </div>

                {matchingAvailabilities.length === 0 ? (
                  <div className="text-xs text-slate-600">
                    ยังไม่มีเจ้าหน้าที่ BHub ลงวันว่างตรงกับวันที่และรอบเวลานี้ (สามารถลงคิวไว้ก่อนได้ค่ะ)
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {matchingAvailabilities.map((item) => {
                      const officer =
                        item.officer_name || item.user_name || item.name || 'เจ้าหน้าที่ BHub';
                      const zoneText = item.zone || item.zones || 'ทุกโซน';
                      const slotText = item.time_slot || 'ทั้งวัน';
                      return (
                        <span
                          key={item.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-50 text-[#0B2545] border border-[#2596BE]/50"
                        >
                          - {officer} ({slotText}) • โซน: {zoneText}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  หมายเหตุเพิ่มเติมสำหรับทีมหน้างาน (ถ้ามี)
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
                className="w-full py-3.5 rounded-xl bg-[#0B2545] hover:bg-[#133866] text-white border-b-2 border-[#E89D25] text-sm font-bold tracking-wide shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? 'กำลังบันทึกและส่งงานให้แอดมินฝ่ายออกสัญญา & เจ้าหน้าที่ BHub...'
                  : 'ยืนยันลงคิวทำสัญญา (ส่งงานให้แอดมินฝ่ายออกสัญญา & เจ้าหน้าที่ BHub)'}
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
              ลงคิวทำสัญญาและส่งงานเรียบร้อยแล้ว!
            </h3>
            <p className="text-xs text-slate-700 leading-relaxed">
              โครงการ <span className="font-bold text-[#0B2545]">{resolvedProjectNameEn}</span> ห้อง{' '}
              <span className="font-bold text-[#0B2545]">{roomNo}</span>
              <br />
              วันที่ {formattedThaiDate} เวลา {selectedSlot}
              <br />
              ส่งงานให้ <strong className="text-[#0B2545]">แอดมิน (ฝ่ายออกสัญญา)</strong> ยืนยันรับงาน และ{' '}
              <strong className="text-[#2596BE]">เจ้าหน้าที่ BHub</strong> แล้วค่ะ
            </p>
            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={handleBackToDashboard}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#0B2545] hover:bg-[#133866] text-white text-xs font-bold transition cursor-pointer"
              >
                กลับหน้า Dashboard ของฉัน
              </button>
              <button
                type="button"
                onClick={resetBookingForm}
                className="py-2.5 px-4 rounded-xl border border-[#E89D25] bg-amber-50 hover:bg-amber-100 text-[#0B2545] text-xs font-bold transition cursor-pointer"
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