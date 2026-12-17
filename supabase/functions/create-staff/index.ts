import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'ابتدا وارد حساب مدیر شوید.' }, 401)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!serviceKey) return json({ error: 'کلید امن سرور تنظیم نشده است.' }, 500)

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await userClient.auth.getUser()
  if (userError || !userData.user) return json({ error: 'نشست ورود معتبر نیست.' }, 401)

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: owner, error: ownerError } = await admin.from('profiles')
    .select('id, salon_id, role, is_active').eq('id', userData.user.id).single()
  if (ownerError || !owner || owner.role !== 'owner' || !owner.is_active) {
    return json({ error: 'فقط مدیر فعال سالن اجازه ساخت حساب کارمند را دارد.' }, 403)
  }

  let body: { email?: string; password?: string; full_name?: string; job_title?: string | null }
  try { body = await req.json() } catch { return json({ error: 'درخواست نامعتبر است.' }, 400) }
  const email = String(body.email || '').trim().toLowerCase()
  const password = String(body.password || '')
  const full_name = String(body.full_name || '').trim()
  const job_title = body.job_title ? String(body.job_title).trim() : null
  if (!email || !email.includes('@') || password.length < 8 || !full_name) {
    return json({ error: 'نام، ایمیل معتبر و رمز حداقل ۸ کاراکتری لازم است.' }, 400)
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name },
  })
  if (createError || !created.user) return json({ error: createError?.message || 'ساخت حساب انجام نشد.' }, 400)

  const { error: profileError } = await admin.from('profiles').insert({
    id: created.user.id, salon_id: owner.salon_id, full_name,
    role: 'staff', job_title, is_active: true,
  })
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id)
    return json({ error: 'ساخت پروفایل کارمند انجام نشد: ' + profileError.message }, 400)
  }
  return json({ success: true, user_id: created.user.id, message: 'حساب کارمند ساخته شد.' })
})
