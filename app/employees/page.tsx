'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '../../src/utils/supabase';

interface BHubEmployee {
  id: string;
  employee_key: string;
  display_name: string;
  thai_nickname?: string | null;
  full_name?: string | null;
  aliases: string[];
  branch_name: string;
  role_type: string;
  employment_status: string;
  last_synced_at?: string | null;
}

const BRANCH_OPTIONS = [
  'Life@Ratchada',
  'UDRV',
  'SPL-91',
  'Rich Park',
  'UDRB',
  'U1',
  'WFH / Flexible',
  'Hybrid',
  'Trial period',
  'Apprentice',
] as const;

const ROLE_OPTIONS = ['AG', 'PC', 'FO', 'Admin', 'Admin/AG', 'Field', 'Management'] as const;
const STATUS_OPTIONS = ['ยังทำงานอยู่', 'ลาออก'] as const;

export default function BHubEmployeesPage() {
  const [employees, setEmployees] = useState<BHubEmployee[]>([]);
  const [unitCountsByAg, setUnitCountsByAg] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // ฟอร์มเพิ่ม / แก้ไขพนักงาน
  const [editingId, setEditingId] = useState<string | null>(null);
  const [employeeKey, setEmployeeKey] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [thaiNickname, setThaiNickname] = useState('');
  const [fullName, setFullName] = useState('');
  const [branchName, setBranchName] = useState<string>('WFH / Flexible');
  const [roleType, setRoleType] = useState<string>('AG');
  const [employmentStatus, setEmploymentStatus] = useState<string>('ยังทำงานอยู่');
  const [aliasesList, setAliasesList] = useState<string[]>([]);
  const [newAliasInput, setNewAliasInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [normalizing, setNormalizing] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    loadEmployeesAndPortCounts();
  }, []);

  async function loadEmployeesAndPortCounts() {
    setLoading(true);
    try {
      const [{ data: empRows, error: empErr }, { data: unitRows }] = await Promise.all([
        supabase.from('bhub_employees').select('*').order('display_name', { ascending: true }),
        supabase.from('bhub_units').select('ag_pc, portfolio_status'),
      ]);

      if (empErr) throw empErr;
      if (empRows) {
        setEmployees(
          (empRows as BHubEmployee[]).map((e) => ({
            ...e,
            aliases: Array.isArray(e.aliases) ? e.aliases : [],
          }))
        );
      }

      const counts: Record<string, number> = {};
      (unitRows || []).forEach((u: any) => {
        if (u.ag_pc && u.portfolio_status === 'เช่าปกติ') {
          counts[u.ag_pc] = (counts[u.ag_pc] || 0) + 1;
        }
      });
      setUnitCountsByAg(counts);
    } catch (err: any) {
      setToastMsg({ type: 'err', text: err?.message || 'โหลดข้อมูลพนักงานไม่สำเร็จ' });
    } finally {
      setLoading(false);
    }
  }

  function resetFormToNew() {
    setEditingId(null);
    setEmployeeKey('');
    setDisplayName('');
    setThaiNickname('');
    setFullName('');
    setBranchName('WFH / Flexible');
    setRoleType('AG');
    setEmploymentStatus('ยังทำงานอยู่');
    setAliasesList([]);
    setNewAliasInput('');
  }

  function startEditEmployee(emp: BHubEmployee) {
    setEditingId(emp.id);
    setEmployeeKey(emp.employee_key);
    setDisplayName(emp.display_name);
    setThaiNickname(emp.thai_nickname || '');
    setFullName(emp.full_name || '');
    setBranchName(emp.branch_name || 'WFH / Flexible');
    setRoleType(emp.role_type || 'AG');
    setEmploymentStatus(emp.employment_status || 'ยังทำงานอยู่');
    setAliasesList(Array.isArray(emp.aliases) ? [...emp.aliases] : []);
    setNewAliasInput('');
  }

  function handleAddAliasTag() {
    const cleaned = newAliasInput.trim();
    if (!cleaned) return;
    if (!aliasesList.some((a) => a.toLowerCase() === cleaned.toLowerCase())) {
      setAliasesList((prev) => [...prev, cleaned]);
    }
    setNewAliasInput('');
  }

  function handleRemoveAliasTag(target: string) {
    setAliasesList((prev) => prev.filter((item) => item !== target));
  }

  async function handleSaveEmployee(e: React.FormEvent) {
    e.preventDefault();
    const cleanDisplay = displayName.trim();
    const cleanKey = (employeeKey.trim() || cleanDisplay).replace(/\s+/g, '-');
    if (!cleanDisplay) {
      setToastMsg({ type: 'err', text: 'กรุณาระบุชื่อแสดงผลมาตรฐาน (เช่น Beam, Koy)' });
      return;
    }

    setSaving(true);
    setToastMsg(null);

    try {
      // รวมชื่อหลักและชื่อเล่นไทยเข้าไปใน aliases อัตโนมัติกันตกหล่น
      const mergedAliases = Array.from(
        new Set(
          [cleanDisplay, thaiNickname.trim(), ...aliasesList]
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );

      const payload = {
        employee_key: cleanKey,
        display_name: cleanDisplay,
        thai_nickname: thaiNickname.trim() || null,
        full_name: fullName.trim() || null,
        aliases: mergedAliases,
        branch_name: branchName,
        role_type: roleType,
        employment_status: employmentStatus,
        updated_at: new Date().toISOString(),
      };

      if (editingId) {
        const { data, error } = await supabase
          .from('bhub_employees')
          .update(payload)
          .eq('id', editingId)
          .select('*')
          .single();
        if (error) throw error;
        if (data) {
          setEmployees((prev) =>
            prev.map((item) => (item.id === editingId ? (data as BHubEmployee) : item))
          );
        }
        setToastMsg({ type: 'ok', text: `อัปเดตข้อมูล "${cleanDisplay}" เรียบร้อยแล้ว` });
      } else {
        const { data, error } = await supabase
          .from('bhub_employees')
          .upsert([payload], { onConflict: 'employee_key' })
          .select('*')
          .single();
        if (error) throw error;
        if (data) {
          setEmployees((prev) => {
            const exists = prev.some((p) => p.id === (data as BHubEmployee).id);
            return exists
              ? prev.map((p) => (p.id === (data as BHubEmployee).id ? (data as BHubEmployee) : p))
              : [...prev, data as BHubEmployee];
          });
        }
        setToastMsg({ type: 'ok', text: `บันทึกพนักงาน "${cleanDisplay}" เรียบร้อยแล้ว` });
      }

      resetFormToNew();
    } catch (err: any) {
      setToastMsg({ type: 'err', text: err?.message || 'บันทึกข้อมูลพนักงานไม่สำเร็จ' });
    } finally {
      setSaving(false);
    }
  }

  // สั่งรวมชื่อ AG ในตารางพอร์ทห้องตาม Aliases ที่ตั้งไว้ทันที
  async function handleNormalizePortfolioNames() {
    setNormalizing(true);
    setToastMsg(null);
    try {
      const { data: unitRows, error } = await supabase
        .from('bhub_units')
        .select('id, ag_pc, pc_status');
      if (error) throw error;

      // สร้าง Map จากทุก alias (ตัวพิมพ์เล็ก) -> ข้อมูลพนักงานมาตรฐาน
      const lookup = new Map<string, BHubEmployee>();
      employees.forEach((emp) => {
        lookup.set(emp.employee_key.toLowerCase(), emp);
        lookup.set(emp.display_name.toLowerCase(), emp);
        if (emp.thai_nickname) lookup.set(emp.thai_nickname.toLowerCase(), emp);
        (emp.aliases || []).forEach((al) => {
          if (al) lookup.set(al.trim().toLowerCase(), emp);
        });
      });

      let updatedCount = 0;
      for (const u of unitRows || []) {
        if (!u.ag_pc) continue;
        const matched = lookup.get(String(u.ag_pc).trim().toLowerCase());
        if (!matched) continue;

        const targetPcStatus =
          matched.employment_status === 'ลาออก' ? 'ลาออก (ส่งคลังกลาง)' : 'ยังทำงานอยู่';

        if (u.ag_pc !== matched.display_name || u.pc_status !== targetPcStatus) {
          await supabase
            .from('bhub_units')
            .update({
              ag_pc: matched.display_name,
              pc_status: targetPcStatus,
              updated_at: new Date().toISOString(),
            })
            .eq('id', u.id);
          updatedCount += 1;
        }
      }

      await loadEmployeesAndPortCounts();
      setToastMsg({
        type: 'ok',
        text: `รวมชื่อ AG และอัปเดตสถานะในพอร์ทห้องเรียบร้อยแล้ว (อัปเดต ${updatedCount} ห้อง)`,
      });
    } catch (err: any) {
      setToastMsg({ type: 'err', text: err?.message || 'อัปเดตชื่อในพอร์ทไม่สำเร็จ' });
    } finally {
      setNormalizing(false);
    }
  }

  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      if (branchFilter !== 'ALL' && emp.branch_name !== branchFilter) return false;
      if (statusFilter !== 'ALL' && emp.employment_status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const inAliases = (emp.aliases || []).some((a) => a.toLowerCase().includes(q));
        return (
          emp.display_name.toLowerCase().includes(q) ||
          (emp.thai_nickname || '').toLowerCase().includes(q) ||
          (emp.full_name || '').toLowerCase().includes(q) ||
          emp.branch_name.toLowerCase().includes(q) ||
          inAliases
        );
      }
      return true;
    });
  }, [employees, branchFilter, statusFilter, search]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 antialiased">
      {/* Header สบายตา */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-2.5 h-9 rounded-full bg-[#0B2545]" />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#2596BE]">
                Master Team & Alias Directory
              </div>
              <h1 className="text-xl font-bold text-[#0B2545]">
                จัดการรายชื่อพนักงานและชื่อเรียก (Aliases)
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleNormalizePortfolioNames}
              disabled={normalizing}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              {normalizing ? 'กำลังรวมชื่อในพอร์ท...' : '🔄 รวมชื่อ AG ในพอร์ทให้ตรงกันทันที'}
            </button>

            <Link
              href="/executive"
              className="px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 hover:bg-sky-100 text-sky-900 text-xs font-semibold transition"
            >
              📊 ภาพรวมผู้บริหาร
            </Link>

            <Link
              href="/assistant"
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold transition"
            >
              แฟ้มรายห้อง
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-5">
        {toastMsg && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
              toastMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span>{toastMsg.type === 'ok' ? `✓ ${toastMsg.text}` : `⚠ ${toastMsg.text}`}</span>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* คอลัมน์ซ้าย (4 ส่วน): ฟอร์มเพิ่ม / แก้ไขพนักงานและ Aliases */}
          <form
            onSubmit={handleSaveEmployee}
            className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-[#0B2545]">
                {editingId ? `แก้ไขข้อมูล: ${displayName}` : '+ เพิ่มรายชื่อพนักงานใหม่'}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetFormToNew}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  ยกเลิกแก้ไข
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  ชื่อมาตรฐาน (อังกฤษ) *
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="เช่น Beam, Koy"
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  ชื่อเล่นภาษาไทย
                </label>
                <input
                  type="text"
                  value={thaiNickname}
                  onChange={(e) => setThaiNickname(e.target.value)}
                  placeholder="เช่น บีม, ก้อย"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                ชื่อ-นามสกุลจริง (ถ้ามี)
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="เช่น สิวลี มะลิซ้อน"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:border-[#2596BE]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  สาขา / กลุ่มงานประจำ
                </label>
                <select
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                >
                  {BRANCH_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">บทบาทหลัก</label>
                <select
                  value={roleType}
                  onChange={(e) => setRoleType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">สถานะการทำงาน</label>
              <select
                value={employmentStatus}
                onChange={(e) => setEmploymentStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:border-[#2596BE]"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {/* ส่วนจัดการคำเรียกอื่น (Aliases) */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <label className="block font-semibold text-slate-600">
                ชื่อเรียกอื่นในชีต / ระบบ (Aliases)
              </label>
              <p className="text-[11px] text-slate-400">
                ใส่คำที่เคยสะกดต่างกัน เช่น <code className="text-slate-600">AG บีม</code>,{' '}
                <code className="text-slate-600">เมฆ์</code> เพื่อให้ระบบยุบรวมเป็นคนเดียวกัน
              </p>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newAliasInput}
                  onChange={(e) => setNewAliasInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddAliasTag();
                    }
                  }}
                  placeholder="พิมพ์ชื่อเรียกแล้วกดเพิ่ม"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                />
                <button
                  type="button"
                  onClick={handleAddAliasTag}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
                >
                  + เพิ่ม
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {aliasesList.length === 0 ? (
                  <span className="text-[11px] text-slate-400">ยังไม่มีชื่อเรียกเพิ่มเติม</span>
                ) : (
                  aliasesList.map((al) => (
                    <span
                      key={al}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 font-medium"
                    >
                      <span>{al}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAliasTag(al)}
                        className="text-sky-600 hover:text-rose-600 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white font-semibold transition cursor-pointer disabled:opacity-50"
              >
                {saving
                  ? 'กำลังบันทึก...'
                  : editingId
                  ? 'บันทึกการแก้ไขพนักงาน'
                  : 'เพิ่มรายชื่อพนักงาน'}
              </button>
            </div>
          </form>

          {/* คอลัมน์ขวา (8 ส่วน): ตารางรายชื่อพนักงานและชื่อเรียกทั้งหมด */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  ทำเนียบทีมงานและสาขา ({filteredEmployees.length} คน)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  คลิกแถวพนักงานด้านล่างเพื่อแก้ไขสาขา สถานะ หรือเพิ่มชื่อเรียก (Aliases)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหาชื่อ, ชื่อเล่น, Alias..."
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:border-[#2596BE]"
                />
                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700"
                >
                  <option value="ALL">ทุกสาขา</option>
                  {BRANCH_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700"
                >
                  <option value="ALL">ทุกสถานะ</option>
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <div className="py-14 text-center text-xs text-slate-400">กำลังโหลดรายชื่อพนักงาน...</div>
            ) : filteredEmployees.length === 0 ? (
              <div className="py-14 text-center text-xs text-slate-400">ไม่พบรายชื่อที่ตรงกับตัวกรอง</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                      <th className="py-3 px-3 font-semibold">ชื่อมาตรฐาน / ชื่อเล่น</th>
                      <th className="py-3 px-3 font-semibold">สาขา / กลุ่มงาน</th>
                      <th className="py-3 px-3 font-semibold">ชื่อเรียกทั้งหมด (Aliases)</th>
                      <th className="py-3 px-3 font-semibold text-right">พอร์ทเช่าปกติ</th>
                      <th className="py-3 px-3 font-semibold text-center">สถานะ</th>
                      <th className="py-3 px-3 font-semibold text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEmployees.map((emp) => {
                      const activeRooms = unitCountsByAg[emp.display_name] || 0;
                      const isActive = emp.employment_status === 'ยังทำงานอยู่';
                      return (
                        <tr
                          key={emp.id}
                          onClick={() => startEditEmployee(emp)}
                          className={`hover:bg-sky-50/60 transition cursor-pointer ${
                            editingId === emp.id ? 'bg-sky-50/90' : ''
                          }`}
                        >
                          <td className="py-3.5 px-3">
                            <div className="font-bold text-slate-900">
                              {emp.display_name}{' '}
                              {emp.thai_nickname ? (
                                <span className="font-medium text-slate-500">
                                  ({emp.thai_nickname})
                                </span>
                              ) : null}
                            </div>
                            {emp.full_name && (
                              <div className="text-[11px] text-slate-400 mt-0.5">{emp.full_name}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                              {emp.branch_name}
                            </span>
                            <span className="ml-1.5 text-[11px] text-slate-400">{emp.role_type}</span>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex flex-wrap gap-1">
                              {(emp.aliases || []).map((al) => (
                                <span
                                  key={al}
                                  className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[11px] text-slate-600"
                                >
                                  {al}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-right font-bold text-[#0B2545]">
                            {activeRooms} ห้อง
                          </td>
                          <td className="py-3.5 px-3 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                isActive
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {emp.employment_status}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                startEditEmployee(emp);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
                            >
                              แก้ไข
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
