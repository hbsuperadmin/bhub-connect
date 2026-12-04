'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../src/utils/supabase';

// รายชื่ออีเมลที่อนุญาตให้ดูหน้าวิเคราะห์ฝ่ายบริหารได้ (ปรับเพิ่ม/ลดได้ตามต้องการ)
const AUTHORIZED_EXEC_EMAILS = [
  'yada.hivebiz@gmail.com',
];

export function useExecutiveGuard() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function verifyAccess() {
      try {
        const { data: authData } = await supabase.auth.getUser();
        const email = authData?.user?.email?.trim().toLowerCase() || null;
        if (!active) return;
        setUserEmail(email);

        if (!email) {
          setIsAuthorized(false);
          return;
        }

        // ตรวจสอบจากตาราง bhub_user_roles ก่อน แล้ว fallback เป็นรายชื่อที่กำหนด
        const { data: roleRow } = await supabase
          .from('bhub_user_roles')
          .select('access_level, is_active')
          .ilike('email', email)
          .maybeSingle();

        if (!active) return;

        if (roleRow) {
          setIsAuthorized(
            roleRow.is_active === true && roleRow.access_level === 'EXECUTIVE'
          );
        } else {
          setIsAuthorized(AUTHORIZED_EXEC_EMAILS.includes(email));
        }
      } catch {
        if (active) setIsAuthorized(false);
      } finally {
        if (active) setCheckingAuth(false);
      }
    }

    verifyAccess();
    return () => {
      active = false;
    };
  }, []);

  return { checkingAuth, isAuthorized, userEmail };
}

export function ExecutiveAccessDenied({ userEmail }: { userEmail: string | null }) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-7 text-center space-y-4 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto text-lg font-bold">
          🔒
        </div>
        <h2 className="text-lg font-bold text-[#0B2545]">
          สงวนสิทธิ์เฉพาะข้อมูลฝ่ายบริหาร
        </h2>
        <p className="text-xs text-slate-500 leading-relaxed">
          หน้าวิเคราะห์รายได้พอร์ท ความคุ้มค่าสาขา และตัวชี้วัดเชิงบริหาร จำกัดสิทธิ์เฉพาะผู้บริหารที่ได้รับอนุญาตเท่านั้น
          {userEmail ? ` (บัญชีปัจจุบัน: ${userEmail})` : ''}
        </p>
        <div className="pt-2 flex items-center justify-center gap-2.5 text-xs">
          <Link
            href="/assistant"
            className="px-4 py-2 rounded-xl bg-[#0B2545] text-white font-semibold hover:bg-[#143968] transition"
          >
            กลับไปหน้าแฟ้มห้อง
          </Link>
          <Link
            href="/"
            className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition"
          >
            หน้าหลัก
          </Link>
        </div>
      </div>
    </div>
  );
}
