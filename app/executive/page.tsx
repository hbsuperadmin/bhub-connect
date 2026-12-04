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
  // สถานะการล็อกรหัสผ่านหน้าผู้บริหาร
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);

  // ข้อมูลพอร์ท (จะโหลดก็ต่อเมื่อปลดล็อกรหัสผ่านแล้วเท่านั้น)
  const [units, setUnits] = useState<BHubUnit[]>([]);
  const [leases, setLeases] = useState<LeaseHistoryRow[]>([]);
  const [careLogs, setCareLogs] = useState<UnitCareLogRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [todayStr, setTodayStr] = useState('2026-12-05');

  const [serviceFeePct, setServiceFeePct] = useState<number>(8.33);
  const [monthlyShopCost, setMonthlyShopCost] = useState<number>(45000);
  const [selectedZone, setSelectedZone] = useState<string>('ALL');

  // ตรวจ sessionStorage ครั้งเดียวตอนเปิดหน้า
  useEffect(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    setTodayStr(`${yyyy}-${mm}-${dd}`);

    try {
      if (typeof window !== 'undefined' && window.sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1') {
        setIsUnlocked(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // ตัวนับเวลาถอยหลังเมื่อกรอกรหัสผิดเกินกำหนด (กันการเดารหัสซ้ำ)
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
      // ป้องกัน unhandled promise rejection ที่ทำให้หน้าค้าง
    } finally {
      setLoading(false);
    }
  }, []);

  // โหลดข้อมูลเฉพาะเมื่อปลดล็อกแล้วเท่านั้น
  useEffect(() => {
    if (!isUnlocked) return;
    fetchExecutiveData();
  }, [isUnlocked, fetchExecutiveData]);

  function handleUnlockSubmit
