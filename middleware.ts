import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const lineLookup =
    request.nextUrl.pathname === '/' &&
    request.nextUrl.searchParams.get('entry') === 'line' &&
    Boolean((request.nextUrl.searchParams.get('q') || '').trim());

  const pathname = request.nextUrl.pathname;
  const publicExact = new Set([
    '/',
    '/zh-hk',
    '/sitemap.xml',
    '/robots.txt',
    '/opengraph-image',
    '/manifest.webmanifest',
    '/icon.png',
    '/apple-touch-icon.png',
    '/about',
    '/faq',
    '/cantonese',
    '/pronunciation',
    '/contact',
    '/support',
    '/updates',
  ]);

  // ログインページ、認証関連ページ、APIルートは認証不要
  // 注意: /api/stripe/* の一部は認証が必要だが、get-eventは管理者用のため認証不要（後で認証チェックを追加）
  if (pathname.startsWith('/login') || 
      pathname.startsWith('/auth') ||
      pathname.startsWith('/api/auth') ||
      pathname.startsWith('/api/webhooks') || // Webhookエンドポイントは認証不要（Stripeから呼ばれる）
      pathname.startsWith('/api/stripe/get-event') || // イベント詳細取得（管理者用、後で認証チェックを追加）
      pathname.startsWith('/api/contact') ||
      pathname.startsWith('/api/translate') ||
      pathname.startsWith('/api/health-check') || // ヘルスチェックエンドポイントも認証不要
      pathname.startsWith('/api/test') || // テストエンドポイントも認証不要
      pathname.startsWith('/api/') || // APIは各ルートで認証する（307だと保存成功に見える）
      pathname.startsWith('/_next') ||
      pathname.startsWith('/slang-kana') ||
      pathname.startsWith('/listen') ||
      pathname.startsWith('/learn') ||
      pathname.startsWith('/quiz') ||
      pathname.startsWith('/ranking') ||
      pathname.startsWith('/diagnostic') ||
      pathname.startsWith('/words') ||
      pathname.startsWith('/lists') ||
      pathname.startsWith('/articles') ||
      pathname.startsWith('/teachers') ||
      pathname.startsWith('/dashboard') ||
      pathname.startsWith('/legal/') ||
      publicExact.has(pathname) ||
      lineLookup ||
      pathname === '/slang-dict.json' ||
      pathname === '/slang-word-readings.json' ||
      (process.env.NODE_ENV === 'development' && pathname.startsWith('/dev-audio-player')) ||
      (process.env.NODE_ENV === 'development' && pathname.startsWith('/dev-mail-preview'))) {
    return supabaseResponse
  }

  // ローカルはログインを飛ばしてメイン画面を出す。本番はヘッダや User-Agent では飛ばさない。
  if (process.env.NODE_ENV === 'development') {
    return supabaseResponse
  }

  // 未認証の場合はログインページにリダイレクト
  if (!user) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    const nextTarget = `${request.nextUrl.pathname}${request.nextUrl.search}`
    if (nextTarget && nextTarget !== '/') {
      url.searchParams.set('redirect', nextTarget)
    }
    if (pathname.startsWith('/pronunciation-tool')) {
      url.searchParams.set('message', '発音チェックのご利用には無料会員登録・ログインが必要です。')
    }
    return NextResponse.redirect(url)
  }

  // 管理者ページのアクセス制御（サーバーサイドでチェック）
  if (request.nextUrl.pathname.startsWith('/admin')) {
    const adminEmails = ['bestinksalesman@gmail.com'];
    const isAdmin = adminEmails.includes(user.email || '') || 
                    user.user_metadata?.is_admin === true;
    
    if (!isAdmin) {
      // 管理者でない場合はトップページにリダイレクト
      const url = request.nextUrl.clone()
      url.pathname = '/'
      return NextResponse.redirect(url)
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|xml|txt|webmanifest|ico)$).*)',
  ],
}
