'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../../src/utils/supabase';

interface BHubUnit {
  id: string;
  bhub_code: string;
  project_name: string;
  zone_location?: string | null;
  room_no: string;
  floor_no?: string | null;
  portfolio_status: string;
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

type PortfolioFilterType = 'ALL' | 'EXPIRING_45' | 'ISSUE' | 'ACTIVE_CARE' | 'TRANSFERRED_IN';

const PAGE_SIZE = 15;

function getTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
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

export default function AgPortfolioPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [units, setUnits] = useState<BHubUnit[]>([]);
  const [careLogs, setCareLogs] = useState<UnitCareLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [todayStr, setTodayStr] = useState('');

  const [cardFilter, setCardFilter] = useState<PortfolioFilterType>('ALL');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);

  const [noteTarget, setNoteTarget] = useState<BHubUnit | null>(null);
  const [noteCategory, setNoteCategory] = useState<string>('ติดตามต่อสัญญา');
  const [noteDetail, setNoteDetail] = useState<string>('');
  const [savingNote, setSavingNote] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setTodayStr(getTodayIso());
    loadPortfolioData();
  }, []);

  function showToast(type: 'success' | 'error', text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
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

      const primary =
        profile?.full_name ||
        profile?.name ||
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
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

      const aliases = Array.from(
        new Set(
          [profile?.name, profile?.full_name, primary, ...localAliases]
            .filter(Boolean)
            .map((s) => String(s).trim().toLowerCase())
            .filter((s) => s.length >= 2)
        )
      );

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
    return units.filter((u) => {
      const pc = String(u.ag_pc || '').trim().toLowerCase();
      const fo = String(u.ag_fo || '').trim().toLowerCase();
      const assignee = String(u.center_assignee || '').trim().toLowerCase();
      return names.some(
        (n) =>
          (pc && pc.includes(n)) ||
          (fo && fo.includes(n)) ||
          (assignee && assignee.includes(n))
      );
    });
  }, [units, currentUser]);

  const issueKeys = useMemo(() => {
    const set = new Set<string>();
    careLogs.forEach((log) => {
      const text = `${log.category || ''} ${log.detail_summary || ''}`;
      if (/ร้องเรียน|ซ่อม|ใบเตือน|ยกเลิก|ข้อพิพาท|ปัญหา/i.test(text)) {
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
      if (assignee && names.some((n) => assignee.includes(n))) {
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

      if (searchText.trim()) {
        const q = searchText.toLowerCase();
        return (
          (u.project_name || '').toLowerCase().includes(q) ||
          (u.room_no || '').toLowerCase().includes(q) ||
          (u.current_tenant_name || '').toLowerCase().includes(q) ||
          (u.current_owner_name || '').toLowerCase().includes(q)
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
  }, [myUnits, cardFilter, projectFilter, searchText, metrics]);

  const totalPages = Math.max(1, Math.ceil(filteredUnits.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedUnits = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredUnits.slice(start, start + PAGE_SIZE);
  }, [filteredUnits, safePage]);

  async function handleSaveCareNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTarget || !noteDetail.trim()) return;

    setSavingNote(true);
    try {
      const actor = currentUser?.full_name || currentUser?.name || 'AG';
      const nowIso = new Date().toISOString();
      const summaryLine = `[${noteCategory}] ${noteDetail.trim()} (${actor})`;

      const { error: unitErr } = await supabase
        .from('bhub_units')
        .update({
          last_contact_note: summaryLine,
          last_contact_at: nowIso,
          last_contact_by: actor,
        })
        .eq('id', noteTarget.id);

      if (unitErr) throw unitErr;

      await supabase.from('bhub_unit_care_logs').insert([
        {
          unit_id: noteTarget.id,
          bhub_code: noteTarget.bhub_code || null,
          room_no: noteTarget.room_no || null,
          event_date: getTodayIso(),
          category: noteCategory,
          detail_summary: `${noteDetail.trim()} • บันทึกโดย AG: ${actor}`,
        },
      ]);

      showToast(
        'success',
        `บันทึกโน้ต ${noteTarget.project_name} ห้อง ${noteTarget.room_no} และซิงก์ไป BHub Assistant แล้ว`
      );
      setNoteTarget(null);
      setNoteDetail('');
      await loadPortfolioData();
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกโน้ตไม่สำเร็จ');
    } finally {
      setSavingNote(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        กำลังโหลดพอร์ทลูกค้าเก่าและสัญญาใกล้ครบกำหนด...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-medium border ${
              toast.type === 'success'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-rose-600 text-white border-rose-500'
            }`}
          >
            {toast.text}
          </div>
        )}

        <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-bold text-amber-400">
              AG Portfolio &amp; Renewal Alert • เชื่อมข้อมูลกับ BHub Assistant
            </div>
            <h1 className="text-xl md:text-2xl font-bold">
              พอร์ทลูกค้าเก่า &amp; แจ้งเตือนสัญญาใกล้ครบกำหนด
            </h1>
            <div className="text-xs text-slate-300">
              ผู้ใช้งาน: <strong className="text-white">{currentUser?.full_name || currentUser?.name}</strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/my-work"
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition"
            >
              📋 คิวงานที่เพิ่งลงระบบ
            </Link>
            <Link
              href="/assistant"
              className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition"
            >
              🤖 BHub Assistant
            </Link>
            <button
              type="button"
              onClick={loadPortfolioData}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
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
              setPage(1);
            }}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              cardFilter === 'EXPIRING_45'
                ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-500/20'
                : 'bg-white border-amber-200 hover:border-amber-400'
            }`}
          >
            <div className="text-xs font-bold text-amber-900">1. สัญญาใกล้ครบกำหนด</div>
            <div className="text-2xl font-extrabold text-amber-700 mt-1">
              {metrics.expiring45.length} <span className="text-xs font-semibold">ห้อง (≤45 วัน)</span>
            </div>
            <div className="text-[11px] text-amber-800 mt-1">
              เร่งด่วน ≤30 วัน: <strong>{metrics.urgent30}</strong> ห้อง
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCardFilter(cardFilter === 'ISSUE' ? 'ALL' : 'ISSUE');
              setPage(1);
            }}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              cardFilter === 'ISSUE'
                ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-500/20'
                : 'bg-white border-rose-200 hover:border-rose-400'
            }`}
          >
            <div className="text-xs font-bold text-rose-900">2. ห้องที่มีปัญหา</div>
            <div className="text-2xl font-extrabold text-rose-700 mt-1">
              {metrics.issueUnits.length} <span className="text-xs font-semibold">ห้อง</span>
            </div>
            <div className="text-[11px] text-rose-800 mt-1">ต้องติดตาม / ซ่อม / ร้องเรียน</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCardFilter(cardFilter === 'ACTIVE_CARE' ? 'ALL' : 'ACTIVE_CARE');
              setPage(1);
            }}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              cardFilter === 'ACTIVE_CARE'
                ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20'
                : 'bg-white border-emerald-200 hover:border-emerald-400'
            }`}
          >
            <div className="text-xs font-bold text-emerald-900">3. ลูกค้าเก่าที่ดูแลอยู่</div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">
              {metrics.activeCare.length} <span className="text-xs font-semibold">ห้อง</span>
            </div>
            <div className="text-[11px] text-emerald-800 mt-1">จากทั้งหมด {metrics.total} ห้องในพอร์ท</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCardFilter(cardFilter === 'TRANSFERRED_IN' ? 'ALL' : 'TRANSFERRED_IN');
              setPage(1);
            }}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              cardFilter === 'TRANSFERRED_IN'
                ? 'bg-sky-50 border-sky-500 ring-2 ring-sky-500/20'
                : 'bg-white border-sky-200 hover:border-sky-400'
            }`}
          >
            <div className="text-xs font-bold text-sky-900">4. ลูกค้าที่โอนมาดูแลต่อ</div>
            <div className="text-2xl font-extrabold text-sky-700 mt-1">
              {metrics.transferredIn.length} <span className="text-xs font-semibold">ห้อง</span>
            </div>
            <div className="text-[11px] text-sky-800 mt-1">รับโอนจากคลังกลางหรือทีม</div>
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={projectFilter}
              onChange={(e) => {
                setProjectFilter(e.target.value);
                setPage(1);
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs sm:text-sm font-bold text-slate-800"
            >
              <option value="ALL">ทุกโครงการ ({myUnits.length} ห้อง)</option>
              {projectList.map(([proj, count]) => (
                <option key={proj} value={proj}>
                  {proj} ({count} ห้อง)
                </option>
              ))}
            </select>

            <input
              type="text"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setPage(1);
              }}
              placeholder="ค้นหาเลขห้อง, ผู้เช่า, เจ้าของ..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <th className="py-2.5 px-3 font-bold">โครงการ / ห้อง</th>
                  <th className="py-2.5 px-3 font-bold text-right">ค่าเช่า</th>
                  <th className="py-2.5 px-3 font-bold">วันหมดสัญญา</th>
                  <th className="py-2.5 px-3 font-bold">ลูกค้า &amp; การติดต่อล่าสุด</th>
                  <th className="py-2.5 px-3 font-bold text-right">อัปเดต</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {pagedUnits.map((u) => {
                  const daysLeft =
                    u.portfolio_status === 'เช่าปกติ'
                      ? calculateDaysUntil(u.latest_lease_end, todayStr)
                      : null;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{u.project_name}</div>
                        <div className="text-[11px] text-slate-500">
                          ห้อง <strong>{u.room_no}</strong> • {u.portfolio_status}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                        {formatMoney(u.current_rent)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div>{u.latest_lease_end || '-'}</div>
                        {daysLeft !== null && daysLeft >= 0 && daysLeft <= 45 && (
                          <span
                            className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              daysLeft <= 30
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            เหลือ {daysLeft} วัน
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-slate-800">
                          ผู้เช่า: <strong>{u.current_tenant_name || '-'}</strong>{' '}
                          <span className="text-slate-500">{u.current_tenant_phone || ''}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          เจ้าของ: {u.current_owner_name || '-'} {u.current_owner_phone || ''}
                        </div>
                        {u.last_contact_note && (
                          <div className="text-[11px] text-indigo-900 bg-indigo-50 px-2 py-0.5 rounded mt-1">
                            {u.last_contact_note}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setNoteTarget(u);
                            setNoteCategory('ติดตามต่อสัญญา');
                            setNoteDetail('');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 font-bold cursor-pointer"
                        >
                          + บันทึกโน้ต
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              ทั้งหมด {filteredUnits.length} ห้อง • หน้า {safePage} / {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40 cursor-pointer"
              >
                ← ก่อนหน้า
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40 cursor-pointer"
              >
                ถัดไป →
              </button>
            </div>
          </div>
        </div>
      </div>

      {noteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCareNote}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">
                บันทึกการติดต่อลูกค้า (เชื่อม BHub Assistant)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {noteTarget.project_name} ห้อง {noteTarget.room_no}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">ประเภทการบันทึก</label>
              <select
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
              >
                <option value="ติดตามต่อสัญญา">ติดตามต่อสัญญา</option>
                <option value="แจ้งเตือนใกล้ครบกำหนด">แจ้งเตือนใกล้ครบกำหนด</option>
                <option value="อัปเดตข้อมูลผู้เช่า/เจ้าของ">อัปเดตข้อมูลผู้เช่า/เจ้าของ</option>
                <option value="แจ้งปัญหา/ซ่อมแซม">แจ้งปัญหา/ซ่อมแซม</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                รายละเอียดการติดต่อ / สถานะล่าสุด
              </label>
              <textarea
                rows={3}
                required
                value={noteDetail}
                onChange={(e) => setNoteDetail(e.target.value)}
                placeholder="เช่น ผู้เช่าแจ้งยืนยันต่อสัญญาอีก 1 ปี รอทำสัญญา..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={savingNote}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                {savingNote ? 'กำลังบันทึก...' : '✓ บันทึกและส่งไป BHub Assistant'}
              </button>
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold cursor-pointer"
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
