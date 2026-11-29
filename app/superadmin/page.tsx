'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function SuperadminRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/');
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
      กำลังพากลับสู่หน้า Dashboard หลัก...
    </div>
  );
}