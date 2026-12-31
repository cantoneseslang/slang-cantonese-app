import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { LINE_ENTRY_KEY, POST_LOGIN_REDIRECT_KEY, safeLineEntryPath, safeRedirectPath } from '@/lib/line-entry'
import { notifyFreshMember } from '@/lib/member-signup-notice'

function rememberedEntry(request: Request) {
  const cookie = request.headers.get('cookie') || ''
  const match = cookie.match(new RegExp(`(?:^|; )${LINE_ENTRY_KEY}=([^;]+)`))
  return safeLineEntryPath(match ? decodeURIComponent(match[1]) : null)
}

function rememberedRedirect(request: Request) {
  const cookie = request.headers.get('cookie') || ''
  const match = cookie.match(new RegExp(`(?:^|; )${POST_LOGIN_REDIRECT_KEY}=([^;]+)`))
  return safeRedirectPath(match ? decodeURIComponent(match[1]) : null)
}

function oauthErrorMessage(error: string, description: string): string {
  const text = `${error} ${description}`.toLowerCase();
  if (
    text.includes('already') ||
    text.includes('registered') ||
    text.includes('exists') ||
    text.includes('identity')
  ) {
    return 'このGmailはすでに登録されています。Googleでログインするか、登録時の方法で入ってください。';
  }
  return 'Googleログインに失敗しました。もう一度お試しください。';
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const survey = requestUrl.searchParams.get('survey')
  const oauthError = requestUrl.searchParams.get('error')
  const errorDescription = requestUrl.searchParams.get('error_description') || ''

  const entryPath = rememberedEntry(request) || rememberedRedirect(request)
  const homeUrl = new URL(entryPath || '/', requestUrl.origin)
  const loginUrl = new URL('/login', requestUrl.origin)
  if (entryPath) loginUrl.searchParams.set('redirect', entryPath)

  if (oauthError) {
    loginUrl.searchParams.set('message', oauthErrorMessage(oauthError, errorDescription))
    return NextResponse.redirect(loginUrl)
  }

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) {
      loginUrl.searchParams.set('message', 'Googleログインに失敗しました。もう一度お試しください。')
      return NextResponse.redirect(loginUrl)
    }

    const user = data.user
    if (user) {
      try {
        await notifyFreshMember(user)
      } catch (noticeError) {
        console.error('member signup notice failed', noticeError)
      }
    }
    if (user?.user_metadata?.survey_completed === true) {
      const response = NextResponse.redirect(homeUrl)
      response.cookies.set(LINE_ENTRY_KEY, '', { path: '/', maxAge: 0 })
      response.cookies.set(POST_LOGIN_REDIRECT_KEY, '', { path: '/', maxAge: 0 })
      return response
    }
    if (user) {
      loginUrl.searchParams.set('survey', '1')
      return NextResponse.redirect(loginUrl)
    }
  }

  if (survey === 'true') {
    loginUrl.searchParams.set('survey', '1')
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.redirect(homeUrl)
}
