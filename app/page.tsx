'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '../src/utils/supabase';
import NotificationBell, { BellNotificationItem } from '../src/components/NotificationBell';

interface Appointment {
  id: string;
  project_name: string;
  room_no: string;
  date: string;
  time_slot?: string;
  time?: string;
  actual_time?: string | null;
  time_confirmed?: boolean | null;
  case_type: string;
  agent_name?: string;
  ag_pc?: string | null;
  ag_fo?: string | null;
  field_officer?: string | null;
  assign_status?: string | null;
  doc_status?: string;
  status?: string;
  notes?: string;
  tracking_number?: string | null;
  inspection_file_url?: string | null;
  created_at?: string;
}

interface QueueTask {
  id: string;
  appointment_id?: string | null;
  assigned_to?: string | null;
  task_type: string;
  priority: string;
  status: string;
  notes?: string | null;
  due_date?: string | null;
  created_at: string;
}

interface UserProfile {
  id: string;
  name: string;
  email?: string;
  role: string;
  line_user_id?: string | null;
}

type NormalizedRole =
  | 'superadmin'
  | 'bhubadmin'
  | 'agent'
  | 'bhub_contract'
  | 'bhubfo';

const DASHBOARD_ALLOWED_ROLES = new Set<NormalizedRole>([
  'superadmin',
  'bhubadmin',
]);

const EXEC_REPORT_ROLES = new Set<NormalizedRole>([
  'superadmin',
  'bhubadmin',
]);

const CONTRACT_ADMIN_ROLES = new Set<NormalizedRole>([
  'superadmin',
  'bhubadmin',
  'bhub_contract',
]);

const FIELD_OFFICER_ROLES = new Set<NormalizedRole>(['bhubfo']);

function isFieldOnlyCase(caseType?: string | null, docStatus?: string | null): boolean {
  const doc = String(docStatus || '').trim();
  if (doc.includes('ไม่ผ่านฝ่ายออกสัญญา') || doc.includes('งานภาคสนาม')) {
    return true;
  }
  const c = String(caseType || '').trim();
  return /ย้ายออก|คืนห้อง|ตรวจรับห้อง|ตรวจห้อง|ดูแลหลังการเช่า/i.test(c);
}

function formatFieldDocStatusDisplay(item: Appointment, todayIso?: string): string {
  if (item.status === 'ยกเลิก') return 'ยกเลิก';
  const raw = String(item.doc_status || '').trim();
  if (raw === 'ต้องแก้ไขเอกสาร') return 'ต้องแก้ไขเอกสาร';

  const isFutureDate = Boolean(item.date && todayIso && item.date > todayIso);

  if (raw === 'ทำสัญญาเรียบร้อย' && !isFutureDate) {
    return 'ทำสัญญาเรียบร้อย';
  }
  if (isFieldOnlyCase(item.case_type, item.doc_status)) {
    if (!isFutureDate && (raw.includes('เรียบร้อย') || raw.includes('เสร็จสิ้น'))) {
      return 'ตรวจห้อง / คืนห้องเรียบร้อย';
    }
    return 'เซ็นสัญญา / รอเซ็นสัญญา';
  }
  return 'เซ็นสัญญา / รอเซ็นสัญญา';
}

function normalizeSystemRole(rawRole?: string | null): NormalizedRole {
  const r = String(rawRole || '').trim().toLowerCase();
  if (r === 'superadmin') return 'superadmin';
  if (r === 'bhubadmin' || r === 'admin' || r === 'bhub') return 'bhubadmin';
  if (
    r === 'bhub_contract' ||
    r === 'contract_admin' ||
    r === 'admin_staff' ||
    r === 'staff'
  ) {
    return 'bhub_contract';
  }
  if (r === 'bhubfo' || r === 'bhub_field' || r === 'field') return 'bhubfo';
  return 'agent';
}

function getRedirectRouteByRole(role: NormalizedRole): string | null {
  if (role === 'bhub_contract') return '/queue';
  if (role === 'bhubfo') return '/field';
  if (role === 'agent') return '/my-work';
  if (!DASHBOARD_ALLOWED_ROLES.has(role)) return '/my-work';
  return null;
}

function extractExactTimeFromAppt(item: Appointment): string {
  if (item.actual_time && String(item.actual_time).trim()) {
    return String(item.actual_time).trim();
  }
  const notes = String(item.notes || '');
  const match =
    notes.match(/\[เวลานัดจริง:\s*([^\]]+)\]/i) ||
    notes.match(/(?:เวลานัดจริง|เวลานัด|นัดเวลา|เวลาเริ่ม|Time)\s*:?\s*(\d{1,2}[:.]\d{2})/i);
  return match && match[1] ? match[1].trim().replace('.', ':') : '';
}

function isExactTimeConfirmedFromAppt(item: Appointment): boolean {
  if (typeof item.time_confirmed === 'boolean') {
    return item.time_confirmed;
  }
  const notes = String(item.notes || '');
  if (/\[สถานะเวลา:\s*รอยืนยัน/i.test(notes)) return false;
  if (/\[สถานะเวลา:\s*ยืนยันเวลานัดแล้ว\]/i.test(notes)) return true;
  return Boolean(extractExactTimeFromAppt(item));
}

function extractAdminAssigneeFromNotes(notes?: string | null): string {
  if (!notes) return '';
  const match = notes.match(/\[ธุรการรับงาน:\s*([^\]]+)\]/);
  return match ? match[1].trim() : '';
}

function extractTrackingFromNotes(notes?: string | null): string {
  if (!notes) return '';
  const match = notes.match(/เลขพัสดุไปรษณีย์:\s*([^|•\]]+)/i);
  return match ? match[1].trim() : '';
}

function extractInspectionFromNotes(notes?: string | null): string {
  if (!notes) return '';
  const match = notes.match(/ไฟล์ตรวจห้อง:\s*([^|•\]]+)/i);
  return match ? match[1].trim() : '';
}

function extractAgUpdateFromNotes(notes?: string | null): string {
  if (!notes) return '';
  const match = notes.match(/\[AG (?:แก้ไขเสร็จแล้ว|ประสานงานต่อโดย)[^\]]+\]/);
  return match ? match[0].replace(/^\[|\]$/g, '').trim() : '';
}

function upsertAdminAssigneeTag(notes: string | undefined | null, adminName: string): string {
  const cleaned = String(notes || '')
    .replace(/\n?\[ธุรการรับงาน:\s*[^\]]+\]/g, '')
    .trim();
  if (!adminName) return cleaned;
  const tag = `[ธุรการรับงาน: ${adminName}]`;
  return cleaned ? `${cleaned}\n${tag}` : tag;
}

export default function DashboardPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [queueTasks, setQueueTasks] = useState<QueueTask[]>([]);
  const [officers, setOfficers] = useState<UserProfile[]>([]);
  const [adminStaff, setAdminStaff] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [todayStr, setTodayStr] = useState('');

  const [unlockedRowIds, setUnlockedRowIds] = useState<Record<string, boolean>>({});

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');

  const [editingItem, setEditingItem] = useState<Appointment | null>(null);
  const [editProjectName, setEditProjectName] = useState('');
  const [editRoomNo, setEditRoomNo] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTimeSlot, setEditTimeSlot] = useState('');
  const [editActualTime, setEditActualTime] = useState('');
  const [editTimeConfirmed, setEditTimeConfirmed] = useState(true);
  const [editCaseType, setEditCaseType] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    setTodayStr(`${yyyy}-${mm}-${dd}`);
  }, []);

  function toggleRowLock(rowId: string) {
    setUnlockedRowIds((prev) => ({
      ...prev,
      [rowId]: !prev[rowId],
    }));
  }

  async function sendLineNotify(message: string, to?: string | null) {
    try {
      const payload: { message: string; to?: string } = { message };
      if (to && to.trim()) {
        payload.to = to.trim();
      }

      const res = await fetch('/api/line/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        console.warn('LINE notify warning:', await res.text());
      }
    } catch (err) {
      console.error('LINE notify error:', err);
    }
  }

  function getOfficerLineId(officerName?: string | null): string | null {
    if (!officerName) return null;
    const found =
      officers.find((o) => o.name === officerName) ||
      adminStaff.find((a) => a.name === officerName);
    return found?.line_user_id || null;
  }

  function formatDisplayDate(dateStr?: string | null) {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  useEffect(() => {
    loadDashboardData();
  }, []);

  async function loadDashboardData() {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setIsRedirecting(true);
        router.replace('/login');
        return;
      }

      const { data: profile } = await supabase
        .from('users')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      const effectiveRoleRaw =
        profile?.role ?? user.user_metadata?.role ?? 'agent';
      const normalizedRole = normalizeSystemRole(effectiveRoleRaw);
      const targetRoute = getRedirectRouteByRole(normalizedRole);

      if (targetRoute) {
        setIsRedirecting(true);
        router.replace(targetRoute);
        return;
      }

      const resolvedProfile: UserProfile = {
        id: user.id,
        name:
          profile?.full_name ||
          profile?.name ||
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email?.split('@')[0] ||
          'ผู้ใช้งาน',
        email: user.email,
        role: normalizedRole,
        line_user_id: profile?.line_user_id || null,
      };

      setCurrentUser(resolvedProfile);

      const [{ data: apptData, error: apptError }, { data: taskData }] = await Promise.all([
        supabase.from('appointments').select('*').order('date', { ascending: true }),
        supabase.from('task_queue').select('*').order('created_at', { ascending: false }),
      ]);

      if (!apptError && apptData) {
        setAppointments(apptData);
      }

      if (taskData) {
        setQueueTasks(taskData);
      }

      const { data: userData } = await supabase
        .from('users')
        .select('*')
        .order('name', { ascending: true });

      const { data: availData } = await supabase
        .from('officer_availability')
        .select('*');

      const fieldMap = new Map<string, UserProfile>();
      const adminMap = new Map<string, UserProfile>();

      if (userData) {
        userData.forEach((u: any) => {
          if (!u.name) return;
          const cleanName = u.name.trim();
          const r = normalizeSystemRole(u.role);

          const userObj: UserProfile = {
            id: u.id,
            name: cleanName,
            email: u.email,
            role: r,
            line_user_id: u.line_user_id || null,
          };

          if (CONTRACT_ADMIN_ROLES.has(r)) {
            adminMap.set(cleanName, userObj);
          }

          if (FIELD_OFFICER_ROLES.has(r)) {
            fieldMap.set(cleanName, userObj);
          }
        });
      }

      if (availData) {
        availData.forEach((a: any, idx: number) => {
          const rawName =
            a.officer_name || a.name || a.full_name || a.staff_name || a.user_name || '';
          const cleanName = String(rawName).trim();
          if (cleanName && !fieldMap.has(cleanName)) {
            fieldMap.set(cleanName, {
              id: a.officer_id || a.user_id || `avail-${idx}-${cleanName}`,
              name: cleanName,
              role: 'bhubfo',
              line_user_id: null,
            });
          }
        });
      }

      setOfficers(Array.from(fieldMap.values()));
      setAdminStaff(Array.from(adminMap.values()));
    } catch (err) {
      console.error('Error loading dashboard:', err);
    } finally {
      setLoading(false);
    }
  }

  const canViewExecReports = useMemo(() => {
    const r = normalizeSystemRole(currentUser?.role);
    return EXEC_REPORT_ROLES.has(r);
  }, [currentUser]);

  function getAssignedAdminName(item: Appointment): string {
    if (isFieldOnlyCase(item.case_type, item.doc_status)) return '';
    const linkedTask = queueTasks.find((t) => t.appointment_id === item.id);
    if (linkedTask?.assigned_to) {
      const matchedUser =
        adminStaff.find((u) => u.id === linkedTask.assigned_to) ||
        officers.find((u) => u.id === linkedTask.assigned_to);
      if (matchedUser?.name) return matchedUser.name;
    }
    return extractAdminAssigneeFromNotes(item.notes);
  }

  const adminBellItems = useMemo<BellNotificationItem[]>(() => {
    const items: BellNotificationItem[] = [];

    appointments.forEach((item) => {
      const roomLabel = `${item.project_name || 'โครงการ'} (${item.room_no || '-'})`;
      const agReply = extractAgUpdateFromNotes(item.notes);
      const needsAdmin = !isFieldOnlyCase(item.case_type, item.doc_status);
      const hasAdmin = !needsAdmin || Boolean(getAssignedAdminName(item));
      const hasField = Boolean(item.field_officer && item.field_officer.trim());

      const resetToAllOverview = () => {
        setStatusFilter('ALL');
        setDateFilter('');
        setSearchQuery('');
      };

      if (agReply && item.status !== 'ยกเลิก') {
        items.push({
          id: `ag-reply:${item.id}:${agReply}`,
          title: `✅ ${roomLabel} — AG แจ้งอัปเดตแล้ว`,
          subtitle: `${agReply} • AG: ${item.agent_name || '-'}`,
          badgeText: 'ตอบกลับ',
          onSelect: resetToAllOverview,
        });
      } else if (item.status === 'ยกเลิก') {
        items.push({
          id: `cancelled:${item.id}:${item.date}`,
          title: `❌ ${roomLabel} — ยกเลิกเคส`,
          subtitle: `วันนัดทำสัญญาเดิม ${formatDisplayDate(item.date)} • AG: ${item.agent_name || '-'}`,
          badgeText: 'ยกเลิก',
          onSelect: resetToAllOverview,
        });
      } else if (!hasAdmin || !hasField) {
        items.push({
          id: `unassigned:${item.id}:${hasAdmin ? 'admin' : 'noAdmin'}:${hasField ? 'fo' : 'noFo'}`,
          title: `⏳ ${roomLabel} — รอรับงาน`,
          subtitle: `${!hasAdmin ? 'รอธุรการรับงาน' : ''}${!hasAdmin && !hasField ? ' • ' : ''}${
            !hasField ? 'รอภาคสนามรับงาน' : ''
          } • วันนัดทำสัญญา ${formatDisplayDate(item.date)}`,
          badgeText: 'ใหม่',
          onSelect: resetToAllOverview,
        });
      }
    });

    return items;
  }, [appointments, queueTasks, adminStaff, officers]);

  async function handleAssignAdmin(appointmentId: string, adminName: string) {
    const targetAppt = appointments.find((a) => a.id === appointmentId);
    if (!targetAppt || isFieldOnlyCase(targetAppt.case_type, targetAppt.doc_status)) return;

    const matchedAdmin =
      adminStaff.find((a) => a.name === adminName) ||
      officers.find((o) => o.name === adminName);

    const nextDocStatus = adminName
      ? targetAppt.doc_status === 'ทำสัญญาเรียบร้อย'
        ? 'ทำสัญญาเรียบร้อย'
        : 'รับงานแล้ว / กำลังออกสัญญา'
      : 'รอแอดมินยืนยันรับงาน';

    const updatedNotes = upsertAdminAssigneeTag(targetAppt.notes, adminName);

    const { error } = await supabase
      .from('appointments')
      .update({
        doc_status: nextDocStatus,
        notes: updatedNotes,
      })
      .eq('id', appointmentId);

    if (error) {
      alert('อัปเดตสถานะรับงานธุรการไม่สำเร็จ: ' + error.message);
      return;
    }

    setAppointments((prev) =>
      prev.map((item) =>
        item.id === appointmentId
          ? {
              ...item,
              doc_status: nextDocStatus,
              notes: updatedNotes,
            }
          : item
      )
    );

    const existingTask = queueTasks.find((t) => t.appointment_id === appointmentId);
    const nextQueueStatus = adminName ? 'in_progress' : 'queued';

    if (existingTask) {
      const { data: updatedTask } = await supabase
        .from('task_queue')
        .update({
          assigned_to: matchedAdmin?.id || null,
          status: nextQueueStatus,
        })
        .eq('id', existingTask.id)
        .select('*')
        .single();

      if (updatedTask) {
        setQueueTasks((prev) =>
          prev.map((t) => (t.id === existingTask.id ? updatedTask : t))
        );
      }
    } else {
      const { data: insertedTask } = await supabase
        .from('task_queue')
        .insert([
          {
            appointment_id: appointmentId,
            assigned_to: matchedAdmin?.id || null,
            task_type: 'contract_sign',
            priority: 'normal',
            status: nextQueueStatus,
            due_date: targetAppt.date || null,
            notes: `${targetAppt.project_name || '-'} ห้อง ${targetAppt.room_no || '-'} • AG: ${
              targetAppt.agent_name || '-'
            }`,
          },
        ])
        .select('*')
        .single();

      if (insertedTask) {
        setQueueTasks((prev) => [insertedTask, ...prev]);
      }
    }

    if (adminName) {
      const targetLineId = getOfficerLineId(adminName);
      await sendLineNotify(
        [
          `🗂️ ธุรการยืนยันรับงานแล้ว (BHub Connect)`,
          `ผู้รับงานธุรการ: คุณ ${adminName}`,
          `โครงการ: ${targetAppt.project_name || '-'} ห้อง ${targetAppt.room_no || '-'}`,
          `วันนัดทำสัญญา: ${formatDisplayDate(targetAppt.date)} (${
            targetAppt.time_slot || targetAppt.time || '-'
          })`,
          `เซลล์ (AG): ${targetAppt.agent_name || '-'}`,
        ].join('\n'),
        targetLineId
      );
    }
  }

  async function handleAssignOfficer(appointmentId: string, officerName: string) {
    const nextAssignStatus = officerName ? 'ยืนยันรับงานแล้ว' : 'รอรับงาน';

    const { error } = await supabase
      .from('appointments')
      .update({
        field_officer: officerName || null,
        assign_status: nextAssignStatus,
        accepted_at: officerName ? new Date().toISOString() : null,
      })
      .eq('id', appointmentId);

    if (!error) {
      setAppointments((prev) =>
        prev.map((item) =>
          item.id === appointmentId
            ? {
                ...item,
                field_officer: officerName || null,
                assign_status: nextAssignStatus,
              }
            : item
        )
      );

      if (officerName) {
        const targetAppt = appointments.find((a) => a.id === appointmentId);
        const targetLineId = getOfficerLineId(officerName);

        await sendLineNotify(
          [
            `📌 คุณ ${officerName} ได้รับมอบหมายงาน (BHub Connect)`,
            `โครงการ: ${targetAppt?.project_name || '-'} ห้อง ${targetAppt?.room_no || '-'}`,
            `วันนัดทำสัญญา: ${formatDisplayDate(targetAppt?.date)} (${
              targetAppt?.time_slot || targetAppt?.time || '-'
            })`,
            `ประเภท: ${targetAppt?.case_type || '-'}`,
            `เซลล์ (AG): ${targetAppt?.agent_name || '-'}`,
          ].join('\n'),
          targetLineId
        );
      }
    }
  }

  async function handleUpdateDocStatus(appointmentId: string, newDocStatus: string) {
    const dbDocStatus =
      newDocStatus === 'เซ็นสัญญา / รอเซ็นสัญญา'
        ? 'รับงานแล้ว / กำลังออกสัญญา'
        : newDocStatus;

    const { error } = await supabase
      .from('appointments')
      .update({ doc_status: dbDocStatus })
      .eq('id', appointmentId);

    if (!error) {
      setAppointments((prev) =>
        prev.map((item) =>
          item.id === appointmentId ? { ...item, doc_status: dbDocStatus } : item
        )
      );

      if (dbDocStatus === 'ทำสัญญาเรียบร้อย') {
        const linkedTask = queueTasks.find((t) => t.appointment_id === appointmentId);
        if (linkedTask && linkedTask.status !== 'completed') {
          await supabase
            .from('task_queue')
            .update({
              status: 'completed',
              completed_at: new Date().toISOString(),
            })
            .eq('id', linkedTask.id);

          setQueueTasks((prev) =>
            prev.map((t) => (t.id === linkedTask.id ? { ...t, status: 'completed' } : t))
          );
        }
      }

      const targetAppt = appointments.find((a) => a.id === appointmentId);
      const targetLineId = getOfficerLineId(targetAppt?.field_officer);

      await sendLineNotify(
        [
          '📄 BHub Connect: อัปเดตสถานะเอกสาร / เซ็นสัญญา',
          `โครงการ: ${targetAppt?.project_name || '-'} ห้อง ${targetAppt?.room_no || '-'}`,
          `สถานะใหม่: ${newDocStatus}`,
          `ผู้รับเคส: ${targetAppt?.field_officer || 'รอรับงาน'}`,
        ].join('\n'),
        targetLineId
      );
    }
  }

  function openEditModal(item: Appointment) {
    setEditingItem(item);
    setEditProjectName(item.project_name || '');
    setEditRoomNo(item.room_no || '');
    setEditDate(item.date || '');
    setEditTimeSlot(item.time_slot || item.time || '');
    setEditActualTime(extractExactTimeFromAppt(item));
    setEditTimeConfirmed(isExactTimeConfirmedFromAppt(item));
    setEditCaseType(item.case_type || 'ทำสัญญาเช่าใหม่ (ออกสัญญา + นัดหน้างาน)');
    setChangeReason('');
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;

    const oldSlot = editingItem.time_slot || editingItem.time || '';
    const oldActual = extractExactTimeFromAppt(editingItem);
    const cleanActual = editActualTime.trim();
    const isScheduleChanged =
      editDate !== editingItem.date ||
      editTimeSlot !== oldSlot ||
      cleanActual !== oldActual;

    if (isScheduleChanged && !changeReason.trim()) {
      alert('กรุณาระบุเหตุผลการเลื่อนวันนัดทำสัญญาหรือปรับเวลานัดจริงก่อนบันทึก');
      return;
    }

    setSavingEdit(true);
    try {
      const previousOfficer = editingItem.field_officer;
      const previousOfficerLineId = getOfficerLineId(previousOfficer);
      const timeStatusLabel =
        cleanActual && editTimeConfirmed
          ? 'ยืนยันเวลานัดแล้ว'
          : 'รอยืนยันเวลานัดจริง';

      const cleanedNotes = String(editingItem.notes || '')
        .replace(/\n?\[เวลานัดจริง:\s*[^\]]*\]/gi, '')
        .replace(/\n?\[สถานะเวลา:\s*[^\]]*\]/gi, '')
        .trim();

      const nextNotes = [
        cleanedNotes,
        cleanActual ? `[เวลานัดจริง: ${cleanActual}]` : '',
        `[สถานะเวลา: ${timeStatusLabel}]`,
        isScheduleChanged
          ? `[เลื่อนนัด/ยืนยันเวลาจริง: ${formatDisplayDate(editDate)} (${editTimeSlot})${
              cleanActual ? ` • นัดจริง ${cleanActual} น. (${timeStatusLabel})` : ''
            }${changeReason.trim() ? ` • เหตุผล: ${changeReason.trim()}` : ''}]`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      const updatePayload: Record<string, any> = {
        project_name: editProjectName.trim(),
        room_no: editRoomNo.trim(),
        date: editDate,
        time_slot: editTimeSlot,
        actual_time: cleanActual || null,
        time_confirmed: Boolean(cleanActual && editTimeConfirmed),
        case_type: editCaseType,
        notes: nextNotes,
      };

      if (editDate !== editingItem.date || editTimeSlot !== oldSlot) {
        updatePayload.field_officer = null;
        updatePayload.assign_status = 'รอรับงาน';
      }

      const { error } = await supabase
        .from('appointments')
        .update(updatePayload)
        .eq('id', editingItem.id);

      if (error) {
        const fallbackPayload: Record<string, any> = {
          project_name: editProjectName.trim(),
          room_no: editRoomNo.trim(),
          date: editDate,
          time_slot: editTimeSlot,
          case_type: editCaseType,
          notes: nextNotes,
        };
        if (editDate !== editingItem.date || editTimeSlot !== oldSlot) {
          fallbackPayload.field_officer = null;
          fallbackPayload.assign_status = 'รอรับงาน';
        }
        const fallbackRes = await supabase
          .from('appointments')
          .update(fallbackPayload)
          .eq('id', editingItem.id);
        if (fallbackRes.error) throw fallbackRes.error;
      }

      setAppointments((prev) =>
        prev.map((item) =>
          item.id === editingItem.id ? { ...item, ...updatePayload } : item
        )
      );

      const alertText = [
        isScheduleChanged
          ? '🔄 BHub Connect: แจ้งเลื่อนวันนัดทำสัญญา / ยืนยันเวลานัดจริง'
          : '✏️ BHub Connect: แก้ไขรายละเอียดคิวทำสัญญา',
        `โครงการ: ${editProjectName.trim()} ห้อง ${editRoomNo.trim()}`,
        `วันนัดทำสัญญา / เวลา: ${formatDisplayDate(editDate)} (${editTimeSlot})`,
        cleanActual ? `เวลานัดจริง: ${cleanActual} น. (${timeStatusLabel})` : null,
        `ประเภท: ${editCaseType}`,
        previousOfficer ? `ผู้รับเคสเดิม: ${previousOfficer}` : null,
        changeReason.trim() ? `เหตุผล: ${changeReason.trim()}` : null,
        `ผู้ดำเนินการ: ${currentUser?.name || '-'}`,
      ]
        .filter(Boolean)
        .join('\n');

      await sendLineNotify(alertText, null);

      if (previousOfficerLineId) {
        await sendLineNotify(alertText, previousOfficerLineId);
      }

      setEditingItem(null);
    } catch (err: any) {
      alert('เกิดข้อผิดพลาดในการบันทึก: ' + (err?.message || 'ไม่ทราบสาเหตุ'));
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCancelCase() {
    if (!editingItem) return;
    if (!changeReason.trim()) {
      alert('กรุณาระบุเหตุผลการยกเลิกเคส');
      return;
    }

    setSavingEdit(true);
    try {
      const previousOfficer = editingItem.field_officer;
      const previousOfficerLineId = getOfficerLineId(previousOfficer);

      const { error } = await supabase
        .from('appointments')
        .update({
          status: 'ยกเลิก',
          assign_status: 'ยกเลิก',
        })
        .eq('id', editingItem.id);

      if (error) throw error;

      const linkedTask = queueTasks.find((t) => t.appointment_id === editingItem.id);
      if (linkedTask) {
        await supabase
          .from('task_queue')
          .update({ status: 'cancelled' })
          .eq('id', linkedTask.id);

        setQueueTasks((prev) =>
          prev.map((t) => (t.id === linkedTask.id ? { ...t, status: 'cancelled' } : t))
        );
      }

      setAppointments((prev) =>
        prev.map((item) =>
          item.id === editingItem.id
            ? { ...item, status: 'ยกเลิก', assign_status: 'ยกเลิก' }
            : item
        )
      );

      const cancelText = [
        '❌ BHub Connect: แจ้งยกเลิกคิวทำสัญญา',
        `โครงการ: ${editingItem.project_name || '-'} ห้อง ${editingItem.room_no || '-'}`,
        `วันนัดทำสัญญาเดิม: ${formatDisplayDate(editingItem.date)} (${
          editingItem.time_slot || editingItem.time || '-'
        })`,
        previousOfficer ? `ผู้รับเคส: ${previousOfficer}` : null,
        `เหตุผล: ${changeReason.trim()}`,
        `ผู้ดำเนินการ: ${currentUser?.name || '-'}`,
      ]
        .filter(Boolean)
        .join('\n');

      await sendLineNotify(cancelText, null);
      if (previousOfficerLineId) {
        await sendLineNotify(cancelText, previousOfficerLineId);
      }

      setEditingItem(null);
    } catch (err: any) {
      alert('ยกเลิกเคสไม่สำเร็จ: ' + (err?.message || 'ไม่ทราบสาเหตุ'));
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  const stats = useMemo(() => {
    const active = appointments.filter((a) => a.status !== 'ยกเลิก');
    const unassigned = active.filter((a) => !a.field_officer);

    const myName = String(currentUser?.name || '').trim().toLowerCase();
    const myOpenCases = active.filter((a) => {
      if (a.doc_status === 'ทำสัญญาเรียบร้อย') return false;
      if (!myName) return false;

      const ag = String(a.agent_name || '').trim().toLowerCase();
      const pc = String(a.ag_pc || '').trim().toLowerCase();
      const fo = String(a.ag_fo || '').trim().toLowerCase();
      const field = String(a.field_officer || '').trim().toLowerCase();
      const noteText = String(a.notes || '').toLowerCase();

      return (
        ag === myName ||
        ag.includes(myName) ||
        pc.includes(myName) ||
        fo.includes(myName) ||
        field === myName ||
        field.includes(myName) ||
        noteText.includes(myName)
      );
    });

    const todayCases = todayStr
      ? active.filter((a) => a.date === todayStr)
      : [];

    const activeAdminQueue = queueTasks.filter((t) => {
      if (t.status !== 'queued' && t.status !== 'assigned' && t.status !== 'in_progress') {
        return false;
      }
      const linkedAppt = appointments.find((a) => a.id === t.appointment_id);
      if (linkedAppt && isFieldOnlyCase(linkedAppt.case_type, linkedAppt.doc_status)) {
        return false;
      }
      return true;
    });

    return {
      total: active.length,
      today: todayCases.length,
      unassigned: unassigned.length,
      agOpenCount: myOpenCases.length,
      adminQueueCount: activeAdminQueue.length,
    };
  }, [appointments, queueTasks, todayStr, currentUser]);

  const filteredAppointments = useMemo(() => {
    return appointments.filter((item) => {
      const fieldOnly = isFieldOnlyCase(item.case_type, item.doc_status);
      if (statusFilter === 'ACTIVE' && item.status === 'ยกเลิก') return false;
      if (statusFilter === 'UNASSIGNED' && (item.field_officer || item.status === 'ยกเลิก'))
        return false;
      if (statusFilter === 'ADMIN_UNASSIGNED') {
        if (fieldOnly || item.status === 'ยกเลิก') return false;
        const assignedAdmin = getAssignedAdminName(item);
        if (assignedAdmin) return false;
      }
      if (statusFilter === 'CANCELLED' && item.status !== 'ยกเลิก') return false;
      if (dateFilter && item.date !== dateFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const assignedAdmin = getAssignedAdminName(item);
        const trackingVal = item.tracking_number || extractTrackingFromNotes(item.notes);
        const matchProject = (item.project_name || '').toLowerCase().includes(q);
        const matchRoom = (item.room_no || '').toLowerCase().includes(q);
        const matchOfficer = (item.field_officer || '').toLowerCase().includes(q);
        const matchAdmin = assignedAdmin.toLowerCase().includes(q);
        const matchAgent = (item.agent_name || '').toLowerCase().includes(q);
        const matchPc = (item.ag_pc || '').toLowerCase().includes(q);
        const matchFo = (item.ag_fo || '').toLowerCase().includes(q);
        const matchTracking = trackingVal.toLowerCase().includes(q);
        if (
          !matchProject &&
          !matchRoom &&
          !matchOfficer &&
          !matchAdmin &&
          !matchAgent &&
          !matchPc &&
          !matchFo &&
          !matchTracking
        ) {
          return false;
        }
      }

      return true;
    });
  }, [appointments, queueTasks, adminStaff, officers, statusFilter, dateFilter, searchQuery]);

  if (isRedirecting) {
    return null;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F8FC] text-[#0B2545] text-sm font-semibold">
        กำลังตรวจสอบสิทธิ์และโหลดระบบ...
      </div>
    );
  }

  if (!currentUser || !DASHBOARD_ALLOWED_ROLES.has(normalizeSystemRole(currentUser.role))) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-slate-900 flex flex-col md:flex-row">
      <aside className="w-full md:w-72 shrink-0 bg-[#0B2545] text-white flex flex-col justify-between p-5 border-b-4 md:border-b-0 md:border-r-4 border-[#E89D25]">
        <div>
          <div className="flex items-center gap-3 pb-5 border-b border-white/15">
            <img
              src="/bhub-logo.jpeg"
              alt="BHub Logo"
              className="w-11 h-11 rounded-full object-cover border-2 border-[#E89D25] bg-white shrink-0"
            />
            <div className="min-w-0">
              <h1 className="font-extrabold text-base leading-tight tracking-tight truncate">
                BHub <span className="text-[#2596BE]">Connect</span>
              </h1>
              <p className="text-xs font-semibold text-[#F5B041] truncate">
                HiveBiz Property
              </p>
            </div>
          </div>

          <nav className="mt-5 space-y-4 text-xs sm:text-sm">
            <div className="space-y-1">
              <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-sky-300/75">
                1. ภาพรวม &amp; ลงคิว
              </div>
              <Link
                href="/"
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#E89D25]/20 text-[#F5B041] border-l-4 border-[#E89D25] font-bold"
              >
                <span>📊</span>
                <span>ภาพรวมคิวทำสัญญา</span>
              </Link>
              <Link
                href="/booking"
                className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-slate-200 hover:bg-white/10 transition"
              >
                <span>➕</span>
                <span>ลงคิวทำสัญญาใหม่ (AG)</span>
              </Link>
              <Link
                href="/my-work"
                className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-slate-200 hover:bg-white/10 transition"
              >
                <span className="flex items-center gap-2.5">
                  <span>📋</span>
                  <span>ติดตามคิวของฉัน (AG)</span>
                </span>
                {stats.agOpenCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-[#E89D25] text-[#0B2545]">
                    {stats.agOpenCount}
                  </span>
                )}
              </Link>
            </div>

            <div className="space-y-1 pt-2 border-t border-white/10">
              <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-sky-300/75">
                2. นัดหมาย &amp; เจ้าหน้าที่ BHub
              </div>
              <Link
                href="/calendar"
                className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-slate-200 hover:bg-white/10 transition"
              >
                <span>📅</span>
                <span>ปฏิทินนัดหมาย</span>
              </Link>
              <Link
                href="/availability"
                className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-slate-200 hover:bg-white/10 transition"
              >
                <span>🕒</span>
                <span>ตารางว่างเจ้าหน้าที่ BHub</span>
              </Link>
              <Link
                href="/field"
                className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#2596BE]/20 text-sky-100 hover:bg-[#2596BE]/35 font-semibold transition"
              >
                <span className="flex items-center gap-2.5">
                  <span>🧑‍💼</span>
                  <span>กระดานเจ้าหน้าที่ BHub</span>
                </span>
                {stats.unassigned > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-[#E89D25] text-[#0B2545]">
                    {stats.unassigned}
                  </span>
                )}
              </Link>
            </div>

            <div className="space-y-1 pt-2 border-t border-white/10">
              <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-sky-300/75">
                3. ธุรการ &amp; เชื่อมโยงข้อมูล
              </div>
              <Link
                href="/queue"
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#2596BE]/25 text-white hover:bg-[#2596BE]/40 font-bold transition"
              >
                <span className="flex items-center gap-2.5">
                  <span>🗂️</span>
                  <span>คิวงานธุรการ</span>
                </span>
                <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-[#E89D25] text-[#0B2545]">
                  {stats.adminQueueCount}
                </span>
              </Link>
              <Link
                href="/assistant"
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-400/20 text-[#F5B041] hover:bg-amber-400/30 border border-amber-300/30 font-extrabold transition"
              >
                <span className="flex items-center gap-2.5">
                  <span>🤖</span>
                  <span>BHub Assistant</span>
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#2596BE] text-white">
                  เชื่อมข้อมูล
                </span>
              </Link>
              {canViewExecReports && (
                <Link
                  href="/reports"
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30 font-bold transition"
                >
                  <span>📈</span>
                  <span>รายงานฝ่ายบริหาร</span>
                </Link>
              )}
              <Link
                href="/compensation"
                className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-slate-200 hover:bg-white/10 transition"
              >
                <span>💰</span>
                <span>สรุปค่าตอบแทนเจ้าหน้าที่ BHub</span>
              </Link>
            </div>

            <div className="space-y-1 pt-2 border-t border-white/10">
              <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-sky-300/75">
                4. ตั้งค่าระบบ
              </div>
              <Link
                href="/users"
                className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-slate-200 hover:bg-white/10 transition"
              >
                <span>👥</span>
                <span>จัดการผู้ใช้งาน</span>
              </Link>
              <Link
                href="/roles"
                className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-slate-200 hover:bg-white/10 transition"
              >
                <span>🔐</span>
                <span>สิทธิ์การใช้งาน (Roles)</span>
              </Link>
            </div>
          </nav>
        </div>

        <div className="pt-4 border-t border-white/15 mt-6">
          <div className="text-xs text-sky-200/75 mb-0.5">ผู้ใช้งานปัจจุบัน</div>
          <div className="text-sm font-bold text-white truncate">
            {currentUser?.name || '-'}
          </div>
          <div className="text-xs font-semibold text-[#F5B041] mb-3">
            {currentUser?.role}
          </div>
          <button
            onClick={handleLogout}
            className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-rose-500/30 text-xs font-semibold text-slate-100 border border-white/15 transition cursor-pointer"
          >
            ออกจากระบบ
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 sm:p-7 lg:p-8 min-w-0">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="bg-white px-5 py-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#2596BE]">
                  BHub Connect • ภาพรวมระบบงาน
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#0B2545] tracking-tight">
                  ภาพรวมคิวทำสัญญา &amp; สถานะการรับงาน
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                <div className="bg-[#0B2545] rounded-xl p-0.5">
                  <NotificationBell
                    roleScope="admin"
                    storageKey={currentUser ? `bhub_bell_main_${currentUser.id}` : 'bhub_bell_main'}
                    panelTitle="🔔 แจ้งเตือนความเคลื่อนไหวภาพรวม"
                    items={adminBellItems}
                    emptyText="ยังไม่มีรายการแจ้งเตือนใหม่ในขณะนี้"
                  />
                </div>
                <Link
                  href="/booking"
                  className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-[#0B2545] text-white border-b-2 border-[#E89D25] text-xs font-bold hover:bg-[#143968] transition whitespace-nowrap"
                >
                  + ลงคิวทำสัญญาใหม่
                </Link>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
              <Link
                href="/assistant"
                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-amber-50 text-[#0B2545] border border-amber-300 text-xs font-bold hover:bg-amber-100 transition whitespace-nowrap"
              >
                🤖 BHub Assistant
              </Link>
              <Link
                href="/field"
                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-sky-50 text-[#0B2545] border border-[#2596BE]/40 text-xs font-bold hover:bg-sky-100 transition whitespace-nowrap"
              >
                🧑‍💼 กระดานภาคสนาม
              </Link>
              <Link
                href="/queue"
                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-[#0B2545]/5 text-[#0B2545] border border-slate-300 text-xs font-bold hover:bg-[#0B2545]/10 transition whitespace-nowrap"
              >
                🗂️ คิวงานธุรการ ({stats.adminQueueCount})
              </Link>
              {canViewExecReports && (
                <Link
                  href="/reports"
                  className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 transition whitespace-nowrap"
                >
                  📈 รายงานฝ่ายบริหาร
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`text-left bg-white p-4 rounded-2xl border shadow-2xs transition cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'border-[#0B2545] ring-2 ring-[#0B2545]/10'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-xs font-medium text-slate-600">เคสทั้งหมด</div>
              <div className="text-2xl font-extrabold text-[#0B2545] mt-1">{stats.total}</div>
            </button>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="text-xs font-medium text-slate-600">วันนัดทำสัญญาวันนี้</div>
              <div className="text-2xl font-extrabold text-[#2596BE] mt-1">{stats.today}</div>
            </div>

            <button
              type="button"
              onClick={() => setStatusFilter('UNASSIGNED')}
              className={`text-left bg-white p-4 rounded-2xl border shadow-2xs transition cursor-pointer ${
                statusFilter === 'UNASSIGNED'
                  ? 'border-[#E89D25] ring-2 ring-[#E89D25]/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-xs font-medium text-slate-600">รอภาคสนามรับงาน</div>
              <div className="text-2xl font-extrabold text-[#E89D25] mt-1">{stats.unassigned}</div>
            </button>

            <Link
              href="/queue"
              className="bg-[#0B2545] hover:bg-[#143968] text-white p-4 rounded-2xl border-b-4 border-[#E89D25] shadow-2xs transition flex flex-col justify-between"
            >
              <div className="text-xs font-bold text-[#F5B041]">คิวงานธุรการค้างทำ</div>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-2xl font-extrabold text-white">{stats.adminQueueCount}</span>
                <span className="text-xs font-bold text-sky-200">ไปหน้าธุรการ →</span>
              </div>
            </Link>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row gap-3">
            <input
              type="text"
              placeholder="ค้นหาโครงการ, เลขห้อง, AG(PC/FO), เลขพัสดุ, ผู้รับเคส..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-[#F4F8FC] text-sm text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
            />
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-600 whitespace-nowrap">
                วันนัดทำสัญญา:
              </span>
              <input
                type="date"
                title="กรองตามวันนัดทำสัญญา"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-[#F4F8FC] text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-[#F4F8FC] text-sm font-semibold text-[#0B2545] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
            >
              <option value="ALL">ทุกสถานะ</option>
              <option value="ACTIVE">เคสที่ดำเนินการอยู่</option>
              <option value="ADMIN_UNASSIGNED">รอธุรการกดรับงาน</option>
              <option value="UNASSIGNED">รอเจ้าหน้าที่ BHub กดรับงาน</option>
              <option value="CANCELLED">เคสที่ยกเลิก</option>
            </select>
            {(searchQuery || dateFilter || statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDateFilter('');
                  setStatusFilter('ALL');
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B2545] border border-slate-300 text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap"
              >
                ล้างตัวกรอง (ดูทั้งหมด)
              </button>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#0B2545] text-white border-b-2 border-[#E89D25]">
                    <th className="py-3.5 px-4 font-bold whitespace-nowrap">วันนัดทำสัญญา / เวลา</th>
                    <th className="py-3.5 px-4 font-bold whitespace-nowrap">โครงการ / ห้อง</th>
                    <th className="py-3.5 px-4 font-bold whitespace-nowrap">ประเภทเคส</th>
                    <th className="py-3.5 px-4 font-bold whitespace-nowrap">เซลล์ (PC / FO)</th>
                    <th className="py-3.5 px-4 font-bold whitespace-nowrap">ธุรการ</th>
                    <th className="py-3.5 px-4 font-bold whitespace-nowrap">เจ้าหน้าที่ BHub</th>
                    <th className="py-3.5 px-4 font-bold whitespace-nowrap">สถานะเอกสาร / เซ็นสัญญา</th>
                    <th className="py-3.5 px-4 font-bold text-right whitespace-nowrap">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredAppointments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                        ไม่พบรายการนัดหมายตามเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  ) : (
                    filteredAppointments.map((item) => {
                      const isCancelled = item.status === 'ยกเลิก';
                      const isUnlocked = Boolean(unlockedRowIds[item.id]) && !isCancelled;
                      const isAccepted = Boolean(item.field_officer) && !isCancelled;
                      const fieldOnly = isFieldOnlyCase(item.case_type, item.doc_status);
                      const assignedAdmin = getAssignedAdminName(item);
                      const isAdminAccepted = Boolean(assignedAdmin) && !isCancelled && !fieldOnly;
                      const docStatusValue = item.doc_status || 'รอตรวจสอบเอกสาร';
                      const docStatusDisplay = formatFieldDocStatusDisplay(item, todayStr);
                      const trackingVal =
                        item.tracking_number || extractTrackingFromNotes(item.notes);
                      const inspectionVal =
                        item.inspection_file_url || extractInspectionFromNotes(item.notes);
                      const exactTimeVal = extractExactTimeFromAppt(item);

                      return (
                        <tr
                          key={item.id}
                          className={
                            isCancelled
                              ? 'bg-rose-50/50 text-slate-400'
                              : isUnlocked
                              ? 'bg-amber-50/40 transition'
                              : 'hover:bg-sky-50/40 transition'
                          }
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-bold text-[#0B2545]">
                              {formatDisplayDate(item.date)}
                            </div>
                            <div className="text-xs text-slate-600">
                              {item.time_slot || item.time || '-'}
                            </div>
                            {exactTimeVal && !isCancelled && (
                              <div className="text-[11px] font-bold text-emerald-700 mt-0.5">
                                🕒 นัดจริง {exactTimeVal} น.
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-[#0B2545]">
                              {item.project_name || '-'}
                            </div>
                            <div className="text-xs text-slate-600">
                              ห้อง {item.room_no || '-'}
                            </div>
                            {trackingVal && (
                              <div className="text-[11px] font-bold text-emerald-700 mt-0.5">
                                📮 {trackingVal}
                              </div>
                            )}
                            {inspectionVal && (
                              <div className="text-[11px] mt-0.5">
                                {inspectionVal.startsWith('http') ? (
                                  <a
                                    href={inspectionVal}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[#2596BE] hover:underline font-semibold"
                                  >
                                    📄 ใบตรวจห้อง ↗
                                  </a>
                                ) : (
                                  <span className="text-slate-500">📄 {inspectionVal}</span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F4F8FC] text-[#0B2545] border border-slate-200">
                              {item.case_type || '-'}
                            </span>
                            {isCancelled && (
                              <span className="ml-1.5 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700">
                                ยกเลิก
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-800">
                            <div className="font-bold text-[#0B2545]">
                              {item.agent_name || '-'}
                            </div>
                            {(item.ag_pc || item.ag_fo) && (
                              <div className="text-[11px] text-slate-600 mt-0.5">
                                PC: <strong>{item.ag_pc || '-'}</strong> • FO:{' '}
                                <strong>{item.ag_fo || '-'}</strong>
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {fieldOnly ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                                ไม่ต้องผ่านธุรการ
                              </span>
                            ) : (
                              <div className="flex flex-col gap-1.5">
                                {isUnlocked ? (
                                  <select
                                    disabled={isCancelled}
                                    value={assignedAdmin}
                                    onChange={(e) => handleAssignAdmin(item.id, e.target.value)}
                                    className="px-2.5 py-1.5 rounded-lg border border-amber-400 text-xs font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                                  >
                                    <option value="">-- รอธุรการรับงาน --</option>
                                    {adminStaff.map((adm) => (
                                      <option key={adm.id} value={adm.name}>
                                        {adm.name} {adm.line_user_id ? '🟢' : ''}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className="text-xs font-bold text-slate-800">
                                    {assignedAdmin || 'รอธุรการรับงาน'}
                                  </span>
                                )}

                                {!isCancelled && (
                                  <span
                                    className={`inline-flex items-center w-fit px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                      isAdminAccepted
                                        ? 'bg-sky-50 text-[#0B2545] border border-[#2596BE]/40'
                                        : 'bg-[#E89D25]/15 text-[#9A5B00] border border-[#E89D25]/40'
                                    }`}
                                  >
                                    {isAdminAccepted ? '✅ รับงานแล้ว' : '⏳ รอรับงาน'}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex flex-col gap-1.5">
                              {isUnlocked ? (
                                <select
                                  disabled={isCancelled}
                                  value={item.field_officer || ''}
                                  onChange={(e) => handleAssignOfficer(item.id, e.target.value)}
                                  className="px-2.5 py-1.5 rounded-lg border border-amber-400 text-xs font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                                >
                                  <option value="">-- รอภาคสนามรับงาน --</option>
                                  {officers.map((off) => (
                                    <option key={off.id} value={off.name}>
                                      {off.name} {off.line_user_id ? '🟢' : ''}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-xs font-bold text-slate-800">
                                  {item.field_officer || 'รอภาคสนามรับงาน'}
                                </span>
                              )}

                              {!isCancelled && (
                                <span
                                  className={`inline-flex items-center w-fit px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                    isAccepted
                                      ? 'bg-sky-50 text-[#0B2545] border border-[#2596BE]/40'
                                      : 'bg-[#E89D25]/15 text-[#9A5B00] border border-[#E89D25]/40'
                                  }`}
                                >
                                  {isAccepted
                                    ? `✅ ${item.assign_status || 'ยืนยันรับงานแล้ว'}`
                                    : '⏳ รอรับงาน'}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {isUnlocked ? (
                              <select
                                disabled={isCancelled}
                                value={
                                  docStatusValue === 'ทำสัญญาเรียบร้อย' ||
                                  docStatusValue === 'ต้องแก้ไขเอกสาร'
                                    ? docStatusValue
                                    : 'เซ็นสัญญา / รอเซ็นสัญญา'
                                }
                                onChange={(e) => handleUpdateDocStatus(item.id, e.target.value)}
                                className="px-2.5 py-1.5 rounded-lg border border-amber-400 text-xs font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                              >
                                <option value="เซ็นสัญญา / รอเซ็นสัญญา">
                                  เซ็นสัญญา / รอเซ็นสัญญา
                                </option>
                                <option value="ต้องแก้ไขเอกสาร">ต้องแก้ไขเอกสาร</option>
                                <option value="ทำสัญญาเรียบร้อย">ทำสัญญาเรียบร้อย</option>
                              </select>
                            ) : (
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                                  docStatusDisplay === 'ทำสัญญาเรียบร้อย' ||
                                  docStatusDisplay === 'ตรวจห้อง / คืนห้องเรียบร้อย'
                                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                    : docStatusDisplay === 'ต้องแก้ไขเอกสาร'
                                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                                    : 'bg-sky-50 text-[#0B2545] border-[#2596BE]/35'
                                }`}
                              >
                                {docStatusDisplay}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap text-right">
                            <div className="inline-flex flex-col sm:flex-row items-end sm:items-center justify-end gap-1.5">
                              {!isCancelled && (
                                <button
                                  type="button"
                                  onClick={() => toggleRowLock(item.id)}
                                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                                    isUnlocked
                                      ? 'border-amber-500 bg-amber-100 text-amber-950 hover:bg-amber-200'
                                      : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  {isUnlocked ? '🔒 ล็อกกลับ' : '🔓 ปลดล็อกแก้ไข'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-sky-50 text-xs font-bold text-[#0B2545] transition cursor-pointer"
                              >
                                แก้ไข / เลื่อนวันนัด
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      {editingItem && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <h3 className="text-lg font-extrabold text-[#0B2545] mb-4">
              แก้ไข / เลื่อนวันนัดทำสัญญา
            </h3>
            <form onSubmit={handleSaveEdit} className="space-y-3 text-sm">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">ชื่อโครงการ</label>
                <input
                  type="text"
                  required
                  value={editProjectName}
                  onChange={(e) => setEditProjectName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">เลขห้อง</label>
                <input
                  type="text"
                  required
                  value={editRoomNo}
                  onChange={(e) => setEditRoomNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">วันนัดทำสัญญา</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">ช่วงเวลา</label>
                  <input
                    type="text"
                    required
                    value={editTimeSlot}
                    onChange={(e) => setEditTimeSlot(e.target.value)}
                    placeholder="เช่น 11:00 - 12:30"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-300 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-slate-900">
                    🕒 เวลานัดจริงที่ยืนยันแล้ว (กรณีแอดมิน / Super Admin เลื่อนนัดให้)
                  </label>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                      editActualTime.trim() && editTimeConfirmed
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        : 'bg-amber-100 text-amber-900 border-amber-300'
                    }`}
                  >
                    {editActualTime.trim() && editTimeConfirmed
                      ? `✓ ยืนยันนัดจริง ${editActualTime.trim()} น.`
                      : '⏳ รอยืนยันเวลานัดจริง'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      เวลานัดจริง (เช่น 14:30)
                    </label>
                    <input
                      type="time"
                      value={editActualTime}
                      onChange={(e) => setEditActualTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-950 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                    />
                  </div>

                  <div className="pt-4 sm:pt-5">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={editTimeConfirmed}
                        onChange={(e) => setEditTimeConfirmed(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                      />
                      <span>ยืนยันการนัดเวลานี้จริงแล้ว</span>
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">ประเภทเคส</label>
                <input
                  type="text"
                  value={editCaseType}
                  onChange={(e) => setEditCaseType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  เหตุผลการเลื่อนวันนัดทำสัญญา / แก้ไข / ยกเลิกเคส
                </label>
                <textarea
                  rows={2}
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="ระบุเหตุผลกรณีเลื่อนวัน/เวลา หรือยกเลิกเคส"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-200 gap-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={handleCancelCase}
                  className="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 font-semibold text-xs cursor-pointer"
                >
                  ยกเลิกเคสนี้
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-medium cursor-pointer"
                  >
                    ปิด
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="px-4 py-2 rounded-xl bg-[#0B2545] text-white border-b-2 border-[#E89D25] font-bold hover:bg-[#143968] cursor-pointer"
                  >
                    {savingEdit ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
