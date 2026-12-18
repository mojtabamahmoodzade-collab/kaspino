import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const out = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const hash = async (value: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
    .map(x => x.toString(16).padStart(2, '0')).join('')

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return out({ error: 'روش درخواست پشتیبانی نمی‌شود.' }, 405)
  let body: { code?: string; full_name?: string; username?: string; password?: string; job_title?: string }
  try { body = await req.json() } catch { return out({ error: 'اطلاعات ارسالی معتبر نیست.' }, 400) }
  const code = String(body.code || '').trim().toUpperCase()
  const fullName = String(body.full_name || '').trim()
  const username = String(body.username || '').trim().toLowerCase()
  const password = String(body.password || '')
  const jobTitle = String(body.job_title || '').trim() || null
  if (!/^[A-F0-9]{20}$/.test(code) || fullName.length < 3 || !/^[a-z0-9_]{3,24}$/.test(username) || password.length < 8) {
    return out({ error: 'نام کامل، نام کاربری معتبر، رمز حداقل ۸ کاراکتری و کد ۲۰ رقمی لازم است.' }, 400)
  }
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return out({ error: 'تنظیمات امن سرور کامل نیست.' }, 500)
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const tokenHash = await hash(code)
  const { data: invite, error: inviteReadError } = await admin.from('staff_invites').select('id, salon_id, expires_at, redeemed_at').eq('token_hash', tokenHash).maybeSingle()
  if (inviteReadError) { console.error('staff invite lookup failed:', inviteReadError); return out({ error: 'بررسی کد ثبت‌نام ناموفق بود. دوباره تلاش کنید.' }, 500) }
  if (!invite || invite.redeemed_at || new Date(invite.expires_at).getTime() <= Date.now()) return out({ error: 'کد نامعتبر، قبلاً استفاده‌شده یا منقضی شده است.' }, 400)
  const { data: existing, error: usernameError } = await admin.from('profiles').select('id').ilike('username', username).maybeSingle()
  if (usernameError) { console.error('username lookup failed:', usernameError); return out({ error: 'بررسی نام کاربری انجام نشد.' }, 500) }
  if (existing) return out({ error: 'این نام کاربری قبلاً انتخاب شده است.' }, 409)
  const internalEmail = username + '@staff.kaspino.invalid'
  const { data: created, error: createError } = await admin.auth.admin.createUser({ email: internalEmail, password, email_confirm: true, user_metadata: { full_name: fullName, username } })
  if (createError || !created.user) { console.error('staff auth user creation failed:', createError); return out({ error: createError?.message || 'ساخت حساب کاربری انجام نشد.' }, 400) }
  const { data: claimed, error: claimError } = await admin.from('staff_invites').update({ redeemed_at: new Date().toISOString(), redeemed_by: created.user.id }).eq('id', invite.id).is('redeemed_at', null).gt('expires_at', new Date().toISOString()).select('id').maybeSingle()
  if (claimError || !claimed) {
    await admin.auth.admin.deleteUser(created.user.id)
    if (claimError) console.error('staff invite claim failed:', claimError)
    return out({ error: 'کد ثبت‌نام هم‌زمان استفاده شده یا اعتبار آن تمام شده است. از مدیر کد تازه بگیرید.' }, 409)
  }
  const { error: profileError } = await admin.from('profiles').insert({ id: created.user.id, salon_id: invite.salon_id, full_name: fullName, username, role: 'staff', job_title: jobTitle, is_active: true })
  if (profileError) {
    console.error('staff profile insert failed:', profileError)
    await admin.from('staff_invites').update({ redeemed_at: null, redeemed_by: null }).eq('id', invite.id)
    await admin.auth.admin.deleteUser(created.user.id)
    return out({ error: 'حساب ساخته نشد؛ ذخیره مشخصات کارمند در پایگاه داده ناموفق بود.' }, 500)
  }
  return out({ success: true, message: 'حساب کارمند با موفقیت ساخته شد. اکنون با نام کاربری و رمز عبور وارد شوید.' })
})