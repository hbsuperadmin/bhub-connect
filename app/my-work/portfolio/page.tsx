'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../src/utils/supabase';

interface BHubUnit {
  id: string;
  bhub_code: string;
  project_name: string;
  zone_location?: string | null;
  room_no: string;
  floor_no?: string | null;
  portfolio_status: string;
  status_reason?: string | null;
  status_reason_note?: string | null;
  next_followup_date?: string | null;
  available_from_date?: string | null;
  current_owner_name?: string | null;
  current_owner_phone?: string | null;
  current_tenant_name?: string | null;
  current_tenant_phone?: string | null;
  current_rent?: number | null;
  latest_lease_end?: string | null;
  ag_pc?: string | null;
  ag_fo?: string | null;
  center_assignee?: string | null;
  last_contact_note?: string | null;
  last_contact_at?: string | null;
  last_contact_by?: string | null;
}

interface UnitCareLogItem {
  id: string;
  unit_id?: string | null;
  bhub_code?: string | null;
  room_no?: string | null;
  event_date?: string | null;
  category?: string | null;
  detail_summary?: string | null;
}

interface UserProfile {
  id: string;
  name: string;
  full_name?: string | null;
  role: string;
  aliases: string[];
}

interface AgPortfolioBellItem {
  id: string;
  unitId: string;
  title: string;
  subtitle: string;
  badgeText: string;
  isUnread: boolean;
}

type PortfolioFilterType = 'ALL' | 'EXPIRING_45' | 'ISSUE' | 'ACTIVE_CARE' | 'TRANSFERRED_IN';

const PAGE_SIZE = 15;

const AG_ACTION_GROUPS: Array<{
  label: string;
  suggestedPortfolioStatus?: string;
  suggestNextYearFollowup?: boolean;
  suggestAvailableDate?: boolean;
}> = [
  {
    label: 'ต่อสัญญา (ยืนยันต่ออายุผ่านบริษัท)',
    suggestedPortfolioStatus: 'เช่าปกติ',
  },
  {
    label: 'ไม่ต่อสัญญา — ทำการตลาดรอเลย (ระบุวันที่ว่าง)',
    suggestedPortfolioStatus: 'ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)',
    suggestAvailableDate: true,
  },
  {
    label: 'ไม่ต่อสัญญา (แจ้งย้ายออก — เตรียมปล่อยเช่าใหม่)',
    suggestedPortfolioStatus: 'ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)',
    suggestAvailableDate: true,
  },
  {
    label: 'ผู้เช่าย้ายออก / คืนห้องเรียบร้อย (ห้องว่างพร้อมปล่อย)',
    suggestedPortfolioStatus: 'ห้องว่างพร้อมปล่อย (รอหาผู้เช่าใหม่)',
  },
  {
    label: 'ขอทำหนังสือยกเลิกสัญญา',
  },
  {
    label: 'เจ้าของดูแลผู้เช่าต่อเอง (ไม่ต่อสัญญาผ่านบริษัท)',
    suggestedPortfolioStatus: 'เจ้าของดูแลผู้เช่าต่อเอง / ปล่อยกับเจ้าอื่น',
    suggestNextYearFollowup: true,
  },
  {
    label: 'เจ้าของปล่อยเช่ากับเจ้าอื่น / ปล่อยเองได้ผู้เช่าแล้ว',
    suggestedPortfolioStatus: 'เจ้าของดูแลผู้เช่าต่อเอง / ปล่อยกับเจ้าอื่น',
    suggestNextYearFollowup: true,
  },
  {
    label: 'เจ้าของไม่ใช้บริการต่อ (เรื่องค่าบริการ / เงื่อนไข / อื่นๆ)',
    suggestedPortfolioStatus: 'เจ้าของดูแลผู้เช่าต่อเอง / ปล่อยกับเจ้าอื่น',
    suggestNextYearFollowup: true,
  },
  {
    label: 'เจ้าของไม่จ่ายค่าส่วนกลาง (ติดปัญหาสิทธิ์ / คีย์การ์ด)',
    suggestedPortfolioStatus: 'ระงับชั่วคราว / ติดปัญหา',
  },
  {
    label: 'เจ้าของขอกลับมาอยู่เอง / เก็บไว้ใช้เอง',
    suggestedPortfolioStatus: 'เจ้าของอยู่เอง / เก็บไว้ใช้เอง',
  },
  {
    label: 'เจ้าของขายห้องแล้ว / เปลี่ยนเจ้าของใหม่',
    suggestedPortfolioStatus: 'ขายห้องแล้ว / ยุติการดูแลถาวร',
  },
  {
    label: 'แจ้งปัญหา / ซ่อมแซม / ปรึกษาทีม Center',
    suggestedPortfolioStatus: 'ระงับชั่วคราว / ติดปัญหา',
  },
  {
    label: 'อื่นๆ (ระบุสถานะ / เงื่อนไขเพิ่มเติมเอง)',
  },
];

// พจนานุกรมจับคู่ชื่อเล่น ไทย <-> อังกฤษ ที่ใช้ในระบบ BHub
const THAI_TO_EN_NICKNAME_GROUPS: Array<{ th: string[]; en: string[] }> = [
  { th: ['ก้อย', 'กรวิการ์'], en: ['koy'] },
  { th: ['เมย์'], en: ['may'] },
  { th: ['บีม', 'สิวลี'], en: ['beam'] },
  { th: ['ภูมิ'], en: ['poom'] },
  { th: ['เฟิร์น'], en: ['fern'] },
  { th: ['โบว์'], en: ['bow'] },
  { th: ['น้ำทิพย์', 'ทิพย์'], en: ['namthip'] },
  { th: ['ฟ้า', 'ฟาฟ่า'], en: ['fafah', 'fah'] },
  { th: ['การ์ตูน', 'ตูน'], en: ['cartoon'] },
  { th: ['มายด์'], en: ['mind'] },
  { th: ['ก๊อง'], en: ['gong'] },
  { th: ['นุ่น'], en: ['nune', 'noon'] },
  { th: ['แตงโม', 'โม'], en: ['tang-mo', 'tangmo'] },
  { th: ['ญดา', 'หวาน', 'น้ำหวาน'], en: ['yada'] },
  { th: ['แสน', 'วัฒนศักดิ์'], en: ['saen'] },
  { th: ['ปุ๊ก', 'ชวันกานต์'], en: ['pook'] },
  { th: ['แฟ้ม'], en: ['fam'] },
  { th: ['อาร์ม'], en: ['arm'] },
  { th: ['ฟ่าง'], en: ['fang'] },
  { th: ['แบงค์'], en: ['bank'] },
  { th: ['พีช'], en: ['peach'] },
  { th: ['สิร้า', 'ศิรา'], en: ['sira', "p'sira", 'p.sira'] },
];

function buildUserSearchAliases(rawInputs: Array<string | null | undefined>): string[] {
  const result = new Set<string>();

  const addCleaned = (val?: string | null) => {
    if (!val) return;
    const lower = String(val).trim().toLowerCase();
    if (!lower) return;

    result.add(lower);

    const strippedPrefix = lower
      .replace(/^(ag|น้อง|พี่|คุณ)\s*/gi, '')
      .trim();
    if (strippedPrefix.length >= 2) {
      result.add(strippedPrefix);
    }

    const parts = strippedPrefix
      .split(/[\/|,()\-_]+/)
      .map((p) => p.replace(/^(ag|น้อง|พี่|คุณ)\s*/gi, '').trim())
      .filter((p) => p.length >= 2);

    parts.forEach((p) => {
      result.add(p);

      THAI_TO_EN_NICKNAME_GROUPS.forEach((group) => {
        const matchTh = group.th.some((t) => p === t || p.includes(t));
        const matchEn = group.en.some((e) => p === e || p.includes(e));
        if (matchTh || matchEn) {
          group.th.forEach((t) => result.add(t));
          group.en.forEach((e) => result.add(e));
        }
      });
    });
  };

  rawInputs.forEach(addCleaned);

  return Array.from(result).filter((s) => s.length >= 2);
}

function buildIsoFromDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addMonthsIso(baseIso: string, months: number): string {
  const parts = baseIso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const dt = new Date(parts[0], parts[1] - 1 + months, parts[2]);
  return buildIsoFromDate(dt);
}

function formatThaiSlashFromIso(dateIso?: string | null): string {
  if (!dateIso) return '';
  const parts = dateIso.slice(0, 10).split('-');
  if (parts.length !== 3) return dateIso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function calculateDaysUntil(endIso?: string | null, todayIso?: string): number | null {
  if (!endIso || !todayIso) return null;
  const target = new Date(`${endIso.slice(0, 10)}T00:00:00`);
  const base = new Date(`${todayIso}T00:00:00`);
  if (Number.isNaN(target.getTime()) || Number.isNaN(base.getTime())) return null;
  return Math.round((target.getTime() - base.getTime()) / (1000 * 60 * 60 * 24));
}

function formatMoney(val?: number | null): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '-';
  return `${Number(val).toLocaleString('th-TH')} ฿`;
}

function getPortfolioStatusBadgeClass(status?: string | null): string {
  const s = String(status || '').trim();
  if (s === 'เช่าปกติ') {
    return 'bg-emerald-50 text-emerald-900 border-emerald-300';
  }
  if (s.includes('พร้อมปล่อย')) {
    return 'bg-sky-50 text-sky-900 border-sky-300';
  }
  if (s.includes('ยกเลิก') || s.includes('มีปัญหา') || s.includes('ระงับ')) {
    return 'bg-rose-50 text-rose-800 border-rose-300';
  }
  if (s.includes('ดูแลผู้เช่าต่อเอง') || s.includes('เจ้าอื่น') || s.includes('ย้ายออก')) {
    return 'bg-amber-50 text-amber-900 border-amber-300';
  }
  return 'bg-slate-100 text-slate-800 border-slate-300';
}

export default function AgPortfolioPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [units, setUnits] = useState<BHubUnit[]>([]);
  const [careLogs, setCareLogs] = useState<UnitCareLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [todayStr, setTodayStr] = useState('');

  const [cardFilter, setCardFilter] = useState<PortfolioFilterType>('ALL');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);
  const [highlightedUnitId, setHighlightedUnitId] = useState<string | null>(null);

  const [bellOpen, setBellOpen] = useState(false);
  const [ackedBellIds, setAckedBellIds] = useState<string[]>([]);

  const [noteTarget, setNoteTarget] = useState<BHubUnit | null>(null);
  const [noteCategory, setNoteCategory] = useState<string>(AG_ACTION_GROUPS[0].label);
  const [customStatusInput, setCustomStatusInput] = useState<string>('');
  const [contactDateInput, setContactDateInput] = useState<string>('');
  const [availableFromInput, setAvailableFromInput] = useState<string>('');
  const [nextFollowupInput, setNextFollowupInput] = useState<string>('');
  const [noteDetail, setNoteDetail] = useState<string>('');
  const [savingNote, setSavingNote] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const todayIso = buildIsoFromDate(new Date());
    setTodayStr(todayIso);
    setContactDateInput(todayIso);
    loadPortfolioData();
  }, []);

  useEffect(() => {
    if (!currentUser?.id || typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(`bhub_portfolio_bell_ack_${currentUser.id}`);
      if (saved) setAckedBellIds(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, [currentUser?.id]);

  function showToast(type: 'success' | 'error', text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }

  function handleActionCategoryChange(nextCat: string) {
    setNoteCategory(nextCat);
    const found = AG_ACTION_GROUPS.find((g) => g.label === nextCat);
    const baseIso = contactDateInput || todayStr || buildIsoFromDate(new Date());
    if (found?.suggestNextYearFollowup && !nextFollowupInput) {
      setNextFollowupInput(addMonthsIso(baseIso, 10));
    }
    if (found?.suggestAvailableDate && !availableFromInput) {
      const fallbackAvail = noteTarget?.available_from_date
        ? noteTarget.available_from_date.slice(0, 10)
        : noteTarget?.latest_lease_end
        ? noteTarget.latest_lease_end.slice(0, 10)
        : '';
      if (fallbackAvail) {
        setAvailableFromInput(fallbackAvail);
      }
    }
  }

  function openReportModal(unit: BHubUnit) {
    const fallbackToday = todayStr || buildIsoFromDate(new Date());
    setNoteTarget(unit);
    setNoteCategory(AG_ACTION_GROUPS[0].label);
    setCustomStatusInput('');
    setContactDateInput(fallbackToday);
    setAvailableFromInput(
      unit.available_from_date
        ? unit.available_from_date.slice(0, 10)
        : unit.latest_lease_end
        ? unit.latest_lease_end.slice(0, 10)
        : ''
    );
    setNextFollowupInput(unit.next_followup_date ? unit.next_followup_date.slice(0, 10) : '');
    setNoteDetail('');
  }

  async function loadPortfolioData() {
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
        .maybeSingle();

      const emailPrefix = user.email?.split('@')[0] || '';
      const primary =
        profile?.full_name ||
        profile?.name ||
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        emailPrefix ||
        'AG';

      let localAliases: string[] = [];
      if (typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem(`bhub_aliases_${user.id}`);
          if (raw) localAliases = JSON.parse(raw);
        } catch {
          // ignore
        }
      }

      const aliases = buildUserSearchAliases([
        profile?.name,
        profile?.full_name,
        user.user_metadata?.name,
        user.user_metadata?.full_name,
        emailPrefix,
        primary,
        ...localAliases,
      ]);

      setCurrentUser({
        id: user.id,
        name: profile?.name || primary,
        full_name: profile?.full_name || primary,
        role: profile?.role || 'agent',
        aliases,
      });

      const [{ data: unitRows }, { data: logRows }] = await Promise.all([
        supabase.from('bhub_units').select('*').order('latest_lease_end', { ascending: true }),
        supabase
          .from('bhub_unit_care_logs')
          .select('id, unit_id, bhub_code, room_no, event_date, category, detail_summary')
          .order('event_date', { ascending: false }),
      ]);

      setUnits((unitRows as BHubUnit[]) || []);
      setCareLogs((logRows as UnitCareLogItem[]) || []);
    } catch (err) {
      console.error('Error loading AG portfolio:', err);
    } finally {
      setLoading(false);
    }
  }

  const myUnits = useMemo(() => {
    const names = currentUser?.aliases || [];
    if (names.length === 0) return [];

    const matchesField = (rawField?: string | null) => {
      const val = String(rawField || '').trim().toLowerCase();
      if (!val) return false;
      const tokens = val
        .split(/[,\/|&()]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      return names.some(
        (alias) =>
          val === alias ||
          tokens.includes(alias) ||
          (alias.length >= 3 && val.includes(alias))
      );
    };

    return units.filter(
      (u) =>
        matchesField(u.ag_pc) ||
        matchesField(u.ag_fo) ||
        matchesField(u.center_assignee)
    );
  }, [units, currentUser]);

  const agBellItems = useMemo<AgPortfolioBellItem[]>(() => {
    const myUnitIds = new Set(myUnits.map((u) => u.id));
    const myCodes = new Set(
      myUnits.map((u) => String(u.bhub_code || '').trim().toLowerCase()).filter(Boolean)
    );
    const unitById = new Map(myUnits.map((u) => [u.id, u]));
    const unitByCode = new Map(
      myUnits.map((u) => [String(u.bhub_code || '').trim().toLowerCase(), u])
    );

    const items: AgPortfolioBellItem[] = [];

    careLogs.forEach((log) => {
      const matchedUnit =
        (log.unit_id && myUnitIds.has(log.unit_id) ? unitById.get(log.unit_id) : null) ||
        (log.bhub_code
          ? unitByCode.get(String(log.bhub_code).trim().toLowerCase()) || null
          : null);

      const belongsToMyPortfolio =
        Boolean(matchedUnit) ||
        (log.unit_id && myUnitIds.has(log.unit_id)) ||
        (log.bhub_code && myCodes.has(String(log.bhub_code).trim().toLowerCase()));

      if (!belongsToMyPortfolio || !matchedUnit) return;

      const summary = String(log.detail_summary || '');
      const isBhubAssistantUpdate =
        !/แจ้ง\s*BHub\s*โดย\s*AG/i.test(summary) &&
        (/b-?hub\s*assistant|ผู้ช่วย\s*b-?hub|แอดมิน|bhub|admin|ธุรการ|อัปเดต|แก้ไข|ยกเลิก|ต่อสัญญา/i.test(
          summary
        ) ||
          /b-?hub\s*assistant/i.test(String(log.category || '')));

      if (!isBhubAssistantUpdate) return;

      const notifId = `bhub-assistant:${log.id}:${log.event_date || ''}`;
      items.push({
        id: notifId,
        unitId: matchedUnit.id,
        title: `${matchedUnit.project_name} ห้อง ${matchedUnit.room_no} — ${
          log.category || 'BHub Assistant อัปเดต'
        }`,
        subtitle: `${summary} (${log.event_date || '-'})`,
        badgeText: 'Center อัปเดต',
        isUnread: !ackedBellIds.includes(notifId),
      });
    });

    myUnits.forEach((u) => {
      const note = String(u.last_contact_note || '');
      if (
        !/\[แจ้ง\s*BHub:/i.test(note) &&
        /b-?hub\s*assistant|bhub ดำเนินการ|แอดมินอัปเดต|อัปเดตโดย/i.test(note) &&
        !items.some((it) => it.unitId === u.id)
      ) {
        const notifId = `unit-assistant:${u.id}:${note}`;
        items.push({
          id: notifId,
          unitId: u.id,
          title: `${u.project_name} ห้อง ${u.room_no} — มีการแก้ไขข้อมูลจากทีม Center`,
          subtitle: note,
          badgeText: 'อัปเดต',
          isUnread: !ackedBellIds.includes(notifId),
        });
      }
    });

    return items;
  }, [careLogs, myUnits, ackedBellIds]);

  const unreadBellCount = useMemo(
    () => agBellItems.filter((i) => i.isUnread).length,
    [agBellItems]
  );

  function markBellIdsRead(ids: string[]) {
    const next = Array.from(new Set([...ackedBellIds, ...ids]));
    setAckedBellIds(next);
    if (currentUser?.id && typeof window !== 'undefined') {
      try {
        localStorage.setItem(`bhub_portfolio_bell_ack_${currentUser.id}`, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }

  function handleClickBellItem(item: AgPortfolioBellItem) {
    markBellIdsRead([item.id]);
    setBellOpen(false);
    setCardFilter('ALL');
    setProjectFilter('ALL');
    setStatusFilter('ALL');
    setSearchText('');
    setHighlightedUnitId(item.unitId);
  }

  const issueKeys = useMemo(() => {
    const set = new Set<string>();
    careLogs.forEach((log) => {
      const text = `${log.category || ''} ${log.detail_summary || ''}`;
      if (/ร้องเรียน|ซ่อม|ใบเตือน|ยกเลิก|ข้อพิพาท|ปัญหา|ค่าส่วนกลาง/i.test(text)) {
        if (log.unit_id) set.add(`id:${log.unit_id}`);
        if (log.bhub_code) set.add(`code:${String(log.bhub_code).trim().toLowerCase()}`);
      }
    });
    return set;
  }, [careLogs]);

  const metrics = useMemo(() => {
    const names = currentUser?.aliases || [];
    const expiring45: Array<{ unit: BHubUnit; daysLeft: number }> = [];
    const issueUnits: BHubUnit[] = [];
    const activeCare: BHubUnit[] = [];
    const transferredIn: BHubUnit[] = [];

    myUnits.forEach((u) => {
      const assignee = String(u.center_assignee || '').trim().toLowerCase();
      if (
        assignee &&
        names.some((n) => assignee === n || (n.length >= 3 && assignee.includes(n)))
      ) {
        transferredIn.push(u);
      }

      if (u.portfolio_status === 'เช่าปกติ') {
        activeCare.push(u);
        const days = calculateDaysUntil(u.latest_lease_end, todayStr);
        if (days !== null && days >= 0 && days <= 45) {
          expiring45.push({ unit: u, daysLeft: days });
        }
      }

      const hasLogIssue =
        issueKeys.has(`id:${u.id}`) ||
        issueKeys.has(`code:${String(u.bhub_code || '').trim().toLowerCase()}`);
      if (
        u.portfolio_status === 'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)' ||
        u.portfolio_status === 'ระงับชั่วคราว / ติดปัญหา' ||
        hasLogIssue
      ) {
        issueUnits.push(u);
      }
    });

    expiring45.sort((a, b) => a.daysLeft - b.daysLeft);

    return {
      total: myUnits.length,
      expiring45,
      urgent30: expiring45.filter((x) => x.daysLeft <= 30).length,
      issueUnits,
      activeCare,
      transferredIn,
    };
  }, [myUnits, currentUser, todayStr, issueKeys]);

  const projectList = useMemo(() => {
    const map = new Map<string, number>();
    myUnits.forEach((u) => {
      const p = (u.project_name || 'ไม่ระบุโครงการ').trim();
      map.set(p, (map.get(p) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [myUnits]);

  const statusList = useMemo(() => {
    const map = new Map<string, number>();
    myUnits.forEach((u) => {
      const st = (u.portfolio_status || 'ไม่ระบุสถานะ').trim();
      map.set(st, (map.get(st) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [myUnits]);

  const filteredUnits = useMemo(() => {
    const expMap = new Map(metrics.expiring45.map((x) => [x.unit.id, x.daysLeft]));
    const issueSet = new Set(metrics.issueUnits.map((x) => x.id));
    const activeSet = new Set(metrics.activeCare.map((x) => x.id));
    const transSet = new Set(metrics.transferredIn.map((x) => x.id));

    const list = myUnits.filter((u) => {
      if (cardFilter === 'EXPIRING_45' && !expMap.has(u.id)) return false;
      if (cardFilter === 'ISSUE' && !issueSet.has(u.id)) return false;
      if (cardFilter === 'ACTIVE_CARE' && !activeSet.has(u.id)) return false;
      if (cardFilter === 'TRANSFERRED_IN' && !transSet.has(u.id)) return false;

      if (projectFilter !== 'ALL' && (u.project_name || '').trim() !== projectFilter) {
        return false;
      }

      if (statusFilter !== 'ALL' && (u.portfolio_status || 'ไม่ระบุสถานะ').trim() !== statusFilter) {
        return false;
      }

      if (searchText.trim()) {
        const q = searchText.toLowerCase();
        return (
          (u.project_name || '').toLowerCase().includes(q) ||
          (u.room_no || '').toLowerCase().includes(q) ||
          (u.current_tenant_name || '').toLowerCase().includes(q) ||
          (u.current_owner_name || '').toLowerCase().includes(q) ||
          (u.last_contact_note || '').toLowerCase().includes(q) ||
          (u.status_reason || '').toLowerCase().includes(q)
        );
      }

      return true;
    });

    if (cardFilter === 'EXPIRING_45') {
      return [...list].sort(
        (a, b) => (expMap.get(a.id) ?? 999) - (expMap.get(b.id) ?? 999)
      );
    }
    return list;
  }, [myUnits, cardFilter, projectFilter, statusFilter, searchText, metrics]);

  const totalPages = Math.max(1, Math.ceil(filteredUnits.length / PAGE_SIZE));
  const safePage = useMemo(() => {
    if (highlightedUnitId) {
      const idx = filteredUnits.findIndex((u) => u.id === highlightedUnitId);
      if (idx >= 0) return Math.floor(idx / PAGE_SIZE) + 1;
    }
    return Math.min(page, totalPages);
  }, [highlightedUnitId, filteredUnits, page, totalPages]);

  const pagedUnits = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredUnits.slice(start, start + PAGE_SIZE);
  }, [filteredUnits, safePage]);

  async function handleSaveCareNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTarget || !noteDetail.trim()) return;

    const isCustom = noteCategory === 'อื่นๆ (ระบุสถานะ / เงื่อนไขเพิ่มเติมเอง)';
    const resolvedCategory = isCustom
      ? customStatusInput.trim() || 'เงื่อนไขอื่นๆ'
      : noteCategory;

    const matchedGroup = AG_ACTION_GROUPS.find((g) => g.label === noteCategory);
    const fallbackToday = todayStr || buildIsoFromDate(new Date());
    const chosenDateIso = contactDateInput || fallbackToday;
    const formattedContactDate = formatThaiSlashFromIso(chosenDateIso);
    const formattedAvailableFrom = availableFromInput
      ? formatThaiSlashFromIso(availableFromInput)
      : '';
    const formattedNextFollowup = nextFollowupInput
      ? formatThaiSlashFromIso(nextFollowupInput)
      : '';
    const contactTimestampIso = new Date(`${chosenDateIso}T12:00:00`).toISOString();

    setSavingNote(true);
    try {
      const actor = currentUser?.full_name || currentUser?.name || 'AG';
      const cleanDetail = noteDetail.trim();
      const summaryLine = [
        `[แจ้ง BHub: ${resolvedCategory}]`,
        `[วันที่ติดต่อจริง: ${formattedContactDate}]`,
        formattedAvailableFrom ? `[ห้องว่างพร้อมปล่อยวันที่: ${formattedAvailableFrom}]` : '',
        formattedNextFollowup ? `[นัดทักเจ้าของรอบหน้า: ${formattedNextFollowup}]` : '',
        `${cleanDetail} (โดย AG: ${actor})`,
      ]
        .filter(Boolean)
        .join(' ');

      const unitPatch: Record<string, any> = {
        last_contact_note: summaryLine,
        last_contact_at: contactTimestampIso,
        last_contact_by: actor,
        status_reason: resolvedCategory,
        status_reason_note: cleanDetail,
      };
      if (availableFromInput) {
        unitPatch.available_from_date = availableFromInput;
      }
      if (nextFollowupInput) {
        unitPatch.next_followup_date = nextFollowupInput;
      }

      const { error: unitErr } = await supabase
        .from('bhub_units')
        .update(unitPatch)
        .eq('id', noteTarget.id);

      if (unitErr) {
        const fallbackPatch: Record<string, any> = {
          last_contact_note: summaryLine,
          last_contact_at: contactTimestampIso,
          last_contact_by: actor,
          status_reason: resolvedCategory,
          status_reason_note: cleanDetail,
        };
        if (nextFollowupInput) {
          fallbackPatch.next_followup_date = nextFollowupInput;
        }
        const fallbackErr = await supabase
          .from('bhub_units')
          .update(fallbackPatch)
          .eq('id', noteTarget.id);
        if (fallbackErr.error) {
          const minimalErr = await supabase
            .from('bhub_units')
            .update({
              last_contact_note: summaryLine,
              last_contact_at: contactTimestampIso,
              last_contact_by: actor,
            })
            .eq('id', noteTarget.id);
          if (minimalErr.error) throw minimalErr.error;
        }
      }

      await supabase.from('bhub_unit_care_logs').insert([
        {
          unit_id: noteTarget.id,
          bhub_code: noteTarget.bhub_code || null,
          room_no: noteTarget.room_no || null,
          event_date: chosenDateIso,
          category: resolvedCategory,
          detail_summary: [
            cleanDetail,
            `วันที่ติดต่อจริง: ${formattedContactDate}`,
            formattedAvailableFrom ? `ห้องว่างพร้อมปล่อยวันที่: ${formattedAvailableFrom}` : '',
            formattedNextFollowup ? `นัดทักเจ้าของรอบหน้า: ${formattedNextFollowup}` : '',
            matchedGroup?.suggestedPortfolioStatus
              ? `สถานะที่เสนอให้ Center: ${matchedGroup.suggestedPortfolioStatus}`
              : '',
            `แจ้ง BHub โดย AG: ${actor} (${noteTarget.project_name} ห้อง ${noteTarget.room_no})`,
          ]
            .filter(Boolean)
            .join(' • '),
        },
      ]);

      showToast(
        'success',
        `แจ้งข้อมูล "${resolvedCategory}"${
          formattedAvailableFrom ? ` (ว่างวันที่ ${formattedAvailableFrom})` : ''
        } ส่งตรงถึงทีม Center เรียบร้อยแล้ว`
      );
      setNoteTarget(null);
      setNoteDetail('');
      setCustomStatusInput('');
      setAvailableFromInput('');
      setNextFollowupInput('');
      await loadPortfolioData();
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกการแจ้งอัปเดตไม่สำเร็จ');
    } finally {
      setSavingNote(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-900 text-sm font-bold">
        กำลังโหลดพอร์ทลูกค้าเก่าและสัญญาใกล้ครบกำหนด...
      </div>
    );
  }

  const selectedActionMeta = AG_ACTION_GROUPS.find((g) => g.label === noteCategory);

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-8 text-slate-900">
      <div className="max-w-5xl mx-auto space-y-6">
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-bold border ${
              toast.type === 'success'
                ? 'bg-emerald-700 text-white border-emerald-600'
                : 'bg-rose-700 text-white border-rose-600'
            }`}
          >
            {toast.text}
          </div>
        )}

        <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-bold text-amber-300">
              AG Portfolio &amp; Renewal Alert • แจ้งสถานะห้อง / วันว่างทำการตลาดรอ / นัดติดตามเจ้าของให้ทีม Center
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold text-white">
              พอร์ทลูกค้าเก่า &amp; แจ้งเตือนสัญญาใกล้ครบกำหนด
            </h1>
            <div className="text-xs font-semibold text-slate-200">
              ผู้ใช้งาน: <strong className="text-white">{currentUser?.full_name || currentUser?.name}</strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((prev) => !prev)}
                title="แจ้งเตือนเมื่อมีการแก้ไขข้อมูลมาจากทีม Center"
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white text-slate-900 hover:bg-amber-100 border border-slate-300 transition cursor-pointer font-bold"
              >
                <span className="text-base">🔔</span>
                {unreadBellCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-600 text-white text-[11px] font-extrabold flex items-center justify-center border-2 border-slate-900">
                    {unreadBellCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-300 z-40 overflow-hidden">
                  <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
                    <span className="text-xs font-extrabold text-white">
                      🔔 อัปเดตจากทีม Center / BHub ({agBellItems.length})
                    </span>
                    {unreadBellCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markBellIdsRead(agBellItems.map((i) => i.id))}
                        className="text-[11px] font-bold text-amber-300 hover:underline cursor-pointer"
                      >
                        อ่านทั้งหมด
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-200">
                    {agBellItems.length === 0 ? (
                      <div className="p-5 text-center text-xs font-semibold text-slate-700">
                        ยังไม่มีการแก้ไขข้อมูลจากทีม Center ในพอร์ทของคุณ
                      </div>
                    ) : (
                      agBellItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleClickBellItem(item)}
                          className={`w-full text-left p-3.5 hover:bg-sky-50 transition cursor-pointer space-y-1 ${
                            item.isUnread ? 'bg-amber-50' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-slate-900 truncate">
                              {item.title}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold shrink-0">
                              {item.badgeText}
                            </span>
                          </div>
                          <div className="text-[11px] font-semibold text-slate-700">
                            {item.subtitle}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/my-work"
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition"
            >
              📋 คิวงานที่เพิ่งลงระบบ
            </Link>
            <button
              type="button"
              onClick={loadPortfolioData}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 text-xs font-bold cursor-pointer"
            >
              รีเฟรช
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              setCardFilter(cardFilter === 'EXPIRING_45' ? 'ALL' : 'EXPIRING_45');
              setHighlightedUnitId(null);
              setPage(1);
            }}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              cardFilter === 'EXPIRING_45'
                ? 'bg-amber-100 border-amber-600 ring-2 ring-amber-500/30'
                : 'bg-white border-amber-300 hover:border-amber-500'
            }`}
          >
            <div className="text-xs font-extrabold text-slate-900">1. สัญญาใกล้ครบกำหนด</div>
            <div className="text-2xl font-extrabold text-amber-800 mt-1">
              {metrics.expiring45.length}{' '}
              <span className="text-xs font-bold text-slate-800">ห้อง (≤45 วัน)</span>
            </div>
            <div className="text-[11px] font-bold text-slate-800 mt-1">
              เร่งด่วน ≤30 วัน: <strong className="text-rose-700">{metrics.urgent30}</strong> ห้อง
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCardFilter(cardFilter === 'ISSUE' ? 'ALL' : 'ISSUE');
              setHighlightedUnitId(null);
              setPage(1);
            }}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              cardFilter === 'ISSUE'
                ? 'bg-rose-100 border-rose-600 ring-2 ring-rose-500/30'
                : 'bg-white border-rose-300 hover:border-rose-500'
            }`}
          >
            <div className="text-xs font-extrabold text-slate-900">2. ห้องที่มีปัญหา</div>
            <div className="text-2xl font-extrabold text-rose-700 mt-1">
              {metrics.issueUnits.length}{' '}
              <span className="text-xs font-bold text-slate-800">ห้อง</span>
            </div>
            <div className="text-[11px] font-bold text-slate-800 mt-1">ต้องติดตาม / ซ่อม / ร้องเรียน</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCardFilter(cardFilter === 'ACTIVE_CARE' ? 'ALL' : 'ACTIVE_CARE');
              setHighlightedUnitId(null);
              setPage(1);
            }}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              cardFilter === 'ACTIVE_CARE'
                ? 'bg-emerald-100 border-emerald-600 ring-2 ring-emerald-500/30'
                : 'bg-white border-emerald-300 hover:border-emerald-500'
            }`}
          >
            <div className="text-xs font-extrabold text-slate-900">3. ลูกค้าเก่าที่ดูแลอยู่</div>
            <div className="text-2xl font-extrabold text-emerald-800 mt-1">
              {metrics.activeCare.length}{' '}
              <span className="text-xs font-bold text-slate-800">ห้อง</span>
            </div>
            <div className="text-[11px] font-bold text-slate-800 mt-1">
              จากทั้งหมด {metrics.total} ห้องในพอร์ท
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCardFilter(cardFilter === 'TRANSFERRED_IN' ? 'ALL' : 'TRANSFERRED_IN');
              setHighlightedUnitId(null);
              setPage(1);
            }}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              cardFilter === 'TRANSFERRED_IN'
                ? 'bg-sky-100 border-sky-600 ring-2 ring-sky-500/30'
                : 'bg-white border-sky-300 hover:border-sky-500'
            }`}
          >
            <div className="text-xs font-extrabold text-slate-900">4. ลูกค้าที่โอนมาดูแลต่อ</div>
            <div className="text-2xl font-extrabold text-sky-800 mt-1">
              {metrics.transferredIn.length}{' '}
              <span className="text-xs font-bold text-slate-800">ห้อง</span>
            </div>
            <div className="text-[11px] font-bold text-slate-800 mt-1">รับโอนจากคลังกลางหรือทีม</div>
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-300 p-4 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row gap-2.5">
            <select
              value={projectFilter}
              onChange={(e) => {
                setProjectFilter(e.target.value);
                setHighlightedUnitId(null);
                setPage(1);
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value="ALL">ทุกโครงการ ({myUnits.length} ห้อง)</option>
              {projectList.map(([proj, count]) => (
                <option key={proj} value={proj}>
                  {proj} ({count} ห้อง)
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setHighlightedUnitId(null);
                setPage(1);
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value="ALL">ทุกสถานะในพอร์ต ({myUnits.length} ห้อง)</option>
              {statusList.map(([st, count]) => (
                <option key={st} value={st}>
                  สถานะ: {st} ({count} ห้อง)
                </option>
              ))}
            </select>

            <input
              type="text"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setHighlightedUnitId(null);
                setPage(1);
              }}
              placeholder="ค้นหาเลขห้อง, ผู้เช่า, เจ้าของ, สาเหตุ..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-900"
            />

            {(cardFilter !== 'ALL' ||
              projectFilter !== 'ALL' ||
              statusFilter !== 'ALL' ||
              searchText.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setCardFilter('ALL');
                  setProjectFilter('ALL');
                  setStatusFilter('ALL');
                  setSearchText('');
                  setHighlightedUnitId(null);
                  setPage(1);
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-slate-900 cursor-pointer whitespace-nowrap"
              >
                ล้างตัวกรอง
              </button>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-300">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white border-b border-slate-900">
                  <th className="py-2.5 px-3 font-extrabold text-white">โครงการ / ห้อง / สถานะ</th>
                  <th className="py-2.5 px-3 font-extrabold text-white text-right">ค่าเช่า</th>
                  <th className="py-2.5 px-3 font-extrabold text-white">วันหมดสัญญา / วันว่าง</th>
                  <th className="py-2.5 px-3 font-extrabold text-white">
                    ลูกค้า &amp; สถานะแจ้งทีม Center ล่าสุด
                  </th>
                  <th className="py-2.5 px-3 font-extrabold text-white text-right">แจ้งอัปเดต</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {pagedUnits.map((u) => {
                  const daysLeft =
                    u.portfolio_status === 'เช่าปกติ'
                      ? calculateDaysUntil(u.latest_lease_end, todayStr)
                      : null;
                  const isHighlighted = highlightedUnitId === u.id;
                  return (
                    <tr
                      key={u.id}
                      className={
                        isHighlighted
                          ? 'bg-amber-100/90 transition'
                          : 'hover:bg-slate-50 transition'
                      }
                    >
                      <td className="py-2.5 px-3">
                        <div className="font-extrabold text-slate-900">{u.project_name}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-[11px] font-bold text-slate-900">
                            ห้อง <strong>{u.room_no}</strong>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getPortfolioStatusBadgeClass(
                              u.portfolio_status
                            )}`}
                          >
                            {u.portfolio_status || 'ไม่ระบุสถานะ'}
                          </span>
                        </div>
                        {u.status_reason && (
                          <div className="text-[10px] font-bold text-rose-800 mt-1">
                            สาเหตุ: {u.status_reason}
                          </div>
                        )}
                        {u.next_followup_date && (
                          <div className="text-[10px] font-extrabold text-sky-900 mt-0.5">
                            🔄 นัดทักเจ้าของ: {formatThaiSlashFromIso(u.next_followup_date)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold text-slate-950 whitespace-nowrap">
                        {formatMoney(u.current_rent)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-bold text-slate-950">
                        <div>{u.latest_lease_end || '-'}</div>
                        {u.available_from_date && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-sky-100 text-sky-900 border border-sky-300">
                            🗓️ ว่าง {formatThaiSlashFromIso(u.available_from_date)}
                          </span>
                        )}
                        {daysLeft !== null && daysLeft >= 0 && daysLeft <= 45 && (
                          <span
                            className={`inline-block mt-0.5 ml-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                              daysLeft <= 30
                                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                : 'bg-amber-100 text-amber-900 border border-amber-300'
                            }`}
                          >
                            เหลือ {daysLeft} วัน
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-slate-950 font-semibold">
                          ผู้เช่า: <strong>{u.current_tenant_name || '-'}</strong>{' '}
                          <span className="text-slate-800">{u.current_tenant_phone || ''}</span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-800">
                          เจ้าของ: {u.current_owner_name || '-'} {u.current_owner_phone || ''}
                        </div>
                        {u.last_contact_note && (
                          <div className="text-[11px] font-bold text-slate-950 bg-sky-50 border border-sky-200 px-2.5 py-1 rounded-lg mt-1">
                            {u.last_contact_note}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openReportModal(u)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                        >
                          + แจ้งสถานะ Center
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs font-bold text-slate-900">
            <span>
              ทั้งหมด {filteredUnits.length} ห้อง • หน้า {safePage} / {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => {
                  setHighlightedUnitId(null);
                  setPage((p) => Math.max(1, p - 1));
                }}
                className="px-3 py-1 rounded-lg border border-slate-300 bg-white text-slate-950 font-extrabold disabled:opacity-40 cursor-pointer"
              >
                ← ก่อนหน้า
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => {
                  setHighlightedUnitId(null);
                  setPage((p) => Math.min(totalPages, p + 1));
                }}
                className="px-3 py-1 rounded-lg border border-slate-300 bg-white text-slate-950 font-extrabold disabled:opacity-40 cursor-pointer"
              >
                ถัดไป →
              </button>
            </div>
          </div>
        </div>
      </div>

      {noteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCareNote}
            className="bg-white text-slate-900 rounded-2xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-300 max-h-[90vh] overflow-y-auto"
          >
            <div>
              <h3 className="text-base font-extrabold text-slate-950">
                แจ้งอัปเดตสถานะห้อง / วันว่างให้ทีม Center
              </h3>
              <p className="text-xs font-bold text-slate-800 mt-0.5">
                {noteTarget.project_name} ห้อง {noteTarget.room_no}
              </p>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-950 mb-1">
                สถานะ / เรื่องที่ต้องการแจ้งทีม Center
              </label>
              <select
                value={noteCategory}
                onChange={(e) => handleActionCategoryChange(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-950 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {AG_ACTION_GROUPS.map((opt) => (
                  <option key={opt.label} value={opt.label} className="text-slate-950 bg-white">
                    {opt.label}
                  </option>
                ))}
              </select>
              {selectedActionMeta?.suggestedPortfolioStatus && (
                <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-[11px] font-bold text-sky-950">
                  📌 ระบบจะส่งแจ้งทีม Center ให้ปรับสถานะพอร์ตเป็น:{' '}
                  <strong>{selectedActionMeta.suggestedPortfolioStatus}</strong>
                </div>
              )}
            </div>

            {noteCategory === 'อื่นๆ (ระบุสถานะ / เงื่อนไขเพิ่มเติมเอง)' && (
              <div>
                <label className="block text-xs font-extrabold text-slate-950 mb-1">
                  ระบุสถานะ / เงื่อนไขเพิ่มเติม <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customStatusInput}
                  onChange={(e) => setCustomStatusInput(e.target.value)}
                  placeholder="เช่น เจ้าของไม่จ่ายค่าส่วนกลาง / รอเจรจาค่าเช่า..."
                  className="w-full px-3 py-2.5 rounded-xl border border-amber-400 bg-amber-50/50 text-xs font-bold text-slate-950 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-extrabold text-slate-950 mb-1">
                  📅 วันที่ติดต่อจริง (ย้อนหลังได้)
                </label>
                <input
                  type="date"
                  required
                  value={contactDateInput}
                  onChange={(e) => setContactDateInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-950 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-sky-950 mb-1">
                  🗓️ วันที่ห้องว่าง / ทำการตลาดรอ
                </label>
                <input
                  type="date"
                  value={availableFromInput}
                  onChange={(e) => setAvailableFromInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-sky-400 bg-sky-50/50 text-xs font-bold text-slate-950 focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-950 mb-1">
                🔄 นัดทักเจ้าของรอบหน้า (กรณีปล่อยเจ้าอื่น / ดูแลต่อเอง)
              </label>
              <input
                type="date"
                value={nextFollowupInput}
                onChange={(e) => setNextFollowupInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-amber-50/40 text-xs font-bold text-slate-950 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-950 mb-1">
                รายละเอียดเพิ่มเติม / เงื่อนไขการทำตลาดรอ <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={noteDetail}
                onChange={(e) => setNoteDetail(e.target.value)}
                placeholder="เช่น ลูกค้าแจ้งไม่ต่อสัญญา ย้ายออกวันที่ 2/1/70 ทำการตลาดเปิดรับลูกค้าใหม่รอได้เลย..."
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-950 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={savingNote}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {savingNote ? 'กำลังส่งแจ้งเตือน...' : '✓ ส่งแจ้งทีม Center & BHub'}
              </button>
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
