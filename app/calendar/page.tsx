'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/src/utils/supabase';

interface Appointment {
  id: string;
  date: string;
  time?: string | null;
  time_slot?: string | null;
  actual_time?: string | null;
  case_type?: string | null;
  issued_by?: string | null;
  project_name?: string | null;
  contract_no?: string | null;
  room_no?: string | null;
  floor?: string | null;
  owner_name?: string | null;
  owner_phone?: string | null;
  tenant_name?: string | null;
  tenant_phone?: string | null;
  agent_name?: string | null;
  ag_pc?: string | null;
  ag_fo?: string | null;
  field_officer?: string | null;
  doc_status?: string | null;
  status?: string | null;
  notes?: string | null;
  pickup_location?: string | null;
  doc_pickup_location?: string | null;
  document_location?: string | null;
  pickup_point?: string | null;
  doc_location?: string | null;
  doc_return_location?: string | null;
  document_return_location?: string | null;
  equipment_pickup_location?: string | null;
  equipment_location?: string | null;
  equipment_return_location?: string | null;
  contact_phone?: string | null;
  phone?: string | null;
  lat?: number | null;
  lng?: number | null;
}

interface OfficerAvailability {
  id: string;
  officer_name: string;
  available_date: string;
  shift_type?: string | null;
  zone?: string | null;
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

interface OfficerDayEvaluation {
  allowed: boolean;
  reasonType:
    | 'available'
    | 'same_project'
    | 'within_5km'
    | 'overlap'
    | 'too_close_or_far';
  badgeText: string;
  distanceKm: number | null;
}

interface MeetingContactItem {
  roleLabel: string;
  phone: string;
  telHref: string;
  isPrimary: boolean;
}

type CaseFilterType = 'ALL' | 'new_contract' | 'renew' | 'return_inspection';

const DOC_PICKUP_MANDATORY_OPTIONS = [
  'สำนักงาน / สาขาบริษัท',
  'นิติบุคคลอาคารชุด',
  'ผู้เช่า / ผู้ให้เช่าหน้างาน',
  'จัดส่งเอกสาร / ไปรษณีย์',
  'สาขาริชพาร์ค @ บางซ่อน (RB)',
  'สาขายู ดีไลท์ รัตนาธิเบศร์',
  'สาขายู ดีไลท์ รัชวิภา',
  'สาขาศุภาลัย ซิตี้ รีสอร์ท จรัญฯ 91',
] as const;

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

const THAI_WEEKDAYS = [
  'วันอาทิตย์',
  'วันจันทร์',
  'วันอังคาร',
  'วันพุธ',
  'วันพฤหัสบดี',
  'วันศุกร์',
  'วันเสาร์',
];

const WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

const ROLE_LABELS: Record<string, string> = {
  superadmin: 'Superadmin',
  admin: 'Superadmin',
  bhubadmin: 'BHubadmin',
  bhub: 'BHubadmin',
  bhubfo: 'BHubFO',
  agent: 'Agent',
};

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

function evaluateOfficerForDay(
  officerName: string,
  dayAppointments: Appointment[]
): OfficerDayEvaluation {
  const targetNormalized = normalizeProjectName(cleanFieldOfficerName(officerName));
  const bookedSlots: ScheduleSlotCandidate[] = [];
  const targetSlots: ScheduleSlotCandidate[] = [];

  for (const appt of dayAppointments) {
    if (appt.status === 'cancelled' || appt.doc_status === 'ยกเลิก') continue;
    const candidate = appointmentToCandidate(appt);
    if (!candidate) continue;

    const assignedNorm = normalizeProjectName(
      cleanFieldOfficerName(appt.field_officer)
    );
    if (assignedNorm && assignedNorm === targetNormalized) {
      bookedSlots.push(candidate);
    } else {
      targetSlots.push(candidate);
    }
  }

  if (bookedSlots.length === 0) {
    return {
      allowed: true,
      reasonType: 'available',
      badgeText: 'ว่าง',
      distanceKm: null,
    };
  }

  const primaryTarget = targetSlots[0];
  if (!primaryTarget) {
    return {
      allowed: false,
      reasonType: 'overlap',
      badgeText: `มีคิวแล้ว ${bookedSlots.length} งาน`,
      distanceKm: null,
    };
  }

  let exceptionType: 'same_project' | 'within_5km' | null = null;
  let nearestDistanceKm: number | null = null;

  for (const booked of bookedSlots) {
    const isOverlapping =
      primaryTarget.startMinutes < booked.endMinutes &&
      primaryTarget.endMinutes > booked.startMinutes;

    if (isOverlapping) {
      return {
        allowed: false,
        reasonType: 'overlap',
        badgeText: 'คิวชน',
        distanceKm: null,
      };
    }

    const gapMins = Math.max(
      primaryTarget.startMinutes - booked.endMinutes,
      booked.startMinutes - primaryTarget.endMinutes
    );

    const projA = normalizeProjectName(primaryTarget.project_name);
    const projB = normalizeProjectName(booked.project_name);
    const isSameProject = Boolean(projA && projB && projA === projB);

    const distKm = calculateDistanceKm(
      primaryTarget.lat,
      primaryTarget.lng,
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
        badgeText: 'เวลาใกล้คิวเดิม',
        distanceKm: distKm,
      };
    }
  }

  if (exceptionType === 'same_project') {
    return {
      allowed: true,
      reasonType: 'same_project',
      badgeText: 'คอนโดเดียวกัน',
      distanceKm: nearestDistanceKm ?? 0,
    };
  }

  if (exceptionType === 'within_5km') {
    return {
      allowed: true,
      reasonType: 'within_5km',
      badgeText: `≤ 5 กม. (${nearestDistanceKm} กม.)`,
      distanceKm: nearestDistanceKm,
    };
  }

  return {
    allowed: true,
    reasonType: 'available',
    badgeText: 'ว่างรับเพิ่มได้',
    distanceKm: nearestDistanceKm,
  };
}

function extractNoteTag(
  rawNotes: string | null | undefined,
  labels: string[]
): string {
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

function cleanFieldOfficerName(rawOfficer?: string | null): string {
  const base = String(rawOfficer || '').trim();
  if (!base) return 'รอภาคสนามรับงาน';
  const stripped = base
    .split(
      /\s+(?:รับเอกสารที่|จุดรับเอกสาร|สถานที่รับเอกสาร|จุดรับ|จุดปริ้นสัญญา)/i
    )[0]
    .trim();
  return stripped || base;
}

// ดึงเวลานัดจริง / เวลาที่ระบุชัด (เช่น 15:00 หรือ Time 11.00) เพื่อแยกจากช่วงเวลา Slot กว้าง
function extractExactAppointmentTime(item: Appointment): string {
  if (item.actual_time && String(item.actual_time).trim()) {
    return String(item.actual_time).trim();
  }

  const notes = String(item.notes || '');
  const timeMatch =
    notes.match(/(?:เวลานัด|นัดเวลา|เวลาเริ่ม|Time)\s*:?\s*(\d{1,2}[:.]\d{2})/i) ||
    notes.match(/นัดทำสัญญา\s*(\d{1,2}[:.]\d{2})/i);

  if (timeMatch && timeMatch[1]) {
    return timeMatch[1].replace('.', ':');
  }

  const rawTime = String(item.time || '').trim();
  // ถ้าคอลัมน์ time เป็นเวลาเฉพาะจุด (ไม่ใช่ช่วง 13:30 - 15:00) และต่างจากช่วง slot
  if (rawTime && !rawTime.includes('-') && !rawTime.includes('–')) {
    return rawTime.slice(0, 5);
  }

  return '';
}

function getFieldReportedPickupLocation(item: Appointment): string {
  const directField =
    item.pickup_location ||
    item.doc_pickup_location ||
    item.document_location ||
    item.pickup_point ||
    item.doc_location ||
    '';

  if (String(directField).trim()) {
    return String(directField).trim();
  }

  const fromNote = extractNoteTag(item.notes, [
    'จุดรับเอกสาร',
    'รับเอกสารที่ไหน',
    'รับเอกสารที่',
    'สถานที่รับเอกสาร',
    'จุดรับ',
    'จุดปริ้นสัญญา',
  ]);
  if (fromNote) return fromNote;

  const officerStr = String(item.field_officer || '');
  const fromOfficerMatch = officerStr.match(
    /(?:รับเอกสารที่|จุดรับเอกสาร|สถานที่รับเอกสาร|จุดรับ|จุดปริ้นสัญญา)\s*:?\s*(.+)$/i
  );
  return fromOfficerMatch ? fromOfficerMatch[1].trim() : '';
}

// ดึงจุดที่นำไปส่งมอบ/จัดเก็บเอกสารหลังจากเซ็นสัญญาเรียบร้อยแล้ว
function getDocumentReturnLocation(item: Appointment): string {
  const direct =
    item.doc_return_location || item.document_return_location || '';
  if (String(direct).trim()) return String(direct).trim();

  const notes = String(item.notes || '');
  const tagged = extractNoteTag(notes, [
    'ส่งเอกสารไว้ที่ไหน',
    'ส่งเอกสารที่ไหน',
    'จุดส่งเอกสาร',
    'สถานที่ส่งเอกสาร',
    'จัดเก็บเอกสารบริษัท',
    'เก็บเล่มจริงที่',
    'ส่งกลับบริษัท',
  ]);
  if (tagged) return tagged;

  const storageMatch = notes.match(
    /(เก็บเล่มจริงที่[^|•\]\n]+|ส่งกลับบริษัท[^|•\]\n]*|ส่งไปรษณีย์[^|•\]\n]*)/i
  );
  if (storageMatch && storageMatch[1]) {
    return storageMatch[1].trim();
  }

  return '';
}

function getEquipmentPickupLocation(item: Appointment): string {
  const direct =
    item.equipment_pickup_location || item.equipment_location || '';
  if (String(direct).trim()) return String(direct).trim();

  const fromNote = extractNoteTag(item.notes, [
    'อุปกรณ์ รับที่ไหน',
    'อุปกรณ์รับที่ไหน',
    'จุดรับอุปกรณ์',
    'รับอุปกรณ์ที่',
  ]);
  return fromNote || '';
}

// ดึงจุดคืนอุปกรณ์ (กุญแจ / คีย์การ์ด / อุปกรณ์ต่างๆ) สำหรับเคสตรวจห้อง / คืนห้อง
function getEquipmentReturnLocation(item: Appointment): string {
  if (item.equipment_return_location && String(item.equipment_return_location).trim()) {
    return String(item.equipment_return_location).trim();
  }

  const notes = String(item.notes || '');
  const tagged = extractNoteTag(notes, [
    'คืนอุปกรณ์ที่ไหน',
    'จุดคืนอุปกรณ์',
    'คืนกุญแจที่ไหน',
    'คืนคีย์การ์ดที่ไหน',
    'ฝากกุญแจที่',
    'ฝากคีย์การ์ดที่',
  ]);
  if (tagged) return tagged;

  const keyMatch = notes.match(
    /((?:คืน|ฝาก)(?:กุญแจ|คีย์การ์ด|อุปกรณ์)[^|•\]\n]*)/i
  );
  return keyMatch && keyMatch[1] ? keyMatch[1].trim() : '';
}

function getMeetingContacts(item: Appointment): MeetingContactItem[] {
  const notes = String(item.notes || '');
  const contextText = `${item.case_type || ''} ${notes}`;

  const tenantPhones: string[] = [];
  const ownerPhones: string[] = [];

  if (item.tenant_phone && String(item.tenant_phone).trim()) {
    tenantPhones.push(String(item.tenant_phone).trim());
  }
  if (item.owner_phone && String(item.owner_phone).trim()) {
    ownerPhones.push(String(item.owner_phone).trim());
  }

  const tenantMatches = notes.matchAll(
    /ผู้เช่า(?:\s*\d+)?\s*:[^|\n]*?โทร\s*:?\s*(0[689]\d[\s-]?\d{3}[\s-]?\d{4})/gi
  );
  for (const m of tenantMatches) {
    const p = m[1].trim();
    if (p && !tenantPhones.includes(p)) tenantPhones.push(p);
  }

  const ownerMatches = notes.matchAll(
    /เจ้าของ(?:\s*\d+)?\s*:[^|\n]*?โทร\s*:?\s*(0[689]\d[\s-]?\d{3}[\s-]?\d{4})/gi
  );
  for (const m of ownerMatches) {
    const p = m[1].trim();
    if (p && !ownerPhones.includes(p)) ownerPhones.push(p);
  }

  const hasOwnerCondition =
    /พบ\s*เจ้าของ|พบ\s*ผู้ให้เช่า|เจ้าของ\s*(?:มาทำสัญญา|เซ็นสัญญา|พบหน้างาน)|วันทำสัญญาพบ\s*:\s*เจ้าของ/i.test(
      contextText
    );
  const hasTenantCondition =
    /ผู้เช่าคนเดียว|พบ\s*ผู้เช่า|ผู้เช่า\s*(?:มาทำสัญญา|เซ็นสัญญา|พบหน้างาน)|วันทำสัญญาพบ\s*:\s*ผู้เช่า/i.test(
      contextText
    );

  const list: MeetingContactItem[] = [];

  const pushGroup = (phones: string[], rolePrefix: string) => {
    phones.forEach((p, idx) => {
      list.push({
        roleLabel: phones.length > 1 ? `${rolePrefix} ${idx + 1}` : rolePrefix,
        phone: p,
        telHref: p.replace(/[^+\d]/g, ''),
        isPrimary: false,
      });
    });
  };

  if (hasTenantCondition && !hasOwnerCondition) {
    pushGroup(tenantPhones, 'ผู้เช่า');
  } else if (hasOwnerCondition && !hasTenantCondition) {
    pushGroup(ownerPhones, 'เจ้าของ');
  } else if (hasTenantCondition && hasOwnerCondition) {
    pushGroup(tenantPhones, 'ผู้เช่า');
    pushGroup(ownerPhones, 'เจ้าของ');
  } else {
    pushGroup(tenantPhones, 'ผู้เช่า');
    pushGroup(ownerPhones, 'เจ้าของ');
    if (list.length === 0 && item.contact_phone && String(item.contact_phone).trim()) {
      const cPhone = String(item.contact_phone).trim();
      list.push({
        roleLabel: 'ผู้ติดต่อ',
        phone: cPhone,
        telHref: cPhone.replace(/[^+\d]/g, ''),
        isPrimary: false,
      });
    }
  }

  if (list.length === 0) {
    const fallbackPhone =
      String(item.phone || '').trim() ||
      (notes.match(/0[689]\d[\s-]?\d{3}[\s-]?\d{4}/)?.[0] || '').trim();
    if (fallbackPhone) {
      list.push({
        roleLabel: 'ผู้ติดต่อ',
        phone: fallbackPhone,
        telHref: fallbackPhone.replace(/[^+\d]/g, ''),
        isPrimary: true,
      });
    }
  } else {
    list[0].isPrimary = true;
  }

  return list;
}

function extractAgNote(item: Appointment): string {
  const raw = String(item.notes || '').trim();
  if (!raw) return '';
  const agTagged = extractNoteTag(raw, ['หมายเหตุ AG', 'หมายเหตุจาก AG', 'AG หมายเหตุ']);
  if (agTagged) return agTagged;
  const firstLine = (raw.split('\n')[0] || '').trim();
  if (!firstLine || firstLine.startsWith('[')) return '';
  return firstLine;
}

type CaseVisualKind = 'renew' | 'return_inspection' | 'new_contract';

function classifyCaseType(caseType?: string | null): CaseVisualKind {
  const text = String(caseType || '').trim();
  if (text.includes('ต่อสัญญา')) return 'renew';
  if (
    text.includes('คืนห้อง') ||
    text.includes('ย้ายออก') ||
    text.includes('คืนกุญแจ') ||
    text.includes('ตรวจห้อง') ||
    text.includes('ครบกำหนด') ||
    text.includes('ก่อนกำหนด')
  ) {
    return 'return_inspection';
  }
  return 'new_contract';
}

function getCaseTypeAccent(caseType?: string | null) {
  const kind = classifyCaseType(caseType);
  if (kind === 'renew') {
    return {
      kind,
      label: caseType?.trim() || 'ต่อสัญญา',
      borderLeftClass: 'border-l-4 border-l-sky-500',
      badgeClass: 'bg-sky-100 text-sky-900 border border-sky-300',
      tableCellClass: 'bg-sky-50/90 text-sky-950',
    };
  }
  if (kind === 'return_inspection') {
    return {
      kind,
      label: caseType?.trim() || 'ตรวจห้อง / คืนห้อง',
      borderLeftClass: 'border-l-4 border-l-pink-500',
      badgeClass: 'bg-pink-100 text-pink-900 border border-pink-300',
      tableCellClass: 'bg-pink-50/90 text-pink-950',
    };
  }
  return {
    kind,
    label: caseType?.trim() || 'ทำสัญญาใหม่',
    borderLeftClass: 'border-l-4 border-l-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-900 border border-emerald-200',
    tableCellClass: 'bg-emerald-50/75 text-emerald-950',
  };
}

function getStatusDotColor(item: Appointment): {
  dotClass: string;
  label: string;
} {
  const rawDoc = String(item.doc_status || '').trim();
  const rawMain = String(item.status || '').trim().toLowerCase();
  const isDone =
    rawDoc.includes('เรียบร้อย') ||
    rawDoc.includes('เสร็จสิ้น') ||
    rawMain === 'completed';

  if (isDone) {
    return { dotClass: 'bg-emerald-500', label: 'เสร็จสิ้น' };
  }

  const hasOfficer = Boolean(item.field_officer && item.field_officer.trim());
  if (hasOfficer) {
    return { dotClass: 'bg-sky-500', label: 'จ่ายงานแล้ว' };
  }

  return { dotClass: 'bg-amber-400', label: 'รอจัดคน' };
}

function formatFullThaiDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [y, m, d] = parts;
  const monthName = THAI_MONTHS[m - 1] || String(m);
  const buddhistYear = y < 2400 ? y + 543 : y;
  return `${d} ${monthName} ${buddhistYear}`;
}

function formatThaiWeekday(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '-';
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return THAI_WEEKDAYS[dt.getDay()] || '-';
}

function resolveSigningStatus(item: Appointment, todayIso: string): string {
  const rawDoc = String(item.doc_status || '').trim();
  const rawMain = String(item.status || '').trim().toLowerCase();
  const apptDate = String(item.date || '').trim();

  const isFutureDate = Boolean(apptDate && todayIso && apptDate > todayIso);
  const explicitlyCompleted =
    rawDoc.includes('เรียบร้อย') ||
    rawDoc.includes('เสร็จสิ้น') ||
    rawMain === 'completed';

  if (rawDoc.includes('ยกเลิก') || rawMain === 'cancelled') {
    return 'ยกเลิก';
  }

  if (explicitlyCompleted && !isFutureDate) {
    return rawDoc || 'ทำสัญญาเรียบร้อย';
  }

  if (isFutureDate) {
    return `รอทำสัญญาตามวันนัด (${formatFullThaiDate(apptDate)})`;
  }

  if (rawDoc && !explicitlyCompleted) {
    return rawDoc;
  }

  return 'รอดำเนินการ / รออัปเดตจากภาคสนาม';
}

function buildSummaryCardData(item: Appointment, todayIso: string) {
  const notes = item.notes || '';
  const slotText =
    item.time_slot || (item.time ? item.time.slice(0, 5) : '-');
  const exactTimeText = extractExactAppointmentTime(item);

  const teamText =
    item.case_type ||
    (notes.includes('ต่อสัญญาเช่า')
      ? 'ต่อสัญญาเช่า'
      : notes.includes('ทำสัญญาเช่า')
      ? 'ทำสัญญาใหม่'
      : '-');

  const roomDetailFromNote =
    extractNoteTag(notes, ['ห้อง']) ||
    (notes.split('\n')[0] || '').replace(/\[[^\]]+\]/g, '').trim();
  const roomParts = [
    item.room_no ? `ห้อง ${item.room_no}` : '',
    item.floor ? `ชั้น ${item.floor}` : '',
    !item.room_no && roomDetailFromNote ? roomDetailFromNote : '',
  ].filter(Boolean);
  const roomDisplay = roomParts.join(' ') || '-';

  const meetingFromNote = extractNoteTag(notes, ['พบ']);
  const partyPair = [item.tenant_name, item.owner_name]
    .filter(Boolean)
    .join(' + ');
  const lesseeLessorDisplay = meetingFromNote || partyPair || '-';

  const pickupLocationText = getFieldReportedPickupLocation(item);
  const docReturnLocationText = getDocumentReturnLocation(item);
  const equipmentPickupText = getEquipmentPickupLocation(item);
  const equipmentReturnText = getEquipmentReturnLocation(item);
  const meetingContacts = getMeetingContacts(item);
  const agNoteText = extractAgNote(item);
  const assigneeBase = cleanFieldOfficerName(item.field_officer);
  const signingStatusDisplay = resolveSigningStatus(item, todayIso);
  const caseAccent = getCaseTypeAccent(item.case_type);
  const statusDot = getStatusDotColor(item);
  const isInspectionOrReturn = caseAccent.kind === 'return_inspection';

  return {
    weekdayText: formatThaiWeekday(item.date),
    fullDateText: formatFullThaiDate(item.date),
    slotText,
    exactTimeText,
    projectDisplay: item.project_name || '-',
    teamDisplay: teamText,
    roomDisplay,
    lesseeLessorDisplay,
    agentDisplay: item.agent_name || '-',
    assigneeBase,
    pickupLocationText,
    docReturnLocationText,
    equipmentPickupText,
    equipmentReturnText,
    meetingContacts,
    agNoteText,
    signingStatusDisplay,
    caseAccent,
    statusDot,
    isInspectionOrReturn,
  };
}

function BHubConnectLogo({ compact = false }: { compact?: boolean }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex items-center gap-3 select-none">
      <div className="w-11 h-11 rounded-full overflow-hidden bg-white shadow-md shadow-sky-950/50 border border-amber-300/60 shrink-0 flex items-center justify-center">
        {!imgFailed ? (
          <img
            src="/bhub-logo.jpeg"
            alt="BHub Connect Logo"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover scale-[1.13] object-center"
          />
        ) : (
          <span className="font-black text-lg text-[#062d47]">B</span>
        )}
      </div>

      {!compact && (
        <div className="min-w-0">
          <div className="flex items-baseline gap-1 leading-none">
            <span className="font-extrabold text-base tracking-tight text-white">
              BHub
            </span>
            <span className="font-bold text-sm tracking-tight text-sky-300">
              Connect
            </span>
          </div>
          <div className="text-[9.5px] font-bold tracking-widest uppercase text-amber-300/95 mt-1 truncate">
            AG &amp; BHUB TEAM
          </div>
        </div>
      )}
    </div>
  );
}

export default function CalendarPage() {
  const [currentUser, setCurrentUser] = useState<{
    name: string;
    email: string;
    role: string;
  }>({ name: 'YADA', email: '', role: 'superadmin' });

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [availabilities, setAvailabilities] = useState<OfficerAvailability[]>([]);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [todayStr, setTodayStr] = useState('');
  const [currentYear, setCurrentYear] = useState(2026);
  const [currentMonth, setCurrentMonth] = useState(11);
  const [selectedDate, setSelectedDate] = useState('');
  const [caseFilter, setCaseFilter] = useState<CaseFilterType>('ALL');

  const [docPickupSelection, setDocPickupSelection] = useState<Record<string, string>>({});
  const [docPickupError, setDocPickupError] = useState<Record<string, string>>({});
  const [savingDocPickupId, setSavingDocPickupId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = now.getMonth();
    const dd = String(now.getDate()).padStart(2, '0');
    const formattedToday = `${yyyy}-${String(mm + 1).padStart(2, '0')}-${dd}`;

    setTodayStr(formattedToday);
    setCurrentYear(yyyy);
    setCurrentMonth(mm);
    setSelectedDate(formattedToday);

    loadCalendarData();
  }, []);

  async function loadCalendarData() {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: profile } = await supabase
          .from('users')
          .select('name, full_name, email, role')
          .eq('id', user.id)
          .maybeSingle();

        const resolvedName =
          profile?.full_name ||
          profile?.name ||
          user.email?.split('@')[0] ||
          'YADA';

        setCurrentUser({
          name: resolvedName,
          email: profile?.email || user.email || '',
          role: profile?.role || 'superadmin',
        });
      }

      const { data: apptData, error: apptError } = await supabase
        .from('appointments')
        .select('*')
        .order('date', { ascending: true })
        .order('time', { ascending: true });

      if (!apptError && apptData) {
        const rows = apptData as Appointment[];
        setAppointments(rows);

        const initialDocMap: Record<string, string> = {};
        rows.forEach((r) => {
          const existing = getFieldReportedPickupLocation(r);
          if (existing && !existing.includes('รอภาคสนามแจ้ง')) {
            initialDocMap[r.id] = existing;
          }
        });
        setDocPickupSelection(initialDocMap);
      }

      const { data: availData } = await supabase
        .from('officer_availability')
        .select('*');

      if (availData) {
        setAvailabilities(availData as OfficerAvailability[]);
      }
    } catch (err) {
      console.error('Error loading calendar:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveMandatoryDocPickup(item: Appointment) {
    const chosen = (docPickupSelection[item.id] || '').trim();
    if (!chosen) {
      setDocPickupError((prev) => ({
        ...prev,
        [item.id]: 'กรุณาเลือกจุดรับเอกสารก่อนบันทึก',
      }));
      return;
    }

    setDocPickupError((prev) => ({ ...prev, [item.id]: '' }));
    setSavingDocPickupId(item.id);

    try {
      const cleanedNotes = String(item.notes || '')
        .replace(/\n?\[จุดรับเอกสาร:\s*[^\]]+\]/g, '')
        .trim();
      const nextNotes = `${cleanedNotes}\n[จุดรับเอกสาร: ${chosen}]`.trim();

      const { error } = await supabase
        .from('appointments')
        .update({
          doc_pickup_location: chosen,
          pickup_location: chosen,
          notes: nextNotes,
        })
        .eq('id', item.id);

      if (error) {
        const fallback = await supabase
          .from('appointments')
          .update({ notes: nextNotes })
          .eq('id', item.id);
        if (fallback.error) throw fallback.error;
      }

      setAppointments((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? {
                ...row,
                doc_pickup_location: chosen,
                pickup_location: chosen,
                notes: nextNotes,
              }
            : row
        )
      );
    } catch (err: any) {
      setDocPickupError((prev) => ({
        ...prev,
        [item.id]: err?.message || 'บันทึกจุดรับเอกสารไม่สำเร็จ',
      }));
    } finally {
      setSavingDocPickupId(null);
    }
  }

  function handleCopyPhone(id: string, phone: string) {
    if (!phone) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(phone);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    window.location.href = '/login';
  }

  function prevMonth() {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  }

  function goToToday() {
    if (!todayStr) return;
    const parts = todayStr.split('-').map(Number);
    if (parts.length === 3 && !parts.some(Number.isNaN)) {
      setCurrentYear(parts[0]);
      setCurrentMonth(parts[1] - 1);
    }
    setSelectedDate(todayStr);
  }

  function formatDisplayDate(dateStr?: string | null) {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${Number(parts[0]) + 543}`;
  }

  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const calendarCells: Array<{ day: number | null; dateStr: string | null }> =
    [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    calendarCells.push({ day: null, dateStr: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(
      2,
      '0'
    )}-${String(d).padStart(2, '0')}`;
    calendarCells.push({ day: d, dateStr });
  }

  const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(
    2,
    '0'
  )}`;

  const caseFilteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (caseFilter === 'ALL') return true;
      return classifyCaseType(a.case_type) === caseFilter;
    });
  }, [appointments, caseFilter]);

  const monthlyAppointments = caseFilteredAppointments.filter(
    (a) => a.date && a.date.startsWith(monthPrefix) && a.status !== 'cancelled'
  );
  const monthlyUnassignedCount = monthlyAppointments.filter(
    (a) => !a.field_officer || a.field_officer.trim() === ''
  ).length;

  const selectedDayAppointments = selectedDate
    ? caseFilteredAppointments.filter((a) => a.date === selectedDate)
    : [];

  const selectedDayOfficers = selectedDate
    ? availabilities.filter((av) => av.available_date === selectedDate)
    : [];

  const isSuperadmin =
    currentUser.role === 'superadmin' || currentUser.role === 'admin';
  const userInitial = (currentUser.name || 'Y').charAt(0).toUpperCase();
  const displayRole = ROLE_LABELS[currentUser.role] || currentUser.role;

  return (
    <div
      className="min-h-screen flex bg-[#eef5fa] text-slate-900"
      suppressHydrationWarning
    >
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/60 z-30 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-gradient-to-b from-[#041f33] via-[#062d47] to-[#031726] text-white flex flex-col justify-between transition-transform duration-200 shrink-0 border-r border-sky-400/15 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-4 flex items-center justify-between border-b border-sky-400/15">
            <BHubConnectLogo />
          </div>

          <nav className="px-3.5 py-5 space-y-6">
            <div>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-sky-300/65 mb-2">
                งานทำสัญญาและคิวงาน
              </p>
              <div className="space-y-1">
                <a
                  href="/"
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white text-xs font-medium transition-colors"
                >
                  <svg
                    className="w-4 h-4 text-sky-300"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
                    />
                  </svg>
                  ภาพรวมคิวทำสัญญา
                </a>

                <a
                  href="/booking"
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white text-xs font-medium transition-colors"
                >
                  <span className="text-amber-300 font-bold">+</span>
                  ลงคิวทำสัญญาใหม่
                </a>

                <a
                  href="/calendar"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500/25 via-cyan-400/15 to-amber-400/10 border border-sky-400/35 text-white font-bold text-xs shadow-xs"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-amber-400 shadow-xs shadow-amber-400" />
                    ปฏิทินนัดหมายรวม
                  </span>
                </a>
              </div>
            </div>

            <div>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-sky-300/65 mb-2">
                ทีมภาคสนาม BHub
              </p>
              <div className="space-y-1">
                <a
                  href="/availability"
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white text-xs font-medium transition-colors"
                >
                  <svg
                    className="w-4 h-4 text-amber-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
                    />
                  </svg>
                  ลงตารางวันว่างทีมงาน
                </a>
              </div>
            </div>

            {isSuperadmin && (
              <div>
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-sky-300/65 mb-2">
                  ทีมและหลังบ้าน
                </p>
                <div className="space-y-1">
                  <a
                    href="/users"
                    className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white text-xs font-medium transition-colors"
                  >
                    <svg
                      className="w-4 h-4 text-sky-300"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                      />
                    </svg>
                    จัดการข้อมูลสมาชิก &amp; สิทธิ์
                  </a>
                </div>
              </div>
            )}
          </nav>
        </div>

        <div className="p-4 border-t border-sky-400/15 bg-[#02121d]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-400 to-amber-400 text-[#041f33] flex items-center justify-center font-extrabold text-sm shrink-0">
                {userInitial}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">
                  {currentUser.name}
                </p>
                <p className="text-[11px] text-amber-300 font-semibold truncate">
                  {displayRole}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              title="ออกจากระบบ"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-sky-900/10 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>

            <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500">
              <span className="font-bold text-[#07395a]">BHub Connect</span>
              <span>›</span>
              <span className="font-semibold text-slate-900">
                ปฏิทินนัดหมายรวม (Contract Calendar)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="/"
              className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-50 text-[#07395a] border border-sky-200 hover:bg-sky-100 transition-colors"
            >
              ดูแบบตารางรวม
            </a>
            <a
              href="/booking"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-sm shadow-amber-500/20 transition-all"
            >
              <span>+ ลงคิวทำสัญญาใหม่</span>
            </a>
          </div>
        </header>

        <main className="p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Hero Header */}
          <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#031929] via-[#063250] to-[#094c75] text-white shadow-md border border-sky-500/20 p-6 sm:p-7">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-400/15 border border-sky-300/30 text-[11px] font-bold tracking-wider uppercase text-sky-200">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span>BHUB ADMIN SCHEDULE OVERVIEW</span>
                  <span className="text-amber-300">•</span>
                  <span>AG &amp; BHUB TEAM</span>
                </div>

                <h1 className="text-xl sm:text-2xl font-bold mt-2.5 tracking-tight">
                  ปฏิทินคิวออกทำสัญญา ตรวจห้อง และตารางคนว่าง BHub
                </h1>
                <p className="text-xs sm:text-sm text-sky-100/85 mt-1">
                  ตรวจเช็กเวลานัดจริง จุดรับเอกสารที่ภาคสนามแจ้ง จุดส่งมอบ/เก็บเอกสาร และจุดคืนอุปกรณ์สำหรับงานตรวจห้อง/คืนห้อง
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="px-4 py-3 rounded-xl bg-white/10 border border-sky-300/20 text-center">
                  <p className="text-[11px] text-sky-200">คิวเดือนนี้</p>
                  <p className="text-xl font-extrabold text-white mt-0.5">
                    {monthlyAppointments.length}
                  </p>
                </div>
                <div className="px-4 py-3 rounded-xl bg-amber-400/15 border border-amber-300/30 text-center">
                  <p className="text-[11px] text-amber-200">รอจ่ายงาน</p>
                  <p className="text-xl font-extrabold text-amber-300 mt-0.5">
                    {monthlyUnassignedCount}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* ตัวกรองประเภทเคสบนหน้าปฏิทิน */}
          <div className="bg-white rounded-2xl border border-sky-900/10 px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700 mr-1">
                กรองประเภทเคส:
              </span>

              <button
                type="button"
                onClick={() => setCaseFilter('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  caseFilter === 'ALL'
                    ? 'bg-[#063250] text-white border-[#063250]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                ทั้งหมด ({appointments.filter((a) => a.status !== 'cancelled').length})
              </button>

              <button
                type="button"
                onClick={() => setCaseFilter('new_contract')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  caseFilter === 'new_contract'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                สัญญาใหม่
              </button>

              <button
                type="button"
                onClick={() => setCaseFilter('renew')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  caseFilter === 'renew'
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100'
                }`}
              >
                ต่อสัญญา
              </button>

              <button
                type="button"
                onClick={() => setCaseFilter('return_inspection')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  caseFilter === 'return_inspection'
                    ? 'bg-pink-600 text-white border-pink-600'
                    : 'bg-pink-50 text-pink-900 border-pink-200 hover:bg-pink-100'
                }`}
              >
                คืนห้อง / ตรวจห้อง
              </button>
            </div>

            {caseFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setCaseFilter('ALL')}
                className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
              >
                ล้างตัวกรอง ✕
              </button>
            )}
          </div>

          {/* Calendar + Day Detail Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Calendar Grid (8 cols) */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-sky-900/10 shadow-xs overflow-hidden">
              <div className="px-5 py-4 bg-[#f3f8fc] border-b border-sky-900/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={prevMonth}
                    className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-sky-50 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    ‹
                  </button>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#041f33] px-2">
                    {THAI_MONTHS[currentMonth]} {currentYear + 543}
                  </h2>
                  <button
                    type="button"
                    onClick={nextMonth}
                    className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-sky-50 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    ›
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={goToToday}
                    className="px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs font-bold text-[#07395a] hover:bg-sky-50 cursor-pointer"
                  >
                    วันนี้
                  </button>
                </div>
              </div>

              <div className="px-5 py-2.5 bg-slate-50/90 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-3 font-semibold text-slate-700">
                  <span className="text-slate-500">จุดสีสถานะ:</span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    รอจัดคน
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                    จ่ายงานแล้ว
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    เสร็จสิ้น
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 font-semibold">
                  <span className="text-slate-500">ประเภทเคส:</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border-l-2 border-l-emerald-500">
                    สัญญาใหม่ (เขียวมินต์)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 border-l-2 border-l-sky-500">
                    ต่อสัญญา (สีฟ้า)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-pink-100 text-pink-900 border-l-2 border-l-pink-500">
                    คืนห้อง/ตรวจห้อง (สีชมพู)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/70">
                {WEEKDAYS.map((dayName, idx) => (
                  <div
                    key={dayName}
                    className={`py-2.5 text-center text-xs font-bold ${
                      idx === 0
                        ? 'text-red-500'
                        : idx === 6
                        ? 'text-sky-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {dayName}
                  </div>
                ))}
              </div>

              {loading ? (
                <div className="py-20 text-center text-xs text-slate-400">
                  กำลังโหลดข้อมูลปฏิทินนัดหมาย...
                </div>
              ) : (
                <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
                  {calendarCells.map((cell, index) => {
                    if (!cell.day || !cell.dateStr) {
                      return (
                        <div
                          key={`empty-${index}`}
                          className="min-h-[96px] sm:min-h-[112px] bg-slate-50/40"
                        />
                      );
                    }

                    const dayAppts = caseFilteredAppointments.filter(
                      (a) => a.date === cell.dateStr && a.status !== 'cancelled'
                    );
                    const dayOfficers = availabilities.filter(
                      (av) => av.available_date === cell.dateStr
                    );
                    const isToday = Boolean(todayStr && cell.dateStr === todayStr);
                    const isSelected = cell.dateStr === selectedDate;

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => setSelectedDate(cell.dateStr!)}
                        className={`min-h-[96px] sm:min-h-[112px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-sky-50/90 ring-2 ring-inset ring-sky-500'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="w-full flex items-center justify-between">
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                              isToday
                                ? 'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-xs'
                                : isSelected
                                ? 'bg-[#063250] text-white'
                                : 'text-slate-700'
                            }`}
                          >
                            {cell.day}
                          </span>

                          {dayOfficers.length > 0 && (
                            <span
                              title={`มีเจ้าหน้าที่ว่าง ${dayOfficers.length} คน`}
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
                            >
                              ว่าง {dayOfficers.length}
                            </span>
                          )}
                        </div>

                        <div className="w-full space-y-1 mt-1.5">
                          {dayAppts.slice(0, 2).map((appt) => {
                            const statusDot = getStatusDotColor(appt);
                            const caseAccent = getCaseTypeAccent(appt.case_type);
                            const exactTime = extractExactAppointmentTime(appt);

                            const rowToneClass =
                              caseAccent.kind === 'renew'
                                ? 'bg-sky-50/90 text-sky-950 border-sky-200'
                                : caseAccent.kind === 'return_inspection'
                                ? 'bg-pink-50/90 text-pink-950 border-pink-200'
                                : 'bg-emerald-50/85 text-emerald-950 border-emerald-200';

                            return (
                              <div
                                key={appt.id}
                                title={`${statusDot.label} • ${caseAccent.label}`}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold truncate border flex items-center gap-1 ${rowToneClass} ${caseAccent.borderLeftClass}`}
                              >
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${statusDot.dotClass}`}
                                />
                                <span className="truncate">
                                  {exactTime || (appt.time || '').slice(0, 5)}{' '}
                                  {appt.project_name || 'ไม่ระบุโครงการ'}
                                </span>
                              </div>
                            );
                          })}

                          {dayAppts.length > 2 && (
                            <div className="text-[10px] font-bold text-sky-700 pl-1">
                              + อีก {dayAppts.length - 2} คิว
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Selected Day Details (4 cols) */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-sky-900/10 shadow-xs overflow-hidden sticky top-20">
              <div className="px-5 py-4 bg-gradient-to-r from-[#041f33] to-[#07395a] text-white">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  DAILY SCHEDULE DETAIL
                </span>
                <h3 className="text-base font-bold mt-0.5">
                  รายละเอียดวันที่ {formatDisplayDate(selectedDate)}
                </h3>
                <p className="text-[11px] text-sky-200 mt-0.5">
                  พบ {selectedDayAppointments.length} คิวนัดหมาย • ทีม BHub ว่าง{' '}
                  {selectedDayOfficers.length} คน
                </p>
              </div>

              <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
                <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-200/80">
                  <p className="text-xs font-bold text-[#041f33] mb-2">
                    ทีมภาคสนาม BHub ที่ลงวันว่าง:
                  </p>
                  {selectedDayOfficers.length === 0 ? (
                    <p className="text-[11px] text-amber-700">
                      ยังไม่มีเจ้าหน้าที่ลงวันว่างในวันนี้
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedDayOfficers.map((av) => {
                        const evalStatus = evaluateOfficerForDay(
                          av.officer_name,
                          selectedDayAppointments
                        );

                        const badgeStyle = !evalStatus.allowed
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : evalStatus.reasonType === 'same_project' ||
                            evalStatus.reasonType === 'within_5km'
                          ? 'bg-amber-50 text-amber-800 border-amber-300'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200';

                        return (
                          <span
                            key={av.id}
                            title={evalStatus.badgeText}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-[11px] font-semibold text-[#062d47]"
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                !evalStatus.allowed
                                  ? 'bg-rose-500'
                                  : 'bg-emerald-500'
                              }`}
                            />
                            <span>{av.officer_name}</span>
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${badgeStyle}`}
                            >
                              {evalStatus.badgeText}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {selectedDayAppointments.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <p className="text-xs text-slate-400">
                      ยังไม่มีคิวในวันที่เลือก
                    </p>
                    <a
                      href="/booking"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition-colors"
                    >
                      + ลงคิววันนี้เลย
                    </a>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {selectedDayAppointments.map((item) => {
                      const isCancelled =
                        item.doc_status === 'ยกเลิก' ||
                        item.status === 'cancelled';
                      const summary = buildSummaryCardData(item, todayStr);
                      const chosenDocPickup = docPickupSelection[item.id] || '';
                      const docErr = docPickupError[item.id] || '';

                      return (
                        <div
                          key={item.id}
                          className={`p-4 rounded-xl border space-y-3 ${
                            isCancelled
                              ? 'bg-slate-50 border-slate-200 opacity-60'
                              : 'bg-white border-sky-900/15 shadow-2xs'
                          } ${summary.caseAccent.borderLeftClass}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 text-[11px] font-bold">
                              <span
                                className={`w-2 h-2 rounded-full ${summary.statusDot.dotClass}`}
                              />
                              {summary.statusDot.label}
                            </span>

                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${summary.caseAccent.badgeClass}`}
                            >
                              {summary.caseAccent.label}
                            </span>
                          </div>

                          <div className="overflow-hidden rounded-lg border border-slate-300 text-xs">
                            <table className="w-full border-collapse text-center">
                              <tbody>
                                <tr>
                                  <th className="w-28 px-2 py-1.5 bg-[#8f644b] text-white font-bold border border-slate-300">
                                    Date
                                  </th>
                                  <td className="px-2 py-1.5 bg-[#8f644b] text-white font-bold border border-slate-300">
                                    {summary.weekdayText}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-[#8f644b] text-white font-bold border border-slate-300">
                                    Time
                                  </th>
                                  <td className="px-2 py-1.5 bg-[#8f644b] text-white font-bold border border-slate-300">
                                    {summary.fullDateText}
                                  </td>
                                </tr>
                                <tr>
                                  <td className="px-2 py-1.5 bg-amber-50 text-slate-900 font-semibold border border-slate-300">
                                    {summary.slotText}
                                  </td>
                                  <td className="px-2 py-1.5 bg-amber-50 text-slate-900 font-semibold border border-slate-300">
                                    {summary.exactTimeText
                                      ? `นัดจริง ${summary.exactTimeText} น.`
                                      : summary.slotText}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-800 font-semibold text-left border border-slate-300">
                                    Project
                                  </th>
                                  <td
                                    className={`px-2 py-1.5 font-semibold border border-slate-300 ${summary.caseAccent.tableCellClass}`}
                                  >
                                    {summary.projectDisplay}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-800 font-semibold text-left border border-slate-300">
                                    Team
                                  </th>
                                  <td
                                    className={`px-2 py-1.5 font-semibold border border-slate-300 ${summary.caseAccent.tableCellClass}`}
                                  >
                                    {summary.teamDisplay}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-800 font-semibold text-left border border-slate-300">
                                    Room No.
                                  </th>
                                  <td
                                    className={`px-2 py-1.5 font-semibold border border-slate-300 ${summary.caseAccent.tableCellClass}`}
                                  >
                                    {summary.roomDisplay}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-800 font-semibold text-left border border-slate-300">
                                    Lessee / Lessor
                                  </th>
                                  <td
                                    className={`px-2 py-1.5 font-semibold border border-slate-300 ${summary.caseAccent.tableCellClass}`}
                                  >
                                    {summary.lesseeLessorDisplay}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-800 font-semibold text-left border border-slate-300">
                                    AGENT Name
                                  </th>
                                  <td
                                    className={`px-2 py-1.5 font-semibold border border-slate-300 ${summary.caseAccent.tableCellClass}`}
                                  >
                                    {summary.agentDisplay}
                                  </td>
                                </tr>
                                <tr>
                                  <th className="px-2 py-1.5 bg-white text-slate-800 font-semibold text-left border border-slate-300">
                                    ผู้รับผิดชอบ
                                  </th>
                                  <td className="px-2 py-1.5 bg-amber-50 text-slate-900 font-semibold border border-slate-300">
                                    {summary.assigneeBase}
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/90 space-y-2.5 text-xs">
                            <div className="space-y-1.5">
                              <div className="font-semibold text-slate-800">
                                เบอร์โทรผู้พบในวันที่ทำเคส:
                              </div>
                              {summary.meetingContacts.length === 0 ? (
                                <div className="text-slate-500">ไม่ระบุเบอร์โทร</div>
                              ) : (
                                <div className="space-y-1">
                                  {summary.meetingContacts.map((c, idx) => (
                                    <div
                                      key={`${c.roleLabel}-${c.phone}-${idx}`}
                                      className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200"
                                    >
                                      <span className="text-[11px] font-semibold text-slate-700">
                                        {c.roleLabel}
                                        {c.isPrimary ? ' (หลัก):' : ':'}{' '}
                                        <a
                                          href={`tel:${c.telHref}`}
                                          className={`font-bold hover:underline ${
                                            c.isPrimary ? 'text-sky-700' : 'text-slate-800'
                                          }`}
                                        >
                                          {c.phone}
                                        </a>
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleCopyPhone(`${item.id}-${idx}`, c.phone)}
                                        className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 hover:bg-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer shrink-0"
                                      >
                                        {copiedId === `${item.id}-${idx}` ? 'คัดลอกแล้ว' : 'คัดลอก'}
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="border-t border-slate-200 pt-2">
                              <span className="font-semibold text-slate-800">
                                หมายเหตุที่ AG ระบุ:{' '}
                              </span>
                              <span className="text-slate-700">
                                {summary.agNoteText || 'ไม่มีหมายเหตุ'}
                              </span>
                            </div>

                            {/* แสดงจุดรับเอกสารที่ภาคสนามแจ้งไว้ */}
                            <div className="flex items-start justify-between gap-2 border-t border-slate-200 pt-2">
                              <span className="font-semibold text-slate-800 shrink-0">
                                จุดรับเอกสาร (ภาคสนามแจ้ง):
                              </span>
                              <span className="font-bold text-[#041f33] text-right">
                                {summary.pickupLocationText || 'ยังไม่ระบุจุดรับเอกสาร'}
                              </span>
                            </div>

                            {summary.isInspectionOrReturn ? (
                              <>
                                {/* เคสตรวจห้อง / คืนห้อง: แสดงจุดคืนอุปกรณ์ แทนสถานะเซ็นสัญญา */}
                                <div className="flex items-start justify-between gap-2 border-t border-slate-200 pt-2">
                                  <span className="font-semibold text-pink-900 shrink-0">
                                    จุดคืนอุปกรณ์ (กุญแจ/คีย์การ์ด):
                                  </span>
                                  <span className="font-bold text-pink-950 text-right">
                                    {summary.equipmentReturnText ||
                                      summary.equipmentPickupText ||
                                      'ยังไม่ระบุจุดคืนอุปกรณ์'}
                                  </span>
                                </div>
                              </>
                            ) : (
                              <>
                                {/* เคสทำสัญญา / ต่อสัญญา: แสดงสถานะเซ็นสัญญา + จุดส่งมอบเอกสารหลังเซ็นเสร็จ */}
                                <div className="flex items-start justify-between gap-2 border-t border-slate-200 pt-2">
                                  <span className="font-semibold text-slate-800 shrink-0">
                                    สถานะเซ็นสัญญา:
                                  </span>
                                  <span className="font-bold text-[#041f33] text-right">
                                    {summary.signingStatusDisplay}
                                  </span>
                                </div>

                                <div className="flex items-start justify-between gap-2 border-t border-slate-200 pt-2">
                                  <span className="font-semibold text-slate-800 shrink-0">
                                    ส่งเอกสารไว้ที่ไหน (หลังเซ็น):
                                  </span>
                                  <span className="font-bold text-emerald-900 text-right">
                                    {summary.docReturnLocationText ||
                                      'รอแจ้งจุดส่งมอบเอกสาร'}
                                  </span>
                                </div>
                              </>
                            )}

                            <div className="border-t border-slate-200 pt-2.5 space-y-1.5">
                              <label className="block font-bold text-slate-800">
                                บันทึก / ยืนยันจุดรับเอกสาร{' '}
                                <span className="text-rose-600">*</span>
                              </label>
                              <div className="flex items-center gap-2">
                                <select
                                  value={chosenDocPickup}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDocPickupSelection((prev) => ({
                                      ...prev,
                                      [item.id]: val,
                                    }));
                                    if (val) {
                                      setDocPickupError((prev) => ({
                                        ...prev,
                                        [item.id]: '',
                                      }));
                                    }
                                  }}
                                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                                >
                                  <option value="">-- เลือกจุดรับเอกสาร --</option>
                                  {DOC_PICKUP_MANDATORY_OPTIONS.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={savingDocPickupId === item.id}
                                  onClick={() => handleSaveMandatoryDocPickup(item)}
                                  className="px-3 py-1.5 rounded-lg bg-[#07395a] hover:bg-[#041f33] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer shrink-0"
                                >
                                  {savingDocPickupId === item.id ? 'บันทึก...' : 'บันทึก'}
                                </button>
                              </div>
                              {docErr && (
                                <p className="text-[11px] font-semibold text-rose-600">
                                  {docErr}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
