'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { supabase } from '../../src/utils/supabase';

interface BHubUnit {
  id: string;
  bhub_code: string;
  project_name: string;
  zone_location?: string | null;
  room_no: string;
  system_entry_date?: string | null;
  portfolio_status: string;
  current_rent?: number | null;
  latest_lease_end?: string | null;
  ag_pc?: string | null;
  pc_status: string;
  center_assignee?: string | null;
}

interface LeaseHistoryRow {
  id: string;
  bhub_code: string;
  lease_type: string;
  contract_date?: string | null;
  lease_start_date?: string | null;
  prev_rent?: number | null;
  new_rent?: number | null;
  rent_diff_amount?: number | null;
}

interface UnitCareLogRow {
  id: string;
  bhub_code: string;
  event_date: string;
  category: string;
}

// ตั้งรหัสผ่านสำหรับ Superadmin / ผู้บริหาร (หรือตั้งผ่าน Env: NEXT_PUBLIC_EXEC_PASSCODE)
const EXEC_PASSCODE =
  process.env.NEXT_PUBLIC_EXEC_PASSCODE || 'HB-Exec#2026';

const SESSION_UNLOCK_KEY = 'bhub_exec_unlocked_v1';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 60;

function formatMoney(val: number): string {
  return `${Math.round(val).toLocaleString('th-TH')} ฿`;
}

function calculateDaysUntil(isoDateStr?: string | null, referenceIsoDate?: string): number | null {
  if (!isoDateStr || !referenceIsoDate) return null;
  const target = new Date(`${isoDateStr.slice(0, 10)}T00:00:00`);
  const base = new Date(`${referenceIsoDate}T00:00:00`);
  if (Number.isNaN(target.getTime()) || Number.isNaN(base.getTime())) return null;
  return Math.round((target.getTime() - base.getTime()) / (1000 * 60 * 60 * 24));
}

export default function ExecutivePage() {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);

  const [units, setUnits] = useState<BHubUnit[]>([]);
  const [leases, setLeases] = useState<LeaseHistoryRow[]>([]);
  const [careLogs, setCareLogs] = useState<UnitCareLogRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [todayStr, setTodayStr] = useState('2026-12-05');

  const [serviceFeePct, setServiceFeePct] = useState<number>(8.33);
  const [monthlyShopCost, setMonthlyShopCost] = useState<number>(45000);
  const [selectedZone, setSelectedZone] = useState<string>('ALL');

  useEffect(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    setTodayStr(`${yyyy}-${mm}-${dd}`);

    try {
      if (
        typeof window !== 'undefined' &&
        window.sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1'
      ) {
        setIsUnlocked(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  const fetchExecutiveData = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: uData }, { data: lData }, { data: cData }] = await Promise.all([
        supabase.from('bhub_units').select('*'),
        supabase.from('bhub_lease_history').select('*'),
        supabase.from('bhub_unit_care_logs').select('id, bhub_code, event_date, category'),
      ]);
      if (uData) setUnits(uData as BHubUnit[]);
      if (lData) setLeases(lData as LeaseHistoryRow[]);
      if (cData) setCareLogs(cData as UnitCareLogRow[]);
    } catch {
      // ป้องกัน unhandled rejection ที่ทำให้หน้าค้าง
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isUnlocked) return;
    fetchExecutiveData();
  }, [isUnlocked, fetchExecutiveData]);

  function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (cooldownSec > 0) return;

    if (passcodeInput.trim() === EXEC_PASSCODE) {
      setIsUnlocked(true);
      setAuthError(null);
      setFailedAttempts(0);
      setPasscodeInput('');
      try {
        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
        }
      } catch {
        // ignore storage errors
      }
    } else {
      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      setPasscodeInput('');
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        setCooldownSec(LOCKOUT_SECONDS);
        setFailedAttempts(0);
        setAuthError(`กรอกรหัสผิดเกินกำหนด กรุณารอ ${LOCKOUT_SECONDS} วินาทีแล้วลองใหม่`);
      } else {
        setAuthError(
          `รหัสผ่านไม่ถูกต้อง (เหลือโอกาสอีก ${MAX_FAILED_ATTEMPTS - nextAttempts} ครั้ง)`
        );
      }
    }
  }

  function handleLockScreen() {
    setIsUnlocked(false);
    setPasscodeInput('');
    setAuthError(null);
    setUnits([]);
    setLeases([]);
    setCareLogs([]);
    try {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(SESSION_UNLOCK_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }

  const currentYear = todayStr ? Number(todayStr.slice(0, 4)) : 2026;
  const lastYear = currentYear - 1;

  const kpi = useMemo(() => {
    const totalRooms = units.length;
    const activeUnits = units.filter((u) => u.portfolio_status === 'เช่าปกติ');
    const movedOutUnits = units.filter((u) => u.portfolio_status === 'ครบกำหนดแล้วย้ายออก');
    const problemUnits = units.filter(
      (u) => u.portfolio_status === 'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)'
    );
    const churnedUnits = units.filter((u) => u.portfolio_status === 'หลุดจากสต็อก');

    const activeMonthlyRent = activeUnits.reduce((sum, u) => sum + Number(u.current_rent || 0), 0);
    const avgRentPerRoom = activeUnits.length > 0 ? activeMonthlyRent / activeUnits.length : 0;

    const retentionRate =
      totalRooms > 0 ? Math.round((activeUnits.length / totalRooms) * 1000) / 10 : 0;

    const roomsThisYear = units.filter((u) => {
      const d = u.system_entry_date || u.latest_lease_end;
      return d && Number(d.slice(0, 4)) === currentYear;
    }).length;

    const roomsLastYear = units.filter((u) => {
      const d = u.system_entry_date || u.latest_lease_end;
      return d && Number(d.slice(0, 4)) === lastYear;
    }).length;

    const yoyRoomGrowthPct =
      roomsLastYear > 0
        ? Math.round(((roomsThisYear - roomsLastYear) / roomsLastYear) * 1000) / 10
        : null;

    let expiring30Rent = 0;
    let expiring30Count = 0;
    let expiring90Rent = 0;
    let expiring90Count = 0;

    if (todayStr) {
      activeUnits.forEach((u) => {
        const days = calculateDaysUntil(u.latest_lease_end, todayStr);
        if (days !== null && days >= 0) {
          if (days <= 30) {
            expiring30Rent += Number(u.current_rent || 0);
            expiring30Count += 1;
          }
          if (days <= 90) {
            expiring90Rent += Number(u.current_rent || 0);
            expiring90Count += 1;
          }
        }
      });
    }

    const unassignedResigned = units.filter(
      (u) => u.pc_status === 'ลาออก (ส่งคลังกลาง)' && !u.center_assignee
    );

    const renewalLeases = leases.filter((l) => (l.lease_type || '').includes('ต่อสัญญา'));
    const netRentDiff = leases.reduce((sum, l) => sum + Number(l.rent_diff_amount || 0), 0);

    return {
      totalRooms,
      activeCount: activeUnits.length,
      movedOutCount: movedOutUnits.length,
      problemCount: problemUnits.length,
      churnedCount: churnedUnits.length,
      activeMonthlyRent,
      avgRentPerRoom,
      retentionRate,
      currentYear,
      lastYear,
      roomsThisYear,
      roomsLastYear,
      yoyRoomGrowthPct,
      expiring30Rent,
      expiring30Count,
      expiring90Rent,
      expiring90Count,
      unassignedResignedCount: unassignedResigned.length,
      renewalCyclesCount: renewalLeases.length,
      netRentDiff,
    };
  }, [units, leases, todayStr, currentYear, lastYear]);

  const zoneSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        zone: string;
        totalRooms: number;
        activeRooms: number;
        movedOutRooms: number;
        problemRooms: number;
        activeRent: number;
        roomsThisYear: number;
        roomsLastYear: number;
        repairs: number;
        issues: number;
      }
    >();

    const careByCode = new Map<string, { repairs: number; issues: number }>();
    careLogs.forEach((c) => {
      const cur = careByCode.get(c.bhub_code) || { repairs: 0, issues: 0 };
      if (c.category === 'การซ่อมแซม') cur.repairs += 1;
      if (['ออกใบเตือน', 'ออกหนังสือยกเลิกสัญญา', 'ข้อพิพาท'].includes(c.category)) {
        cur.issues += 1;
      }
      careByCode.set(c.bhub_code, cur);
    });

    units.forEach((u) => {
      const z = u.zone_location || 'ไม่ระบุโซน';
      const entry = map.get(z) || {
        zone: z,
        totalRooms: 0,
        activeRooms: 0,
        movedOutRooms: 0,
        problemRooms: 0,
        activeRent: 0,
        roomsThisYear: 0,
        roomsLastYear: 0,
        repairs: 0,
        issues: 0,
      };

      entry.totalRooms += 1;
      if (u.portfolio_status === 'เช่าปกติ') {
        entry.activeRooms += 1;
        entry.activeRent += Number(u.current_rent || 0);
      } else if (u.portfolio_status === 'ครบกำหนดแล้วย้ายออก') {
        entry.movedOutRooms += 1;
      } else if (u.portfolio_status === 'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)') {
        entry.problemRooms += 1;
      }

      const d = u.system_entry_date || u.latest_lease_end;
      if (d) {
        const yr = Number(d.slice(0, 4));
        if (yr === currentYear) entry.roomsThisYear += 1;
        if (yr === lastYear) entry.roomsLastYear += 1;
      }

      const cStats = careByCode.get(u.bhub_code);
      if (cStats) {
        entry.repairs += cStats.repairs;
        entry.issues += cStats.issues;
      }

      map.set(z, entry);
    });

    return Array.from(map.values())
      .map((item) => {
        const estMonthlyRevenue = item.activeRent * (serviceFeePct / 100);
        const netAfterShopCost = estMonthlyRevenue - monthlyShopCost;
        const yoyPct =
          item.roomsLastYear > 0
            ? Math.round(((item.roomsThisYear - item.roomsLastYear) / item.roomsLastYear) * 1000) /
              10
            : null;
        return {
          ...item,
          estMonthlyRevenue,
          netAfterShopCost,
          yoyPct,
        };
      })
      .sort((a, b) => b.activeRent - a.activeRent);
  }, [units, careLogs, currentYear, lastYear, serviceFeePct, monthlyShopCost]);

  const projectSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        project: string;
        zone: string;
        totalRooms: number;
        activeRooms: number;
        movedOutRooms: number;
        problemRooms: number;
        churnedRooms: number;
        activeRent: number;
        repairs: number;
        issues: number;
      }
    >();

    const careByCode = new Map<string, { repairs: number; issues: number }>();
    careLogs.forEach((c) => {
      const cur = careByCode.get(c.bhub_code) || { repairs: 0, issues: 0 };
      if (c.category === 'การซ่อมแซม') cur.repairs += 1;
      if (['ออกใบเตือน', 'ออกหนังสือยกเลิกสัญญา', 'ข้อพิพาท'].includes(c.category)) {
        cur.issues += 1;
      }
      careByCode.set(c.bhub_code, cur);
    });

    units.forEach((u) => {
      const z = u.zone_location || 'ไม่ระบุโซน';
      if (selectedZone !== 'ALL' && z !== selectedZone) return;

      const pName = u.project_name || 'ไม่ระบุโครงการ';
      const cur = map.get(pName) || {
        project: pName,
        zone: z,
        totalRooms: 0,
        activeRooms: 0,
        movedOutRooms: 0,
        problemRooms: 0,
        churnedRooms: 0,
        activeRent: 0,
        repairs: 0,
        issues: 0,
      };

      cur.totalRooms += 1;
      if (u.portfolio_status === 'เช่าปกติ') {
        cur.activeRooms += 1;
        cur.activeRent += Number(u.current_rent || 0);
      } else if (u.portfolio_status === 'ครบกำหนดแล้วย้ายออก') {
        cur.movedOutRooms += 1;
      } else if (u.portfolio_status === 'ยกเลิกห้องมีปัญหา (หาลูกค้าใหม่แล้ว)') {
        cur.problemRooms += 1;
      } else if (u.portfolio_status === 'หลุดจากสต็อก') {
        cur.churnedRooms += 1;
      }

      const cStats = careByCode.get(u.bhub_code);
      if (cStats) {
        cur.repairs += cStats.repairs;
        cur.issues += cStats.issues;
      }

      map.set(pName, cur);
    });

    return Array.from(map.values()).sort((a, b) => b.totalRooms - a.totalRooms);
  }, [units, careLogs, selectedZone]);

  const agConcentration = useMemo(() => {
    const map = new Map<string, { name: string; activeRooms: number; activeRent: number }>();
    units
      .filter((u) => u.portfolio_status === 'เช่าปกติ')
      .forEach((u) => {
        const name = u.ag_pc || 'ไม่ระบุ AG(PC)';
        const cur = map.get(name) || { name, activeRooms: 0, activeRent: 0 };
        cur.activeRooms += 1;
        cur.activeRent += Number(u.current_rent || 0);
        map.set(name, cur);
      });
    return Array.from(map.values()).sort((a, b) => b.activeRooms - a.activeRooms);
  }, [units]);

  // หน้าจอรับรหัสผ่านก่อนเข้าดูข้อมูลผู้บริหาร
  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200/90 p-7 shadow-xs space-y-5">
          <div className="space-y-1.5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#0B2545] text-white flex items-center justify-center mx-auto text-lg font-bold">
              🔐
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#2596BE] pt-1">
              Superadmin / Executive Passcode
            </div>
            <h1 className="text-xl font-bold text-[#0B2545]">
              ยืนยันรหัสผ่านเข้าหน้าผู้บริหาร
            </h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              หน้านี้จำกัดสิทธิ์เฉพาะผู้มีรหัสผ่านเท่านั้น เพื่อป้องกันการเข้าถึงข้อมูลรายได้และพอร์ทเชิงบริหารโดยไม่ได้รับอนุญาต
            </p>
          </div>

          <form onSubmit={handleUnlockSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">
                รหัสผ่านเข้าใช้งาน (Passcode)
              </label>
              <input
                type="password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                disabled={cooldownSec > 0}
                placeholder="กรอกรหัสผ่านผู้บริหาร"
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white focus:outline-none focus:border-[#2596BE] disabled:opacity-50"
              />
            </div>

            {authError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={cooldownSec > 0}
              className="w-full py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white font-semibold transition cursor-pointer disabled:opacity-50"
            >
              {cooldownSec > 0 ? `รอ ${cooldownSec} วินาที...` : 'ปลดล็อกเข้าใช้งาน'}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <Link
              href="/assistant"
              className="text-slate-500 hover:text-slate-800 font-medium"
            >
              ← ไปหน้าแฟ้มรายห้อง
            </Link>
            <Link
              href="/"
              className="text-[#2596BE] hover:underline font-semibold"
            >
              กลับหน้าหลัก
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 antialiased">
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-2.5 h-9 rounded-full bg-[#0B2545]" />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#2596BE]">
                Executive Portfolio Intelligence
              </div>
              <h1 className="text-xl font-bold text-[#0B2545]">
                ภาพรวมพอร์ทและสาขา (BHub Executive View)
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={fetchExecutiveData}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              อัปเดตตัวเลขล่าสุด
            </button>
            <Link
              href="/assistant"
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold transition"
            >
              เปิดแฟ้มรายห้อง (Operation)
            </Link>
            <button
              type="button"
              onClick={handleLockScreen}
              className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition cursor-pointer"
            >
              🔒 ล็อกหน้าจอ
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-16 text-center text-sm text-slate-400">
            กำลังประมวลผลข้อมูลพอร์ททั้งหมด...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
                <div className="text-xs font-medium text-slate-500">ลูกค้า / ห้องในมือทั้งหมด</div>
                <div className="text-3xl font-extrabold text-[#0B2545] mt-1.5">
                  {kpi.totalRooms.toLocaleString('th-TH')}{' '}
                  <span className="text-sm font-semibold text-slate-400">ห้อง</span>
                </div>
                <div className="text-xs text-emerald-700 mt-2 font-medium">
                  เช่าปกติ {kpi.activeCount} ห้อง ({kpi.retentionRate}% ของพอร์ท)
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
                <div className="text-xs font-medium text-slate-500">ฐานค่าเช่าหมุนเวียนต่อเดือน</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5">
                  {formatMoney(kpi.activeMonthlyRent)}
                </div>
                <div className="text-xs text-slate-500 mt-2">
                  ค่าเช่าเฉลี่ย{' '}
                  <strong className="text-slate-700">{formatMoney(kpi.avgRentPerRoom)}</strong> / ห้อง
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
                <div className="text-xs font-medium text-slate-500">
                  อัตราการเติบโตพอร์ท ({kpi.currentYear} vs {kpi.lastYear})
                </div>
                <div className="text-3xl font-extrabold text-[#2596BE] mt-1.5">
                  {kpi.yoyRoomGrowthPct !== null
                    ? `${kpi.yoyRoomGrowthPct > 0 ? '+' : ''}${kpi.yoyRoomGrowthPct}%`
                    : `${kpi.roomsThisYear} ห้อง`}
                </div>
                <div className="text-xs text-slate-500 mt-2">
                  ปีนี้ {kpi.roomsThisYear} ห้อง • ปีก่อน {kpi.roomsLastYear} ห้อง
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
                <div className="text-xs font-medium text-slate-500">
                  รายได้ค่าเช่าที่จะหมดสัญญาใน 90 วัน
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-amber-700 mt-1.5">
                  {formatMoney(kpi.expiring90Rent)}
                </div>
                <div className="text-xs text-slate-500 mt-2">
                  จำนวน <strong className="text-amber-800">{kpi.expiring90Count} ห้อง</strong>{' '}
                  (เร่งด่วน 30 วัน: {kpi.expiring30Count} ห้อง)
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    วิเคราะห์รายได้รายโซน & ความคุ้มค่าของการมีช้อป (Branch / Shop ROI)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ปรับสัดส่วนรายได้บริษัทและต้นทุนช้อปต่อเดือน เพื่อประเมินความคุ้มค่าของแต่ละพื้นที่ได้ทันที
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                    <span className="text-slate-600 font-medium">สัดส่วนรายได้ BHub (%):</span>
                    <input
                      type="number"
                      step="0.5"
                      value={serviceFeePct}
                      onChange={(e) => setServiceFeePct(Number(e.target.value) || 0)}
                      className="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white font-bold text-right text-slate-900"
                    />
                  </div>
                  <div className="flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                    <span className="text-slate-600 font-medium">ต้นทุนคงที่ช้อป/เดือน (฿):</span>
                    <input
                      type="number"
                      step="5000"
                      value={monthlyShopCost}
                      onChange={(e) => setMonthlyShopCost(Number(e.target.value) || 0)}
                      className="w-24 px-2 py-1 rounded-lg border border-slate-300 bg-white font-bold text-right text-slate-900"
                    />
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 bg-slate-50/70">
                      <th className="py-3 px-3 font-semibold">โซนพื้นที่ / สาขา</th>
                      <th className="py-3 px-3 font-semibold text-right">ห้องทั้งหมด</th>
                      <th className="py-3 px-3 font-semibold text-right">เช่าปกติ</th>
                      <th className="py-3 px-3 font-semibold text-right">เติบโต YoY</th>
                      <th className="py-3 px-3 font-semibold text-right">ฐานค่าเช่า/เดือน</th>
                      <th className="py-3 px-3 font-semibold text-right">ประมาณการรายได้บริษัท</th>
                      <th className="py-3 px-3 font-semibold text-right">
                        หักต้นทุนช้อป ({formatMoney(monthlyShopCost)})
                      </th>
                      <th className="py-3 px-3 font-semibold text-center">สถานะความคุ้มค่า</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {zoneSummary.map((z) => {
                      const isProfitable = z.netAfterShopCost >= 0;
                      return (
                        <tr
                          key={z.zone}
                          onClick={() =>
                            setSelectedZone(selectedZone === z.zone ? 'ALL' : z.zone)
                          }
                          className={`hover:bg-sky-50/50 transition cursor-pointer ${
                            selectedZone === z.zone ? 'bg-sky-50/80' : ''
                          }`}
                        >
                          <td className="py-3.5 px-3 font-bold text-slate-800">{z.zone}</td>
                          <td className="py-3.5 px-3 text-right font-semibold">{z.totalRooms}</td>
                          <td className="py-3.5 px-3 text-right text-emerald-700 font-semibold">
                            {z.activeRooms}
                          </td>
                          <td className="py-3.5 px-3 text-right">
                            {z.yoyPct !== null ? (
                              <span
                                className={`font-semibold ${
                                  z.yoyPct >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                }`}
                              >
                                {z.yoyPct > 0 ? '+' : ''}
                                {z.yoyPct}%
                              </span>
                            ) : (
                              <span className="text-slate-400">+{z.roomsThisYear} ห้อง</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-right font-medium text-slate-700">
                            {formatMoney(z.activeRent)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-bold text-[#0B2545]">
                            {formatMoney(z.estMonthlyRevenue)}
                          </td>
                          <td
                            className={`py-3.5 px-3 text-right font-bold ${
                              isProfitable ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {z.netAfterShopCost >= 0 ? '+' : ''}
                            {formatMoney(z.netAfterShopCost)}
                          </td>
                          <td className="py-3.5 px-3 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                isProfitable
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {isProfitable ? 'คุ้มทุนมีช้อป' : 'ควรใช้ทีมออนไลน์/ลดค่าช้อป'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      จำนวนลูกค้าและห้องในมือจริงแต่ละโครงการ ({projectSummary.length} โครงการ)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      นับเฉพาะห้องจริงไม่ซ้ำรอบสัญญา • คลิกแถวโซนด้านบนเพื่อกรองเฉพาะโซนได้
                    </p>
                  </div>
                  {selectedZone !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSelectedZone('ALL')}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      แสดงทุกโซน ({selectedZone} ✕)
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-3 px-3 font-semibold">โครงการ</th>
                        <th className="py-3 px-3 font-semibold text-right">รวมในมือ</th>
                        <th className="py-3 px-3 font-semibold text-right">เช่าปกติ</th>
                        <th className="py-3 px-3 font-semibold text-right">ย้ายออก</th>
                        <th className="py-3 px-3 font-semibold text-right">มีปัญหา/ยกเลิก</th>
                        <th className="py-3 px-3 font-semibold text-right">เคสซ่อม/เตือน</th>
                        <th className="py-3 px-3 font-semibold text-right">ค่าเช่าเช่าปกติ/เดือน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {projectSummary.map((p) => (
                        <tr key={p.project} className="hover:bg-slate-50/80">
                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-800">{p.project}</div>
                            <div className="text-[11px] text-slate-400">{p.zone}</div>
                          </td>
                          <td className="py-3 px-3 text-right font-extrabold text-[#0B2545]">
                            {p.totalRooms}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold text-emerald-700">
                            {p.activeRooms}
                          </td>
                          <td className="py-3 px-3 text-right text-slate-500">{p.movedOutRooms}</td>
                          <td className="py-3 px-3 text-right text-amber-700 font-medium">
                            {p.problemRooms}
                          </td>
                          <td className="py-3 px-3 text-right text-slate-600">
                            {p.repairs + p.issues} ครั้ง
                          </td>
                          <td className="py-3 px-3 text-right font-semibold text-slate-800">
                            {formatMoney(p.activeRent)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-4 space-y-5">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    สัดส่วนสถานะพอร์ทและจุดเฝ้าระวัง
                  </h3>
                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between items-center p-2.5 rounded-xl bg-emerald-50/60">
                      <span className="text-emerald-900 font-medium">เช่าปกติ (สร้างรายได้)</span>
                      <span className="font-bold text-emerald-800">{kpi.activeCount} ห้อง</span>
                    </div>
                    <div className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50">
                      <span className="text-slate-700">ครบกำหนดแล้วย้ายออก</span>
                      <span className="font-bold text-slate-800">{kpi.movedOutCount} ห้อง</span>
                    </div>
                    <div className="flex justify-between items-center p-2.5 rounded-xl bg-amber-50/60">
                      <span className="text-amber-900">ยกเลิกห้องมีปัญหา (หาใหม่แล้ว)</span>
                      <span className="font-bold text-amber-800">{kpi.problemCount} ห้อง</span>
                    </div>
                    <div className="flex justify-between items-center p-2.5 rounded-xl bg-rose-50/60">
                      <span className="text-rose-900">AG ลาออก (รอ Center จัดสรร)</span>
                      <span className="font-bold text-rose-700">
                        {kpi.unassignedResignedCount} ห้อง
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    พอร์ทเช่าปกติแยกตาม AG(PC)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    ช่วยประเมินความเสี่ยงหากมีการเปลี่ยนแปลงบุคลากร
                  </p>
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1 text-xs">
                    {agConcentration.map((ag) => {
                      const sharePct =
                        kpi.activeCount > 0
                          ? Math.round((ag.activeRooms / kpi.activeCount) * 100)
                          : 0;
                      return (
                        <div key={ag.name} className="space-y-1">
                          <div className="flex justify-between font-medium">
                            <span className="text-slate-700">{ag.name}</span>
                            <span className="text-slate-900 font-bold">
                              {ag.activeRooms} ห้อง ({sharePct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-[#0B2545] rounded-full"
                              style={{ width: `${Math.min(100, sharePct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
