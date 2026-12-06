'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../src/utils/supabase';

interface BHubUnitLite {
  id: string;
  bhub_code: string;
  project_name: string;
  room_no: string;
  current_owner_name?: string | null;
  current_tenant_name?: string | null;
  current_rent?: number | null;
  ag_pc?: string | null;
}

interface CareTrackerRow {
  id: string;
  unit_id?: string | null;
  bhub_code?: string | null;
  room_no?: string | null;
  event_date: string;
  scheduled_date?: string | null;
  followup_date?: string | null;
  category: string;
  inspector_or_staff?: string | null;
  detail_summary?: string | null;
}

const CARE_8_TOPICS = [
  '1. สร้างกลุ่มลูกบ้าน & ส่งรายการตรวจเช็ค',
  '2. ติดตามซ่อมแซม (จากภาคสนาม)',
  '3. ติดตาม TM30 / อีเมล์เจ้าของ / เอกสาร',
  '4. ออกใบแจ้งเตือน & Follow up ต่อ',
  '5. คำนวณค่าน้ำ / ค่าไฟ (เก่า vs ใหม่)',
  '6. ย้ายออก ประเมินค่าใช้จ่าย & คืนเงินประกัน',
  '7. ปัญหาจิปาถะ',
  '8. ส่งข้อความรับชำระเงินจากผู้เช่า',
] as const;

function getTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseMetaFromSummary(summary?: string | null): {
  scheduledDate: string;
  followupDate: string;
  cleanText: string;
} {
  const raw = String(summary || '');
  const schedMatch = raw.match(/\[นัดจริง:\s*([^\]]+)\]/i);
  const followMatch = raw.match(/\[FollowUp:\s*([^\]]+)\]/i);
  const cleanText = raw
    .replace(/\[นัดจริง:\s*[^\]]+\]/gi, '')
    .replace(/\[FollowUp:\s*[^\]]+\]/gi, '')
    .trim();

  return {
    scheduledDate: schedMatch ? schedMatch[1].trim() : '',
    followupDate: followMatch ? followMatch[1].trim() : '',
    cleanText,
  };
}

export default function BHubCareTrackerPage() {
  const [units, setUnits] = useState<BHubUnitLite[]>([]);
  const [logs, setLogs] = useState<CareTrackerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [todayIso, setTodayIso] = useState('');

  const [selectedRoomKey, setSelectedRoomKey] = useState<string>('ALL');
  const [selectedTopic, setSelectedTopic] = useState<string>('ALL');
  const [onlyDueTodayOrOverdue, setOnlyDueTodayOrOverdue] = useState<boolean>(false);

  // ฟอร์มเพิ่มรายการติดตามงาน
  const [formUnitId, setFormUnitId] = useState<string>('');
  const [formTopic, setFormTopic] = useState<string>(CARE_8_TOPICS[0]);
  const [reportedDate, setReportedDate] = useState<string>('');
  const [scheduledDate, setScheduledDate] = useState<string>('');
  const [followupDate, setFollowupDate] = useState<string>('');
  const [staffName, setStaffName] = useState<string>('');
  const [detailText, setDetailText] = useState<string>('');
  const [savingTask, setSavingTask] = useState<boolean>(false);

  // เครื่องคิดเลขคำนวณค่าน้ำ/ค่าไฟ (เก่า vs ใหม่)
  const [meterBefore, setMeterBefore] = useState<string>('3456');
  const [meterOldEnd, setMeterOldEnd] = useState<string>('3457');
  const [meterLatest, setMeterLatest] = useState<string>('3557');
  const [ratePerUnit, setRatePerUnit] = useState<string>('18');

  // เครื่องคิดเลขประมาณการคืนเงินประกันตอนย้ายออก
  const [securityDeposit, setSecurityDeposit] = useState<string>('30000');
  const [repairDeduction, setRepairDeduction] = useState<string>('0');
  const [utilityDeduction, setUtilityDeduction] = useState<string>('0');
  const [refundDueDate, setRefundDueDate] = useState<string>('');

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const t = getTodayIso();
    setTodayIso(t);
    setReportedDate(t);
    setScheduledDate(t);
    setFollowupDate(t);
    loadTrackerData();
  }, []);

  function notify(type: 'success' | 'error', text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  }

  async function loadTrackerData() {
    setLoading(true);
    try {
      const [{ data: unitRows }, { data: logRows }] = await Promise.all([
        supabase
          .from('bhub_units')
          .select('id, bhub_code, project_name, room_no, current_owner_name, current_tenant_name, current_rent, ag_pc')
          .order('project_name', { ascending: true }),
        supabase
          .from('bhub_unit_care_logs')
          .select('id, unit_id, bhub_code, room_no, event_date, category, inspector_or_staff, detail_summary')
          .order('event_date', { ascending: false }),
      ]);

      const uList = (unitRows as BHubUnitLite[]) || [];
      setUnits(uList);
      if (uList.length > 0 && !formUnitId) {
        setFormUnitId(uList[0].id);
      }
      setLogs((logRows as CareTrackerRow[]) || []);
    } catch (err: any) {
      notify('error', err?.message || 'โหลดข้อมูลติดตามงานไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }

  const meterCalc = useMemo(() => {
    const before = Math.max(0, Number(meterBefore) || 0);
    const oldEnd = Math.max(before, Number(meterOldEnd) || before);
    const latest = Math.max(oldEnd, Number(meterLatest) || oldEnd);
    const rate = Math.max(0, Number(ratePerUnit) || 0);

    const oldUnits = Math.max(0, oldEnd - before);
    const newUnits = Math.max(0, latest - oldEnd);
    const totalUnits = oldUnits + newUnits;

    return {
      totalUnits,
      oldUnits,
      newUnits,
      oldAmount: Number((oldUnits * rate).toFixed(2)),
      newAmount: Number((newUnits * rate).toFixed(2)),
      totalAmount: Number((totalUnits * rate).toFixed(2)),
    };
  }, [meterBefore, meterOldEnd, meterLatest, ratePerUnit]);

  const depositRefundCalc = useMemo(() => {
    const deposit = Math.max(0, Number(securityDeposit) || 0);
    const repair = Math.max(0, Number(repairDeduction) || 0);
    const util = Math.max(0, Number(utilityDeduction) || 0);
    const netRefund = Math.max(0, deposit - repair - util);
    return {
      deposit,
      totalDeduction: repair + util,
      netRefund,
    };
  }, [securityDeposit, repairDeduction, utilityDeduction]);

  const roomOptions = useMemo(() => {
    const map = new Map<string, string>();
    units.forEach((u) => {
      map.set(u.id, `${u.project_name} • ห้อง ${u.room_no}`);
    });
    return Array.from(map.entries());
  }, [units]);

  const enrichedLogs = useMemo(() => {
    const unitMap = new Map(units.map((u) => [u.id, u]));
    return logs.map((row) => {
      const meta = parseMetaFromSummary(row.detail_summary);
      const u = row.unit_id ? unitMap.get(row.unit_id) : undefined;
      const roomLabel = u
        ? `${u.project_name} • ห้อง ${u.room_no}`
        : `${row.bhub_code || 'โครงการ'} • ห้อง ${row.room_no || '-'}`;

      const nextCheckDate = meta.followupDate || meta.scheduledDate || '';
      const isDueOrOverdue = Boolean(todayIso && nextCheckDate && nextCheckDate <= todayIso);

      return {
        ...row,
        roomLabel,
        scheduledDate: meta.scheduledDate,
        followupDate: meta.followupDate,
        cleanText: meta.cleanText,
        isDueOrOverdue,
      };
    });
  }, [logs, units, todayIso]);

  const filteredLogs = useMemo(() => {
    return enrichedLogs.filter((item) => {
      if (selectedRoomKey !== 'ALL' && item.unit_id !== selectedRoomKey) return false;
      if (selectedTopic !== 'ALL' && item.category !== selectedTopic) return false;
      if (onlyDueTodayOrOverdue && !item.isDueOrOverdue) return false;
      return true;
    });
  }, [enrichedLogs, selectedRoomKey, selectedTopic, onlyDueTodayOrOverdue]);

  async function handleCreateFollowupLog(e: React.FormEvent) {
    e.preventDefault();
    if (!detailText.trim()) return;

    setSavingTask(true);
    try {
      const targetUnit = units.find((u) => u.id === formUnitId);
      const tags = [
        scheduledDate ? `[นัดจริง: ${scheduledDate}]` : '',
        followupDate ? `[FollowUp: ${followupDate}]` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const fullSummary = [detailText.trim(), tags].filter(Boolean).join(' ');

      const { error } = await supabase.from('bhub_unit_care_logs').insert([
        {
          unit_id: targetUnit?.id || null,
          bhub_code: targetUnit?.bhub_code || null,
          room_no: targetUnit?.room_no || null,
          event_date: reportedDate || getTodayIso(),
          category: formTopic,
          inspector_or_staff: staffName.trim() || 'แอดมิน BHub',
          detail_summary: fullSummary,
        },
      ]);

      if (error) throw error;

      setDetailText('');
      notify('success', 'บันทึกรายการติดตามงานและวันนัด/Follow-up เรียบร้อยแล้ว');
      await loadTrackerData();
    } catch (err: any) {
      notify('error', err?.message || 'บันทึกรายการไม่สำเร็จ');
    } finally {
      setSavingTask(false);
    }
  }

  function applyMeterCalcToDetail() {
    const line = `คำนวณมิเตอร์: ก่อนเข้า ${meterBefore} → จุดแบ่ง ${meterOldEnd} → ล่าสุด ${meterLatest} | รวม ${meterCalc.totalUnits} หน่วย (ของเก่า ${meterCalc.oldUnits} หน่วย = ${meterCalc.oldAmount.toLocaleString('th-TH')} ฿, ของใหม่ ${meterCalc.newUnits} หน่วย = ${meterCalc.newAmount.toLocaleString('th-TH')} ฿)`;
    setFormTopic(CARE_8_TOPICS[4]);
    setDetailText((prev) => (prev ? `${prev} | ${line}` : line));
  }

  function applyRefundCalcToDetail() {
    const line = `ประมาณการคืนเงินประกัน: มัดจำ ${depositRefundCalc.deposit.toLocaleString('th-TH')} ฿ - หักซ่อม/ค่าน้ำไฟ ${depositRefundCalc.totalDeduction.toLocaleString('th-TH')} ฿ = คืนสุทธิ ${depositRefundCalc.netRefund.toLocaleString('th-TH')} ฿${refundDueDate ? ` (กำหนดโอนคืน ${refundDueDate})` : ''}`;
    setFormTopic(CARE_8_TOPICS[5]);
    setDetailText((prev) => (prev ? `${prev} | ${line}` : line));
  }

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-8 text-slate-900">
      <div className="max-w-6xl mx-auto space-y-6">
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-bold ${
              toast.type === 'success' ? 'bg-emerald-700 text-white' : 'bg-rose-700 text-white'
            }`}
          >
            {toast.text}
          </div>
        )}

        <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-amber-300">
              BHub Care &amp; Follow-up Center • ดูทีละห้อง • กันลืมวันนัดจริง &amp; วันตามงานต่อ
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold text-white mt-0.5">
              ศูนย์ติดตามงานดูแลห้อง &amp; คำนวณค่าน้ำ/เงินประกัน
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/assistant"
              className="px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-extrabold"
            >
              แฟ้มประวัติห้อง
            </Link>
            <Link
              href="/my-work/portfolio"
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold"
            >
              พอร์ทลูกค้าเก่า
            </Link>
          </div>
        </div>

        {/* เครื่องมือคำนวณ 2 ชุด: 1. มิเตอร์น้ำ/ไฟ (เก่า vs ใหม่) และ 2. ประมาณการคืนเงินประกัน */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-300 p-5 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">
                💧 คำนวณหน่วยค่าน้ำ / ค่าไฟ (ของเก่า vs ของใหม่)
              </h2>
              <button
                type="button"
                onClick={applyMeterCalcToDetail}
                className="px-3 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-bold cursor-pointer"
              >
                + ส่งผลคำนวณลงฟอร์ม
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">จดก่อนเข้า</label>
                <input
                  type="number"
                  value={meterBefore}
                  onChange={(e) => setMeterBefore(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">เลขแบ่งของเก่า</label>
                <input
                  type="number"
                  value={meterOldEnd}
                  onChange={(e) => setMeterOldEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">เลขบิลล่าสุด</label>
                <input
                  type="number"
                  value={meterLatest}
                  onChange={(e) => setMeterLatest(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">ราคา/หน่วย (฿)</label>
                <input
                  type="number"
                  value={ratePerUnit}
                  onChange={(e) => setRatePerUnit(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-slate-900 flex flex-wrap justify-between gap-2">
              <span>
                รวมใช้: <strong className="text-sky-900">{meterCalc.totalUnits}</strong> หน่วย (
                {meterCalc.totalAmount.toLocaleString('th-TH')} ฿)
              </span>
              <span>
                ของเก่า: <strong className="text-rose-700">{meterCalc.oldUnits}</strong> หน่วย (
                {meterCalc.oldAmount.toLocaleString('th-TH')} ฿)
              </span>
              <span>
                ของใหม่: <strong className="text-emerald-800">{meterCalc.newUnits}</strong> หน่วย (
                {meterCalc.newAmount.toLocaleString('th-TH')} ฿)
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-300 p-5 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">
                🧾 ประมาณการคืนเงินประกันผู้เช่าย้ายออก
              </h2>
              <button
                type="button"
                onClick={applyRefundCalcToDetail}
                className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
              >
                + ส่งผลคำนวณลงฟอร์ม
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">เงินประกัน (฿)</label>
                <input
                  type="number"
                  value={securityDeposit}
                  onChange={(e) => setSecurityDeposit(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">หักค่าซ่อม (฿)</label>
                <input
                  type="number"
                  value={repairDeduction}
                  onChange={(e) => setRepairDeduction(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">หักน้ำ/ไฟ/อื่น (฿)</label>
                <input
                  type="number"
                  value={utilityDeduction}
                  onChange={(e) => setUtilityDeduction(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">วันที่กำหนดคืน</label>
                <input
                  type="date"
                  value={refundDueDate}
                  onChange={(e) => setRefundDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-slate-900 flex flex-wrap justify-between gap-2">
              <span>
                ยอดหักรวม: <strong className="text-rose-700">{depositRefundCalc.totalDeduction.toLocaleString('th-TH')}</strong> ฿
              </span>
              <span>
                ยอดโอนคืนสุทธิ:{' '}
                <strong className="text-emerald-800 text-sm">
                  {depositRefundCalc.netRefund.toLocaleString('th-TH')} ฿
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* ฟอร์มลงรายการติดตามงาน พร้อมวันแจ้ง / วันนัดจริง / วัน Follow-up */}
        <form
          onSubmit={handleCreateFollowupLog}
          className="bg-white rounded-2xl border border-slate-300 p-5 space-y-4 shadow-2xs text-xs"
        >
          <div className="font-extrabold text-sm text-slate-900">
            + ลงรายการติดตามงาน (ระบุวันแจ้ง • วันนัดจริง • วันที่ต้องตามงานต่อ)
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-800 mb-1">เลือกห้อง</label>
              <select
                value={formUnitId}
                onChange={(e) => setFormUnitId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
              >
                {roomOptions.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">หัวข้องานติดตาม (8 เรื่อง)</label>
              <select
                value={formTopic}
                onChange={(e) => setFormTopic(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
              >
                {CARE_8_TOPICS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">ผู้รับผิดชอบ / ผู้แจ้ง</label>
              <input
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="เช่น แอดมิน BHub / ภาคสนาม / AG"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-800 mb-1">วันที่รับแจ้ง</label>
              <input
                type="date"
                value={reportedDate}
                onChange={(e) => setReportedDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-800 mb-1">
                วันนัดดำเนินการจริง (เช่น แม่บ้าน / ล้างแอร์)
              </label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-800 mb-1">
                วันที่ต้อง Follow-up ต่อ
              </label>
              <input
                type="date"
                value={followupDate}
                onChange={(e) => setFollowupDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              required
              value={detailText}
              onChange={(e) => setDetailText(e.target.value)}
              placeholder="รายละเอียด เช่น นัดแม่บ้านทำความสะอาด / ตาม TM30 / ออกใบเตือน / แจ้งรับชำระค่าเช่า..."
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900"
            />
            <button
              type="submit"
              disabled={savingTask}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer disabled:opacity-50"
            >
              {savingTask ? 'กำลังบันทึก...' : '+ บันทึกรายการติดตาม'}
            </button>
          </div>
        </form>

        {/* ตัวกรองดูทีละห้อง + แยก 8 หัวข้อ + เฉพาะถึงกำหนดตาม */}
        <div className="bg-white rounded-2xl border border-slate-300 p-4 space-y-3 shadow-2xs text-xs">
          <div className="flex flex-col md:flex-row gap-2.5">
            <select
              value={selectedRoomKey}
              onChange={(e) => setSelectedRoomKey(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-extrabold text-slate-900"
            >
              <option value="ALL">ดูทุกห้อง ({roomOptions.length} ห้อง)</option>
              {roomOptions.map(([id, label]) => (
                <option key={id} value={id}>
                  ดูเฉพาะห้อง: {label}
                </option>
              ))}
            </select>

            <select
              value={selectedTopic}
              onChange={(e) => setSelectedTopic(e.target.value)}
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
            >
              <option value="ALL">ทุกหัวข้อติดตาม (ทั้ง 8 เรื่อง)</option>
              {CARE_8_TOPICS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyDueTodayOrOverdue((prev) => !prev)}
              className={`px-4 py-2 rounded-xl border font-extrabold cursor-pointer ${
                onlyDueTodayOrOverdue
                  ? 'bg-rose-700 text-white border-rose-700'
                  : 'bg-amber-50 text-amber-950 border-amber-300'
              }`}
            >
              {onlyDueTodayOrOverdue ? '✓ แสดงเฉพาะถึงกำหนดตาม/เลยนัด' : '🔔 กรองเฉพาะถึงกำหนดตาม'}
            </button>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-6 text-center text-slate-600 font-bold">กำลังโหลดรายการ...</div>
            ) : filteredLogs.length === 0 ? (
              <div className="p-6 text-center text-slate-600 font-semibold">
                ไม่พบรายการติดตามงานในเงื่อนไขที่เลือก
              </div>
            ) : (
              filteredLogs.map((row) => (
                <div key={row.id} className="p-4 bg-white space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-950">
                        🏢 {row.roomLabel}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-bold">
                        {row.category}
                      </span>
                      {row.isDueOrOverdue && (
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 text-[11px] font-extrabold">
                          ถึงกำหนดตาม / นัดหมายแล้ว
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-bold text-slate-700">
                      ผู้รับผิดชอบ: {row.inspector_or_staff || '-'}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 text-[11px] font-bold text-slate-800">
                    <span>📅 รับแจ้ง: {row.event_date || '-'}</span>
                    {row.scheduledDate && (
                      <span className="text-sky-800">🗓️ นัดจริง: {row.scheduledDate}</span>
                    )}
                    {row.followupDate && (
                      <span className="text-amber-900">⏰ Follow-up ต่อ: {row.followupDate}</span>
                    )}
                  </div>

                  <div className="text-xs font-semibold text-slate-900">
                    {row.cleanText || '-'}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
