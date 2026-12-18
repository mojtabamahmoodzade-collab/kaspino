import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
const hash = async (value: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
    .map(x => x.toString(16).padStart(2, '0')).join('')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'روش درخواست پشتیبانی نمی‌شود.' }, 405)

  const authorization = req.headers.get('Authorization')
  if (!authorization) return reply({ error: 'ابتدا وارد حساب مدیر شوید.' }, 401)

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !anonKey || !serviceKey) {
    console.error('create-staff-invite: required server environment variable is missing')
    return reply({ error: 'تنظیمات امن سرور کامل نیست؛ مدیر سامانه باید اتصال را بررسی کند.' }, 500)
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: authData, error: authError } = await userClient.auth.getUser()
  if (authError || !authData.user) return reply({ error: 'نشست ورود معتبر نیست؛ خارج شوید و دوباره وارد شوید.' }, 401)

  const { data: owner, error: profileError } = await userClient
    .from('profiles')
    .select('id, salon_id, role, is_active')
    .eq('id', authData.user.id)
    .maybeSingle()

  if (profileError) {
    console.error('create-staff-invite profile lookup failed:', profileError)
    return reply({ error: 'بررسی دسترسی مدیر ناموفق بود. لطفاً دوباره تلاش کنید.' }, 500)
  }
  if (!owner || owner.role !== 'owner' || owner.is_active !== true) {
    return reply({ error: 'فقط مدیر فعال سالن اجازه ساخت کد ثبت‌نام را دارد.' }, 403)
  }

  const bytes = crypto.getRandomValues(new Uint8Array(10))
  const code = Array.from(bytes).map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase()
  const token_hash = await hash(code)
  const expires_at = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { error: insertError } = await admin.from('staff_invites').insert({
    salon_id: owner.salon_id,
    token_hash,
    created_by: owner.id,
    expires_at,
  })

  if (insertError) {
    console.error('create-staff-invite insert failed:', insertError)
    return reply({ error: 'ذخیره کد ثبت‌نام در پایگاه داده انجام نشد. لطفاً دوباره تلاش کنید.' }, 500)
  }

  return reply({
    success: true,
    code,
    expires_at,
    message: 'کد یک‌بارمصرف با اعتبار ۴۸ ساعت ساخته شد.',
  })
})