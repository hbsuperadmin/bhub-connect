'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../src/utils/supabase';
import NotificationBell, { BellNotificationItem } from '../../src/components/NotificationBell';

interface Appointment {
  id: string;
  project_name: string;
  room_no: string;
  date: string;
  time_slot?: string;
  time?: string;
  actual_time?: string | null;
  case_type: string;
  agent_name?: string;
  ag_pc?: string | null;
  ag_fo?: string | null;
  field_officer?: string | null;
  assign_status?: string | null;
  doc_status?: string;
  status?: string;
  notes?: string;
  inspection_file_url?: string | null;
  lease_contract_url?: string | null;
  contract_location?: string | null;
  doc_return_location?: string | null;
  equipment_return_location?: string | null;
  need_postal_delivery?: boolean | null;
  postal_recipient_note?: string | null;
  field_arrived_at?: string | null;
  field_claim_status?: string | null;
  field_claim_note?: string | null;
  lat?: number | null;
  lng?: number | null;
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
  preferred_zone?: string;
  zone?: string;
  status?: string;
}

interface UserProfile {
  id: string;
  name: string;
  full_name?: string | null;
  role: string;
}

interface ScheduleSlotCandidate {
  id?: string;
  date: string;
  startMinutes: number;
  endMinutes: number;
  project_name?: string | null;
  lat?: number | null;
  lng?: number | null;
}

interface SlotAvailabilityResult {
  allowed: boolean;
  reasonType:
    | 'available'
    | 'same_project'
    | 'within_5km'
    | 'overlap'
    | 'too_close_or_far';
  badgeText: string;
  detailText: string;
  distanceKm: number | null;
}

interface FieldCardMeta {
  locationBadge: string;
  meetingParties: string;
  isSeparateFieldRenewal: boolean;
  separateFieldText: string;
  exactTime: string;
  isTimeConfirmed: boolean;
}

const ADMIN_DASHBOARD_ROLES = new Set([
  'superadmin',
  'admin',
  'bhubadmin',
  'bhub',
]);

const CLAIMABLE_CANCEL_STATUS = 'ยกเลิก (ไปหน้างานแล้ว • เคลมค่าบริการ)';

const CONTRACT_LOCATION_OPTIONS = [
  'อยู่ที่เจ้าของ',
  'อยู่ที่ผู้เช่า',
  'นำส่งกลับบริษัท',
  'รอเซ็นครบทุกฝ่าย',
] as const;

const PRINT_BRANCH_OPTIONS = [
  'สาขาริชพาร์ค @ บางซ่อน',
  'สาขายู ดีไลท์ รัชวิภา',
  'สาขายู ดีไลท์ รัตนาธิเบศร์',
  'สาขาศุภาลัย ซิตี้ รีสอร์ท จรัญฯ 91',
  'เซ็นออนไลน์ (ธุรการเก็บไฟล์ + ปริ้นเก็บที่สาขา)',
] as const;

const SIGN_STATUS_OPTIONS = [
  'เซ็นสัญญาครบทั้ง 2 ฝ่ายแล้ว',
  'ผู้เช่าเซ็นแล้ว / รอเจ้าของเซ็น (ออนไลน์หรือไปรษณีย์)',
  'เจ้าของเซ็นแล้ว / รอผู้เช่าเซ็น',
  'ยังไม่เซ็น / นัดเซ็นรอบถัดไป',
] as const;

const DOC_STORAGE_BRANCH_OPTIONS = [
  'เก็บเล่มจริงที่สาขาริชพาร์ค @ บางซ่อน (RB)',
  'เก็บเล่มจริงที่สาขายู ดีไลท์ รัตนาธิเบศร์',
  'เก็บเล่มจริงที่สาขายู ดีไลท์ รัชวิภา',
  'เก็บเล่มจริงที่สาขาศุภาลัยฯ จรัญฯ 91',
  'สแกนเก็บในระบบแล้ว + รอปริ้นสำเนาเก็บสาขา',
] as const;

const EQUIPMENT_RETURN_OPTIONS = [
  'คืนกุญแจ/คีย์การ์ดที่นิติบุคคลอาคารชุด',
  'คืนกุญแจ/คีย์การ์ดที่สาขาริชพาร์ค @ บางซ่อน (RB)',
  'คืนกุญแจ/คีย์การ์ดที่สาขายู ดีไลท์ รัตนาธิเบศร์',
  'คืนกุญแจ/คีย์การ์ดที่สาขายู ดีไลท์ รัชวิภา',
  'คืนกุญแจ/คีย์การ์ดที่สาขาศุภาลัยฯ จรัญฯ 91',
  'ส่งต่อให้ AG / เจ้าของห้องหน้างาน',
] as const;

const ADMIN_FOLLOWUP_TAGS = [
  'ส่งไปรษณีย์ให้เจ้าของ (รอเลขพัสดุ)',
  'รอคู่สัญญาเซ็นเอกสารเพิ่ม',
  'รอทำคีย์การ์ด / สติกเกอร์เพิ่ม',
  'มีค่าใช้จ่ายพิเศษ / เคลมห้อง',
  'ต้องแจ้งทำ TM30',
  'ธุรการสแกน/อัปโหลดไฟล์สัญญาเข้ากลาง',
] as const;

const DOC_STATUS_OPTIONS_LIMITED = [
  'รอตรวจสอบเอกสาร',
  'ส่งใบตรวจห้องแล้ว',
  'ภาคสนามส่งงานแล้ว / รอธุรการตรวจสอบ',
  'ต้องแก้ไขเอกสาร',
];

const DOC_STATUS_OPTIONS_FULL = [
  ...DOC_STATUS_OPTIONS_LIMITED,
  'เอกสารครบพร้อมทำสัญญา',
  'ทำสัญญาเรียบร้อย',
];

const ZONE_OPTIONS = [
  'ทุกโซน',
  'บางซ่อน / เตาปูน / รัชวิภา',
  'รัชดา / ลาดพร้าว / พหลโยธิน',
  'รัตนาธิเบศร์ / นนทบุรี',
  'จรัญฯ / ปิ่นเกล้า / ฝั่งธน',
  'สุขุมวิท / พระราม 9 / อโศก',
  'นอกโซน',
];

const TIME_SLOT_OPTIONS = [
  { value: 'ทั้งวัน (09:00 - 19:00)', label: 'ทั้งวัน (09:00 - 19:00)', short: 'ทั้งวัน' },
  { value: '09:00 - 10:30', label: 'รอบเช้า 1 (09:00 - 10:30)', short: '09:00-10:30' },
  { value: '11:00 - 12:30', label: 'รอบสาย 2 (11:00 - 12:30)', short: '11:00-12:30' },
  { value: '13:30 - 15:00', label: 'รอบบ่าย 3 (13:30 - 15:00)', short: '13:30-15:00' },
  { value: '15:30 - 17:00', label: 'รอบเย็น 4 (15:30 - 17:00)', short: '15:30-17:00' },
  { value: '17:30 - 19:00', label: 'รอบค่ำ 5 (17:30 - 19:00)', short: '17:30-19:00' },
];

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const WEEK_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

function isCancelledStatus(status?: string | null): boolean {
  const s = String(status || '').trim();
  return s === 'ยกเลิก' || s.startsWith('ยกเลิก');
}

function isInspectionOrReturnCase(caseType?: string): boolean {
  const clean = String(caseType || '').trim();
  return /ตรวจห้อง|คืนห้อง|ย้ายออก|คืนกุญแจ|ครบกำหนด|ก่อนกำหนด/i.test(clean);
}

function parseTimeToMinutes(
  rawTime?: string | null,
  fallbackDurationMins = 90
): { startMinutes: number; endMinutes: number } | null {
  if (!rawTime) return null;
  const trimmed = rawTime.trim();

  const rangeMatch = trimmed.match(
    /(\d{1,2}):(\d{2})\s*[-–~ถึง]+\s*(\d{1,2}):(\d{2})/
  );
  if (rangeMatch) {
    const startMinutes = Number(rangeMatch[1]) * 60 + Number(rangeMatch[2]);
    const endMinutes = Number(rangeMatch[3]) * 60 + Number(rangeMatch[4]);
    return {
      startMinutes,
      endMinutes:
        endMinutes > startMinutes
          ? endMinutes
          : startMinutes + fallbackDurationMins,
    };
  }

  const singleMatch = trimmed.match(/(\d{1,2}):(\d{2})/);
  if (singleMatch) {
    const startMinutes = Number(singleMatch[1]) * 60 + Number(singleMatch[2]);
    return {
      startMinutes,
      endMinutes: startMinutes + fallbackDurationMins,
    };
  }

  return null;
}

function calculateDistanceKm(
  lat1?: number | null,
  lng1?: number | null,
  lat2?: number | null,
  lng2?: number | null
): number | null {
  if (
    typeof lat1 !== 'number' ||
    typeof lng1 !== 'number' ||
    typeof lat2 !== 'number' ||
    typeof lng2 !== 'number' ||
    Number.isNaN(lat1) ||
    Number.isNaN(lng1) ||
    Number.isNaN(lat2) ||
    Number.isNaN(lng2)
  ) {
    return null;
  }

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((earthRadiusKm * c).toFixed(2));
}

function normalizeProjectName(name?: string | null): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function appointmentToCandidate(item: Appointment): ScheduleSlotCandidate | null {
  const timeRange = parseTimeToMinutes(item.time_slot || item.time);
  if (!timeRange) return null;
  return {
    id: item.id,
    date: item.date,
    startMinutes: timeRange.startMinutes,
    endMinutes: timeRange.endMinutes,
    project_name: item.project_name,
    lat: item.lat,
    lng: item.lng,
  };
}

function evaluateJobForOfficer(
  job: Appointment,
  bookedJobsSameDay: Appointment[]
): SlotAvailabilityResult {
  const candidate = appointmentToCandidate(job);
  if (!candidate) {
    return {
      allowed: true,
      reasonType: 'available',
      badgeText: 'ว่างรับได้',
      detailText: 'พร้อมรับงาน',
      distanceKm: null,
    };
  }

  let exceptionType: 'same_project' | 'within_5km' | null = null;
  let nearestDistanceKm: number | null = null;

  for (const bookedJob of bookedJobsSameDay) {
    if (bookedJob.id === job.id || isCancelledStatus(bookedJob.status)) continue;
    const booked = appointmentToCandidate(bookedJob);
    if (!booked || booked.date !== candidate.date) continue;

    const isOverlapping =
      candidate.startMinutes < booked.endMinutes &&
      candidate.endMinutes > booked.startMinutes;

    if (isOverlapping) {
      return {
        allowed: false,
        reasonType: 'overlap',
        badgeText: 'คิวชน',
        detailText: `เวลาชนกับคิว ${bookedJob.project_name || 'ที่รับไว้แล้ว'}`,
        distanceKm: null,
      };
    }

    const gapMins = Math.max(
      candidate.startMinutes - booked.endMinutes,
      booked.startMinutes - candidate.endMinutes
    );

    const projA = normalizeProjectName(candidate.project_name);
    const projB = normalizeProjectName(booked.project_name);
    const isSameProject = Boolean(projA && projB && projA === projB);

    const distKm = calculateDistanceKm(
      candidate.lat,
      candidate.lng,
      booked.lat,
      booked.lng
    );
    if (distKm !== null) {
      nearestDistanceKm =
        nearestDistanceKm === null ? distKm : Math.min(nearestDistanceKm, distKm);
    }

    if (isSameProject && gapMins >= 60) {
      exceptionType = exceptionType || 'same_project';
      continue;
    }

    if (distKm !== null && distKm <= 5 && gapMins >= 75) {
      exceptionType = exceptionType || 'within_5km';
      continue;
    }

    if (gapMins < 120) {
      return {
        allowed: false,
        reasonType: 'too_close_or_far',
        badgeText: 'เวลาใกล้คิวเดิมเกินไป',
        detailText:
          distKm !== null
            ? `ห่าง ${distKm} กม. แต่เวลาห่างกัน ${gapMins} นาที`
            : `เวลาห่างจากคิวเดิม ${gapMins} นาที`,
        distanceKm: distKm,
      };
    }
  }

  if (exceptionType === 'same_project') {
    return {
      allowed: true,
      reasonType: 'same_project',
      badgeText: 'คอนโดเดียวกัน',
      detailText: 'รับงานต่อเนื่องในโครงการเดียวกันได้',
      distanceKm: nearestDistanceKm ?? 0,
    };
  }

  if (exceptionType === 'within_5km') {
    return {
      allowed: true,
      reasonType: 'within_5km',
      badgeText: `≤ 5 กม. (${nearestDistanceKm} กม.)`,
      detailText: 'ระยะห่างไม่เกิน 5 กม. และมีเวลาเผื่อเดินทาง',
      distanceKm: nearestDistanceKm,
    };
  }

  return {
    allowed: true,
    reasonType: 'available',
    badgeText: 'ว่างรับได้',
    detailText: 'ไม่มีคิวชนและมีเวลาเผื่อเพียงพอ',
    distanceKm: nearestDistanceKm,
  };
}

function extractAdminAssignee(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/\[ธุรการรับงาน:\s*([^\]]+)\]/);
  return match ? match[1].trim() : '';
}

function requiresContractAdmin(caseType?: string): boolean {
  const clean = String(caseType || '').trim();
  return (
    clean === 'ทำสัญญาเช่าใหม่ (ออกสัญญา + นัดหน้างาน)' ||
    clean === 'ต่อสัญญาเช่ารายปี (ออกสัญญาต่ออายุ)'
  );
}

function extractNoteTag(rawNotes: string | null | undefined, labels: string[]): string {
  if (!rawNotes) return '';
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`${escaped}\\s*:?\\s*([^|•\\]\\n]+)`, 'i');
    const match = rawNotes.match(regex);
    if (match && match[1].trim()) {
      return match[1].trim();
    }
  }
  return '';
}

function sanitizeHhMm(raw?: string | null): string {
  if (!raw) return '';
  const m = String(raw).trim().match(/\b(\d{1,2})[:.](\d{2})\b/);
  if (!m) return '';
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function extractExactTimeFromNotesOrItem(item: Appointment): string {
  const fromItem = sanitizeHhMm(item.actual_time);
  if (fromItem) return fromItem;

  const notes = String(item.notes || '');
  const tagMatches = Array.from(
    notes.matchAll(/(?:เวลานัดจริง|เวลานัด|นัดเวลา)\s*:?\s*([0-9:.]{4,5})/gi)
  );
  for (let i = tagMatches.length - 1; i >= 0; i--) {
    const valid = sanitizeHhMm(tagMatches[i][1]);
    if (valid) return valid;
  }

  const rawTime = String(item.time || '').trim();
  if (rawTime && !rawTime.includes('-') && !rawTime.includes('–')) {
    return sanitizeHhMm(rawTime);
  }
  return '';
}

function extractInspectionFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/ไฟล์ตรวจห้อง:\s*([^\]|\n]+)/);
  return match ? match[1].trim() : '';
}

function extractLeaseContractUrlFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/ไฟล์สัญญาเช่า:\s*([^\]|\n]+)/);
  return match ? match[1].trim() : '';
}

function extractPrintBranchFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/จุดปริ้นสัญญา:\s*([^\]|\n]+)/);
  return match ? match[1].trim() : '';
}

function extractContractLocationFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/สัญญาฉบับจริง:\s*([^\]|\n]+)/);
  return match ? match[1].trim() : '';
}

function extractDocReturnLocationFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  return extractNoteTag(rawNotes, [
    'ส่งเอกสารไว้ที่ไหน',
    'ส่งเอกสารที่ไหน',
    'จุดส่งเอกสาร',
    'จัดเก็บเอกสารบริษัท',
  ]);
}

function extractEquipmentReturnFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  return extractNoteTag(rawNotes, [
    'คืนอุปกรณ์ที่ไหน',
    'จุดคืนอุปกรณ์',
    'คืนกุญแจที่ไหน',
    'คืนคีย์การ์ดที่ไหน',
  ]);
}

function extractPostalNoteFromNotes(rawNotes?: string | null): string {
  if (!rawNotes) return '';
  const match = rawNotes.match(/หมายเหตุไปรษณีย์:\s*([^\]|\n]+)/);
  return match ? match[1].trim() : '';
}

function formatThaiTimeFromIso(isoStr?: string | null): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
}

function parseFieldCardMeta(item: Appointment): FieldCardMeta {
  const rawNotes = String(item.notes || '');

  const building = rawNotes.match(/ตึก\s*([^\s|\]]+)/)?.[1] || '';
  const floor = rawNotes.match(/ชั้น\s*([^\s|\]]+)/)?.[1] || '';
  const locationBadge = [
    building ? `ตึก ${building}` : '',
    floor ? `ชั้น ${floor}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const meetingMatch = rawNotes.match(
    /(?:พบ|ภาคสนามพบ|วันนัดพบ):\s*([^|\]]+)/
  );
  const meetingParties = meetingMatch ? meetingMatch[1].trim() : '';

  const separateFieldMatch = rawNotes.match(
    /นัดภาคสนามแยก:\s*([0-9/]+)\s*\(([^)]+)\)/
  );
  const isSeparateFieldRenewal = Boolean(separateFieldMatch);
  const separateFieldText = separateFieldMatch
    ? `เซ็นออนไลน์ทั้งคู่ • นัดภาคสนามแยก: ${separateFieldMatch[1]} (${separateFieldMatch[2]})`
    : '';

  const exactTime = extractExactTimeFromNotesOrItem(item);
  const isTimeConfirmed = /\[สถานะเวลา:\s*ยืนยันเวลานัดแล้ว\]/.test(rawNotes);

  return {
    locationBadge,
    meetingParties,
    isSeparateFieldRenewal,
    separateFieldText,
    exactTime,
    isTimeConfirmed,
  };
}

function FieldCardDispatchTags({ item }: { item: Appointment }) {
  const meta = parseFieldCardMeta(item);
  const arrivedTime =
    formatThaiTimeFromIso(item.field_arrived_at) ||
    extractNoteTag(item.notes, ['เช็กอินถึงหน้างาน']);
  const isClaimable =
    item.status === CLAIMABLE_CANCEL_STATUS || Boolean(item.field_claim_status);

  const hasAnyBadge =
    Boolean(meta.locationBadge) ||
    Boolean(meta.meetingParties) ||
    meta.isSeparateFieldRenewal ||
    Boolean(meta.exactTime) ||
    Boolean(arrivedTime) ||
    isClaimable;

  if (!hasAnyBadge) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      {meta.locationBadge && (
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
          🏢 {meta.locationBadge}
        </span>
      )}

      {meta.meetingParties && (
        <span
          className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
            meta.meetingParties.includes('ตรวจเอง')
              ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
              : 'bg-sky-50 text-[#0B2545] border-[#2596BE]/40'
          }`}
        >
          🤝 พบ: {meta.meetingParties}
        </span>
      )}

      {meta.isSeparateFieldRenewal && (
        <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-950 border border-[#E89D25]">
          🗓️ {meta.separateFieldText}
        </span>
      )}

      {meta.exactTime && (
        <span
          className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
            meta.isTimeConfirmed
              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
              : 'bg-amber-50 text-amber-900 border-amber-300'
          }`}
        >
          🕒 นัดจริง {meta.exactTime} น. ({meta.isTimeConfirmed ? 'ยืนยันแล้ว' : 'รอยืนยัน'})
        </span>
      )}

      {arrivedTime && (
        <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-950 border border-emerald-400">
          📍 ถึงหน้างานแล้ว ({arrivedTime} น.)
        </span>
      )}

      {isClaimable && (
        <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-rose-100 text-rose-900 border border-rose-300">
          💰 เคลมค่าเดินทาง/เสียเวลา
        </span>
      )}
    </div>
  );
}

export default function FieldOfficerDashboardPage() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [availabilities, setAvailabilities] = useState<OfficerAvailability[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [togglingDate, setTogglingDate] = useState<string | null>(null);

  const [expandedPostSignIds, setExpandedPostSignIds] = useState<Record<string, boolean>>({});

  const [actualTimeInputs, setActualTimeInputs] = useState<Record<string, string>>({});
  const [inspectionInputs, setInspectionInputs] = useState<Record<string, string>>({});
  const [printBranchInputs, setPrintBranchInputs] = useState<Record<string, string>>({});
  const [contractLocInputs, setContractLocInputs] = useState<Record<string, string>>({});
  const [docReturnLocInputs, setDocReturnLocInputs] = useState<Record<string, string>>({});
  const [equipmentReturnInputs, setEquipmentReturnInputs] = useState<Record<string, string>>({});
  const [needPostalInputs, setNeedPostalInputs] = useState<Record<string, boolean>>({});
  const [postalNoteInputs, setPostalNoteInputs] = useState<Record<string, string>>({});
  const [cancelClaimReasonInputs, setCancelClaimReasonInputs] = useState<Record<string, string>>({});

  const [signStatusInputs, setSignStatusInputs] = useState<Record<string, string>>({});
  const [docBranchInputs, setDocBranchInputs] = useState<Record<string, string>>({});
  const [adminFollowupTagsInputs, setAdminFollowupTagsInputs] = useState<Record<string, string[]>>({});
  const [adminFollowupNoteInputs, setAdminFollowupNoteInputs] = useState<Record<string, string>>({});
  const [agOwnerSummaryInputs, setAgOwnerSummaryInputs] = useState<Record<string, string>>({});

  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameInput, setEditNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [todayStr, setTodayStr] = useState<string>('');
  const [calYear, setCalYear] = useState<number>(2026);
  const [calMonth, setCalMonth] = useState<number>(11);
  const [selectedZone, setSelectedZone] = useState<string>(ZONE_OPTIONS[0]);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>(TIME_SLOT_OPTIONS[0].value);

  const [searchTerm, setSearchTerm] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = now.getMonth();
    const dd = String(now.getDate()).padStart(2, '0');
    setTodayStr(`${yyyy}-${String(mm + 1).padStart(2, '0')}-${dd}`);
    setCalYear(yyyy);
    setCalMonth(mm);

    loadFieldDashboard();
  }, []);

  function showToast(type: 'success' | 'error', text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }

  function togglePostSignSection(jobId: string) {
    setExpandedPostSignIds((prev) => ({
      ...prev,
      [jobId]: !prev[jobId],
    }));
  }

  async function loadFieldDashboard() {
    setLoading(true);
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
        .select('id, name, full_name, role')
        .eq('id', user.id)
        .single();

      const resolvedRole = String(
        profile?.role || user.user_metadata?.role || 'bhubfield'
      )
        .trim()
        .toLowerCase();

      const resolvedUser: UserProfile = {
        id: user.id,
        name: profile?.name || user.email?.split('@')[0] || 'เจ้าหน้าที่ BHub',
        full_name:
          profile?.full_name ||
          profile?.name ||
          user.email?.split('@')[0] ||
          'เจ้าหน้าที่ BHub',
        role: resolvedRole,
      };
      setCurrentUser(resolvedUser);
      setEditNameInput(resolvedUser.full_name || resolvedUser.name || '');

      const [{ data: apptData }, availRes] = await Promise.all([
        supabase.from('appointments').select('*').order('date', { ascending: true }),
        supabase.from('officer_availability').select('*').order('available_date', { ascending: true }),
      ]);

      const rows = (apptData as Appointment[]) || [];
      setAppointments(rows);

      if (!availRes.error && availRes.data) {
        setAvailabilities(availRes.data);
      } else {
        const fallbackAvail = await supabase
          .from('field_availability')
          .select('*')
          .order('date', { ascending: true });
        setAvailabilities(fallbackAvail.data || []);
      }

      const initialActualTimes: Record<string, string> = {};
      const initialLinks: Record<string, string> = {};
      const initialPrints: Record<string, string> = {};
      const initialContractLocs: Record<string, string> = {};
      const initialDocReturnLocs: Record<string, string> = {};
      const initialEqReturnLocs: Record<string, string> = {};
      const initialPostals: Record<string, boolean> = {};
      const initialPostalNotes: Record<string, string> = {};
      const initialClaimReasons: Record<string, string> = {};
      const initialSignStatus: Record<string, string> = {};
      const initialDocBranch: Record<string, string> = {};

      rows.forEach((r) => {
        initialActualTimes[r.id] = extractExactTimeFromNotesOrItem(r);
        initialLinks[r.id] =
          r.inspection_file_url || extractInspectionFromNotes(r.notes) || '';
        initialPrints[r.id] =
          extractPrintBranchFromNotes(r.notes) || PRINT_BRANCH_OPTIONS[0];
        initialContractLocs[r.id] =
          r.contract_location ||
          extractContractLocationFromNotes(r.notes) ||
          CONTRACT_LOCATION_OPTIONS[0];
        initialDocReturnLocs[r.id] =
          r.doc_return_location ||
          extractDocReturnLocationFromNotes(r.notes) ||
          '';
        initialEqReturnLocs[r.id] =
          r.equipment_return_location ||
          extractEquipmentReturnFromNotes(r.notes) ||
          EQUIPMENT_RETURN_OPTIONS[0];
        initialPostals[r.id] = Boolean(r.need_postal_delivery);
        initialPostalNotes[r.id] =
          r.postal_recipient_note || extractPostalNoteFromNotes(r.notes) || '';
        initialClaimReasons[r.id] =
          r.field_claim_note ||
          extractNoteTag(r.notes, ['สาเหตุเคลมภาคสนาม']) ||
          '';
        initialSignStatus[r.id] =
          r.doc_status === 'ทำสัญญาเรียบร้อย' ? SIGN_STATUS_OPTIONS[0] : '';
        initialDocBranch[r.id] = DOC_STORAGE_BRANCH_OPTIONS[0];
      });

      setActualTimeInputs(initialActualTimes);
      setInspectionInputs(initialLinks);
      setPrintBranchInputs(initialPrints);
      setContractLocInputs(initialContractLocs);
      setDocReturnLocInputs(initialDocReturnLocs);
      setEquipmentReturnInputs(initialEqReturnLocs);
      setNeedPostalInputs(initialPostals);
      setPostalNoteInputs(initialPostalNotes);
      setCancelClaimReasonInputs(initialClaimReasons);
      setSignStatusInputs(initialSignStatus);
      setDocBranchInputs(initialDocBranch);
    } catch (err) {
      console.error('Error loading เจ้าหน้าที่ BHub dashboard:', err);
    } finally {
      setLoading(false);
    }
  }

  const normalizedRole = useMemo(() => {
    return String(currentUser?.role || '').trim().toLowerCase();
  }, [currentUser]);

  const canBackToMainDashboard = useMemo(() => {
    return ADMIN_DASHBOARD_ROLES.has(normalizedRole);
  }, [normalizedRole]);

  const displayName = useMemo(() => {
    return (currentUser?.full_name || currentUser?.name || 'เจ้าหน้าที่ BHub').trim();
  }, [currentUser]);

  function isMyAssignedJob(item: Appointment): boolean {
    if (!item.field_officer) return false;
    const fo = item.field_officer.trim().toLowerCase();
    const candidates = [currentUser?.name, currentUser?.full_name]
      .filter(Boolean)
      .map((n) => String(n).trim().toLowerCase());
    return candidates.some((c) => c.length > 0 && (fo === c || fo.includes(c)));
  }

  const myJobs = useMemo(() => {
    return appointments.filter((item) => {
      if (!isMyAssignedJob(item)) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          (item.project_name || '').toLowerCase().includes(q) ||
          (item.room_no || '').toLowerCase().includes(q) ||
          (item.agent_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [appointments, currentUser, searchTerm]);

  const openJobs = useMemo(() => {
    return appointments
      .filter((item) => {
        if (isCancelledStatus(item.status)) return false;
        const hasFO = Boolean(item.field_officer && item.field_officer.trim());
        if (hasFO) return false;

        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          return (
            (item.project_name || '').toLowerCase().includes(q) ||
            (item.room_no || '').toLowerCase().includes(q) ||
            (item.agent_name || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .map((job) => {
        const sameDayBooked = myJobs.filter(
          (m) => m.date === job.date && !isCancelledStatus(m.status)
        );
        const slotEval = evaluateJobForOfficer(job, sameDayBooked);
        return { job, slotEval };
      })
      .filter(({ slotEval }) => slotEval.allowed);
  }, [appointments, myJobs, searchTerm]);

  const fieldBellItems = useMemo<BellNotificationItem[]>(() => {
    const items: BellNotificationItem[] = [];

    const resetToAllOverview = () => {
      setSearchTerm('');
    };

    openJobs.forEach(({ job }) => {
      items.push({
        id: `open:${job.id}:${job.date}:${job.time_slot || job.time || ''}`,
        title: `🆕 คิวว่างใหม่: ${job.project_name || 'โครงการ'} (${job.room_no || '-'})`,
        subtitle: `${job.case_type} • นัด ${formatDisplayDate(job.date)} (${job.time_slot || job.time || '-'})`,
        badgeText: 'คิวใหม่',
        onSelect: resetToAllOverview,
      });
    });

    myJobs.forEach((job) => {
      const leaseUrl =
        job.lease_contract_url || extractLeaseContractUrlFromNotes(job.notes);
      if (leaseUrl || job.doc_status === 'เอกสารครบพร้อมทำสัญญา') {
        items.push({
          id: `my:${job.id}:${job.doc_status || ''}:${leaseUrl}`,
          title: `📑 ${job.project_name || 'โครงการ'} (${job.room_no || '-'}) — ${job.doc_status || 'มีไฟล์สัญญา'}`,
          subtitle: `${leaseUrl ? 'มีไฟล์ PDF สัญญาเช่าพร้อมเปิดดู' : 'เอกสารพร้อมทำสัญญา'} • นัด ${formatDisplayDate(job.date)}`,
          badgeText: 'อัปเดต',
          onSelect: resetToAllOverview,
        });
      }
    });

    return items;
  }, [openJobs, myJobs]);

  const myAvailabilities = useMemo(() => {
    const candidates = [currentUser?.name, currentUser?.full_name]
      .filter(Boolean)
      .map((n) => String(n).trim().toLowerCase());

    return availabilities.filter((a) => {
      const owner = String(a.officer_name || a.user_name || a.name || '')
        .trim()
        .toLowerCase();
      return candidates.some((c) => c.length > 0 && (owner === c || owner.includes(c)));
    });
  }, [availabilities, currentUser]);

  const myAvailByDate = useMemo(() => {
    const map: Record<string, OfficerAvailability> = {};
    myAvailabilities.forEach((av) => {
      const d = av.available_date || av.date;
      if (d) map[d] = av;
    });
    return map;
  }, [myAvailabilities]);

  const myJobsCountByDate = useMemo(() => {
    const map: Record<string, number> = {};
    myJobs.forEach((j) => {
      if (j.date && !isCancelledStatus(j.status)) {
        map[j.date] = (map[j.date] || 0) + 1;
      }
    });
    return map;
  }, [myJobs]);

  const calendarDays = useMemo(() => {
    const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(calMonth + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ dateStr: `${calYear}-${mm}-${dd}`, dayNum: d });
    }
    return cells;
  }, [calYear, calMonth]);

  async function handleToggleCalendarDate(dateStr: string) {
    if (!displayName || togglingDate) return;
    setTogglingDate(dateStr);

    try {
      const existing = myAvailByDate[dateStr];

      if (existing) {
        const currentSlot = existing.shift_period || existing.time_slot || 'ทั้งวัน (09:00 - 19:00)';
        const currentZone = existing.preferred_zone || existing.zone || 'ทุกโซน';
        const isSameSetting =
          currentSlot === selectedTimeSlot && currentZone === selectedZone;

        if (!isSameSetting) {
          const { error } = await supabase
            .from('officer_availability')
            .update({
              shift_period: selectedTimeSlot,
              preferred_zone: selectedZone,
            })
            .eq('id', existing.id);

          if (error) throw error;

          setAvailabilities((prev) =>
            prev.map((a) =>
              a.id === existing.id
                ? {
                    ...a,
                    shift_period: selectedTimeSlot,
                    time_slot: selectedTimeSlot,
                    preferred_zone: selectedZone,
                    zone: selectedZone,
                  }
                : a
            )
          );
          showToast(
            'success',
            `อัปเดตวันที่ ${formatDisplayDate(dateStr)} เป็น ${selectedTimeSlot} (${selectedZone}) แล้ว`
          );
        } else {
          const { error } = await supabase
            .from('officer_availability')
            .delete()
            .eq('id', existing.id);

          if (error) throw error;

          setAvailabilities((prev) => prev.filter((a) => a.id !== existing.id));
          showToast('success', `ยกเลิกวันว่างวันที่ ${formatDisplayDate(dateStr)} แล้ว`);
        }
      } else {
        const payload = {
          available_date: dateStr,
          officer_name: displayName,
          preferred_zone: selectedZone,
          shift_period: selectedTimeSlot,
        };

        const { data, error } = await supabase
          .from('officer_availability')
          .insert([payload])
          .select()
          .single();

        if (error) throw error;

        if (data) {
          setAvailabilities((prev) => [...prev, data]);
        } else {
          await loadFieldDashboard();
        }
        showToast(
          'success',
          `ลงวันว่าง ${formatDisplayDate(dateStr)} • ${selectedTimeSlot} (${selectedZone})`
        );
      }
    } catch (err: any) {
      showToast('error', err?.message || 'อัปเดตวันว่างไม่สำเร็จ');
    } finally {
      setTogglingDate(null);
    }
  }

  function handlePrevMonth() {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  }

  function handleGoToday() {
    const now = new Date();
    setCalYear(now.getFullYear());
    setCalMonth(now.getMonth());
  }

  async function handleClaimJob(job: Appointment) {
    if (!displayName) return;

    const sameDayBooked = myJobs.filter(
      (m) => m.date === job.date && !isCancelledStatus(m.status)
    );
    const slotEval = evaluateJobForOfficer(job, sameDayBooked);
    if (!slotEval.allowed) {
      showToast('error', `ไม่สามารถรับงานนี้ได้: ${slotEval.detailText}`);
      return;
    }

    setBusyId(job.id);
    try {
      const { error } = await supabase
        .from('appointments')
        .update({
          field_officer: displayName,
          assign_status: 'รับงานแล้ว',
          status:
            job.status === 'รอดำเนินการ' ? 'รับงานแล้ว' : job.status || 'รับงานแล้ว',
        })
        .eq('id', job.id);

      if (error) throw error;

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === job.id
            ? {
                ...a,
                field_officer: displayName,
                assign_status: 'รับงานแล้ว',
                status:
                  a.status === 'รอดำเนินการ'
                    ? 'รับงานแล้ว'
                    : a.status || 'รับงานแล้ว',
              }
            : a
        )
      );
      showToast(
        'success',
        `รับงาน ${job.project_name} ห้อง ${job.room_no} แล้ว (AG ยังแก้ไขข้อมูลได้จนกว่าจะปิดจ๊อบจริง)`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'รับงานไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReturnJob(job: Appointment) {
    setBusyId(job.id);
    try {
      const returnLog = `[คืนงานภาคสนามโดย ${displayName}]`;
      const updatedNotes = [job.notes || '', returnLog].filter(Boolean).join('\n');

      const { error } = await supabase
        .from('appointments')
        .update({
          field_officer: null,
          assign_status: 'คืนงาน / รอรับงานใหม่',
          status: 'รอดำเนินการ',
          notes: updatedNotes,
        })
        .eq('id', job.id);

      if (error) throw error;

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === job.id
            ? {
                ...a,
                field_officer: null,
                assign_status: 'คืนงาน / รอรับงานใหม่',
                status: 'รอดำเนินการ',
                notes: updatedNotes,
              }
            : a
        )
      );
      showToast('success', `คืนงาน ${job.project_name} ห้อง ${job.room_no} กลับเข้าระบบแล้ว`);
    } catch (err: any) {
      showToast('error', err?.message || 'คืนงานไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCheckInArrival(job: Appointment) {
    setBusyId(job.id);
    try {
      const arrivedIso = new Date().toISOString();
      const arrivedTimeStr = formatThaiTimeFromIso(arrivedIso) || 'ถึงหน้างานแล้ว';
      const cleanedNotes = String(job.notes || '')
        .replace(/\n?\[เช็กอินถึงหน้างาน:\s*[^\]]*\]/gi, '')
        .trim();
      const updatedNotes = [
        cleanedNotes,
        `[เช็กอินถึงหน้างาน: ${arrivedTimeStr} โดย ${displayName}]`,
      ]
        .filter(Boolean)
        .join('\n');

      const { error } = await supabase
        .from('appointments')
        .update({
          field_arrived_at: arrivedIso,
          field_officer: job.field_officer || displayName,
          notes: updatedNotes,
        })
        .eq('id', job.id);

      if (error) {
        const fallback = await supabase
          .from('appointments')
          .update({
            field_officer: job.field_officer || displayName,
            notes: updatedNotes,
          })
          .eq('id', job.id);
        if (fallback.error) throw fallback.error;
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === job.id
            ? {
                ...a,
                field_arrived_at: arrivedIso,
                field_officer: a.field_officer || displayName,
                notes: updatedNotes,
              }
            : a
        )
      );

      showToast(
        'success',
        `📍 บันทึกเวลาถึงหน้างาน ${job.project_name} ห้อง ${job.room_no} (${arrivedTimeStr} น.) เรียบร้อยแล้ว`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกเวลาถึงหน้างานไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelAfterArrivalClaim(job: Appointment) {
    const reasonText = (cancelClaimReasonInputs[job.id] || '').trim();
    if (!reasonText) {
      showToast(
        'error',
        'กรุณาระบุสาเหตุการยกเลิก/รอหน้างาน (เช่น ผู้เช่าเลื่อนเวลา ไปรอหน้างาน 3 ชม.) ก่อนบันทึกเคลมค่ะ'
      );
      return;
    }

    setBusyId(job.id);
    try {
      const arrivedIso = job.field_arrived_at || new Date().toISOString();
      const claimStatusText = 'อนุมัติเบิกเคลม (ไปหน้างานแล้ว)';
      const cleanedNotes = String(job.notes || '')
        .replace(/\n?\[เคลมค่าเดินทาง\/เสียเวลา:[^\]]*\]/gi, '')
        .trim();
      const updatedNotes = [
        cleanedNotes,
        `[เคลมค่าเดินทาง/เสียเวลา: ${claimStatusText} | เจ้าหน้าที่: ${displayName} | สาเหตุเคลมภาคสนาม: ${reasonText}]`,
      ]
        .filter(Boolean)
        .join('\n');

      const { error } = await supabase
        .from('appointments')
        .update({
          status: CLAIMABLE_CANCEL_STATUS,
          assign_status: 'ไปหน้างานแล้ว (เคลมค่าบริการ)',
          field_officer: job.field_officer || displayName,
          field_arrived_at: arrivedIso,
          field_claim_status: claimStatusText,
          field_claim_note: reasonText,
          notes: updatedNotes,
        })
        .eq('id', job.id);

      if (error) {
        const fallback = await supabase
          .from('appointments')
          .update({
            status: CLAIMABLE_CANCEL_STATUS,
            assign_status: 'ไปหน้างานแล้ว (เคลมค่าบริการ)',
            field_officer: job.field_officer || displayName,
            notes: updatedNotes,
          })
          .eq('id', job.id);
        if (fallback.error) throw fallback.error;
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === job.id
            ? {
                ...a,
                status: CLAIMABLE_CANCEL_STATUS,
                assign_status: 'ไปหน้างานแล้ว (เคลมค่าบริการ)',
                field_officer: a.field_officer || displayName,
                field_arrived_at: arrivedIso,
                field_claim_status: claimStatusText,
                field_claim_note: reasonText,
                notes: updatedNotes,
              }
            : a
        )
      );

      showToast(
        'success',
        `💰 บันทึกสถานะ "${CLAIMABLE_CANCEL_STATUS}" และคงชื่อเจ้าหน้าที่ ${
          job.field_officer || displayName
        } ไว้สำหรับเบิกค่าตอบแทนแล้ว`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกเคลมค่าเดินทางไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

  function canFieldCloseCaseDirectly(job: Appointment): boolean {
    if (!requiresContractAdmin(job.case_type)) {
      return true;
    }
    const assignedAdmin = extractAdminAssignee(job.notes);
    return Boolean(assignedAdmin && assignedAdmin.trim().length > 0);
  }

  async function handleSavePrepBeforeMeeting(job: Appointment) {
    setBusyId(job.id);
    try {
      const exactTime = sanitizeHhMm(actualTimeInputs[job.id]);
      const printBranch = printBranchInputs[job.id] || PRINT_BRANCH_OPTIONS[0];
      const docReturnLoc = (docReturnLocInputs[job.id] || '').trim();

      const cleanedBase = String(job.notes || '')
        .replace(/\n?\[เวลานัดจริง:\s*[^\]]*\]/gi, '')
        .replace(/\n?\[สถานะเวลา:\s*[^\]]*\]/gi, '')
        .trim();

      const prepParts = [
        `เตรียมงานโดย: ${displayName}`,
        exactTime ? `เวลานัดจริง: ${exactTime}` : '',
        printBranch ? `จุดรับเอกสาร/ปริ้นสัญญา: ${printBranch}` : '',
        docReturnLoc ? `จุดส่งเอกสาร: ${docReturnLoc}` : '',
      ].filter(Boolean);

      const updatedNotes = [
        cleanedBase,
        exactTime ? `[เวลานัดจริง: ${exactTime}]` : '',
        exactTime ? `[สถานะเวลา: ยืนยันเวลานัดแล้ว]` : '',
        `[ภาคสนามเตรียมงาน: ${prepParts.join(' | ')}]`,
      ]
        .filter(Boolean)
        .join('\n');

      const { error } = await supabase
        .from('appointments')
        .update({
          actual_time: exactTime || null,
          doc_return_location: docReturnLoc || null,
          notes: updatedNotes,
        })
        .eq('id', job.id);

      if (error) {
        await supabase
          .from('appointments')
          .update({ notes: updatedNotes })
          .eq('id', job.id);
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === job.id
            ? {
                ...a,
                actual_time: exactTime || null,
                doc_return_location: docReturnLoc || null,
                notes: updatedNotes,
              }
            : a
        )
      );

      showToast(
        'success',
        'บันทึกเวลานัดจริง & จุดรับเอกสารแล้ว (ยังไม่ปิดงาน — AG ยังแก้ไขข้อมูลได้ตามปกติ)'
      );
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกข้อมูลเตรียมงานไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSubmitFieldHandover(job: Appointment, markCompleted = false) {
    setBusyId(job.id);
    try {
      const needsAdmin = requiresContractAdmin(job.case_type);
      const isInspectionCase = isInspectionOrReturnCase(job.case_type);
      const assignedAdmin = extractAdminAssignee(job.notes);
      const hasAdmin = Boolean(assignedAdmin);

      const signStatus = signStatusInputs[job.id] || '';
      if (!isInspectionCase && !signStatus) {
        showToast(
          'error',
          'กรุณาเลือก "สถานะการเซ็นสัญญา" ก่อนกดส่งงานหลังทำสัญญาค่ะ (หากยังไม่ถึงวันนัด ให้ใช้ปุ่ม "บันทึกเวลานัด & จุดรับเอกสาร" ด้านบนแทน)'
        );
        setBusyId(null);
        return;
      }

      if (markCompleted && needsAdmin && !hasAdmin) {
        showToast(
          'error',
          'เคสนี้ต้องผ่านฝ่ายธุรการ/ออกสัญญาก่อน และธุรการยังไม่ได้รับงาน ภาคสนามจึงยังปิดจ๊อบ "ทำสัญญาเรียบร้อย" ไม่ได้ค่ะ (กด "ส่งงานภาคสนาม" เพื่อแจ้งธุรการแทนได้)'
        );
        setBusyId(null);
        return;
      }

      const exactTime = sanitizeHhMm(actualTimeInputs[job.id]);
      const contractLoc =
        contractLocInputs[job.id] || CONTRACT_LOCATION_OPTIONS[0];
      const docReturnLoc = (docReturnLocInputs[job.id] || '').trim();
      const eqReturnLoc =
        (equipmentReturnInputs[job.id] || '').trim() ||
        EQUIPMENT_RETURN_OPTIONS[0];
      const needPostal = Boolean(needPostalInputs[job.id]);
      const postalNote = (postalNoteInputs[job.id] || '').trim();
      const printBranch =
        printBranchInputs[job.id] || PRINT_BRANCH_OPTIONS[0];
      const fileLink = (inspectionInputs[job.id] || '').trim();
      const docBranch = docBranchInputs[job.id] || DOC_STORAGE_BRANCH_OPTIONS[0];
      const followupTags = adminFollowupTagsInputs[job.id] || [];
      const followupNote = (adminFollowupNoteInputs[job.id] || '').trim();

      const cleanedBase = String(job.notes || '')
        .replace(/\n?\[ภาคสนามส่งงาน:[^\]]+\]/g, '')
        .replace(/\n?\[ภาคสนามอัปเดต:[^\]]+\]/g, '')
        .trim();

      const handoverParts = [
        `ผู้ส่งงาน: ${displayName}`,
        exactTime ? `เวลานัดจริง: ${exactTime}` : '',
        isInspectionCase
          ? `คืนอุปกรณ์ที่ไหน: ${eqReturnLoc}`
          : `การเซ็นสัญญา: ${signStatus}`,
        !isInspectionCase ? `จัดเก็บเอกสารบริษัท: ${docBranch}` : '',
        !isInspectionCase ? `สัญญาฉบับจริง: ${contractLoc}` : '',
        docReturnLoc ? `ส่งเอกสารไว้ที่ไหน: ${docReturnLoc}` : '',
        !isInspectionCase
          ? `ส่งไปรษณีย์ให้เจ้าของ: ${needPostal ? 'ต้องส่ง' : 'ไม่ต้องส่ง'}`
          : '',
        postalNote ? `หมายเหตุไปรษณีย์: ${postalNote}` : '',
        !isInspectionCase ? `จุดปริ้นสัญญา: ${printBranch}` : '',
        followupTags.length > 0 ? `ต้องตามต่อ (แอดมิน): ${followupTags.join(', ')}` : '',
        followupNote ? `โน้ตตามงาน: ${followupNote}` : '',
        fileLink ? `ไฟล์ตรวจห้อง: ${fileLink}` : '',
        !hasAdmin && needsAdmin ? 'สถานะธุรการ: รอธุรการรับงานและปิดสัญญา' : '',
      ].filter(Boolean);

      const updatedNotes = `${cleanedBase}\n[ภาคสนามส่งงาน: ${handoverParts.join(' | ')}]`.trim();

      const nextDocStatus = markCompleted
        ? 'ทำสัญญาเรียบร้อย'
        : needsAdmin && !hasAdmin
        ? 'ภาคสนามส่งงานแล้ว / รอธุรการรับงาน'
        : fileLink
        ? 'ส่งใบตรวจห้องแล้ว'
        : job.doc_status || 'ภาคสนามส่งงานแล้ว';

      const nextStatus = markCompleted
        ? 'เสร็จสิ้น'
        : needsAdmin && !hasAdmin
        ? 'รอธุรการรับงาน'
        : job.status || 'ดำเนินการแล้ว';

      const payload: Record<string, any> = {
        doc_status: nextDocStatus,
        status: nextStatus,
        notes: updatedNotes,
        actual_time: exactTime || null,
        contract_location: isInspectionCase ? null : contractLoc,
        doc_return_location: docReturnLoc || null,
        equipment_return_location: isInspectionCase ? eqReturnLoc : null,
        need_postal_delivery: isInspectionCase ? false : needPostal,
        postal_recipient_note: postalNote || null,
        inspection_file_url: fileLink || null,
        handover_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('appointments')
        .update(payload)
        .eq('id', job.id);

      if (error) {
        const fallback = await supabase
          .from('appointments')
          .update({
            doc_status: nextDocStatus,
            status: nextStatus,
            notes: updatedNotes,
          })
          .eq('id', job.id);
        if (fallback.error) throw fallback.error;
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === job.id
            ? {
                ...a,
                doc_status: nextDocStatus,
                status: nextStatus,
                notes: updatedNotes,
                actual_time: exactTime || null,
                contract_location: isInspectionCase ? null : contractLoc,
                doc_return_location: docReturnLoc || null,
                equipment_return_location: isInspectionCase ? eqReturnLoc : null,
                need_postal_delivery: isInspectionCase ? false : needPostal,
                postal_recipient_note: postalNote || null,
                inspection_file_url: fileLink || null,
              }
            : a
        )
      );

      showToast(
        'success',
        markCompleted
          ? `🎉 ปิดจ๊อบ ${job.project_name} ห้อง ${job.room_no} เรียบร้อยแล้ว`
          : `บันทึกข้อมูลส่งงานภาคสนามเรียบร้อยแล้ว`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกข้อมูลส่งงานไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDocStatusChange(job: Appointment, nextDocStatus: string) {
    if (nextDocStatus === 'ทำสัญญาเรียบร้อย' && !canFieldCloseCaseDirectly(job)) {
      showToast(
        'error',
        'ไม่สามารถเปลี่ยนเป็น "ทำสัญญาเรียบร้อย" ได้ เนื่องจากธุรการยังไม่ได้รับงานเคสนี้ค่ะ'
      );
      return;
    }

    setBusyId(job.id);
    try {
      const nextStatus =
        nextDocStatus === 'ทำสัญญาเรียบร้อย'
          ? 'เสร็จสิ้น'
          : job.status || 'รับงานแล้ว';

      const { error } = await supabase
        .from('appointments')
        .update({
          doc_status: nextDocStatus,
          status: nextStatus,
        })
        .eq('id', job.id);

      if (error) throw error;

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === job.id
            ? { ...a, doc_status: nextDocStatus, status: nextStatus }
            : a
        )
      );
      showToast('success', `อัปเดตสถานะเป็น "${nextDocStatus}" แล้ว`);
    } catch (err: any) {
      showToast('error', err?.message || 'อัปเดตสถานะไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveMyName(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) return;
    const trimmed = editNameInput.trim();
    if (!trimmed) return;

    setSavingName(true);
    try {
      const { error } = await supabase
        .from('users')
        .update({ name: trimmed, full_name: trimmed })
        .eq('id', currentUser.id);

      if (error) throw error;

      await supabase.auth.updateUser({
        data: { name: trimmed, full_name: trimmed },
      });

      setCurrentUser((prev) =>
        prev ? { ...prev, name: trimmed, full_name: trimmed } : prev
      );
      setIsEditingName(false);
      showToast('success', 'บันทึกชื่อเจ้าหน้าที่ BHub เรียบร้อยแล้ว');
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกชื่อไม่สำเร็จ');
    } finally {
      setSavingName(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  function formatDisplayDate(dateStr?: string) {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function getShortSlotLabel(slot?: string) {
    if (!slot || slot.includes('ทั้งวัน')) return 'ทั้งวัน';
    const found = TIME_SLOT_OPTIONS.find((s) => s.value === slot);
    return found ? found.short : slot;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F8FC] text-[#0B2545] text-sm font-medium">
        กำลังโหลด Dashboard เจ้าหน้าที่ BHub...
      </div>
    );
  }

  const completedCount = myJobs.filter(
    (j) => j.doc_status === 'ทำสัญญาเรียบร้อย'
  ).length;

  return (
    <div className="min-h-screen bg-[#F4F8FC] p-4 md:p-8 text-slate-900">
      <div className="max-w-6xl mx-auto space-y-6">
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-semibold border ${
              toast.type === 'success'
                ? 'bg-[#0B2545] text-white border-[#E89D25]'
                : 'bg-rose-600 text-white border-rose-500'
            }`}
          >
            {toast.text}
          </div>
        )}

        <div className="bg-[#0B2545] text-white p-6 rounded-2xl shadow-sm border-b-4 border-[#E89D25] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#F5B041]">
              BHub Connect • กระดานเจ้าหน้าที่ BHub (Bhub Field) ปฏิทินลงวันว่าง รับงาน คืนงาน และส่งงาน
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold tracking-tight">
              Dashboard เจ้าหน้าที่ภาคสนาม (BHub Field)
            </h1>

            {!isEditingName ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-sky-100 pt-0.5">
                <span>
                  เจ้าหน้าที่ BHub:{' '}
                  <span className="font-bold text-white">{displayName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditNameInput(displayName);
                    setIsEditingName(true);
                  }}
                  className="px-2.5 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-[#F5B041] text-[11px] font-semibold border border-white/15 transition cursor-pointer"
                >
                  ✏️ แก้ไขชื่อ
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveMyName} className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  required
                  value={editNameInput}
                  onChange={(e) => setEditNameInput(e.target.value)}
                  className="px-3 py-1 rounded-lg bg-white/10 border border-[#2596BE] text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                />
                <button
                  type="submit"
                  disabled={savingName}
                  className="px-3 py-1 rounded-lg bg-[#2596BE] hover:bg-[#1E7FA2] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                >
                  {savingName ? 'กำลังบันทึก...' : 'บันทึก'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingName(false)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-sky-100 text-xs transition cursor-pointer"
                >
                  ยกเลิก
                </button>
              </form>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <NotificationBell
              roleScope="field"
              storageKey={currentUser ? `bhub_bell_field_${currentUser.id}` : 'bhub_bell_field'}
              panelTitle="🔔 แจ้งเตือนคิวใหม่ & อัปเดตภาคสนาม"
              items={fieldBellItems}
              emptyText="ยังไม่มีคิวใหม่หรือการอัปเดตเพิ่มเติมในขณะนี้"
            />
            {canBackToMainDashboard && (
              <button
                type="button"
                onClick={() => router.push('/')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#2596BE]/25 hover:bg-[#2596BE]/40 text-white border border-[#2596BE]/50 text-xs font-bold transition cursor-pointer"
              >
                <span>←</span>
                <span>กลับหน้า Dashboard</span>
              </button>
            )}
            <button
              type="button"
              onClick={loadFieldDashboard}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold transition cursor-pointer"
            >
              รีเฟรช
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/25 text-xs font-semibold transition cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500">คิวเปิดให้กดรับงาน</div>
            <div className="text-2xl font-extrabold text-[#E89D25] mt-1">
              {openJobs.length}
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500">งานที่ฉันรับไว้แล้ว</div>
            <div className="text-2xl font-extrabold text-[#2596BE] mt-1">
              {myJobs.length}
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500">ปิดจ๊อบเรียบร้อยแล้ว</div>
            <div className="text-2xl font-extrabold text-[#0B2545] mt-1">
              {completedCount}
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500">วันที่ฉันลงวันว่างไว้</div>
            <div className="text-2xl font-extrabold text-[#0B2545] mt-1">
              {myAvailabilities.length}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0B2545]">
                1. ปฏิทินลงวันว่างเจ้าหน้าที่ BHub (เลือก Slot เวลา &amp; โซน แล้วคลิกวันที่)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ข้อมูลวันว่างและช่วงเวลาจะไปแสดงให้ AG เห็นตอนลงคิวทำสัญญาในหน้า /booking
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">⏰ Slot เวลา:</span>
                <select
                  value={selectedTimeSlot}
                  onChange={(e) => setSelectedTimeSlot(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#2596BE]/40 bg-sky-50/70 text-xs font-semibold text-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                >
                  {TIME_SLOT_OPTIONS.map((slot) => (
                    <option key={slot.value} value={slot.value}>
                      {slot.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">📍 โซน:</span>
                <select
                  value={selectedZone}
                  onChange={(e) => setSelectedZone(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-[#F4F8FC] text-xs font-semibold text-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                >
                  {ZONE_OPTIONS.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between bg-[#F4F8FC] px-4 py-2.5 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-sky-50 text-xs font-semibold text-[#0B2545] transition cursor-pointer"
            >
              ← เดือนก่อน
            </button>

            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-bold text-[#0B2545]">
                {THAI_MONTHS[calMonth]} {calYear + 543}
              </span>
              <button
                type="button"
                onClick={handleGoToday}
                className="px-2.5 py-1 rounded-md bg-[#0B2545]/10 hover:bg-[#0B2545]/20 text-[11px] font-bold text-[#0B2545] transition cursor-pointer"
              >
                วันนี้
              </button>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-sky-50 text-xs font-semibold text-[#0B2545] transition cursor-pointer"
            >
              เดือนถัดไป →
            </button>
          </div>

          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <div className="grid grid-cols-7 bg-[#0B2545]/5 border-b border-slate-200">
              {WEEK_DAYS.map((day, idx) => (
                <div
                  key={day}
                  className={`py-2.5 text-center text-xs font-bold ${
                    idx === 0 || idx === 6 ? 'text-rose-600' : 'text-[#0B2545]'
                  }`}
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-slate-200 bg-white">
              {calendarDays.map((cell, index) => {
                if (!cell.dateStr || !cell.dayNum) {
                  return (
                    <div
                      key={`empty-${index}`}
                      className="h-24 sm:h-28 bg-slate-50/60"
                    />
                  );
                }

                const availRecord = myAvailByDate[cell.dateStr];
                const isAvail = Boolean(availRecord);
                const isToday = cell.dateStr === todayStr;
                const jobsCount = myJobsCountByDate[cell.dateStr] || 0;
                const isBusy = togglingDate === cell.dateStr;

                const recSlot =
                  availRecord?.shift_period || availRecord?.time_slot;
                const recZone =
                  availRecord?.preferred_zone || availRecord?.zone || 'ทุกโซน';

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleCalendarDate(cell.dateStr!)}
                    className={`h-24 sm:h-28 p-2 text-left flex flex-col justify-between transition relative cursor-pointer ${
                      isAvail
                        ? 'bg-sky-50/90 hover:bg-sky-100/80'
                        : 'bg-white hover:bg-[#F4F8FC]'
                    } ${isBusy ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                          isToday
                            ? 'bg-[#0B2545] text-white'
                            : isAvail
                            ? 'text-[#0B2545]'
                            : 'text-slate-700'
                        }`}
                      >
                        {cell.dayNum}
                      </span>

                      {jobsCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#E89D25] text-slate-950 text-[10px] font-extrabold">
                          {jobsCount} งาน
                        </span>
                      )}
                    </div>

                    {isAvail ? (
                      <div className="space-y-0.5 w-full">
                        <div className="inline-block px-1.5 py-0.5 rounded bg-[#2596BE] text-white text-[10px] font-bold">
                          ✓ {getShortSlotLabel(recSlot)}
                        </div>
                        <div className="text-[10px] text-[#0B2545] truncate">
                          {recZone}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-400">คลิกเปิดว่าง</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาชื่อโครงการ, เลขห้อง, หรือชื่อ AG ผู้ลงคิว..."
            className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F4F8FC] text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2596BE]"
          />
          {searchTerm.trim() && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B2545] border border-slate-300 text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              ล้างคำค้นหา (ดูทั้งหมด)
            </button>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#0B2545]">
              2. งานที่ฉันรับผิดชอบอยู่ ({myJobs.length})
            </h2>
            <span className="text-[11px] font-semibold text-sky-800 bg-sky-50 border border-sky-200 px-3 py-1 rounded-full">
              💡 รับงานแล้ว AG ยังแก้ไขข้อมูลได้ตามปกติ จนกว่าจะปิดจ๊อบทำสัญญาเรียบร้อย
            </span>
          </div>

          {myJobs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              ยังไม่มีงานที่คุณกดรับไว้ สามารถเลือกกดรับคิวจากรายการด้านล่างได้เลยค่ะ
            </div>
          ) : (
            <div className="space-y-4">
              {myJobs.map((job) => {
                const isJobDone = job.doc_status === 'ทำสัญญาเรียบร้อย';
                const isClaimedCancel = job.status === CLAIMABLE_CANCEL_STATUS;
                const needsAdmin = requiresContractAdmin(job.case_type);
                const isInspectionCase = isInspectionOrReturnCase(job.case_type);
                const assignedAdmin = extractAdminAssignee(job.notes);
                const hasAdmin = Boolean(assignedAdmin);
                const canDirectClose = canFieldCloseCaseDirectly(job);
                const statusSelectOptions = canDirectClose
                  ? DOC_STATUS_OPTIONS_FULL
                  : DOC_STATUS_OPTIONS_LIMITED;
                const isPostSignOpen = Boolean(expandedPostSignIds[job.id]);

                const leaseContractUrl =
                  job.lease_contract_url || extractLeaseContractUrlFromNotes(job.notes);

                return (
                  <div
                    key={job.id}
                    className={`p-4 rounded-2xl border space-y-3 ${
                      isJobDone
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : isClaimedCancel
                        ? 'border-rose-300 bg-rose-50/40'
                        : 'border-[#2596BE]/40 bg-sky-50/40'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm sm:text-base font-bold text-[#0B2545]">
                            {job.project_name} (ห้อง {job.room_no})
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border border-[#2596BE]/30 text-[#0B2545]">
                            {job.case_type}
                          </span>
                          {actualTimeInputs[job.id] && (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-950 border border-amber-300">
                              🕒 นัดจริง {actualTimeInputs[job.id]} น.
                            </span>
                          )}
                          {needsAdmin && !hasAdmin && !isJobDone && !isClaimedCancel && (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              ⏳ รอธุรการรับงาน
                            </span>
                          )}
                          {isJobDone && (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-600 text-white">
                              🎉 ปิดจ๊อบเรียบร้อยแล้ว
                            </span>
                          )}
                        </div>

                        <FieldCardDispatchTags item={job} />

                        <div className="text-xs text-slate-600">
                          📅 {formatDisplayDate(job.date)} • ⏰ รอบ{' '}
                          {job.time_slot || job.time || '-'} • ผู้ลงคิว:{' '}
                          <span className="font-semibold text-[#0B2545]">
                            {job.agent_name || '-'}
                          </span>
                        </div>
                        {(job.ag_pc || job.ag_fo) && (
                          <div className="text-xs text-slate-600">
                            👑 AG(PC ผู้หา Lead):{' '}
                            <strong>{job.ag_pc || 'ไม่มี'}</strong> • 🚶 AG(FO ผู้พาเยี่ยมชม):{' '}
                            <strong>{job.ag_fo || 'ไม่มี'}</strong>
                          </div>
                        )}
                        {leaseContractUrl && (
                          <div className="pt-1">
                            {leaseContractUrl.startsWith('http') ? (
                              <a
                                href={leaseContractUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white text-xs font-bold shadow-2xs transition"
                              >
                                📑 เปิดไฟล์ PDF สัญญาเช่า ↗
                              </a>
                            ) : (
                              <span className="text-xs text-slate-700 font-semibold">
                                📑 ไฟล์สัญญาเช่า: {leaseContractUrl}
                              </span>
                            )}
                          </div>
                        )}
                        {job.notes && (
                          <div className="text-xs text-slate-500 whitespace-pre-line">
                            📝 หมายเหตุ: {job.notes}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={job.doc_status || 'รอตรวจสอบเอกสาร'}
                          disabled={busyId === job.id}
                          onChange={(e) => handleDocStatusChange(job, e.target.value)}
                          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                        >
                          {statusSelectOptions.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>

                        {!isJobDone && !isClaimedCancel && (
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => handleReturnJob(job)}
                            className="px-3.5 py-2 rounded-xl border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold transition cursor-pointer"
                          >
                            ↩️ คืนงาน
                          </button>
                        )}
                      </div>
                    </div>

                    {/* ขั้นตอนที่ 1: เช็กอินหน้างาน & เตรียมงาน / ยืนยันเวลานัดจริง & จุดรับเอกสาร */}
                    <div className="pt-3 border-t border-sky-200/70 space-y-3 bg-white/90 p-3.5 rounded-xl">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#0B2545]">
                          ขั้นตอนที่ 1: เช็กอินหน้างาน • ยืนยันเวลานัดจริง &amp; จุดรับเอกสาร
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => handleCheckInArrival(job)}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                          >
                            📍 ถึงหน้างานแล้ว
                          </button>
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => handleSavePrepBeforeMeeting(job)}
                            className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                          >
                            💾 บันทึกเวลานัด &amp; จุดรับเอกสาร
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                            🕒 เวลานัดจริง (แยกจากกรอบรอบ)
                          </label>
                          <input
                            type="time"
                            value={actualTimeInputs[job.id] || ''}
                            onChange={(e) =>
                              setActualTimeInputs((prev) => ({
                                ...prev,
                                [job.id]: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs font-semibold text-slate-900"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                            🖨️ จุดรับเอกสาร / สาขาที่ปริ้นสัญญา
                          </label>
                          <select
                            value={printBranchInputs[job.id] || PRINT_BRANCH_OPTIONS[0]}
                            onChange={(e) =>
                              setPrintBranchInputs((prev) => ({
                                ...prev,
                                [job.id]: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                          >
                            {PRINT_BRANCH_OPTIONS.map((b) => (
                              <option key={b} value={b}>
                                {b}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                            📍 จุดส่งมอบ/เก็บเอกสารหลังเซ็นเสร็จ
                          </label>
                          <input
                            type="text"
                            value={docReturnLocInputs[job.id] || ''}
                            onChange={(e) =>
                              setDocReturnLocInputs((prev) => ({
                                ...prev,
                                [job.id]: e.target.value,
                              }))
                            }
                            placeholder="เช่น เก็บเล่มจริงที่สาขารัตนาธิเบศร์ / ส่งกลับบริษัท..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400"
                          />
                        </div>
                      </div>
                    </div>

                    {/* ขั้นตอนที่ 2: บันทึกผลหลังทำสัญญาเสร็จ หรือ แจ้งยกเลิกหลังไปหน้างานเพื่อเบิกเคลม */}
                    <div className="border border-amber-300/80 bg-amber-50/40 rounded-xl p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-[#0B2545]">
                            ขั้นตอนที่ 2: บันทึกผลหลังทำสัญญา / ตรวจห้อง หรือ เคลมกรณีไปหน้างานแล้วถูกยกเลิก/เลื่อน
                          </div>
                          <div className="text-[11px] text-slate-600">
                            หากไปหน้างานแล้วลูกค้าเลื่อน/ยกเลิก ให้เปิดฟอร์มด้านล่างเพื่อระบุสาเหตุและบันทึกสิทธิ์เบิกค่าเดินทาง/เสียเวลาโดยไม่ลบชื่อเจ้าหน้าที่
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => togglePostSignSection(job.id)}
                          className="px-3.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-400 text-xs font-extrabold transition cursor-pointer"
                        >
                          {isPostSignOpen
                            ? '▲ พับเก็บฟอร์มหลังทำสัญญา / เคลม'
                            : '▼ เปิดฟอร์มหลังทำสัญญา / เคลมหน้างาน'}
                        </button>
                      </div>

                      {isPostSignOpen && (
                        <div className="pt-2 border-t border-amber-200 space-y-3">
                          {/* กล่องเคลมกรณีไปหน้างานแล้วเคสถูกยกเลิก/ลูกค้าเลื่อน */}
                          <div className="p-3.5 rounded-xl bg-rose-50/90 border border-rose-300 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-rose-950">
                                💰 แจ้งยกเลิกหลังไปหน้างาน (เบิกเคลมค่าเดินทาง/เสียเวลา — คงชื่อเจ้าหน้าที่ไว้ในระบบ)
                              </span>
                              {job.field_claim_status && (
                                <span className="px-2.5 py-0.5 rounded-full bg-rose-700 text-white text-[11px] font-bold">
                                  {job.field_claim_status}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={cancelClaimReasonInputs[job.id] || ''}
                                onChange={(e) =>
                                  setCancelClaimReasonInputs((prev) => ({
                                    ...prev,
                                    [job.id]: e.target.value,
                                  }))
                                }
                                placeholder="เช่น ผู้เช่าเลื่อนเวลา เจ้าหน้าที่ไปรอหน้างาน 3 ชม. / ยกเลิกกะทันหันหลังถึงหน้างาน..."
                                className="flex-1 px-3 py-2 rounded-xl border border-rose-300 bg-white text-xs font-semibold text-slate-900 placeholder:text-slate-400"
                              />
                              <button
                                type="button"
                                disabled={busyId === job.id}
                                onClick={() => handleCancelAfterArrivalClaim(job)}
                                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold transition disabled:opacity-50 cursor-pointer shrink-0"
                              >
                                💰 บันทึกยกเลิก &amp; เคลมค่าบริการ
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                                📄 ลิงก์ / ไฟล์ใบตรวจห้อง
                              </label>
                              <input
                                type="text"
                                value={inspectionInputs[job.id] || ''}
                                onChange={(e) =>
                                  setInspectionInputs((prev) => ({
                                    ...prev,
                                    [job.id]: e.target.value,
                                  }))
                                }
                                placeholder="วางลิงก์ไฟล์ตรวจห้อง (Drive / PDF / รูป)..."
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400"
                              />
                            </div>

                            {!isInspectionCase && (
                              <div>
                                <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                                  สถานะการเซ็นสัญญา *
                                </label>
                                <select
                                  value={signStatusInputs[job.id] || ''}
                                  onChange={(e) =>
                                    setSignStatusInputs((prev) => ({
                                      ...prev,
                                      [job.id]: e.target.value,
                                    }))
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                                >
                                  <option value="">-- เลือกสถานะการเซ็นสัญญา --</option>
                                  {SIGN_STATUS_OPTIONS.map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>

                          {isInspectionCase ? (
                            <div className="p-3.5 rounded-xl bg-pink-50/80 border border-pink-200 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-bold text-pink-950 mb-1">
                                  🔑 จุดคืนอุปกรณ์ (กุญแจ / คีย์การ์ด / อุปกรณ์ต่างๆ)
                                </label>
                                <select
                                  value={
                                    equipmentReturnInputs[job.id] ||
                                    EQUIPMENT_RETURN_OPTIONS[0]
                                  }
                                  onChange={(e) =>
                                    setEquipmentReturnInputs((prev) => ({
                                      ...prev,
                                      [job.id]: e.target.value,
                                    }))
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-pink-300 bg-white text-xs font-semibold text-slate-900"
                                >
                                  {EQUIPMENT_RETURN_OPTIONS.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-pink-950 mb-1">
                                  รายละเอียดการคืนกุญแจ / คีย์การ์ด / อุปกรณ์เพิ่มเติม
                                </label>
                                <input
                                  type="text"
                                  value={postalNoteInputs[job.id] || ''}
                                  onChange={(e) =>
                                    setPostalNoteInputs((prev) => ({
                                      ...prev,
                                      [job.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="เช่น ฝากกุญแจ 2 ดอก + คีย์การ์ด 2 ใบ ที่นิติฯ..."
                                  className="w-full px-3 py-2 rounded-xl border border-pink-300 bg-white text-xs text-slate-900 placeholder:text-slate-400"
                                />
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                                <div>
                                  <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                                    1. สัญญาฉบับจริงอยู่ที่ไหน
                                  </label>
                                  <select
                                    value={
                                      contractLocInputs[job.id] ||
                                      CONTRACT_LOCATION_OPTIONS[0]
                                    }
                                    onChange={(e) =>
                                      setContractLocInputs((prev) => ({
                                        ...prev,
                                        [job.id]: e.target.value,
                                      }))
                                    }
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                                  >
                                    {CONTRACT_LOCATION_OPTIONS.map((loc) => (
                                      <option key={loc} value={loc}>
                                        {loc}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                                    2. การส่งไปรษณีย์ให้เจ้าของ
                                  </label>
                                  <div className="flex items-center gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setNeedPostalInputs((prev) => ({
                                          ...prev,
                                          [job.id]: !prev[job.id],
                                        }))
                                      }
                                      className={`px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                                        needPostalInputs[job.id]
                                          ? 'bg-[#E89D25] text-slate-950 border-[#D48817]'
                                          : 'bg-white text-slate-700 border-slate-300'
                                      }`}
                                    >
                                      {needPostalInputs[job.id]
                                        ? '📮 ต้องส่งไปรษณีย์ให้เจ้าของ'
                                        : 'ไม่ต้องส่งไปรษณีย์'}
                                    </button>
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                                    เอกสารผู้เช่า / เจ้าของ / บริษัท (เก็บที่สาขาใด)
                                  </label>
                                  <select
                                    value={
                                      docBranchInputs[job.id] ||
                                      DOC_STORAGE_BRANCH_OPTIONS[0]
                                    }
                                    onChange={(e) =>
                                      setDocBranchInputs((prev) => ({
                                        ...prev,
                                        [job.id]: e.target.value,
                                      }))
                                    }
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                                  >
                                    {DOC_STORAGE_BRANCH_OPTIONS.map((br) => (
                                      <option key={br} value={br}>
                                        {br}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                                  รายละเอียดการส่งไปรษณีย์ / หมายเหตุเพิ่มเติม
                                </label>
                                <input
                                  type="text"
                                  value={postalNoteInputs[job.id] || ''}
                                  onChange={(e) =>
                                    setPostalNoteInputs((prev) => ({
                                      ...prev,
                                      [job.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="เช่น รอส่ง EMS ให้เจ้าของ / ฝากเอกสารไว้ที่นิติฯ..."
                                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400"
                                />
                              </div>
                            </>
                          )}

                          <div>
                            <label className="block text-[11px] font-bold text-rose-800 mb-1.5">
                              สิ่งที่แอดมิน BHub ต้องติดตามต่อ (เลือกได้หลายข้อ)
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {ADMIN_FOLLOWUP_TAGS.map((tag) => {
                                const currentTags = adminFollowupTagsInputs[job.id] || [];
                                const active = currentTags.includes(tag);
                                return (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() => {
                                      setAdminFollowupTagsInputs((prev) => {
                                        const list = prev[job.id] || [];
                                        const next = active
                                          ? list.filter((item) => item !== tag)
                                          : [...list, tag];
                                        return { ...prev, [job.id]: next };
                                      });
                                    }}
                                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                                      active
                                        ? 'bg-rose-600 text-white border-rose-600'
                                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                                    }`}
                                  >
                                    {active ? '✓ ' : '+ '}
                                    {tag}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                                โน้ตย้ำสิ่งที่ต้องตามต่อ (ถึงแอดมิน)
                              </label>
                              <input
                                type="text"
                                value={adminFollowupNoteInputs[job.id] || ''}
                                onChange={(e) =>
                                  setAdminFollowupNoteInputs((prev) => ({
                                    ...prev,
                                    [job.id]: e.target.value,
                                  }))
                                }
                                placeholder="เช่น รอแอดมินตามเลข EMS / สแกนไฟล์สัญญาเข้ากลาง..."
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
                                สรุปข้อความส่ง AG และเจ้าของ
                              </label>
                              <textarea
                                rows={2}
                                value={
                                  agOwnerSummaryInputs[job.id] ??
                                  `สรุปงาน ${job.project_name} ห้อง ${job.room_no} (${job.case_type})${
                                    actualTimeInputs[job.id]
                                      ? ` • นัดจริง ${actualTimeInputs[job.id]} น.`
                                      : ''
                                  }${
                                    signStatusInputs[job.id]
                                      ? ` • เซ็น: ${signStatusInputs[job.id]}`
                                      : ''
                                  } • เอกสาร: ${
                                    docBranchInputs[job.id] || DOC_STORAGE_BRANCH_OPTIONS[0]
                                  }${
                                    docReturnLocInputs[job.id]
                                      ? ` • ส่งเอกสาร: ${docReturnLocInputs[job.id]}`
                                      : ''
                                  }${
                                    isInspectionCase
                                      ? ` • คืนอุปกรณ์: ${
                                          equipmentReturnInputs[job.id] ||
                                          EQUIPMENT_RETURN_OPTIONS[0]
                                        }`
                                      : ''
                                  }`
                                }
                                onChange={(e) =>
                                  setAgOwnerSummaryInputs((prev) => ({
                                    ...prev,
                                    [job.id]: e.target.value,
                                  }))
                                }
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-900"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                const textToCopy =
                                  agOwnerSummaryInputs[job.id] ||
                                  `สรุปงาน ${job.project_name} ห้อง ${job.room_no} (${job.case_type})`;
                                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                  navigator.clipboard.writeText(textToCopy);
                                  showToast(
                                    'success',
                                    'คัดลอกข้อความสรุปสำหรับแจ้ง AG และเจ้าของแล้ว'
                                  );
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-[#0B2545] border border-[#E89D25] text-xs font-bold transition cursor-pointer"
                            >
                              📋 คัดลอกข้อความแจ้ง AG &amp; เจ้าของ
                            </button>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={busyId === job.id}
                                onClick={() => handleSubmitFieldHandover(job, false)}
                                className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#133866] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                              >
                                📤 ส่งงานภาคสนาม (แจ้ง AG &amp; ธุรการ)
                              </button>

                              {!isJobDone && !isClaimedCancel && canDirectClose && (
                                <button
                                  type="button"
                                  disabled={busyId === job.id}
                                  onClick={() => handleSubmitFieldHandover(job, true)}
                                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                                >
                                  🎉 ปิดจ๊อบทำสัญญาเรียบร้อย
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-[#0B2545]">
            3. คิวที่เปิดให้กดรับงาน ({openJobs.length})
          </h2>

          {openJobs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              ไม่มีคิวว่างที่รอรับงานในขณะนี้ (คิวที่เวลาชนหรือไกลเกิน 5 กม. จะถูกคัดออกอัตโนมัติ)
            </div>
          ) : (
            <div className="space-y-3">
              {openJobs.map(({ job, slotEval }) => (
                <div
                  key={job.id}
                  className="p-4 rounded-2xl border border-slate-200 hover:border-[#2596BE]/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm sm:text-base font-bold text-[#0B2545]">
                        {job.project_name} (ห้อง {job.room_no})
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F4F8FC] text-[#0B2545]">
                        {job.case_type}
                      </span>
                      {slotEval.reasonType === 'same_project' && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          🏢 {slotEval.badgeText}
                        </span>
                      )}
                      {slotEval.reasonType === 'within_5km' && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-100 text-[#0B2545] border border-sky-300">
                          📍 {slotEval.badgeText}
                        </span>
                      )}
                    </div>

                    <FieldCardDispatchTags item={job} />

                    <div className="text-xs text-slate-600">
                      📅 {formatDisplayDate(job.date)} • ⏰{' '}
                      {job.time_slot || job.time || '-'} • ผู้ลงคิว:{' '}
                      <span className="font-semibold text-[#0B2545]">
                        {job.agent_name || '-'}
                      </span>
                    </div>
                    {(job.ag_pc || job.ag_fo) && (
                      <div className="text-xs text-slate-600">
                        👑 AG(PC): <strong>{job.ag_pc || 'ไม่มี'}</strong> • 🚶 AG(FO):{' '}
                        <strong>{job.ag_fo || 'ไม่มี'}</strong>
                      </div>
                    )}
                    {job.notes && (
                      <div className="text-xs text-slate-500 whitespace-pre-line">
                        📝 หมายเหตุ: {job.notes}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => handleClaimJob(job)}
                    className="px-4 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] text-xs font-bold transition disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {busyId === job.id ? 'กำลังรับงาน...' : '✓ รับงานนี้'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
