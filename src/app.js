(() => {
  const cfg = window.VIDA_CONFIG || {};
  window.addEventListener('unhandledrejection', (event) => {
    fail(event.reason);
    event.preventDefault();
  });
  const $ = (id) => document.getElementById(id);
  let db, user, profile, salon, activeTab = 'dashboard', loggingOut = false;
  const authStorage = {
    getItem: key => ( $('rememberMe')?.checked ? localStorage : sessionStorage ).getItem(key),
    setItem: (key, value) => { const keep = $('rememberMe')?.checked; (keep ? localStorage : sessionStorage).setItem(key, value); (keep ? sessionStorage : localStorage).removeItem(key); },
    removeItem: key => { localStorage.removeItem(key); sessionStorage.removeItem(key); }
  };
  const titles = {dashboard:'داشبورد',appointments:'مدیریت نوبت‌ها',customers:'مدیریت مشتریان',services:'خدمات سالن',payments:'ثبت و گزارش پرداخت‌ها',staff:'مدیریت کارکنان'};
  const money = n => new Intl.NumberFormat('fa-IR').format(Number(n || 0)) + ' تومان';
  const faDate = value => value ? new Date(value).toLocaleString('fa-IR',{dateStyle:'short',timeStyle:'short'}) : '—';
  const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),3000)}
  function fail(err){console.error(err);toast(err?.message || 'خطایی رخ داد. دوباره تلاش کنید.');}
  function formField(label,name,type='text',required=true,extra=''){return `<div class="field"><label>${label}<input name="${name}" type="${type}" ${required?'required':''} ${extra}></label></div>`}
  function selectField(label,name,items,required=true){return `<div class="field"><label>${label}<select name="${name}" ${required?'required':''}><option value="">انتخاب کنید</option>${items.map(x=>`<option value="${escapeHtml(x.id)}">${escapeHtml(x.label)}</option>`).join('')}</select></label></div>`}
  function formPanel(title,formId,fields,submit='ذخیره اطلاعات'){return `<div class="panel form-panel"><div class="section-head"><h3>${title}</h3></div><form id="${formId}"><div class="form-grid">${fields}</div><div class="form-actions"><button class="btn primary" type="submit">${submit}</button><button class="btn ghost" type="reset">پاک کردن فرم</button></div></form></div>`}
  function tablePanel(title,headers,rows,empty='هنوز اطلاعاتی ثبت نشده است.'){return `<div class="panel"><div class="section-head"><h3>${title}</h3></div><div class="table-wrap">${rows.length?`<table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`:`<div class="empty">${empty}</div>`}</div></div>`}
  async function getProfile(){const {data,error}=await db.from('profiles').select('*').eq('id',user.id).single();if(error)throw error;profile=data;const s=await db.from('salons').select('*').eq('id',profile.salon_id).single();if(s.error)throw s.error;salon=s.data;}
  function showApp(){ $('loginView').classList.add('hidden');$('appView').classList.remove('hidden');$('sideUserName').textContent=profile.full_name;$('topUserName').textContent=profile.full_name;$('sideUserRole').textContent=profile.role==='owner'?'مدیر سالن':'کارمند سالن';document.querySelectorAll('.owner-only').forEach(el=>el.classList.toggle('hidden',profile.role!=='owner'));navigate('dashboard'); }
  async function login(email,password){loggingOut=false;const {data,error}=await db.auth.signInWithPassword({email,password});if(error)throw error;user=data.user;await getProfile();if(!profile.is_active){await db.auth.signOut({scope:'local'});throw new Error('حساب کاربری شما غیرفعال است.');}showApp();}
  async function logout(){
    loggingOut=true;
    user=null;profile=null;salon=null;
    $('appView').classList.add('hidden');$('loginView').classList.remove('hidden');$('loginPassword').value='';
    const b=$('logoutBtn');if(b){b.disabled=true;b.textContent='در حال خروج...';}
    try{const {error}=await db.auth.signOut({scope:'local'});if(error)throw error;}
    catch(error){console.error('Local sign-out:',error);authStorage.removeItem('sb-fwwsctovexpinidemszy-auth-token');}
    finally{if(b){b.disabled=false;b.textContent='↪ خروج از حساب';}}
  }
  function navigate(tab){if((tab==='payments'||tab==='staff')&&profile.role!=='owner')return;activeTab=tab;$('pageTitle').textContent=titles[tab];document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));document.querySelectorAll('.page').forEach(p=>p.classList.add('hidden'));$(tab+'Page').classList.remove('hidden');$('sidebar').classList.remove('open');loadTab(tab).catch(fail);}
  async function loadTab(tab){if(tab==='dashboard')return dashboard();if(tab==='appointments')return appointments();if(tab==='customers')return customers();if(tab==='services')return services();if(tab==='payments')return payments();if(tab==='staff')return staff();}
  async function dashboard(){const today=new Date();today.setHours(0,0,0,0);const tomorrow=new Date(today);tomorrow.setDate(tomorrow.getDate()+1);const [a,c,s,p]=await Promise.all([db.from('appointments').select('id,status,starts_at').gte('starts_at',today.toISOString()).lt('starts_at',tomorrow.toISOString()),db.from('customers').select('id',{count:'exact',head:true}),db.from('services').select('id',{count:'exact',head:true}),profile.role==='owner'?db.from('payments').select('amount').gte('paid_at',today.toISOString()).lt('paid_at',tomorrow.toISOString()):Promise.resolve({data:[]})]);[a,c,s,p].forEach(x=>{if(x.error)throw x.error});const rev=(p.data||[]).reduce((n,x)=>n+Number(x.amount),0);const upcoming=(a.data||[]).filter(x=>!['cancelled','no_show'].includes(x.status)).length;$('dashboardPage').innerHTML=`<div class="welcome"><h3>خوش آمدید، ${escapeHtml(profile.full_name)} 🌷</h3><p>${escapeHtml(salon.name)} · ${escapeHtml(salon.address||'')} · پنل ${profile.role==='owner'?'مدیریت':'کارکنان'}</p></div><div class="stats"><div class="stat"><span class="stat-icon">◷</span><small>نوبت‌های امروز</small><strong>${money(upcoming).replace(' تومان','')}</strong></div><div class="stat"><span class="stat-icon">♙</span><small>تعداد مشتریان</small><strong>${money(c.count||0).replace(' تومان','')}</strong></div><div class="stat"><span class="stat-icon">✧</span><small>خدمات فعال</small><strong>${money(s.count||0).replace(' تومان','')}</strong></div><div class="stat"><span class="stat-icon">ت</span><small>دریافتی امروز ${profile.role==='owner'?'':'(ویژه مدیر)'}</small><strong>${profile.role==='owner'?money(rev):'—'}</strong></div></div><div class="panel-grid"><div class="panel"><h3>دسترسی سریع</h3><p class="hint">از منوی کناری برای ثبت نوبت، افزودن مشتری و مشاهده خدمات استفاده کنید. اطلاعات به‌صورت آنلاین در پایگاه داده سالن ذخیره می‌شود.</p><div class="inline-tools"><button class="btn primary" data-go="appointments">ثبت نوبت جدید</button><button class="btn" data-go="customers">افزودن مشتری</button></div></div><div class="panel"><h3>اطلاعات سالن</h3><p class="hint">نام: ${escapeHtml(salon.name)}<br>نشانی: ${escapeHtml(salon.address||'ثبت نشده')}<br>شناسه سالن: ${escapeHtml(salon.slug)}</p></div></div>`;$('dashboardPage').querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go));}
  async function appointments(){const [a,c,s,st]=await Promise.all([db.from('appointments').select('*').order('starts_at',{ascending:false}).limit(100),db.from('customers').select('id,full_name').order('full_name'),db.from('services').select('id,name').eq('is_active',true).order('name'),db.from('profiles').select('id,full_name').eq('is_active',true)]);[a,c,s,st].forEach(x=>{if(x.error)throw x.error});const customerMap=Object.fromEntries(c.data.map(x=>[x.id,x.full_name]));const serviceMap=Object.fromEntries(s.data.map(x=>[x.id,x.name]));const staffMap=Object.fromEntries(st.data.map(x=>[x.id,x.full_name]));const fields=selectField('مشتری','customer_id',c.data.map(x=>({id:x.id,label:x.full_name})))+selectField('خدمت','service_id',s.data.map(x=>({id:x.id,label:x.name})),false)+selectField('کارمند','staff_profile_id',st.data.map(x=>({id:x.id,label:x.full_name})),false)+formField('تاریخ و ساعت شروع','starts_at','datetime-local')+formField('مدت (دقیقه)','duration_minutes','number',false,'min="5" step="5" placeholder="۶۰"')+`<div class="field"><label>وضعیت<select name="status"><option value="booked">رزرو شده</option><option value="confirmed">تأیید شده</option><option value="completed">انجام شده</option></select></label></div>`+`<div class="field full-row"><label>یادداشت<textarea name="notes"></textarea></label></div>`;$('appointmentsPage').innerHTML=formPanel('ثبت نوبت جدید','appointmentForm',fields,'ثبت نوبت')+tablePanel('آخرین نوبت‌ها',['مشتری','خدمت','کارمند','زمان','وضعیت'],a.data.map(x=>`<tr><td>${escapeHtml(customerMap[x.customer_id]||'—')}</td><td>${escapeHtml(serviceMap[x.service_id]||'—')}</td><td>${escapeHtml(staffMap[x.staff_profile_id]||'—')}</td><td>${faDate(x.starts_at)}</td><td><span class="status ${x.status}">${statusFa(x.status)}</span></td></tr>`));$('appointmentForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const start=new Date(f.get('starts_at'));const duration=Number(f.get('duration_minutes')||60);const payload={salon_id:profile.salon_id,customer_id:f.get('customer_id'),service_id:f.get('service_id')||null,staff_profile_id:f.get('staff_profile_id')||null,starts_at:start.toISOString(),ends_at:new Date(start.getTime()+duration*60000).toISOString(),status:f.get('status'),notes:f.get('notes')||null,created_by:user.id};const {error}=await db.from('appointments').insert(payload);if(error)throw error;toast('نوبت با موفقیت ثبت شد.');appointments().catch(fail);};}
  function statusFa(s){return ({booked:'رزرو شده',confirmed:'تأیید شده',completed:'انجام شده',cancelled:'لغو شده',no_show:'عدم مراجعه'})[s]||s;}
  async function customers(){const {data,error}=await db.from('customers').select('*').order('created_at',{ascending:false}).limit(200);if(error)throw error;$('customersPage').innerHTML=formPanel('افزودن مشتری','customerForm',formField('نام و نام خانوادگی','full_name')+formField('شماره تماس','phone','tel',false,'placeholder="09..."')+`<div class="field full-row"><label>یادداشت<textarea name="notes" placeholder="توضیحات اختیاری"></textarea></label></div>`,'ثبت مشتری')+tablePanel('فهرست مشتریان',['نام مشتری','شماره تماس','تاریخ ثبت','یادداشت'],data.map(x=>`<tr><td>${escapeHtml(x.full_name)}</td><td>${escapeHtml(x.phone||'—')}</td><td>${faDate(x.created_at)}</td><td>${escapeHtml(x.notes||'—')}</td></tr>`));$('customerForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const {error}=await db.from('customers').insert({salon_id:profile.salon_id,full_name:f.get('full_name'),phone:f.get('phone')||null,notes:f.get('notes')||null});if(error)throw error;toast('مشتری ثبت شد.');customers().catch(fail);};}
  async function services(){const {data,error}=await db.from('services').select('*').order('name');if(error)throw error;const fields=formField('نام خدمت','name')+formField('قیمت (تومان)','price','number',true,'min="0" step="1000"')+formField('مدت (دقیقه)','duration_minutes','number',false,'min="5" step="5"')+`<div class="field full-row"><label>توضیحات<textarea name="description"></textarea></label></div>`;$('servicesPage').innerHTML=(profile.role==='owner'?formPanel('افزودن خدمت جدید','serviceForm',fields,'ثبت خدمت'):'<div class="panel"><p class="hint">مشاهده خدمات برای کارکنان فعال است؛ افزودن و ویرایش خدمات فقط در دسترس مدیر سالن است.</p></div>')+tablePanel('فهرست خدمات',['نام خدمت','قیمت','مدت','وضعیت'],data.map(x=>`<tr><td>${escapeHtml(x.name)}</td><td>${money(x.price)}</td><td>${x.duration_minutes?money(x.duration_minutes).replace(' تومان',' دقیقه'):'—'}</td><td><span class="status ${x.is_active?'completed':'cancelled'}">${x.is_active?'فعال':'غیرفعال'}</span></td></tr>`));if(profile.role==='owner')$('serviceForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const {error}=await db.from('services').insert({salon_id:profile.salon_id,name:f.get('name'),price:Number(f.get('price')),duration_minutes:f.get('duration_minutes')?Number(f.get('duration_minutes')):null,description:f.get('description')||null});if(error)throw error;toast('خدمت ثبت شد.');services().catch(fail);};}
  async function payments(){const [p,c,a]=await Promise.all([db.from('payments').select('*').order('paid_at',{ascending:false}).limit(100),db.from('customers').select('id,full_name'),db.from('appointments').select('id,starts_at')]);[p,c,a].forEach(x=>{if(x.error)throw x.error});const cm=Object.fromEntries(c.data.map(x=>[x.id,x.full_name]));const fields=selectField('مشتری','customer_id',c.data.map(x=>({id:x.id,label:x.full_name})),false)+selectField('نوبت مرتبط','appointment_id',a.data.map(x=>({id:x.id,label:faDate(x.starts_at)})),false)+formField('مبلغ (تومان)','amount','number',true,'min="1" step="1000"')+`<div class="field"><label>روش پرداخت<select name="method"><option value="cash">نقدی</option><option value="card">کارت‌خوان</option><option value="transfer">کارت‌به‌کارت</option><option value="other">سایر</option></select></label></div>`+`<div class="field full-row"><label>یادداشت<textarea name="notes"></textarea></label></div>`;$('paymentsPage').innerHTML=formPanel('ثبت دریافت جدید','paymentForm',fields,'ثبت پرداخت')+tablePanel('آخرین دریافت‌ها',['مشتری','مبلغ','روش','زمان'],p.data.map(x=>`<tr><td>${escapeHtml(cm[x.customer_id]||'—')}</td><td>${money(x.amount)}</td><td>${methodFa(x.method)}</td><td>${faDate(x.paid_at)}</td></tr>`));$('paymentForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const {error}=await db.from('payments').insert({salon_id:profile.salon_id,customer_id:f.get('customer_id')||null,appointment_id:f.get('appointment_id')||null,amount:Number(f.get('amount')),method:f.get('method'),notes:f.get('notes')||null,created_by:user.id});if(error)throw error;toast('پرداخت ثبت شد.');payments().catch(fail);};}
  function methodFa(m){return ({cash:'نقدی',card:'کارت‌خوان',transfer:'کارت‌به‌کارت',other:'سایر'})[m]||m;}
  async function staff(){
    const {data,error}=await db.from('profiles').select('id,full_name,role,job_title,is_active,created_at').eq('salon_id',profile.salon_id).order('created_at');
    if(error)throw error;
    const teamRoles={'آرزو آشوری':'سالن‌دار ارشد','زهرا بهرامی':'لاین رنگ','فاطی بهرامی':'لاین ناخن','رویا شاهمحمدی':'لاین بافت'};
    const fields=formField('نام و نام خانوادگی','full_name')+formField('ایمیل ورود','email','email')+formField('رمز عبور موقت','password','password',true,'minlength="8"')+formField('عنوان شغلی','job_title','text',false,'placeholder="مثلاً لاین رنگ"');
    const cards=data.map((x,i)=>{const title=teamRoles[x.full_name]||x.job_title||(x.role==='owner'?'مدیر سالن':'همکار سالن');const initials=x.full_name.trim().split(/\s+/).slice(0,2).map(v=>v[0]||'').join('');return `<article class="staff-card"><div class="staff-avatar">${escapeHtml(initials)}</div><div class="staff-info"><h4>${escapeHtml(x.full_name)}</h4><p>${escapeHtml(title)}</p><span class="status ${x.is_active?'completed':'cancelled'}">${x.is_active?'فعال':'غیرفعال'}</span></div><div class="staff-number">${String(i+1).padStart(2,'0')}</div></article>`;}).join('');
    $('staffPage').innerHTML=`<section class="team-hero"><div><span class="eyebrow">VIDA BEAUTY SALON · OUR TEAM</span><h3>تیم حرفه‌ای ویدا</h3><p>همراهی تخصص، ظرافت و زیبایی در هر خدمت</p></div><div class="team-seal">V</div></section><div class="staff-grid">${cards||'<div class="panel empty">هنوز عضوی برای نمایش ثبت نشده است.</div>'}</div>`+formPanel('افزودن حساب کاربری کارمند','staffForm',fields,'ساخت حساب کارمند')+`<div class="panel"><p class="hint">برای ساخت حساب، ایمیل معتبر و رمز موقت حداقل ۸ کاراکتری وارد کنید. رمز را به‌صورت امن به کارمند تحویل دهید. ساخت حساب فقط از طریق تابع امن create-staff انجام می‌شود.</p></div>`;
    $('staffForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const {data,error}=await db.functions.invoke('create-staff',{body:{email:f.get('email'),password:f.get('password'),full_name:f.get('full_name'),job_title:f.get('job_title')||null}});if(error)throw error;if(data?.error)throw new Error(data.error);toast('حساب کارمند ساخته شد.');staff().catch(fail);};
  }
  async function loadSupabaseSdk(){
    if(window.supabase?.createClient)return;
    const sources=[
      'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js',
      'https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.js',
      'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0'
    ];
    let lastError;
    for(const src of sources){
      try{
        await new Promise((resolve,reject)=>{
          const script=document.createElement('script');
          script.src=src; script.async=true;
          const timer=setTimeout(()=>{script.remove();reject(new Error('مهلت بارگذاری کتابخانه اتصال تمام شد.'));},12000);
          script.onload=()=>{clearTimeout(timer);window.supabase?.createClient?resolve():reject(new Error('کتابخانه بارگذاری شد اما قابل استفاده نیست.'));};
          script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error('دسترسی به منبع کتابخانه ممکن نشد.'));};
          document.head.appendChild(script);
        });
        return;
      }catch(error){lastError=error;}
    }
    throw new Error('کتابخانه اتصال آنلاین بارگذاری نشد. اینترنت یا محدودیت دسترسی به سرویس‌های خارجی را بررسی کنید. '+(lastError?.message||''));
  }
  async function init(){
    $('loginError').textContent='در حال آماده‌سازی اتصال امن...';
    if(!cfg.supabaseUrl || !cfg.supabasePublishableKey){$('loginError').textContent='تنظیمات اتصال داخل صفحه پیدا نشد. نسخه سایت را به‌روزرسانی کنید.';return;}
    try{await loadSupabaseSdk();}catch(error){$('loginError').textContent=error.message;return;}
    try{db=window.supabase.createClient(cfg.supabaseUrl,cfg.supabasePublishableKey,{auth:{storage:authStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});}catch(error){$('loginError').textContent='ساخت اتصال به پایگاه داده ناموفق بود. تنظیمات اتصال را بررسی کنید.';console.error(error);return;}
    $('loginError').textContent='';
    $('loginForm').onsubmit=async e=>{e.preventDefault();$('loginError').textContent='';const b=e.submitter;b.disabled=true;b.textContent='در حال ورود...';try{await login($('loginEmail').value.trim(),$('loginPassword').value);}catch(err){$('loginError').textContent=err.message||'ورود ناموفق بود.';}finally{b.disabled=false;b.textContent='ورود به پنل';}};
    $('logoutBtn').onclick=logout;
    $('mainNav').onclick=e=>{const b=e.target.closest('[data-tab]');if(b)navigate(b.dataset.tab);};
    $('menuToggle').onclick=()=>$('sidebar').classList.toggle('open');
    const {data,error}=await db.auth.getSession();
    if(error){$('loginError').textContent='برقراری ارتباط با پایگاه داده ناموفق بود: '+error.message;return;}
    if(data.session){user=data.session.user;try{await getProfile();if(profile.is_active)showApp();else await logout();}catch(e){await db.auth.signOut();$('loginError').textContent='حساب شما در فهرست کاربران فعال سالن پیدا نشد. با مدیر سامانه تماس بگیرید.';}}
    db.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||(!session&&loggingOut)){$('appView').classList.add('hidden');$('loginView').classList.remove('hidden');user=null;profile=null;salon=null;}});
  }

  document.addEventListener('DOMContentLoaded', () => {
    init().catch((error) => {
      console.error('KASPINO initialization failed:', error);
      $('loginError').textContent = error?.message || 'راه‌اندازی برنامه ناموفق بود. صفحه را دوباره بارگذاری کنید.';
    });
  });
})();
