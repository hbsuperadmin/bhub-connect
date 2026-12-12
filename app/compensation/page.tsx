'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '../../src/utils/supabase';

interface Appointment {
  id: string;
  project_name: string;
  room_no: string;
  date: string;
  time_slot?: string;
  time?: string;
  case_type: string;
  agent_name?: string;
  field_officer?: string | null;
  assign_status?: string | null;
  doc_status?: string;
  status?: string;
  notes?: string;
  field_arrived_at?: string | null;
  field_claim_status?: string | null;
  field_claim_note?: string | null;
  field_claim_rate?: number | null;
}

interface UserProfile {
  id: string;
  name: string;
  role: string;
}

const CLAIMABLE_CANCEL_STATUS = 'ยกเลิก (ไปหน้างานแล้ว • เคลมค่าบริการ)';

// เรตค่าตอบแทนมาตรฐานแยกตามประเภทเคส (บาท)
const DEFAULT_RATES: Record<string, number> = {
  'ทำสัญญาเช่าใหม่ (ออกสัญญา + นัดหน้างาน)': 500,
  'เข้าอยู่ใหม่ (เซ็นสัญญา + ตรวจห้อง)': 500,
  'เซ็นสัญญาเช่าอย่างเดียว': 350,
  'ต่อสัญญาเช่ารายปี (ออกสัญญาต่ออายุ)': 300,
  'ต่อสัญญาเช่า': 300,
  'ตรวจรับห้อง (เข้าอยู่ / ก่อนส่งมอบ)': 400,
  'ย้ายออก / ตรวจรับคืนห้อง (ครบกำหนดสัญญา)': 400,
  'ย้ายออก / ตรวจรับคืนห้อง (ออกก่อนกำหนด / ยกเลิกสัญญา)': 400,
  'ย้ายออก / ตรวจรับคืนห้อง': 400,
  'ส่งมอบห้องคืน / ตรวจออก (Check-out)': 400,
  'งานดูแลหลังการเช่า / นัดหน้างานอื่นๆ (BHub Service)': 300,
  'ดูแลหลังการเช่า / ซ่อมบำรุง (BHub Care)': 300,
  'อื่นๆ': 350,
};

const CLAIM_RATE_OPTIONS = [
  { rate: 30, label: '30% (มาถึงแล้วยกเลิกทันที)' },
  { rate: 50, label: '50% (รอหน้างาน 1–2 ชม.)' },
  { rate: 70, label: '70% (รอนานเกิน 2 ชม.)' },
] as const;

const FILTER_INPUT_CLASS =
  'w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold text-sm focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25 transition';

function getCurrentYearMonth(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function isClaimableCancelledCase(item: Appointment): boolean {
  return (
    item.status === CLAIMABLE_CANCEL_STATUS ||
    Boolean(item.field_claim_status) ||
    /เคลมค่าเดินทาง|ไปหน้างานแล้ว/i.test(`${item.status || ''} ${item.notes || ''}`)
  );
}

function getEffectiveClaimRate(item: Appointment): number {
  if (!isClaimableCancelledCase(item)) return 100;
  if (typeof item.field_claim_rate === 'number' && item.field_claim_rate > 0) {
    return item.field_claim_rate;
  }
  const noteText = `${item.field_claim_note || ''} ${item.notes || ''}`;
  const pctMatch = noteText.match(/(?:เรทเคลม|เคลม)\s*:?\s*(30|50|70)\s*%/i);
  if (pctMatch) return Number(pctMatch[1]);
  if (/3\s*ชม|เกิน\s*2\s*ชม|รอนาน/i.test(noteText)) return 70;
  if (/1\s*ชม|2\s*ชม|รอหน้างาน/i.test(noteText)) return 50;
  return 30;
}

export default function CompensationPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState(getCurrentYearMonth());
  const [selectedOfficer, setSelectedOfficer] = useState('ALL');
  const [fallbackRate, setFallbackRate] = useState<number>(400);

  useEffect(() => {
    setSelectedMonth(getCurrentYearMonth());
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push('/login');
        return;
      }

      const { data: profile } = await supabase
        .from('users')
        .select('id, name, full_name, role')
        .eq('id', user.id)
        .single();

      const resolvedName =
        profile?.full_name ||
        profile?.name ||
        user.email?.split('@')[0] ||
        'ผู้ใช้งาน';

      const resolvedRole = String(profile?.role || 'BHubFO').trim();
      const resolvedUser: UserProfile = {
        id: user.id,
        name: resolvedName,
        role: resolvedRole,
      };
      setCurrentUser(resolvedUser);

      if (resolvedRole.toLowerCase() === 'bhubfo' || resolvedRole.toLowerCase() === 'bhubfield') {
        setSelectedOfficer(resolvedUser.name);
      }

      const { data: apptData } = await supabase
        .from('appointments')
        .select('*')
        .neq('status', 'ยกเลิก')
        .order('date', { ascending: false });

      if (apptData) {
        setAppointments(apptData as Appointment[]);
      }
    } catch (err) {
      console.error('Error loading compensation:', err);
    } finally {
      setLoading(false);
    }
  }

  function getBaseCaseRate(caseType?: string): number {
    if (!caseType) return fallbackRate;
    return DEFAULT_RATES[caseType] ?? fallbackRate;
  }

  function getPayableAmount(item: Appointment): {
    baseRate: number;
    pct: number;
    finalAmount: number;
    isClaim: boolean;
  } {
    const baseRate = getBaseCaseRate(item.case_type);
    const isClaim = isClaimableCancelledCase(item);
    const pct = isClaim ? getEffectiveClaimRate(item) : 100;
    const finalAmount = Math.round(baseRate * (pct / 100));
    return { baseRate, pct, finalAmount, isClaim };
  }

  function formatDisplayDate(dateStr?: string) {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  const officerOptions = useMemo(() => {
    const names = new Set<string>();
    appointments.forEach((a) => {
      if (a.field_officer && a.field_officer.trim() && a.field_officer !== 'ไม่ลงภาคสนาม') {
        names.add(a.field_officer.trim());
      }
    });
    return Array.from(names);
  }, [appointments]);

  const filteredCases = useMemo(() => {
    return appointments.filter((item) => {
      if (!item.field_officer || !item.field_officer.trim() || item.field_officer === 'ไม่ลงภาคสนาม') {
        return false;
      }
      if (selectedMonth && !String(item.date || '').startsWith(selectedMonth)) {
        return false;
      }
      if (selectedOfficer !== 'ALL' && item.field_officer !== selectedOfficer) {
        return false;
      }
      return true;
    });
  }, [appointments, selectedMonth, selectedOfficer]);

  const summary = useMemo(() => {
    let completedCount = 0;
    let completedAmount = 0;
    let claimCount = 0;
    let claimAmount = 0;
    let pendingCount = 0;
    let pendingAmount = 0;

    filteredCases.forEach((item) => {
      const { finalAmount, isClaim } = getPayableAmount(item);
      const isCompleted = item.doc_status === 'ทำสัญญาเรียบร้อย';

      if (isClaim) {
        claimCount += 1;
        claimAmount += finalAmount;
      } else if (isCompleted) {
        completedCount += 1;
        completedAmount += finalAmount;
      } else {
        pendingCount += 1;
        pendingAmount += finalAmount;
      }
    });

    return {
      completedCount,
      completedAmount,
      claimCount,
      claimAmount,
      pendingCount,
      pendingAmount,
      totalPayableNow: completedAmount + claimAmount,
      totalCases: filteredCases.length,
    };
  }, [filteredCases, fallbackRate]);

  const perOfficerSummary = useMemo(() => {
    const map = new Map<
      string,
      { name: string; completed: number; claims: number; pending: number; totalEarn: number }
    >();

    appointments.forEach((item) => {
      if (!item.field_officer || !item.field_officer.trim() || item.field_officer === 'ไม่ลงภาคสนาม') {
        return;
      }
      if (selectedMonth && !String(item.date || '').startsWith(selectedMonth)) {
        return;
      }
      const name = item.field_officer.trim();
      const current = map.get(name) || {
        name,
        completed: 0,
        claims: 0,
        pending: 0,
        totalEarn: 0,
      };
      const { finalAmount, isClaim } = getPayableAmount(item);
      if (isClaim) {
        current.claims += 1;
        current.totalEarn += finalAmount;
      } else if (item.doc_status === 'ทำสัญญาเรียบร้อย') {
        current.completed += 1;
        current.totalEarn += finalAmount;
      } else {
        current.pending += 1;
      }
      map.set(name, current);
    });

    return Array.from(map.values());
  }, [appointments, selectedMonth, fallbackRate]);

  async function handleMarkCompleted(id: string) {
    setUpdatingId(id);
    try {
      const { error } = await supabase
        .from('appointments')
        .update({ doc_status: 'ทำสัญญาเรียบร้อย', status: 'เสร็จสิ้น' })
        .eq('id', id);

      if (!error) {
        setAppointments((prev) =>
          prev.map((item) =>
            item.id === id
              ? { ...item, doc_status: 'ทำสัญญาเรียบร้อย', status: 'เสร็จสิ้น' }
              : item
          )
        );
      }
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleUpdateClaimRate(item: Appointment, nextRate: number) {
    setUpdatingId(item.id);
    try {
      const cleanedNotes = String(item.notes || '')
        .replace(/\n?\[เรทเคลมภาคสนาม:\s*\d+%\]/gi, '')
        .trim();
      const updatedNotes = [cleanedNotes, `[เรทเคลมภาคสนาม: ${nextRate}%]`]
        .filter(Boolean)
        .join('\n');

      const { error } = await supabase
        .from('appointments')
        .update({
          field_claim_rate: nextRate,
          field_claim_status: `อนุมัติเบิกเคลม ${nextRate}% (ไปหน้างานแล้ว)`,
          notes: updatedNotes,
        })
        .eq('id', item.id);

      if (error) {
        await supabase
          .from('appointments')
          .update({ notes: updatedNotes })
          .eq('id', item.id);
      }

      setAppointments((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? {
                ...row,
                field_claim_rate: nextRate,
                field_claim_status: `อนุมัติเบิกเคลม ${nextRate}% (ไปหน้างานแล้ว)`,
                notes: updatedNotes,
              }
            : row
        )
      );
    } finally {
      setUpdatingId(null);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F7FB] text-slate-900 font-semibold text-sm">
        กำลังคำนวณข้อมูลค่าตอบแทน BHub...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F7FB] text-slate-900 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-[#0B2545] text-white border-b-4 border-[#E89D25] p-6 rounded-2xl shadow-sm">
          <div>
            <div className="text-xs text-[#F5B041] font-bold">
              BHub Field Compensation • รองรับเรทเคลม 30% / 50% / 70% กรณีไปหน้างานแล้วถูกเลื่อน/ยกเลิก
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold mt-0.5">
              สรุปค่าตอบแทนทีมภาคสนาม BHub
            </h1>
            <p className="text-xs text-slate-200 mt-1">
              ผู้ใช้งาน:{' '}
              <span className="font-bold text-white">{currentUser?.name}</span>{' '}
              <span className="text-sky-200">({currentUser?.role})</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/field"
              className="px-4 py-2 rounded-xl bg-[#E89D25] text-slate-950 text-xs font-extrabold hover:bg-[#F5B041] transition"
            >
              🏃 กระดานรับงานภาคสนาม
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-white/15 text-white border border-white/20 text-xs font-bold hover:bg-white/25 transition"
            >
              📊 หน้า Dashboard หลัก
            </Link>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white p-4 rounded-2xl border border-[#0B2545]/15 shadow-xs flex flex-col sm:flex-row gap-3 items-end">
          <div className="w-full sm:w-auto">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              ประจำเดือน
            </label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className={FILTER_INPUT_CLASS}
            />
          </div>
          <div className="w-full sm:w-56">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              เจ้าหน้าที่ภาคสนาม
            </label>
            <select
              value={selectedOfficer}
              onChange={(e) => setSelectedOfficer(e.target.value)}
              className={FILTER_INPUT_CLASS}
            >
              <option value="ALL" className="text-slate-950 bg-white">
                ทุกคนในทีม
              </option>
              {officerOptions.map((name) => (
                <option key={name} value={name} className="text-slate-950 bg-white">
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="w-full sm:w-44">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              เรตเริ่มต้น (บาท/เคส)
            </label>
            <input
              type="number"
              value={fallbackRate}
              onChange={(e) => setFallbackRate(Number(e.target.value) || 0)}
              className={FILTER_INPUT_CLASS}
            />
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-[#0B2545]/15 shadow-xs">
            <div className="text-xs font-bold text-slate-700">
              ยอดเบิกได้จริงรวม (ปิดงาน + เคลม)
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">
              {summary.totalPayableNow.toLocaleString()} บาท
            </div>
            <div className="text-xs font-medium text-slate-600 mt-1">
              ปิดงาน {summary.completedCount} เคส + เคลม {summary.claimCount} เคส
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-rose-200 shadow-xs">
            <div className="text-xs font-bold text-rose-900">
              ยอดเคลมไปหน้างานแล้ว (30%–70%)
            </div>
            <div className="text-2xl font-extrabold text-rose-700 mt-1">
              {summary.claimAmount.toLocaleString()} บาท
            </div>
            <div className="text-xs font-medium text-slate-600 mt-1">
              จำนวน {summary.claimCount} เคสที่ลูกค้าเลื่อน/ยกเลิกหน้างาน
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#0B2545]/15 shadow-xs">
            <div className="text-xs font-bold text-slate-700">
              ประมาณการรอปิดงาน (รับงานแล้ว)
            </div>
            <div className="text-2xl font-extrabold text-amber-700 mt-1">
              {summary.pendingAmount.toLocaleString()} บาท
            </div>
            <div className="text-xs font-medium text-slate-600 mt-1">
              จำนวน {summary.pendingCount} เคสที่อยู่ระหว่างดำเนินการ
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#0B2545]/15 shadow-xs">
            <div className="text-xs font-bold text-slate-700">
              รวมคิวงานทั้งหมดในเดือนที่เลือก
            </div>
            <div className="text-2xl font-extrabold text-[#0B2545] mt-1">
              {summary.totalCases} เคส
            </div>
            <div className="text-xs font-medium text-slate-600 mt-1">
              มูลค่ารวม {(summary.totalPayableNow + summary.pendingAmount).toLocaleString()} บาท
            </div>
          </div>
        </div>

        {/* ตารางสรุปแยกรายบุคคล */}
        {selectedOfficer === 'ALL' && perOfficerSummary.length > 0 && (
          <div className="bg-white rounded-2xl border border-[#0B2545]/15 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0B2545]/5 border-b border-slate-200 font-bold text-sm text-[#0B2545]">
              สรุปยอดแยกรายบุคคล (ประจำเดือน {selectedMonth || 'ทั้งหมด'})
            </div>
            <div className="divide-y divide-slate-200 text-sm">
              {perOfficerSummary.map((row) => (
                <div
                  key={row.name}
                  className="px-5 py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-bold text-slate-950">{row.name}</span>
                    <span className="ml-3 text-xs font-medium text-slate-700">
                      ปิดงานแล้ว {row.completed} เคส • เคลมหน้างาน {row.claims} เคส • รอปิดงาน {row.pending} เคส
                    </span>
                  </div>
                  <div className="font-extrabold text-emerald-700 whitespace-nowrap">
                    {row.totalEarn.toLocaleString()} บาท
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* รายละเอียดเคสทั้งหมด */}
        <div className="bg-white rounded-2xl border border-[#0B2545]/15 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-[#0B2545]/5 border-b border-slate-200 font-bold text-sm text-[#0B2545]">
            รายละเอียดเคสและอัตราค่าตอบแทน
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-900 bg-slate-100/80 font-bold">
                  <th className="py-3 px-4">วันที่</th>
                  <th className="py-3 px-4">โครงการ / ห้อง</th>
                  <th className="py-3 px-4">ประเภทเคส</th>
                  <th className="py-3 px-4">ผู้รับงาน</th>
                  <th className="py-3 px-4">ค่าตอบแทน</th>
                  <th className="py-3 px-4">สถานะงาน / เรทเคลม</th>
                  <th className="py-3 px-4 text-right">อัปเดต</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredCases.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center font-medium text-slate-700">
                      ไม่มีรายการงานในเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  filteredCases.map((item) => {
                    const { baseRate, pct, finalAmount, isClaim } = getPayableAmount(item);
                    const isDone = item.doc_status === 'ทำสัญญาเรียบร้อย';
                    return (
                      <tr
                        key={item.id}
                        className={isClaim ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-sky-50/40'}
                      >
                        <td className="py-3 px-4 whitespace-nowrap font-semibold text-slate-950">
                          {formatDisplayDate(item.date)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-950">
                            {item.project_name}
                          </div>
                          <div className="text-xs font-medium text-slate-700">
                            ห้อง {item.room_no}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-800">
                          <div>{item.case_type}</div>
                          {isClaim && (item.field_claim_note || item.notes) && (
                            <div className="text-[11px] text-rose-800 mt-0.5">
                              {item.field_claim_note || 'ไปหน้างานแล้วถูกเลื่อน/ยกเลิก'}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-950">
                          {item.field_officer}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-extrabold text-slate-950">
                            {finalAmount.toLocaleString()} ฿
                          </div>
                          {isClaim && (
                            <div className="text-[11px] font-bold text-rose-700">
                              ({pct}% ของ {baseRate.toLocaleString()} ฿)
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {isClaim ? (
                            <div className="space-y-1.5">
                              <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-900">
                                💰 ยกเลิกหน้างาน (เคลม {pct}%)
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {CLAIM_RATE_OPTIONS.map((opt) => (
                                  <button
                                    key={opt.rate}
                                    type="button"
                                    disabled={updatingId === item.id}
                                    onClick={() => handleUpdateClaimRate(item, opt.rate)}
                                    title={opt.label}
                                    className={`px-2 py-0.5 rounded text-[11px] font-bold border transition cursor-pointer ${
                                      pct === opt.rate
                                        ? 'bg-rose-700 text-white border-rose-700'
                                        : 'bg-white text-slate-800 border-slate-300 hover:bg-rose-50'
                                    }`}
                                  >
                                    {opt.rate}%
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                isDone
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {item.doc_status || 'รอตรวจสอบเอกสาร'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {!isDone && !isClaim && (
                            <button
                              disabled={updatingId === item.id}
                              onClick={() => handleMarkCompleted(item.id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                            >
                              ✓ ยืนยันปิดงาน
                            </button>
                          )}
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
    </div>
  );
}
