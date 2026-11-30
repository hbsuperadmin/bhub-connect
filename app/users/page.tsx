'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/src/utils/supabase';

type UserRole = 'superadmin' | 'bhubadmin' | 'agent' | 'bhub_contract' | 'bhubfo';

interface UserProfile {
  id: string;
  email: string;
  name: string | null;
  full_name: string | null;
  role: UserRole;
  created_at?: string;
}

const ROLE_CONFIG: Record<
  UserRole,
  {
    label: string;
    shortLabel: string;
    desc: string;
    badgeClass: string;
    cardActiveClass: string;
    textClass: string;
  }
> = {
  superadmin: {
    label: 'Superadmin (เข้าทุกหน้า + จัดการทุกอย่าง)',
    shortLabel: 'Superadmin',
    desc: 'เข้าทุกหน้า + จัดการทุกอย่าง รวมถึงเพิ่ม/แก้ไข/ลบสมาชิก',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    cardActiveClass: 'bg-purple-50/50 border-purple-500 ring-2 ring-purple-500/10',
    textClass: 'text-purple-700',
  },
  bhubadmin: {
    label: 'Bhubadmin (ทำได้ทุกอย่าง ยกเว้นลบสมาชิก)',
    shortLabel: 'Bhubadmin',
    desc: 'ทำได้ทุกอย่าง ยกเว้นลบสมาชิก',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    cardActiveClass: 'bg-sky-50/50 border-sky-500 ring-2 ring-sky-500/10',
    textClass: 'text-sky-700',
  },
  agent: {
    label: 'AG (ลงคิว, ดูสถานะงานตัวเอง, ประสานงาน)',
    shortLabel: 'AG',
    desc: 'ลงคิว, ดูสถานะงานตัวเอง, ประสานงาน',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    cardActiveClass: 'bg-emerald-50/50 border-emerald-500 ring-2 ring-emerald-500/10',
    textClass: 'text-emerald-700',
  },
  bhub_contract: {
    label: 'Bhub Contract (รับงาน, ออกสัญญา, แจ้งสถานะ)',
    shortLabel: 'Bhub Contract',
    desc: 'รับงาน, ออกสัญญา, แจ้งสถานะ',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    cardActiveClass: 'bg-indigo-50/50 border-indigo-500 ring-2 ring-indigo-500/10',
    textClass: 'text-indigo-700',
  },
  bhubfo: {
    label: 'Bhub Field / BhubFo (รับงานภาคสนาม, กำหนดตาราง, คืนงาน)',
    shortLabel: 'Bhub Field',
    desc: 'รับงานภาคสนาม, กำหนดตาราง, คืนงาน',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    cardActiveClass: 'bg-amber-50/50 border-amber-500 ring-2 ring-amber-500/10',
    textClass: 'text-amber-700',
  },
};

const ROLE_ORDER: UserRole[] = [
  'superadmin',
  'bhubadmin',
  'agent',
  'bhub_contract',
  'bhubfo',
];

function normalizeRole(raw: string | undefined): UserRole {
  const r = String(raw || '').trim().toLowerCase();
  if (r === 'superadmin') return 'superadmin';
  if (r === 'bhubadmin' || r === 'admin' || r === 'bhub') return 'bhubadmin';
  if (r === 'bhub_contract' || r === 'contract_admin' || r === 'admin_staff' || r === 'staff') {
    return 'bhub_contract';
  }
  if (r === 'bhubfo' || r === 'field') return 'bhubfo';
  return 'agent';
}

export default function UserManagementPage() {
  const router = useRouter();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canManageUsers =
    currentUserRole === 'superadmin' || currentUserRole === 'bhubadmin';
  const canDeleteUsers = currentUserRole === 'superadmin';

  useEffect(() => {
    fetchUsers();
  }, []);

  function showToast(type: 'success' | 'error', text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  }

  async function fetchUsers() {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace('/login');
        return;
      }

      setCurrentUserId(user.id);

      const { data: myProfile } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .single();

      const myRole = normalizeRole(myProfile?.role);
      setCurrentUserRole(myRole);

      if (myRole !== 'superadmin' && myRole !== 'bhubadmin') {
        router.replace(myRole === 'bhubfo' ? '/field' : '/my-work');
        return;
      }

      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const normalized = ((data as any[]) || []).map((u) => ({
        ...u,
        role: normalizeRole(u.role),
      }));
      setUsers(normalized);
    } catch (err: any) {
      showToast('error', err?.message || 'ไม่สามารถโหลดรายชื่อผู้ใช้งานได้');
    } finally {
      setLoading(false);
    }
  }

  async function handleRoleChange(userId: string, newRole: UserRole) {
    if (!canManageUsers) {
      showToast('error', 'คุณไม่มีสิทธิ์เปลี่ยนสิทธิ์ผู้ใช้งาน');
      return;
    }

    setSavingId(userId);
    try {
      const { error } = await supabase
        .from('users')
        .update({ role: newRole })
        .eq('id', userId);

      if (error) throw error;

      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
      );
      showToast('success', `เปลี่ยนสิทธิ์เป็น ${ROLE_CONFIG[newRole].shortLabel} เรียบร้อยแล้ว`);
    } catch (err: any) {
      showToast('error', err?.message || 'อัปเดตสิทธิ์ไม่สำเร็จ');
    } finally {
      setSavingId(null);
    }
  }

  async function handleNameUpdate(userId: string, newName: string) {
    if (!canManageUsers && userId !== currentUserId) return;

    const trimmed = newName.trim();
    if (!trimmed) return;

    try {
      const { error } = await supabase
        .from('users')
        .update({ name: trimmed, full_name: trimmed })
        .eq('id', userId);

      if (error) throw error;

      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, name: trimmed, full_name: trimmed } : u
        )
      );
      showToast('success', 'บันทึกชื่อผู้ใช้งานเรียบร้อยแล้ว');
    } catch (err: any) {
      showToast('error', err?.message || 'บันทึกชื่อไม่สำเร็จ');
    }
  }

  async function handleDeleteUser(user: UserProfile) {
    if (!canDeleteUsers) {
      showToast('error', 'เฉพาะ Superadmin เท่านั้นที่สามารถลบสมาชิกได้');
      return;
    }

    const label = user.full_name || user.name || user.email;
    const confirmed = window.confirm(
      `ยืนยันลบผู้ใช้งาน "${label}" (${user.email}) ออกจากระบบหรือไม่?`
    );
    if (!confirmed) return;

    setDeletingId(user.id);
    try {
      const { error } = await supabase.from('users').delete().eq('id', user.id);
      if (error) throw error;

      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      showToast('success', `ลบผู้ใช้งาน "${label}" เรียบร้อยแล้ว`);
    } catch (err: any) {
      showToast('error', err?.message || 'ลบผู้ใช้งานไม่สำเร็จ');
    } finally {
      setDeletingId(null);
    }
  }

  const filteredUsers = users.filter((u) => {
    const displayName = (u.full_name || u.name || '').toLowerCase();
    const email = (u.email || '').toLowerCase();
    const q = searchTerm.toLowerCase();
    const matchesSearch = displayName.includes(q) || email.includes(q);
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  if (loading || !canManageUsers) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        กำลังตรวจสอบสิทธิ์การเข้าถึง...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#1e4359] bg-slate-100 hover:bg-slate-200/70 px-3 py-1.5 rounded-lg transition-colors"
            >
              <span>← กลับหน้า Dashboard</span>
            </a>
            <div className="h-5 w-[1px] bg-slate-200 hidden sm:block" />
            <h1 className="text-base sm:text-lg font-bold text-slate-900">
              จัดการสิทธิ์ผู้ใช้งาน (5 Role)
            </h1>
          </div>

          <button
            onClick={fetchUsers}
            className="text-xs font-semibold text-[#1e4359] hover:bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 transition-colors cursor-pointer"
          >
            รีเฟรชข้อมูล
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium border ${
              toast.type === 'success'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-red-600 text-white border-red-500'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* การ์ดสรุปจำนวนตามสิทธิ์ */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          <button
            onClick={() => setRoleFilter('all')}
            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
              roleFilter === 'all'
                ? 'bg-white border-[#1e4359] ring-2 ring-[#1e4359]/10 shadow-sm'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <p className="text-xs font-medium text-slate-500">ทั้งหมด</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{users.length}</p>
          </button>

          {ROLE_ORDER.map((roleKey) => {
            const cfg = ROLE_CONFIG[roleKey];
            const count = users.filter((u) => u.role === roleKey).length;
            const active = roleFilter === roleKey;
            return (
              <button
                key={roleKey}
                onClick={() => setRoleFilter(roleKey)}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  active
                    ? `${cfg.cardActiveClass} shadow-sm`
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <p className={`text-xs font-semibold ${cfg.textClass}`}>{cfg.shortLabel}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{count}</p>
              </button>
            );
          })}
        </div>

        {/* ตารางคำอธิบาย 5 สิทธิ์ */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
          {ROLE_ORDER.map((roleKey) => {
            const cfg = ROLE_CONFIG[roleKey];
            return (
              <div
                key={roleKey}
                className="bg-white border border-slate-200/80 rounded-xl p-3.5"
              >
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border mb-1.5 ${cfg.badgeClass}`}
                >
                  {cfg.shortLabel}
                </span>
                <p className="text-xs text-slate-600 leading-relaxed">{cfg.desc}</p>
              </div>
            );
          })}
        </div>

        {/* ตารางรายชื่อผู้ใช้งาน */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">รายชื่อสมาชิกในระบบ</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {canDeleteUsers
                  ? 'สิทธิ์ Superadmin: แก้ไขชื่อเล่น เปลี่ยนสิทธิ์ 5 ระดับ และลบสมาชิกได้'
                  : 'สิทธิ์ Bhubadmin: แก้ไขชื่อเล่นและเปลี่ยนสิทธิ์ได้ (สงวนสิทธิ์ลบสมาชิกเฉพาะ Superadmin)'}
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหาชื่อเล่น หรือ อีเมล..."
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:border-[#1e4359] outline-none"
              />
              <svg
                className="w-4 h-4 text-slate-400 absolute left-3 top-2.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-5">ชื่อผู้ใช้งาน</th>
                  <th className="py-3.5 px-5">อีเมล</th>
                  <th className="py-3.5 px-5">สิทธิ์ปัจจุบัน</th>
                  <th className="py-3.5 px-5">เปลี่ยนสิทธิ์</th>
                  {canDeleteUsers && (
                    <th className="py-3.5 px-5 text-right">ลบสมาชิก</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredUsers.map((user) => {
                  const cfg = ROLE_CONFIG[user.role];
                  const isSelf = user.id === currentUserId;

                  return (
                    <tr key={user.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            disabled={!canManageUsers && !isSelf}
                            defaultValue={user.full_name || user.name || ''}
                            onBlur={(e) => {
                              const oldVal = user.full_name || user.name || '';
                              if (e.target.value.trim() !== oldVal) {
                                handleNameUpdate(user.id, e.target.value);
                              }
                            }}
                            placeholder="ระบุชื่อเล่น..."
                            className="px-2.5 py-1.5 rounded-lg border border-transparent hover:border-slate-300 focus:border-[#1e4359] focus:bg-white bg-transparent font-medium text-slate-900 outline-none w-40 transition-all disabled:pointer-events-none"
                          />
                          {isSelf && (
                            <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-200 text-slate-700 rounded-md">
                              คุณ
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-5 text-slate-600 font-mono text-xs">
                        {user.email}
                      </td>

                      <td className="py-3.5 px-5">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${cfg.badgeClass}`}
                        >
                          {cfg.shortLabel}
                        </span>
                      </td>

                      <td className="py-3.5 px-5">
                        <select
                          value={user.role}
                          disabled={!canManageUsers || savingId === user.id || isSelf}
                          onChange={(e) =>
                            handleRoleChange(user.id, e.target.value as UserRole)
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:border-[#1e4359] outline-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {ROLE_ORDER.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_CONFIG[r].label}
                            </option>
                          ))}
                        </select>
                      </td>

                      {canDeleteUsers && (
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            disabled={isSelf || deletingId === user.id}
                            onClick={() => handleDeleteUser(user)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 border border-red-200 transition-colors disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                          >
                            {deletingId === user.id ? 'กำลังลบ...' : 'ลบสมาชิก'}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}