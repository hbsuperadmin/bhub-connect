'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '@/src/utils/supabase';

const FIELD_ROLES = new Set([
  'bhubfield',
  'bhub_field',
  'bhubfo',
  'bhub_fo',
  'field',
  'staff',
]);

const SHIFT_OPTIONS = [
  { value: 'ทั้งวัน (09:00 - 19:00)', label: 'ทั้งวัน (09:00 - 19:00)' },
  { value: 'รอบเช้า (09:00 - 13:00)', label: 'รอบเช้า (09:00 - 13:00)' },
  { value: 'รอบบ่าย-เย็น (13:00 - 19:00)', label: 'รอบบ่าย-เย็น (13:00 - 19:00)' },
  { value: 'รอบเย็นพิเศษ (17:00 - 19:00)', label: 'รอบเย็นพิเศษ (17:00 - 19:00)' },
];

const ZONES = [
  'ทุกโซน',
  'บางซ่อน / เตาปูน / วงศ์สว่าง',
  'รัชวิภา / ลาดพร้าว / รัชดา',
  'รัตนาธิเบศร์ / นนทบุรี',
  'จรัญฯ / ปิ่นเกล้า / ฝั่งธน',
  'นอกโซน',
];

const THAI_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

function formatDateYYYYMMDD(year: number, monthIndex0: number, day: number): string {
  const m = String(monthIndex0 + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export default function AvailabilityPage() {
  const [saving, setSaving] = useState(false);
  const [records, setRecords] = useState<any[]>([]);
  const [fieldOfficers, setFieldOfficers] = useState<string[]>([]);
  const [todayStr, setTodayStr] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('2026-12');
  const [selectedDates, setSelectedDates] = useState<string[]>([]);

  // ตัวกรองตารางด้านล่าง
  const [filterDate, setFilterDate] = useState('');
  const [filterOfficer, setFilterOfficer] = useState('');

  const [form, setForm] = useState({
    officerName: '',
    shiftPeriod: SHIFT_OPTIONS[0].value,
    preferredZone: ZONES[0],
    notes: '',
  });

  useEffect(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const currentToday = `${y}-${m}-${d}`;
    const currentMonth = `${y}-${m}`;

    setTodayStr(currentToday);
    setSelectedMonth(currentMonth);
    initPageData(currentToday);
  }, []);

  // เมื่อเปลี่ยนเดือน ให้เคลียร์วันที่เลือกไว้ก่อนเพื่อป้องกันวันข้ามเดือน
  useEffect(() => {
    setSelectedDates([]);
  }, [selectedMonth]);

  async function fetchAvailability(minDate?: string) {
    const baseDate = minDate || todayStr;
    let query = supabase
      .from('officer_availability')
      .select('*')
      .order('available_date', { ascending: true })
      .order('officer_name', { ascending: true });

    if (baseDate) {
      query = query.gte('available_date', baseDate);
    }

    const { data, error } = await query;

    if (!error && data) {
      setRecords(data);
    }
    return data || [];
  }

  async function initPageData(minDate?: string) {
    const [availRows, usersRes, authRes] = await Promise.all([
      fetchAvailability(minDate),
      supabase.from('users').select('id, name, full_name, role').order('name', { ascending: true }),
      supabase.auth.getUser(),
    ]);

    const currentAuthUser = authRes.data?.user;
    let currentLoggedInName = '';
    let currentLoggedInRole = '';

    if (currentAuthUser) {
      const matchedProfile = (usersRes.data || []).find((u: any) => u.id === currentAuthUser.id);
      currentLoggedInRole = String(
        matchedProfile?.role || currentAuthUser.user_metadata?.role || ''
      )
        .trim()
        .toLowerCase();

      currentLoggedInName = String(
        matchedProfile?.full_name ||
          matchedProfile?.name ||
          currentAuthUser.user_metadata?.full_name ||
          currentAuthUser.user_metadata?.name ||
          currentAuthUser.email?.split('@')[0] ||
          ''
      ).trim();
    }

    // ดึงเฉพาะผู้ใช้งานที่ได้รับสิทธิ์เป็นทีมภาคสนาม (Bhub Field)
    const roleFieldNames = (usersRes.data || [])
      .filter((u: any) => FIELD_ROLES.has(String(u.role || '').trim().toLowerCase()))
      .map((u: any) => String(u.full_name || u.name || '').trim())
      .filter(Boolean);

    // รวมชื่อที่มีอยู่แล้วในตาราง officer_availability เพื่อไม่ให้ข้อมูลเดิมขาดหาย
    const existingRecordNames = (availRows || [])
      .map((r: any) => String(r.officer_name || '').trim())
      .filter(Boolean);

    const mergedNames = Array.from(
      new Set([
        ...roleFieldNames,
        ...(FIELD_ROLES.has(currentLoggedInRole) && currentLoggedInName
          ? [currentLoggedInName]
          : []),
        ...existingRecordNames,
      ])
    );

    setFieldOfficers(mergedNames);

    setForm((prev) => {
      if (prev.officerName && mergedNames.includes(prev.officerName)) {
        return prev;
      }
      if (
        FIELD_ROLES.has(currentLoggedInRole) &&
        currentLoggedInName &&
        mergedNames.includes(currentLoggedInName)
      ) {
        return { ...prev, officerName: currentLoggedInName };
      }
      return { ...prev, officerName: mergedNames[0] || '' };
    });
  }

  // สร้างโครงสร้างวันในเดือนที่เลือก
  const monthCalendar = useMemo(() => {
    const [yearStr, monthStr] = selectedMonth.split('-');
    const year = Number(yearStr) || 2026;
    const monthIndex0 = (Number(monthStr) || 12) - 1;

    const firstDayOfWeek = new Date(year, monthIndex0, 1).getDay(); // 0 = อาทิตย์
    const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();

    const cells: Array<{
      day: number | null;
      dateStr: string;
      dayOfWeek: number | null;
    }> = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ day: null, dateStr: '', dayOfWeek: null });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = formatDateYYYYMMDD(year, monthIndex0, d);
      const dayOfWeek = new Date(year, monthIndex0, d).getDay();
      cells.push({ day: d, dateStr, dayOfWeek });
    }

    const allMonthDates = cells
      .filter((c) => c.day !== null)
      .map((c) => ({ dateStr: c.dateStr, dayOfWeek: c.dayOfWeek as number }));

    return { cells, allMonthDates };
  }, [selectedMonth]);

  // แมพข้อมูลตารางว่างของคนที่กำลังเลือกอยู่ เพื่อไฮไลต์วันที่มีอยู่แล้วในระบบ
  const currentOfficerDateMap = useMemo(() => {
    const map: Record<string, any> = {};
    records.forEach((r) => {
      if (r.officer_name === form.officerName) {
        map[r.available_date] = r;
      }
    });
    return map;
  }, [records, form.officerName]);

  function toggleDate(dateStr: string) {
    setSelectedDates((prev) =>
      prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr].sort()
    );
  }

  function selectWeekdays() {
    const weekdays = monthCalendar.allMonthDates
      .filter((d) => d.dayOfWeek >= 1 && d.dayOfWeek <= 5)
      .map((d) => d.dateStr);
    setSelectedDates(weekdays);
  }

  function selectWeekends() {
    const weekends = monthCalendar.allMonthDates
      .filter((d) => d.dayOfWeek === 0 || d.dayOfWeek === 6)
      .map((d) => d.dateStr);
    setSelectedDates(weekends);
  }

  function selectAllDays() {
    setSelectedDates(monthCalendar.allMonthDates.map((d) => d.dateStr));
  }

  function clearSelectedDates() {
    setSelectedDates([]);
  }

  async function handleBulkSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.officerName) {
      alert('ยังไม่มีรายชื่อเจ้าหน้าที่ภาคสนาม (Bhub Field) ในระบบ กรุณาเพิ่มหรือเปลี่ยนสิทธิ์ผู้ใช้ในหน้า /users ก่อนครับ');
      return;
    }
    if (selectedDates.length === 0) {
      alert('กรุณาคลิกเลือกวันที่สะดวกอย่างน้อย 1 วันในตารางปฏิทินก่อนครับ');
      return;
    }

    setSaving(true);

    const toUpdate: Array<{ id: string; payload: any }> = [];
    const toInsert: any[] = [];

    selectedDates.forEach((dateStr) => {
      const existing = records.find(
        (r) => r.officer_name === form.officerName && r.available_date === dateStr
      );
      const payload = {
        shift_period: form.shiftPeriod,
        preferred_zone: form.preferredZone,
        notes: form.notes,
      };

      if (existing) {
        toUpdate.push({ id: existing.id, payload });
      } else {
        toInsert.push({
          officer_name: form.officerName,
          available_date: dateStr,
          ...payload,
        });
      }
    });

    try {
      if (toUpdate.length > 0) {
        await Promise.all(
          toUpdate.map((item) =>
            supabase.from('officer_availability').update(item.payload).eq('id', item.id)
          )
        );
      }
      if (toInsert.length > 0) {
        const { error } = await supabase.from('officer_availability').insert(toInsert);
        if (error) throw error;
      }

      alert(
        `บันทึกตารางว่างของ "${form.officerName}" สำเร็จ ${selectedDates.length} วัน (เพิ่มใหม่ ${toInsert.length} วัน / อัปเดต ${toUpdate.length} วัน)`
      );
      setSelectedDates([]);
      setForm((prev) => ({ ...prev, notes: '' }));
      await fetchAvailability();
    } catch (err: any) {
      alert('เกิดข้อผิดพลาดในการบันทึก: ' + (err?.message || 'Unknown error'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('ต้องการลบรายการเวลาว่างนี้ใช่หรือไม่?')) return;
    const { error } = await supabase.from('officer_availability').delete().eq('id', id);
    if (!error) {
      setRecords((prev) => prev.filter((item) => item.id !== id));
    }
  }

  const displayedRecords = records.filter((r) => {
    const matchDate = !filterDate || r.available_date === filterDate;
    const matchOfficer = !filterOfficer || r.officer_name === filterOfficer;
    return matchDate && matchOfficer;
  });

  const inputClass =
    'w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-medium focus:bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all';

  return (
    <div className="min-h-screen bg-slate-100 pb-12">
      {/* Top Header */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-10 px-6 py-4">
        <div className="max-w-5xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-600 flex items-center justify-center text-white font-bold shadow-sm">
              B
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 leading-tight">
                ลงตารางว่างทีมภาคสนาม (BHub Availability)
              </h1>
              <p className="text-xs text-slate-500">
                ดึงรายชื่อผู้สมัครจริงที่ได้รับสิทธิ์ Bhub Field อัตโนมัติ เลือกหลายวันได้ในคลิกเดียว
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            ← กลับหน้าหลัก
          </Link>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        {/* ฟอร์มเลือกหลายวันแบบตารางรายเดือน */}
        <form
          onSubmit={handleBulkSave}
          className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-800">
              1. ตั้งค่าเงื่อนไขและเลือกวันที่สะดวก (กดเลือกได้หลายวันพร้อมกัน)
            </h2>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              เลือกแล้ว {selectedDates.length} วัน
            </span>
          </div>

          {/* แถวตั้งค่าหลัก */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">ชื่อเจ้าหน้าที่ *</label>
              <select
                value={form.officerName}
                onChange={(e) => setForm({ ...form, officerName: e.target.value })}
                className={inputClass}
              >
                {fieldOfficers.length === 0 ? (
                  <option value="">ยังไม่มีเจ้าหน้าที่ภาคสนาม (Bhub Field)</option>
                ) : (
                  fieldOfficers.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">เลือกเดือน *</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">ช่วงเวลาที่รับงาน *</label>
              <select
                value={form.shiftPeriod}
                onChange={(e) => setForm({ ...form, shiftPeriod: e.target.value })}
                className={inputClass}
              >
                {SHIFT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">โซนที่สะดวก</label>
              <select
                value={form.preferredZone}
                onChange={(e) => setForm({ ...form, preferredZone: e.target.value })}
                className={inputClass}
              >
                {ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* ปุ่มเลือกด่วน + คำอธิบายสัญลักษณ์ */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">เลือกด่วน:</span>
              <button
                type="button"
                onClick={selectWeekdays}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                จันทร์–ศุกร์
              </button>
              <button
                type="button"
                onClick={selectWeekends}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                เสาร์–อาทิตย์
              </button>
              <button
                type="button"
                onClick={selectAllDays}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                ทั้งเดือน
              </button>
              {selectedDates.length > 0 && (
                <button
                  type="button"
                  onClick={clearSelectedDates}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  ล้างที่เลือก
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" /> กำลังเลือก
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-400 inline-block" />{' '}
                มีตารางว่างในระบบแล้ว
              </span>
            </div>
          </div>

          {/* ตารางปฏิทินรายเดือนสำหรับคลิกเลือกหลายวัน */}
          <div className="border border-slate-200 rounded-2xl p-3 sm:p-4 bg-slate-50/50">
            <div className="grid grid-cols-7 gap-1.5 text-center mb-2">
              {THAI_DAYS.map((dayName, idx) => (
                <div
                  key={dayName}
                  className={`text-xs font-bold py-1 ${
                    idx === 0 || idx === 6 ? 'text-rose-600' : 'text-slate-600'
                  }`}
                >
                  {dayName}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {monthCalendar.cells.map((cell, index) => {
                if (cell.day === null) {
                  return <div key={`empty-${index}`} className="h-16 sm:h-20 rounded-xl bg-transparent" />;
                }

                const isSelected = selectedDates.includes(cell.dateStr);
                const existingRecord = currentOfficerDateMap[cell.dateStr];
                const shortShift = existingRecord?.shift_period?.split(' ')[0] || '';

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => toggleDate(cell.dateStr)}
                    className={`h-16 sm:h-20 p-1.5 sm:p-2 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-blue-600 border-blue-600 text-white shadow-sm ring-2 ring-blue-300'
                        : existingRecord
                        ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950 hover:border-emerald-500'
                        : 'bg-white border-slate-200 text-slate-800 hover:border-blue-400 hover:bg-blue-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs sm:text-sm font-bold ${
                          isSelected
                            ? 'text-white'
                            : cell.dayOfWeek === 0 || cell.dayOfWeek === 6
                            ? 'text-rose-600'
                            : 'text-slate-800'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {isSelected && (
                        <span className="text-[10px] font-bold bg-white/20 px-1.5 py-0.5 rounded">
                          เลือก
                        </span>
                      )}
                    </div>

                    {existingRecord && (
                      <div
                        className={`text-[10px] leading-tight truncate font-medium ${
                          isSelected ? 'text-blue-100' : 'text-emerald-700'
                        }`}
                        title={`${existingRecord.shift_period} (${existingRecord.preferred_zone})`}
                      >
                        ✓ {shortShift}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* หมายเหตุ + ปุ่มบันทึกทั้งหมดทีเดียว */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between pt-1">
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="หมายเหตุสำหรับวันที่เลือก (ถ้ามี) เช่น รับได้เฉพาะเคสใกล้ MRT, ว่างหลัง 14:30..."
              className={`${inputClass} sm:max-w-xl`}
            />
            <button
              type="submit"
              disabled={saving || selectedDates.length === 0 || !form.officerName}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {saving
                ? 'กำลังบันทึก...'
                : `✓ บันทึกตารางว่าง (${selectedDates.length} วัน)`}
            </button>
          </div>
        </form>

        {/* ตารางสรุปคนว่างล่วงหน้า */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
            <h2 className="text-base font-bold text-slate-800">
              2. รายชื่อทีมภาคสนามที่ลงเวลาว่าง ({displayedRecords.length} รายการ)
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterOfficer}
                onChange={(e) => setFilterOfficer(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800"
              >
                <option value="">ทุกชื่อเจ้าหน้าที่</option>
                {fieldOfficers.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800"
              />

              {(filterDate || filterOfficer) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterDate('');
                    setFilterOfficer('');
                  }}
                  className="text-xs text-blue-600 hover:underline cursor-pointer"
                >
                  ล้างตัวกรอง
                </button>
              )}
            </div>
          </div>

          {displayedRecords.length === 0 ? (
            <p className="text-slate-500 text-center py-8 text-sm">
              ยังไม่มีรายการลงเวลาว่างตามเงื่อนไขที่เลือก
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 bg-slate-50/70">
                    <th className="py-3 px-4">วันที่</th>
                    <th className="py-3 px-4">ชื่อเจ้าหน้าที่</th>
                    <th className="py-3 px-4">ช่วงเวลาที่พร้อมรับงาน</th>
                    <th className="py-3 px-4">โซนที่สะดวก</th>
                    <th className="py-3 px-4">หมายเหตุ</th>
                    <th className="py-3 px-4 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedRecords.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {item.available_date}
                      </td>
                      <td className="py-3 px-4 font-medium text-indigo-700 whitespace-nowrap">
                        {item.officer_name}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium">
                          {item.shift_period}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{item.preferred_zone}</td>
                      <td className="py-3 px-4 text-slate-500 text-xs">{item.notes || '-'}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="text-xs text-red-500 hover:text-red-700 font-medium cursor-pointer"
                        >
                          ลบ
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
