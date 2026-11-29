'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../src/utils/supabase';

function getHomeRouteByRole(role?: string | null): string {
  const r = String(role || '').trim().toLowerCase();
  if (r === 'superadmin' || r === 'admin' || r === 'bhubadmin' || r === 'bhub') {
    return '/';
  }
  if (r === 'bhubfo') return '/field';
  if (r === 'agent' || r === 'ag') return '/my-work';
  return '/my-work';
}

function BHubBrandMark({ className = 'w-10 h-10' }: { className?: string }) {
  const [imgFailed, setImgFailed] = useState<boolean>(false);

  if (!imgFailed) {
    return (
      <img
        src="/bhub-logo.jpeg"
        alt="BHub Connect Logo"
        onError={() => setImgFailed(true)}
        className={`${className} rounded-full object-cover border border-[#2596BE]/50 bg-white shrink-0`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} shrink-0`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="BHub Logo"
    >
      <circle cx="32" cy="32" r="29" stroke="#0B2545" strokeWidth="4.5" />
      <circle cx="32" cy="32" r="24.5" stroke="#E89D25" strokeWidth="1.6" />
      <path
        d="M23 17H36.5C41.7 17 45 19.8 45 23.8C45 27.1 42.8 29.4 39.6 30.2C43.5 31 46 33.7 46 37.6C46 42.2 42.2 45 36.2 45H23V17ZM29.5 22.3V28.1H35.5C37.9 28.1 39.3 26.9 39.3 25.1C39.3 23.3 37.9 22.3 35.5 22.3H29.5ZM29.5 33.1V39.7H36.2C38.7 39.7 40.2 38.5 40.2 36.4C40.2 34.3 38.7 33.1 36.2 33.1H29.5Z"
        fill="#0B2545"
      />
      <path
        d="M17 41L43 21"
        stroke="#E89D25"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M38.5 20.5H44V26"
        stroke="#E89D25"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16.5" cy="41.5" r="3" fill="#2596BE" />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<'agent' | 'bhubfo'>('agent');
  const [emailInput, setEmailInput] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [lang, setLang] = useState<'th' | 'en'>('th');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  function switchMode(nextMode: 'login' | 'register') {
    setAuthMode(nextMode);
    setErrorMsg('');
    setSuccessMsg('');
    setPassword('');
    setConfirmPassword('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg(
        lang === 'th'
          ? 'กรุณากรอกอีเมล และรหัสผ่านให้ครบถ้วน'
          : 'Please enter your email and password.'
      );
      return;
    }

    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setErrorMsg(
        lang === 'th'
          ? 'กรุณากรอกรูปแบบอีเมลให้ถูกต้อง (เช่น name@gmail.com)'
          : 'Please enter a valid email address (e.g. name@gmail.com).'
      );
      return;
    }

    if (authMode === 'register') {
      if (!fullName.trim()) {
        setErrorMsg(
          lang === 'th'
            ? 'กรุณากรอกชื่อ-นามสกุล หรือชื่อเล่นสำหรับแสดงในระบบ'
            : 'Please enter your display name.'
        );
        return;
      }
      if (password.length < 6) {
        setErrorMsg(
          lang === 'th'
            ? 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'
            : 'Password must be at least 6 characters.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg(
          lang === 'th'
            ? 'รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน'
            : 'Passwords do not match.'
        );
        return;
      }

      setLoading(true);
      try {
        const cleanName = fullName.trim();
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              name: cleanName,
              full_name: cleanName,
              role: selectedRole,
            },
          },
        });

        if (error) throw error;

        if (data.user) {
          await supabase.from('users').upsert(
            {
              id: data.user.id,
              email: cleanEmail,
              name: cleanName,
              full_name: cleanName,
              role: selectedRole,
            },
            { onConflict: 'id' }
          );
        }

        if (data.session) {
          router.replace(getHomeRouteByRole(selectedRole));
          return;
        }

        setSuccessMsg(
          lang === 'th'
            ? 'สมัครสมาชิกสำเร็จ! กรุณาเข้าสู่ระบบด้วยอีเมลและรหัสผ่านของคุณ'
            : 'Registration successful! Please sign in with your email and password.'
        );
        setAuthMode('login');
        setPassword('');
        setConfirmPassword('');
      } catch (err: any) {
        setErrorMsg(
          err?.message ||
            (lang === 'th'
              ? 'ไม่สามารถสมัครสมาชิกได้ กรุณาลองใหม่อีกครั้ง'
              : 'Registration failed. Please try again.')
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    // โหมดเข้าสู่ระบบ
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) throw error;

      const user = data.user;
      if (!user) {
        throw new Error('ไม่พบข้อมูลผู้ใช้งาน');
      }

      const { data: profile } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      const resolvedRole = String(
        profile?.role || user.user_metadata?.role || 'agent'
      )
        .trim()
        .toLowerCase();

      router.replace(getHomeRouteByRole(resolvedRole));
    } catch (err: any) {
      setErrorMsg(
        lang === 'th'
          ? 'อีเมล หรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง'
          : err?.message || 'Invalid email or password. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-white text-slate-900">
      {/* ฝั่งซ้าย: ฟอร์มเข้าสู่ระบบ / สมัครใหม่ */}
      <div className="flex flex-col justify-center items-center px-6 sm:px-12 lg:px-16 py-10 bg-white">
        <div className="w-full max-w-[390px] space-y-5">
          {/* แถวบน: โลโก้ BHub Connect + ปุ่มสลับภาษา */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <BHubBrandMark className="w-10 h-10" />
              <div className="leading-tight">
                <div className="text-base font-extrabold tracking-tight">
                  <span className="text-[#0B2545]">BHub </span>
                  <span className="text-[#2596BE]">Connect</span>
                </div>
                <div className="text-[10px] font-bold tracking-wider uppercase text-[#E89D25]">
                  By Hive Biz
                </div>
              </div>
            </div>

            {/* ปุ่มสลับภาษา ไทย / EN */}
            <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#0B2545]/15 bg-[#F4F8FC] text-xs">
              <span className="text-slate-400 px-1 select-none">文A</span>
              <button
                type="button"
                onClick={() => setLang('th')}
                className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                  lang === 'th'
                    ? 'bg-[#0B2545] text-white'
                    : 'text-slate-600 hover:text-[#0B2545]'
                }`}
              >
                ไทย
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                  lang === 'en'
                    ? 'bg-[#0B2545] text-white'
                    : 'text-slate-600 hover:text-[#0B2545]'
                }`}
              >
                EN
              </button>
            </div>
          </div>

          {/* แถบสลับโหมด: เข้าสู่ระบบ / สมัครใหม่ (คุมโทน BHub) */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F0F5FA] border border-[#0B2545]/15">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                authMode === 'login'
                  ? 'bg-[#0B2545] text-white shadow-2xs border-b-2 border-[#E89D25]'
                  : 'text-[#0B2545]/75 hover:text-[#0B2545]'
              }`}
            >
              {lang === 'th' ? 'เข้าสู่ระบบ' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                authMode === 'register'
                  ? 'bg-[#0B2545] text-white shadow-2xs border-b-2 border-[#E89D25]'
                  : 'text-[#0B2545]/75 hover:text-[#0B2545]'
              }`}
            >
              {lang === 'th' ? 'สมัครใหม่' : 'Register'}
            </button>
          </div>

          {/* หัวข้อ */}
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold text-[#0B2545] tracking-tight">
              {authMode === 'login'
                ? lang === 'th'
                  ? 'เข้าสู่ระบบ'
                  : 'Sign In'
                : lang === 'th'
                ? 'สมัครบัญชีผู้ใช้งานใหม่'
                : 'Create New Account'}
            </h1>
            <p className="text-xs text-slate-600">
              {authMode === 'login'
                ? lang === 'th'
                  ? 'กรอกอีเมลและรหัสผ่านเพื่อเข้าใช้งานระบบ BHub Connect'
                  : 'Enter your email and password to access BHub Connect'
                : lang === 'th'
                ? 'กรอกข้อมูลเพื่อสร้างบัญชีสำหรับเอเจนต์หรือเจ้าหน้าที่ BHub'
                : 'Fill in your details to register for Agent or BHub Officer'}
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
              ⚠️ {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-sky-50 border border-[#2596BE]/50 text-xs text-[#0B2545] font-semibold">
              ✓ {successMsg}
            </div>
          )}

          {/* ฟอร์มกรอกข้อมูล */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {authMode === 'register' && (
              <>
                {/* ชื่อ-นามสกุล / ชื่อเล่น */}
                <div>
                  <label className="block text-xs font-bold text-[#0B2545] mb-1.5">
                    {lang === 'th'
                      ? 'ชื่อที่แสดงในระบบ (ชื่อเล่น / ชื่อจริง)'
                      : 'Display Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={
                      lang === 'th'
                        ? 'เช่น AG น้ำหวาน หรือ BHub ต้น'
                        : 'e.g. AG Namwan'
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-[#F4F8FC] text-slate-950 font-medium text-sm placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25 transition"
                  />
                </div>

                {/* ตำแหน่ง / ประเภทผู้ใช้งาน */}
                <div>
                  <label className="block text-xs font-bold text-[#0B2545] mb-1.5">
                    {lang === 'th' ? 'ประเภทผู้ใช้งาน' : 'Role'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedRole('agent')}
                      className={`py-2 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        selectedRole === 'agent'
                          ? 'bg-[#0B2545] text-white border-[#0B2545]'
                          : 'bg-white text-[#0B2545] border-slate-300 hover:bg-sky-50'
                      }`}
                    >
                      {lang === 'th' ? 'เอเจนต์ (AG)' : 'Agent (AG)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedRole('bhubfo')}
                      className={`py-2 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        selectedRole === 'bhubfo'
                          ? 'bg-[#2596BE] text-white border-[#2596BE]'
                          : 'bg-white text-[#0B2545] border-slate-300 hover:bg-sky-50'
                      }`}
                    >
                      {lang === 'th' ? 'เจ้าหน้าที่ BHub' : 'BHub Officer'}
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* อีเมล */}
            <div>
              <label className="block text-xs font-bold text-[#0B2545] mb-1.5">
                {lang === 'th' ? 'อีเมล' : 'Email'}
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-3.5 flex items-center text-slate-400 pointer-events-none">
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
                    />
                  </svg>
                </span>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="name@gmail.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 bg-[#F4F8FC] text-slate-950 font-medium text-sm placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25 transition"
                />
              </div>
            </div>

            {/* รหัสผ่าน */}
            <div>
              <label className="block text-xs font-bold text-[#0B2545] mb-1.5">
                {lang === 'th' ? 'รหัสผ่าน' : 'Password'}
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-3.5 flex items-center text-slate-400 pointer-events-none">
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z"
                    />
                  </svg>
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    authMode === 'register'
                      ? lang === 'th'
                        ? 'ตั้งรหัสผ่านอย่างน้อย 6 ตัวอักษร'
                        : 'At least 6 characters'
                      : '••••••••••'
                  }
                  className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-slate-300 bg-[#F4F8FC] text-slate-950 font-medium text-sm placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-3 flex items-center text-slate-500 hover:text-[#0B2545] cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.8}
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.8}
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {authMode === 'register' ? (
              <div>
                <label className="block text-xs font-bold text-[#0B2545] mb-1.5">
                  {lang === 'th' ? 'ยืนยันรหัสผ่าน' : 'Confirm Password'}
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={
                    lang === 'th' ? 'กรอกรหัสผ่านอีกครั้ง' : 'Re-enter password'
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-[#F4F8FC] text-slate-950 font-medium text-sm placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#2596BE] focus:ring-2 focus:ring-[#2596BE]/25 transition"
                />
              </div>
            ) : (
              <label className="inline-flex items-center gap-2 cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#0B2545] focus:ring-[#2596BE]"
                />
                <span className="text-xs font-medium text-slate-700">
                  {lang === 'th'
                    ? 'จดจำการเข้าสู่ระบบบนเครื่องนี้ 7 วัน'
                    : 'Remember me on this device for 7 days'}
                </span>
              </label>
            )}

            {/* ปุ่มยืนยัน (คุมโทน BHub: น้ำเงินเข้ม + เส้นทอง) */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0B2545] hover:bg-[#143968] text-white border-b-2 border-[#E89D25] text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition disabled:opacity-50 cursor-pointer"
            >
              <span>{authMode === 'login' ? '→]' : '+'}</span>
              <span>
                {loading
                  ? lang === 'th'
                    ? 'กำลังดำเนินการ...'
                    : 'Please wait...'
                  : authMode === 'login'
                  ? lang === 'th'
                    ? 'เข้าสู่ระบบ'
                    : 'Sign In'
                  : lang === 'th'
                  ? 'ยืนยันสมัครสมาชิก'
                  : 'Create Account'}
              </span>
            </button>
          </form>

          {/* ลิงก์สลับไปมาด้านล่างฟอร์ม */}
          <div className="text-center text-xs text-slate-600 pt-1">
            {authMode === 'login' ? (
              <>
                {lang === 'th' ? 'ยังไม่มีบัญชีผู้ใช้งาน?' : "Don't have an account?"}{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-bold text-[#2596BE] hover:text-[#0B2545] underline underline-offset-2 cursor-pointer"
                >
                  {lang === 'th' ? 'สมัครใหม่ที่นี่' : 'Register here'}
                </button>
              </>
            ) : (
              <>
                {lang === 'th' ? 'มีบัญชีผู้ใช้งานอยู่แล้ว?' : 'Already have an account?'}{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-bold text-[#0B2545] hover:text-[#2596BE] underline underline-offset-2 cursor-pointer"
                >
                  {lang === 'th' ? 'กลับไปเข้าสู่ระบบ' : 'Back to Sign In'}
                </button>
              </>
            )}
          </div>

          {/* เครดิตด้านล่าง */}
          <div className="pt-2 text-center text-[11px] text-slate-400 space-y-0.5">
            <div>BHub Connect • AG &amp; BHub Team by Hive Biz</div>
            <div>เวอร์ชัน 1.0</div>
          </div>
        </div>
      </div>

      {/* ฝั่งขวา: ภาพอาคารคอนโดมิเนียมพร้อมโลโก้และคำโปรย BHub Connect */}
      <div className="hidden lg:flex relative flex-col justify-between p-12 xl:p-16 text-white overflow-hidden bg-[#0B2545]">
        <div
          className="absolute inset-0 bg-cover bg-center scale-105"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=80')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#0B2545]/88 via-[#12355E]/75 to-[#0B2545]/92" />

        {/* ป้ายโลโก้ BHub Connect */}
        <div className="relative z-10 flex items-center gap-3">
          <BHubBrandMark className="w-11 h-11" />
          <div>
            <div className="text-sm font-extrabold tracking-wide text-white">
              BHub Connect
            </div>
            <div className="text-xs font-medium text-[#F5B041]">
              HiveBiz Living Development
            </div>
          </div>
        </div>

        {/* คำโปรยหลักด้านล่าง */}
        <div className="relative z-10 max-w-lg space-y-4">
          <div className="w-12 h-1 rounded-full bg-[#E89D25]" />
          <h2 className="text-3xl xl:text-[38px] font-extrabold leading-snug tracking-tight text-white">
            BHub Connect: พื้นที่ทำงานสำหรับเอเจนต์ &amp; เจ้าหน้าที่ BHub
          </h2>
          <p className="text-sm xl:text-base text-sky-100/95 leading-relaxed">
            ผู้ช่วยหลังบ้านอัจฉริยะที่เชื่อมโยงทุกข้อมูล งานเอกสาร และทีมบริการภาคสนามไว้ในที่เดียว เพื่อให้งานเอเจนต์ของคุณราบรื่น รวดเร็ว และดูเป็นมืออาชีพในทุกสายตาของลูกค้า
          </p>
        </div>
      </div>
    </div>
  );
}