'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/src/utils/supabase';

type RoleKey = 'superadmin' | 'bhubadmin' | 'bhub_contract' | 'bhubfo' | 'agent';

interface PermissionRow {
  area: string;
  path: string;
  values: Record<RoleKey, string>;
}

const ROLES: { key: RoleKey; label: string; sub: string }[] = [
  { key: 'superadmin', label: 'Superadmin', sub: 'เข้าทุกหน้า + จัดการทุกอย่าง' },
  { key: 'bhubadmin', label: 'Bhubadmin', sub: 'ทำได้ทุกอย่าง ยกเว้นลบสมาชิก' },
  { key: 'agent', label: 'AG', sub: 'ลงคิว, ดูสถานะงานตัวเอง, ประสานงาน' },
  { key: 'bhub_contract', label: 'Bhub Contract', sub: 'รับงาน, ออกสัญญา, แจ้งสถานะ' },
  { key: 'bhubfo', label: 'Bhub Field', sub: 'รับงานภาคสนาม, กำหนดตาราง, คืนงาน' },
];

const PERMISSION_ROWS: PermissionRow[] = [
  {
    area: 'ภาพรวมคิวทำสัญญา',
    path: '/',
    values: {
      superadmin: 'เต็มสิทธิ์',
      bhubadmin: 'เต็มสิทธิ์',
      agent: 'เข้าหน้างานของฉัน',
      bhub_contract: 'ไม่มีสิทธิ์เข้า Dashboard',
      bhubfo: 'เข้ากระดานภาคสนาม',
    },
  },
  {
    area: 'ลงคิวทำสัญญาใหม่',
    path: '/booking',
    values: {
      superadmin: 'ลงเอง + ลงแทนได้',
      bhubadmin: 'ลงเอง + ลงแทนได้',
      agent: 'ลงคิวได้',
      bhub_contract: 'ลงคิวได้',
      bhubfo: 'ไม่ใช้งานหลัก',
    },
  },
  {
    area: 'คิวงานของฉัน & ประสานงาน',
    path: '/my-work',
    values: {
      superadmin: 'ดูทั้งหมด',
      bhubadmin: 'ดูทั้งหมด',
      agent: 'ดูสถานะ / เลื่อน ≥24ชม. / ส่งพัสดุ',
      bhub_contract: 'ติดตามงานที่เกี่ยวข้อง',
      bhubfo: 'ติดตามงานภาคสนาม',
    },
  },
  {
    area: 'คิวงานธุรการ & ออกสัญญา',
    path: '/queue',
    values: {
      superadmin: 'จัดการทั้งหมด',
      bhubadmin: 'จัดการทั้งหมด',
      agent: 'ไม่ใช้งาน',
      bhub_contract: 'รับงาน / ออกสัญญา / แจ้งสถานะ',
      bhubfo: 'ไม่ใช้งาน',
    },
  },
  {
    area: 'ปฏิทินนัดหมาย & วันว่าง',
    path: '/calendar & /availability',
    values: {
      superadmin: 'เข้าถึงได้',
      bhubadmin: 'เข้าถึงได้',
      agent: 'ดูตาราง / วันว่าง',
      bhub_contract: 'ดูตารางนัดหมาย',
      bhubfo: 'กำหนดตารางวันว่างของตัวเอง',
    },
  },
  {
    area: 'กระดานภาคสนาม & ค่าตอบแทน',
    path: '/field & /compensation',
    values: {
      superadmin: 'เต็มสิทธิ์',
      bhubadmin: 'เต็มสิทธิ์',
      agent: 'ดูรายการของฉัน',
      bhub_contract: 'ดูภาพรวม',
      bhubfo: 'รับงานภาคสนาม / คืนงาน',
    },
  },
  {
    area: 'จัดการสมาชิก & สิทธิ์',
    path: '/users & /roles',
    values: {
      superadmin: 'เพิ่ม / แก้ไข / ลบสมาชิกได้',
      bhubadmin: 'แก้ไขได้ (ห้ามลบสมาชิก)',
      agent: 'ดูสรุปสิทธิ์',
      bhub_contract: 'ดูสรุปสิทธิ์',
      bhubfo: 'ดูสรุปสิทธิ์',
    },
  },
];

function normalizeRoleKey(rawRole?: string | null): RoleKey {
  const r = String(rawRole || '').trim().toLowerCase();
  if (r === 'superadmin') return 'superadmin';
  if (r === 'bhubadmin' || r === 'admin' || r === 'bhub') return 'bhubadmin';
  if (
    r === 'bhub_contract' ||
    r === 'contract_admin' ||
    r === 'admin_staff' ||
    r === 'staff'
  ) {
    return 'bhub_contract';
  }
  if (r === 'bhubfo' || r === 'bhub_field' || r === 'field') return 'bhubfo';
  return 'agent';
}

function getHomeByRole(role: RoleKey): string {
  if (role === 'superadmin' || role === 'bhubadmin') return '/';
  if (role === 'bhub_contract') return '/queue';
  if (role === 'bhubfo') return '/field';
  return '/my-work';
}

function getBadgeStyle(text: string): string {
  if (
    text.includes('เต็มสิทธิ์') ||
    text.includes('จัดการทั้งหมด') ||
    text.includes('ลงเอง +') ||
    text.includes('เพิ่ม / แก้ไข / ลบ')
  ) {
    return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }
  if (
    text.includes('รับงาน') ||
    text.includes('เข้าถึงได้') ||
    text.includes('ลงคิว') ||
    text.includes('ดูสถานะ') ||
    text.includes('กำหนดตาราง') ||
    text.includes('ดูตาราง') ||
    text.includes('เข้าหน้างาน') ||
    text.includes('เข้ากระดาน')
  ) {
    return 'bg-sky-50 text-[#0B2545] border-[#2596BE]/35';
  }
  if (text.includes('ห้ามลบ') || text.includes('ดูสรุป')) {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  return 'bg-slate-100 text-slate-500 border-slate-200';
}

export default function RolesPage() {
  const router = useRouter();
  const [userName, setUserName] = useState<string>('ผู้ใช้งาน');
  const [activeRole, setActiveRole] = useState<RoleKey>('superadmin');

  useEffect(() => {
    loadCurrentUserRole();
  }, []);

  async function loadCurrentUserRole() {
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
        .select('name, full_name, role')
        .eq('id', user.id)
        .maybeSingle();

      const resolvedName =
        profile?.full_name ||
        profile?.name ||
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'ผู้ใช้งาน';
      setUserName(resolvedName);

      const rawRole = profile?.role || user.user_metadata?.role || 'agent';
      setActiveRole(normalizeRoleKey(rawRole));
    } catch {
      // ใช้ค่าเริ่มต้น
    }
  }

  const homeHref = getHomeByRole(activeRole);

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-slate-900">
      <header className="bg-[#0B2545] text-white border-b-4 border-[#E89D25] px-4 sm:px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-[#F5B041]">
              BHub Connect • สิทธิ์การใช้งาน
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold">
              สรุปสิทธิ์การเข้าถึงตาม Role (5 ระดับสิทธิ์)
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 text-xs">
              <span className="text-slate-300">{userName}</span>
              <span className="px-2 py-0.5 rounded-md bg-[#E89D25] text-[#0B2545] font-extrabold">
                {ROLES.find((r) => r.key === activeRole)?.label}
              </span>
            </span>
            <Link
              href={homeHref}
              className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition"
            >
              ← กลับหน้าหลัก
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {ROLES.map((role) => {
            const isCurrent = activeRole === role.key;
            return (
              <div
                key={role.key}
                className={`rounded-xl p-3 border bg-white transition ${
                  isCurrent
                    ? 'border-[#2596BE] ring-2 ring-[#2596BE]/20'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
                    {role.label}
                  </span>
                  {isCurrent && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-[#0B2545]">
                      ใช้งานอยู่
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{role.sub}</div>
              </div>
            );
          })}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#0B2545] text-white border-b-2 border-[#E89D25]">
                  <th className="py-3.5 px-4 font-bold whitespace-nowrap">หน้าจอ / งาน</th>
                  <th className="py-3.5 px-4 font-bold whitespace-nowrap">เส้นทาง</th>
                  {ROLES.map((role) => (
                    <th
                      key={role.key}
                      className={`py-3.5 px-3 font-bold text-center whitespace-nowrap ${
                        activeRole === role.key ? 'bg-white/15 text-[#F5B041]' : ''
                      }`}
                    >
                      {role.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {PERMISSION_ROWS.map((row) => (
                  <tr key={row.area} className="hover:bg-sky-50/40">
                    <td className="py-3 px-4 font-bold text-[#0B2545] whitespace-nowrap">
                      {row.area}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {row.path}
                    </td>
                    {ROLES.map((role) => {
                      const val = row.values[role.key];
                      const isCurrent = activeRole === role.key;
                      return (
                        <td
                          key={role.key}
                          className={`py-3 px-3 text-center whitespace-nowrap ${
                            isCurrent ? 'bg-sky-50/60' : ''
                          }`}
                        >
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeStyle(
                              val
                            )}`}
                          >
                            {val}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
