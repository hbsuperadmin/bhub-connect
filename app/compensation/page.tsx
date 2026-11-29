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
}

interface UserProfile {
  id: string;
  name: string;
  role: string;
}

// เรตค่าตอบแทนมาตรฐานแยกตามประเภทเคส (บาท)
const DEFAULT_RATES: Record<string, number> = {
  'เข้าอยู่ใหม่ (เซ็นสัญญา + ตรวจห้อง)': 500,
  'เซ็นสัญญาเช่าอย่างเดียว': 350,
  'ต่อสัญญาเช่า': 300,
  'ส่งมอบห้องคืน / ตรวจออก (Check-out)': 400,
  'ดูแลหลังการเช่า / ซ่อมบำรุง (BHub Care)': 300,
  'อื่นๆ': 350,
};

const FILTER_INPUT_CLASS =
  'w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold text-sm focus:outline-none focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25 transition';

export default function CompensationPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedMonth, setSelectedMonth] = useState('2026-11');
  const [selectedOfficer, setSelectedOfficer] = useState('ALL');
  const [fallbackRate, setFallbackRate] = useState<number>(400);

  useEffect(() => {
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
        .select('id, name, role')
        .eq('id', user.id)
        .single();

      const resolvedUser: UserProfile = profile || {
        id: user.id,
        name: user.email?.split('@')[0] || 'ผู้ใช้งาน',
        role: 'BHubFO',
      };
      setCurrentUser(resolvedUser);

      if (resolvedUser.role === 'BHubFO') {
        setSelectedOfficer(resolvedUser.name);
      }

      const { data: apptData } = await supabase
        .from('appointments')
        .select('*')
        .neq('status', 'ยกเลิก')
        .order('date', { ascending: false });

      if (apptData) {
        setAppointments(apptData);
      }
    } catch (err) {
      console.error('Error loading compensation:', err);
    } finally {
      setLoading(false);
    }
  }

  function getCaseRate(caseType?: string): number {
    if (!caseType) return fallbackRate;
    return DEFAULT_RATES[caseType] ?? fallbackRate;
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
      if (a.field_officer && a.field_officer.trim()) {
        names.add(a.field_officer.trim());
      }
    });
    return Array.from(names);
  }, [appointments]);

  const filteredCases = useMemo(() => {
    return appointments.filter((item) => {
      if (!item.field_officer || !item.field_officer.trim()) return false;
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
    let pendingCount = 0;
    let pendingAmount = 0;

    filteredCases.forEach((item) => {
      const rate = getCaseRate(item.case_type);
      const isCompleted = item.doc_status === 'ทำสัญญาเรียบร้อย';
      if (isCompleted) {
        completedCount += 1;
        completedAmount += rate;
      } else {
        pendingCount += 1;
        pendingAmount += rate;
      }
    });

    return {
      completedCount,
      completedAmount,
      pendingCount,
      pendingAmount,
      totalCases: filteredCases.length,
    };
  }, [filteredCases, fallbackRate]);

  const perOfficerSummary = useMemo(() => {
    const map = new Map<
      string,
      { name: string; completed: number; pending: number; totalEarn: number }
    >();

    appointments.forEach((item) => {
      if (!item.field_officer || !item.field_officer.trim()) return;
      if (selectedMonth && !String(item.date || '').startsWith(selectedMonth)) {
        return;
      }
      const name = item.field_officer.trim();
      const current = map.get(name) || {
        name,
        completed: 0,
        pending: 0,
        totalEarn: 0,
      };
      const rate = getCaseRate(item.case_type);
      if (item.doc_status === 'ทำสัญญาเรียบร้อย') {
        current.completed += 1;
        current.totalEarn += rate;
      } else {
        current.pending += 1;
      }
      map.set(name, current);
    });

    return Array.from(map.values());
  }, [appointments, selectedMonth, fallbackRate]);

  async function handleMarkCompleted(id: string) {
    const { error } = await supabase
      .from('appointments')
      .update({ doc_status: 'ทำสัญญาเรียบร้อย' })
      .eq('id', id);

    if (!error) {
      setAppointments((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, doc_status: 'ทำสัญญาเรียบร้อย' } : item
        )
      );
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
              BHub Field Compensation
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
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-[#0B2545]/15 shadow-xs">
            <div className="text-xs font-bold text-slate-700">
              ยอดเบิกได้จริง (ทำสัญญาเรียบร้อย)
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">
              {summary.completedAmount.toLocaleString()} บาท
            </div>
            <div className="text-xs font-medium text-slate-600 mt-1">
              จำนวน {summary.completedCount} เคสที่ปิดงานแล้ว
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
              รวมมูลค่า {(summary.completedAmount + summary.pendingAmount).toLocaleString()} บาท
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
                      ปิดงานแล้ว {row.completed} เคส • รอปิดงาน {row.pending} เคส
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
                  <th className="py-3 px-4">สถานะงาน</th>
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
                    const rate = getCaseRate(item.case_type);
                    const isDone = item.doc_status === 'ทำสัญญาเรียบร้อย';
                    return (
                      <tr key={item.id} className="hover:bg-sky-50/40">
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
                          {item.case_type}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-950">
                          {item.field_officer}
                        </td>
                        <td className="py-3 px-4 font-extrabold text-slate-950 whitespace-nowrap">
                          {rate.toLocaleString()} ฿
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                              isDone
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {item.doc_status || 'รอตรวจสอบเอกสาร'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {!isDone && (
                            <button
                              onClick={() => handleMarkCompleted(item.id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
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