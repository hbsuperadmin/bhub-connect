import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Supabase env vars are missing; skipping auth middleware.');
    return supabaseResponse;
  }

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // 1. ยังไม่ได้ login → ส่งไป /login
  if (!user && !pathname.startsWith('/login')) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // 2. ล็อกอินแล้ว → ตรวจสิทธิ์ role จากตาราง public.users
  if (user) {
    const { data: profile } = await supabase
      .from('users')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const role = String(profile?.role || user.user_metadata?.role || '')
      .trim()
      .toLowerCase();

    const isAdmin =
      role === 'superadmin' ||
      role === 'admin' ||
      role === 'bhubadmin' ||
      role === 'bhub';

    // เฉพาะ admin / superadmin เท่านั้นที่เข้า /admin ได้
    if (pathname.startsWith('/admin') && !isAdmin) {
      return NextResponse.redirect(new URL('/my-work', request.url));
    }

    // เฉพาะทีม bhub หรือ admin / superadmin เท่านั้นที่เข้า Dashboard (/) ได้
    if (pathname === '/' && !role.startsWith('bhub') && !isAdmin) {
      return NextResponse.redirect(new URL('/my-work', request.url));
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: ['/', '/availability/:path*', '/booking/:path*', '/calendar/:path*', '/admin/:path*'],
};
