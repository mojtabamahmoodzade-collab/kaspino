(() => {
  window.__kaspinoAppStarted = true;
  const cfg = window.VIDA_CONFIG || {};
  window.addEventListener('unhandledrejection', (event) => {
    fail(event.reason);
    event.preventDefault();
  });
  const $ = (id) => document.getElementById(id);
  let db, user, profile, salon, activeTab = 'dashboard', loggingOut = false, passwordRecovery = false, managerNotificationChannel = null, staffNotificationChannel = null;
  const MANAGER_EMAIL = 'mojtaba.mahmodzade@gmail.com';
  const MANAGER_USERNAME = 'arezooashorii';
  const REMEMBER_KEY = 'kaspino-remember-session';
  const AUTH_KEY = 'sb-fwwsctovexpinidemszy-auth-token';
  const authStorage = {
    getItem: key => localStorage.getItem(REMEMBER_KEY)==='1' ? localStorage.getItem(key) : sessionStorage.getItem(key),
    setItem: (key, value) => {
      const keep = $('rememberMe')?.checked === true;
      if (keep) { localStorage.setItem(REMEMBER_KEY,'1'); localStorage.setItem(key,value); sessionStorage.removeItem(key); }
      else { localStorage.removeItem(REMEMBER_KEY); localStorage.removeItem(key); sessionStorage.setItem(key,value); }
    },
    removeItem: key => { localStorage.removeItem(key); sessionStorage.removeItem(key); localStorage.removeItem(REMEMBER_KEY); }
  };
  const titles = {dashboard:'داشبورد',appointments:'مدیریت نوبت‌ها',customers:'مدیریت مشتریان',services:'خدمات سالن',portfolio:'گالری نمونه‌کارها',payments:'ثبت و گزارش پرداخت‌ها',staff:'مدیریت کارکنان',finance:'حسابداری ماهانه',profile:'پروفایل من'};
  const money = n => new Intl.NumberFormat('fa-IR').format(Number(n || 0)) + ' تومان';
  const faDate = value => value ? new Intl.DateTimeFormat('fa-IR',{weekday:'long',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tehran'}).format(new Date(value)) : '—';
  const jalaliFormatter = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'});
  let selectedFinanceMonth = currentJalaliMonth();
  function jalaliParts(date){
    const parts=Object.fromEntries(jalaliFormatter.formatToParts(date).filter(x=>x.type!=='literal').map(x=>[x.type,Number(x.value)]));
    return {year:parts.year,month:parts.month,day:parts.day};
  }
  function currentJalaliMonth(){
    const p=jalaliParts(new Date());
    return String(p.year)+'/'+String(p.month).padStart(2,'0');
  }
  function jalaliToGregorian(year,month,day){
    if(!Number.isInteger(year)||!Number.isInteger(month)||!Number.isInteger(day)||month<1||month>12||day<1||day>31)throw new Error('تاریخ شمسی معتبر نیست. از قالب ۱۴۰۵/۰۹/۲۷ استفاده کنید.');
    const cursor=new Date(Date.UTC(year+621,0,1));
    for(let i=0;i<800;i++){
      const p=jalaliParts(cursor);
      if(p.year===year&&p.month===month&&p.day===day)return cursor.toISOString().slice(0,10);
      cursor.setUTCDate(cursor.getUTCDate()+1);
    }
    throw new Error('تبدیل تاریخ شمسی انجام نشد.');
  }
  function parseJalaliDateTime(value){
    const normalized=String(value||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    const m=normalized.trim().match(/^([0-9]{4})[-/]([0-9]{1,2})[-/]([0-9]{1,2})[ T]+([0-9]{1,2}):([0-9]{2})$/);
    if(!m)throw new Error('تاریخ و ساعت را به شکل ۱۴۰۵/۰۹/۲۷ ۱۵:۳۰ وارد کنید.');
    const gy=jalaliToGregorian(Number(m[1]),Number(m[2]),Number(m[3]));
    const [year,month,day]=gy.split('-').map(Number);
    const hour=Number(m[4]),minute=Number(m[5]);
    if(hour>23||minute>59)throw new Error('ساعت واردشده معتبر نیست.');
    return new Date(gy+'T'+String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0')+':00+03:30');
  }
  function jalaliDateString(value){
    if(!value)return '—';
    const date=new Date(value.length===10?value+'T12:00:00Z':value);
    return new Intl.DateTimeFormat('fa-IR',{weekday:'long',year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tehran'}).format(date);
  }
  function financeMonthRange(value){
    const match=String(value||'').trim().match(/^(\d{4})[\/-](\d{1,2})$/);
    if(!match)throw new Error('ماه را به شکل سال/ماه شمسی وارد کنید؛ نمونه: ۱۴۰۵/۰۹');
    const year=Number(match[1]),month=Number(match[2]);
    if(month<1||month>12)throw new Error('ماه شمسی باید بین ۱ تا ۱۲ باشد.');
    const start=jalaliToGregorian(year,month,1);
    const nextYear=month===12?year+1:year;
    const nextMonth=month===12?1:month+1;
    const next=jalaliToGregorian(nextYear,nextMonth,1);
    return {start,next,startISO:new Date(start+'T00:00:00Z').toISOString(),nextISO:new Date(next+'T00:00:00Z').toISOString()};
  }
  function managerDisplayName(){return profile?.role==='owner'?'آرزو آشوری':profile?.full_name||'کاربر';}
  const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),3000)}
  function fail(err){console.error(err);toast(err?.message || 'خطایی رخ داد. دوباره تلاش کنید.');}
  function formField(label,name,type='text',required=true,extra=''){return `<div class="field"><label>${label}<input name="${name}" type="${type}" ${required?'required':''} ${extra}></label></div>`}
  function selectField(label,name,items,required=true){return `<div class="field"><label>${label}<select name="${name}" ${required?'required':''}><option value="">انتخاب کنید</option>${items.map(x=>`<option value="${escapeHtml(x.id)}">${escapeHtml(x.label)}</option>`).join('')}</select></label></div>`}
  function formPanel(title,formId,fields,submit='ذخیره اطلاعات'){return `<div class="panel form-panel"><div class="section-head"><h3>${title}</h3></div><form id="${formId}"><div class="form-grid">${fields}</div><div class="form-actions"><button class="btn primary" type="submit">${submit}</button><button class="btn ghost" type="reset">پاک کردن فرم</button></div></form></div>`}
  function tablePanel(title,headers,rows,empty='هنوز اطلاعاتی ثبت نشده است.'){return `<div class="panel"><div class="section-head"><h3>${title}</h3></div><div class="table-wrap">${rows.length?`<table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`:`<div class="empty">${empty}</div>`}</div></div>`}
  async function getProfile(){const {data,error}=await db.from('profiles').select('*').eq('id',user.id).single();if(error)throw error;profile=data;const s=await db.from('salons').select('*').eq('id',profile.salon_id).single();if(s.error)throw s.error;salon=s.data;}
  function paintAvatar(url){
    const img=$('sideAvatarImg'),fallback=$('sideAvatarFallback');
    const topImg=$('topAvatarImg'),topFallback=$('topAvatarFallback');
    if(topFallback)topFallback.textContent=(managerDisplayName()||'و').trim().slice(0,1);
    if(url){
      img.src=url;img.classList.remove('hidden');fallback.classList.add('hidden');
      if(topImg){topImg.src=url;topImg.classList.remove('hidden');}
      if(topFallback)topFallback.classList.add('hidden');
    }else{
      img.removeAttribute('src');img.classList.add('hidden');fallback.classList.remove('hidden');
      if(topImg){topImg.removeAttribute('src');topImg.classList.add('hidden');}
      if(topFallback)topFallback.classList.remove('hidden');
    }
  }
  function showApp(){ $('loginView').classList.add('hidden');$('guestView')?.classList.add('hidden');$('appView').classList.remove('hidden');const headerExit=$('topLogoutBtn');if(headerExit){headerExit.hidden=false;headerExit.style.display='inline-flex';headerExit.onclick=e=>{e.preventDefault();e.stopPropagation();logout();};headerExit.setAttribute('aria-label','خروج از حساب کاربری');} $('sideUserName').textContent=managerDisplayName();$('topUserName').textContent=managerDisplayName();$('sideUserRole').textContent=profile.role==='owner'?'مدیر سالن':'کارمند سالن';paintAvatar(profile.avatar_url);document.querySelectorAll('.owner-only').forEach(el=>el.classList.toggle('hidden',profile.role!=='owner'));if(profile.role==='owner'&&!managerNotificationChannel){managerNotificationChannel=db.channel('vida-manager-notifications').on('postgres_changes',{event:'INSERT',schema:'public',table:'manager_notifications',filter:'salon_id=eq.'+profile.salon_id},payload=>{toast(payload.new?.message||'اعلان جدید مدیر');if(activeTab==='dashboard')dashboard().catch(fail);}).subscribe();}navigate('dashboard');if(profile.role==='staff')setupStaffNotifications(); }
  async function login(username,password){loggingOut=false;const normalized=String(username||'').trim().toLowerCase();let data;if(normalized===MANAGER_USERNAME||normalized===MANAGER_EMAIL){const result=await db.auth.signInWithPassword({email:MANAGER_EMAIL,password});if(result.error)throw result.error;data=result.data;}else if(normalized.includes('@')){const result=await db.auth.signInWithPassword({email:normalized,password});if(result.error)throw result.error;data=result.data;}else{const result=await db.functions.invoke('staff-login',{body:{username:normalized,password}});if(result.error)throw result.error;if(result.data?.error)throw new Error(result.data.error);if(!result.data?.access_token||!result.data?.refresh_token)throw new Error('پاسخ ورود معتبر نیست.');const session=await db.auth.setSession({access_token:result.data.access_token,refresh_token:result.data.refresh_token});if(session.error)throw session.error;data=session.data;}user=data.user||data.session?.user;await getProfile();if(profile.role==='staff'){const note=await db.from('manager_notifications').insert({salon_id:profile.salon_id,actor_id:user.id,actor_name:profile.full_name,event_type:'staff_login',message:'ورود کارمند: '+profile.full_name,details:{username:profile.username||null}});if(note.error)console.warn('Staff login notification:',note.error.message);}if(!profile.is_active){await db.auth.signOut({scope:'local'});throw new Error('حساب کاربری شما غیرفعال است.');}showApp();}
  async function logout(){
    loggingOut=true;
    if(staffNotificationChannel){try{await db.removeChannel(staffNotificationChannel);}catch(_){}staffNotificationChannel=null;}
    user=null;profile=null;salon=null;
    $('appView').classList.add('hidden');$('loginView').classList.remove('hidden');$('loginPassword').value='';
    const b=$('logoutBtn');if(b){b.disabled=true;b.textContent='در حال خروج...';}
    try{const {error}=await db.auth.signOut({scope:'local'});if(error)throw error;}
    catch(error){console.error('Local sign-out:',error);authStorage.removeItem('sb-fwwsctovexpinidemszy-auth-token');}
    finally{if(b){b.disabled=false;b.textContent='↪ خروج از حساب';}}
  }
  function navigate(tab,push=true){if(!profile)return;if((tab==='payments'||tab==='staff'||tab==='finance')&&profile.role!=='owner')return;activeTab=tab;if(push){try{history.pushState({kaspinoTab:tab},'',location.pathname+location.search+'#'+tab);}catch(_){}}$('pageTitle').textContent=titles[tab];document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));document.querySelectorAll('.page').forEach(p=>p.classList.add('hidden'));$(tab+'Page').classList.remove('hidden');$('sidebar').classList.remove('open');window.scrollTo({top:0,behavior:'smooth'});loadTab(tab).catch(fail);}
  async function loadTab(tab){if(tab==='dashboard')return dashboard();if(tab==='appointments')return appointments();if(tab==='customers')return customers();if(tab==='services')return services();if(tab==='portfolio')return portfolio();if(tab==='payments')return payments();if(tab==='staff')return staff();if(tab==='finance')return finance();if(tab==='profile')return profilePage();}
  async function dashboard(){const today=new Date();today.setHours(0,0,0,0);const tomorrow=new Date(today);tomorrow.setDate(tomorrow.getDate()+1);const [a,c,s,p,n,g]=await Promise.all([db.from('appointments').select('id,status,starts_at').gte('starts_at',today.toISOString()).lt('starts_at',tomorrow.toISOString()),db.from('customers').select('id',{count:'exact',head:true}),db.from('services').select('id',{count:'exact',head:true}),profile.role==='owner'?db.from('payments').select('amount').gte('paid_at',today.toISOString()).lt('paid_at',tomorrow.toISOString()):Promise.resolve({data:[]}),profile.role==='owner'?db.from('manager_notifications').select('*').order('created_at',{ascending:false}).limit(10):Promise.resolve({data:[]}),profile.role==='owner'?db.from('guest_booking_requests').select('*').order('created_at',{ascending:false}).limit(10):Promise.resolve({data:[]})]);[a,c,s,p,n,g].forEach(x=>{if(x.error)throw x.error});const rev=(p.data||[]).reduce((n,x)=>n+Number(x.amount),0);const upcoming=(a.data||[]).filter(x=>!['cancelled','no_show'].includes(x.status)).length;$('dashboardPage').innerHTML=`<div class="welcome"><h3>خوش آمدید، ${escapeHtml(managerDisplayName())} 🌷</h3><p>${escapeHtml(salon.name)} · ${escapeHtml(salon.address||'')} · پنل ${profile.role==='owner'?'مدیریت':'کارکنان'}</p></div><div class="stats"><div class="stat" data-go="appointments"><span class="stat-icon">◷</span><small>نوبت‌های امروز</small><strong>${money(upcoming).replace(' تومان','')}</strong></div><div class="stat" data-go="customers"><span class="stat-icon">♙</span><small>تعداد مشتریان</small><strong>${money(c.count||0).replace(' تومان','')}</strong></div><div class="stat" data-go="services"><span class="stat-icon">✧</span><small>خدمات فعال</small><strong>${money(s.count||0).replace(' تومان','')}</strong></div><div class="stat" data-go="payments"><span class="stat-icon">ت</span><small>دریافتی امروز ${profile.role==='owner'?'':'(ویژه مدیر)'}</small><strong>${profile.role==='owner'?money(rev):'—'}</strong></div></div><div class="panel-grid"><div class="panel"><h3>دسترسی سریع</h3><p class="hint">از منوی کناری برای ثبت نوبت، افزودن مشتری و مشاهده خدمات استفاده کنید. اطلاعات به‌صورت آنلاین در پایگاه داده سالن ذخیره می‌شود.</p><div class="inline-tools"><button class="btn primary" data-go="appointments">ثبت نوبت جدید</button><button class="btn" data-go="customers">افزودن مشتری</button></div></div><div class="panel"><h3>اطلاعات سالن</h3><p class="hint">نام: ${escapeHtml(salon.name)}<br>نشانی: ${escapeHtml(salon.address||'ثبت نشده')}<br>شناسه سالن: ${escapeHtml(salon.slug)}</p></div></div>`;if(profile.role==='owner')$('dashboardPage').innerHTML+=tablePanel('اعلان‌های اخیر مدیر',['رویداد','جزئیات','زمان'],(n.data||[]).map(x=>'<tr><td>'+escapeHtml(x.message)+'</td><td>'+escapeHtml([x.details?.phone?'تماس: '+x.details.phone:'',x.details?.service_name?'خدمت: '+x.details.service_name:'',x.details?.starts_at?'زمان: '+faDate(x.details.starts_at):'',x.details?.job_title?'سمت: '+x.details.job_title:''].filter(Boolean).join(' · ')||'—')+'</td><td>'+faDate(x.created_at)+'</td></tr>'),'اعلان جدیدی ثبت نشده است.');if(profile.role==='owner')$('dashboardPage').innerHTML+=tablePanel('درخواست‌های نوبت مهمان',['مشتری','تماس','خدمت','متخصص','مبلغ','زمان درخواستی','وضعیت','عملیات'],(g.data||[]).map(x=>'<tr><td>'+escapeHtml(x.customer_name)+'</td><td>'+escapeHtml(x.phone)+'</td><td>'+escapeHtml(x.service_name)+'</td><td>'+escapeHtml(x.details?.staff_name||'—')+'</td><td>'+money(x.service_price)+'</td><td>'+faDate(x.starts_at)+'</td><td><span class="status '+(x.status==='confirmed'?'completed':x.status==='rejected'?'cancelled':'')+'">'+(x.status==='pending'?'در انتظار بررسی':x.status==='confirmed'?'تأیید شده':'رد شده')+'</span></td><td>'+(x.status==='pending'?'<div class="row-actions"><button class="btn primary small guest-request-confirm" data-id="'+x.id+'">تأیید</button><button class="btn danger small guest-request-reject" data-id="'+x.id+'">رد</button></div>':'—')+'</td></tr>'),'درخواست مهمانی ثبت نشده است.');$('dashboardPage').querySelectorAll('.guest-request-confirm').forEach(b=>b.onclick=async()=>{const req=(g.data||[]).find(x=>x.id===b.dataset.id);if(!req||req.status!=='pending')return;if(!confirm('درخواست نوبت '+req.customer_name+' تأیید و در تقویم ثبت شود؟'))return;b.disabled=true;try{const staff=await db.from('salon_staff').select('profile_id').eq('id',req.staff_id).single();if(staff.error)throw staff.error;let customer=await db.from('customers').select('id').eq('salon_id',profile.salon_id).eq('phone',req.phone).maybeSingle();if(customer.error)throw customer.error;let customerId=customer.data?.id;if(!customerId){const created=await db.from('customers').insert({salon_id:profile.salon_id,full_name:req.customer_name,phone:req.phone}).select('id').single();if(created.error)throw created.error;customerId=created.data.id;}const start=new Date(req.starts_at),end=new Date(start.getTime()+Number(req.duration_minutes||60)*60000);const ap=await db.from('appointments').insert({salon_id:profile.salon_id,customer_id:customerId,service_id:req.service_id,staff_profile_id:staff.data.profile_id,starts_at:start.toISOString(),ends_at:end.toISOString(),status:'confirmed',notes:'رزرو ثبت‌شده از پنل مهمان',created_by:user.id});if(ap.error)throw ap.error;const upd=await db.from('guest_booking_requests').update({status:'confirmed'}).eq('id',req.id).eq('salon_id',profile.salon_id);if(upd.error)throw upd.error;toast('نوبت تأیید و در تقویم ثبت شد.');await dashboard();}catch(err){toast(err.message||'تأیید نوبت انجام نشد.');b.disabled=false;}});$('dashboardPage').querySelectorAll('.guest-request-reject').forEach(b=>b.onclick=async()=>{if(!confirm('این درخواست رد شود؟'))return;b.disabled=true;const r=await db.from('guest_booking_requests').update({status:'rejected'}).eq('id',b.dataset.id).eq('salon_id',profile.salon_id);if(r.error){toast(r.error.message);b.disabled=false;}else{toast('درخواست رد شد.');await dashboard();}});$('dashboardPage').querySelectorAll('.stat[data-go]').forEach(b=>{b.setAttribute('role','button');b.setAttribute('tabindex','0');b.setAttribute('aria-label','رفتن به '+(titles[b.dataset.go]||'بخش مربوط'));b.onclick=()=>navigate(b.dataset.go);b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();navigate(b.dataset.go);}};});if(profile.role==='staff')addStaffNotificationPrompt();if(profile.role==='owner')await rechargeRemindersPanel();}
  async function setupStaffNotifications(){
    if(!user||profile?.role!=='staff'||staffNotificationChannel)return;
    try{if('serviceWorker' in navigator)await navigator.serviceWorker.register('./service-worker.js',{scope:'./'});}catch(err){console.warn('Service worker registration:',err);}
    staffNotificationChannel=db.channel('vida-staff-notifications-'+user.id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'staff_notifications',filter:'recipient_profile_id=eq.'+user.id},payload=>{
        const row=payload.new||{};toast(row.body||row.title||'نوبت جدید برای شما ثبت شد.');
        if('Notification' in window&&Notification.permission==='granted')showDeviceNotification(row.title||'رزرو جدید',row.body||'برای شما نوبت جدید ثبت شده است.');
        if(activeTab==='dashboard')dashboard().catch(fail);
      }).subscribe();
  }
  async function showDeviceNotification(title,body){
    try{
      if(!('Notification' in window)||Notification.permission!=='granted')return;
      if('serviceWorker' in navigator){const reg=await navigator.serviceWorker.ready;await reg.showNotification(title,{body,icon:'./icons/kaspino.svg',badge:'./icons/kaspino.svg',tag:'vida-appointment'});}
      else new Notification(title,{body});
    }catch(err){console.warn('Device notification:',err);}
  }
  function addStaffNotificationPrompt(){
    const box=document.createElement('section');box.className='panel notification-permission';
    box.innerHTML='<h3>اعلان نوبت روی گوشی</h3><p class="hint">با فعال‌کردن اعلان‌ها، هنگام ثبت نوبت برای شما، در صورت باز بودن برنامه یا اتصال فعال مرورگر، اعلان گوشی نمایش داده می‌شود.</p><button class="btn primary" type="button" id="enableStaffNotifications">فعال‌سازی اعلان‌ها</button>';
    $('dashboardPage').appendChild(box);
    box.querySelector('button').onclick=async()=>{
      if(!('Notification' in window)){toast('مرورگر این دستگاه از اعلان پشتیبانی نمی‌کند.');return;}
      const permission=await Notification.requestPermission();
      if(permission==='granted'){try{if('serviceWorker' in navigator)await navigator.serviceWorker.register('./service-worker.js',{scope:'./'});toast('اجازه اعلان فعال شد.');box.querySelector('button').textContent='اعلان‌ها فعال هستند';box.querySelector('button').disabled=true;}catch(e){toast('ثبت اعلان ناموفق بود.');}}
      else toast('اجازه نمایش اعلان داده نشد.');
    };
    if('Notification' in window&&Notification.permission==='granted'){box.querySelector('button').textContent='اعلان‌ها فعال هستند';box.querySelector('button').disabled=true;}
  }
  async function rechargeRemindersPanel(){
    const [rr,cc,ss]=await Promise.all([
      db.from('service_recharge_reminders').select('*').eq('salon_id',profile.salon_id).neq('status','cancelled').order('due_at'),
      db.from('customers').select('id,full_name,phone').eq('salon_id',profile.salon_id).order('full_name'),
      db.from('services').select('id,name').eq('salon_id',profile.salon_id).order('name')
    ]);
    [rr,cc,ss].forEach(x=>{if(x.error)throw x.error;});
    const rows=rr.data||[],customers=cc.data||[],servicesList=ss.data||[];
    const due=rows.filter(x=>x.status==='pending'&&new Date(x.due_at)<=new Date());
    const fields=selectField('مشتری','customer_id',customers.map(x=>({id:x.id,label:x.full_name})),false)+
      selectField('خدمت','service_id',servicesList.map(x=>({id:x.id,label:x.name})),false)+
      formField('نام مشتری','customer_name','text',false)+
      formField('شماره موبایل مشتری','phone','tel',true,'placeholder="09xxxxxxxxx"')+
      formField('زمان شارژ مجدد','due_at','datetime-local',true)+
      '<div class="field full-row"><label>متن پیامک<textarea name="message" required>سلام، زمان شارژ مجدد خدمت شما در سالن زیبایی ویدا فرا رسیده است. برای هماهنگی نوبت با ما تماس بگیرید.</textarea></label></div>';
    const rowMarkup=rows.map(x=>{
      const isDue=x.status==='pending'&&new Date(x.due_at)<=new Date();
      const sms='sms:'+encodeURIComponent(x.phone)+'?body='+encodeURIComponent(x.message);
      return '<tr class="'+(isDue?'recharge-due-row':'')+'"><td>'+escapeHtml(x.customer_name)+'</td><td>'+escapeHtml(x.phone)+'</td><td>'+escapeHtml(servicesList.find(s=>s.id===x.service_id)?.name||'—')+'</td><td>'+faDate(x.due_at)+'</td><td>'+(x.status==='sent'?'ارسال شد':isDue?'⚠️ موعد ارسال':'در انتظار')+'</td><td>'+(x.status==='pending'?'<div class="row-actions"><a class="btn small primary" href="'+sms+'">بازکردن پیامک</a><button class="btn small mark-recharge-sent" data-id="'+x.id+'">ثبت ارسال</button></div>':'—')+'</td></tr>';
    });
    $('dashboardPage').innerHTML+='<section class="panel recharge-panel"><div class="section-head"><h3>یادآور شارژ مجدد خدمات</h3><span class="recharge-warning">موارد سررسیدشده: '+due.length+'</span></div><p class="hint">زمان شارژ مجدد مشتری را ذخیره کنید. موارد سررسیدشده با هشدار قرمز مشخص می‌شوند. دکمه بازکردن پیامک، متن آماده را در برنامه پیامک گوشی قرار می‌دهد.</p>'+formPanel('ثبت یادآور جدید','rechargeReminderForm',fields,'ذخیره زمان شارژ')+tablePanel('فهرست یادآورها',['مشتری','شماره تماس','خدمت','زمان شارژ','وضعیت','عملیات'],rowMarkup,'یادآوری ثبت نشده است.')+'</section>';
    const form=$('rechargeReminderForm');
    form.elements.customer_id.onchange=()=>{const c=customers.find(x=>x.id===form.elements.customer_id.value);if(c){form.elements.customer_name.value=c.full_name||'';form.elements.phone.value=c.phone||'';form.elements.message.value='سلام '+c.full_name+'، زمان شارژ مجدد خدمت شما در سالن زیبایی ویدا فرا رسیده است. برای هماهنگی نوبت با ما تماس بگیرید.';}};
    form.onsubmit=async e=>{
      e.preventDefault();const v=new FormData(form);const customer=customers.find(x=>x.id===v.get('customer_id'));
      const dueAt=new Date(v.get('due_at'));if(!Number.isFinite(dueAt.getTime())){toast('زمان شارژ مجدد را وارد کنید.');return;}
      const {error}=await db.from('service_recharge_reminders').insert({salon_id:profile.salon_id,customer_id:v.get('customer_id')||null,service_id:v.get('service_id')||null,customer_name:String(v.get('customer_name')||customer?.full_name||'مشتری').trim(),phone:String(v.get('phone')||'').trim(),due_at:dueAt.toISOString(),message:String(v.get('message')||'').trim(),created_by:user.id});
      if(error)throw error;toast('یادآور شارژ مجدد ذخیره شد.');await dashboard();
    };
    $('dashboardPage').querySelectorAll('.mark-recharge-sent').forEach(b=>b.onclick=async()=>{
      if(!confirm('آیا پیامک را از گوشی ارسال کرده‌اید؟'))return;
      const {error}=await db.from('service_recharge_reminders').update({status:'sent',sent_at:new Date().toISOString()}).eq('id',b.dataset.id).eq('salon_id',profile.salon_id);
      if(error)toast(error.message);else{toast('وضعیت ارسال ثبت شد.');await dashboard();}
    });
  }
  async function appointments(){const [a,c,s,st]=await Promise.all([db.from('appointments').select('*').order('starts_at',{ascending:false}).limit(100),db.from('customers').select('id,full_name').order('full_name'),db.from('services').select('id,name').eq('is_active',true).order('name'),db.from('profiles').select('id,full_name').eq('is_active',true)]);[a,c,s,st].forEach(x=>{if(x.error)throw x.error});const customerMap=Object.fromEntries(c.data.map(x=>[x.id,x.full_name]));const serviceMap=Object.fromEntries(s.data.map(x=>[x.id,x.name]));const staffMap=Object.fromEntries(st.data.map(x=>[x.id,x.full_name]));const fields=selectField('مشتری','customer_id',c.data.map(x=>({id:x.id,label:x.full_name})))+selectField('خدمت','service_id',s.data.map(x=>({id:x.id,label:x.name})),false)+selectField('کارمند','staff_profile_id',st.data.map(x=>({id:x.id,label:x.full_name})),false)+formField('تاریخ و ساعت شروع','starts_at','datetime-local')+formField('مدت (دقیقه)','duration_minutes','number',false,'min="5" step="5" placeholder="۶۰"')+`<div class="field"><label>وضعیت<select name="status"><option value="booked">رزرو شده</option><option value="confirmed">تأیید شده</option><option value="completed">انجام شده</option></select></label></div>`+`<div class="field full-row"><label>یادداشت<textarea name="notes"></textarea></label></div>`;$('appointmentsPage').innerHTML=formPanel('ثبت نوبت جدید','appointmentForm',fields,'ثبت نوبت')+tablePanel('آخرین نوبت‌ها',['مشتری','خدمت','کارمند','زمان','وضعیت'],a.data.map(x=>`<tr><td>${escapeHtml(customerMap[x.customer_id]||'—')}</td><td>${escapeHtml(serviceMap[x.service_id]||'—')}</td><td>${escapeHtml(staffMap[x.staff_profile_id]||'—')}</td><td>${faDate(x.starts_at)}</td><td><span class="status ${x.status}">${statusFa(x.status)}</span></td></tr>`));$('appointmentForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const start=new Date(f.get('starts_at'));const duration=Number(f.get('duration_minutes')||60);const payload={salon_id:profile.salon_id,customer_id:f.get('customer_id'),service_id:f.get('service_id')||null,staff_profile_id:f.get('staff_profile_id')||null,starts_at:start.toISOString(),ends_at:new Date(start.getTime()+duration*60000).toISOString(),status:f.get('status'),notes:f.get('notes')||null,created_by:user.id};const {error}=await db.from('appointments').insert(payload);if(error)throw error;toast('نوبت با موفقیت ثبت شد.');appointments().catch(fail);};}
  function statusFa(s){return ({booked:'رزرو شده',confirmed:'تأیید شده',completed:'انجام شده',cancelled:'لغو شده',no_show:'عدم مراجعه'})[s]||s;}
  async function customers(){
    const [customerResult,serviceResult]=await Promise.all([
      db.from('customers').select('*').order('created_at',{ascending:false}).limit(200),
      db.from('services').select('id,name').eq('is_active',true).order('name')
    ]);
    if(customerResult.error)throw customerResult.error;
    if(serviceResult.error)throw serviceResult.error;
    const data=customerResult.data||[],serviceList=serviceResult.data||[];
    const fields='<input type="hidden" name="customer_id">'+formField('نام و نام خانوادگی','full_name')+
      formField('شماره تماس','phone','tel',false,'placeholder="09..."')+
      selectField('خدمت موردنظر مشتری','requested_service_id',serviceList.map(x=>({id:x.id,label:x.name})),false)+
      '<div class="field full-row"><label>یادداشت<textarea name="notes" placeholder="توضیحات اختیاری"></textarea></label></div>';
    const rows=data.map(x=>'<tr><td>'+escapeHtml(x.full_name)+'</td><td>'+escapeHtml(x.phone||'—')+'</td><td>'+faDate(x.created_at)+'</td><td>'+escapeHtml(x.notes||'—')+'</td><td><div class="row-actions"><button class="btn small edit-customer" type="button" data-id="'+escapeHtml(x.id)+'">ویرایش</button><button class="btn danger small delete-customer" type="button" data-id="'+escapeHtml(x.id)+'">حذف</button></div></td></tr>');
    $('customersPage').innerHTML=formPanel('افزودن / ویرایش مشتری','customerForm',fields,'ثبت مشتری')+
      tablePanel('فهرست مشتریان',['نام مشتری','شماره تماس','تاریخ ثبت','یادداشت','عملیات'],rows);
    const form=$('customerForm'),submit=form.querySelector('button[type="submit"]');
    let editingId=null;
    const resetEditor=()=>{editingId=null;form.reset();form.elements.customer_id.value='';submit.textContent='ثبت مشتری';cancel.hidden=true;};
    const cancel=document.createElement('button');cancel.type='button';cancel.className='btn ghost';cancel.dataset.cancelEdit='1';cancel.textContent='لغو ویرایش';cancel.hidden=true;form.querySelector('.form-actions').appendChild(cancel);cancel.onclick=resetEditor;
    form.onsubmit=async e=>{
      e.preventDefault();
      const f=new FormData(form),payload={full_name:String(f.get('full_name')||'').trim(),phone:String(f.get('phone')||'').trim()||null,notes:String(f.get('notes')||'').trim()||null};
      if(!payload.full_name){toast('نام مشتری را وارد کنید.');return;}
      try{
        let result;
        if(editingId) result=await db.from('customers').update(payload).eq('id',editingId).eq('salon_id',profile.salon_id);
        else result=await db.from('customers').insert({...payload,salon_id:profile.salon_id}).select('id').single();
        if(result.error)throw result.error;
        const serviceId=f.get('requested_service_id');
        if(!editingId&&serviceId){
          const selected=serviceList.find(x=>x.id===serviceId);
          const {error:noteError}=await db.from('manager_notifications').insert({salon_id:profile.salon_id,actor_id:user.id,actor_name:payload.full_name,event_type:'customer_service_interest',message:'مشتری '+payload.full_name+' درخواست خدمت '+(selected?.name||'جدید')+' را دارد.',details:{customer_id:result.data?.id||null,phone:payload.phone,service_id:serviceId,service_name:selected?.name||null}});
          if(noteError)console.warn('Customer service notification:',noteError.message);
        }
        toast(editingId?'اطلاعات مشتری ویرایش شد.':'مشتری ثبت شد.');
        await customers();
      }catch(err){toast(err.message||'ذخیره اطلاعات مشتری ناموفق بود.');}
    };
    form.querySelector('[type="reset"]').onclick=()=>setTimeout(resetEditor,0);
    $('customersPage').querySelectorAll('.edit-customer').forEach(button=>button.onclick=()=>{
      const item=data.find(x=>x.id===button.dataset.id);if(!item)return;
      editingId=item.id;form.elements.customer_id.value=item.id;form.elements.full_name.value=item.full_name||'';form.elements.phone.value=item.phone||'';form.elements.notes.value=item.notes||'';
      submit.textContent='ذخیره تغییرات';cancel.hidden=false;form.scrollIntoView({behavior:'smooth',block:'center'});
    });
    $('customersPage').querySelectorAll('.delete-customer').forEach(button=>button.onclick=async()=>{
      const item=data.find(x=>x.id===button.dataset.id);if(!item)return;
      if(!confirm('مشتری «'+item.full_name+'» حذف شود؟ اگر برای او نوبت ثبت شده باشد، پایگاه داده ممکن است حذف را به‌دلیل سوابق متوقف کند.'))return;
      button.disabled=true;
      try{const {error}=await db.from('customers').delete().eq('id',item.id).eq('salon_id',profile.salon_id);if(error)throw error;toast('مشتری حذف شد.');await customers();}
      catch(err){toast('حذف انجام نشد؛ احتمالاً این مشتری سابقه نوبت یا پرداخت دارد. '+(err.message||''));button.disabled=false;}
    });
  }
  async function services(){
    let serviceQuery=db.from('services').select('*').eq('salon_id',profile.salon_id).order('category').order('sort_order').order('name');
    let team=[];
    if(profile.role==='staff'){
      const me=await db.from('salon_staff').select('id,full_name,job_title').eq('salon_id',profile.salon_id).eq('profile_id',user.id).eq('is_active',true).maybeSingle();
      if(me.error)throw me.error;
      if(!me.data){$('servicesPage').innerHTML='<div class="panel empty">حساب شما هنوز به پروفایل تخصصی سالن متصل نشده است. لطفاً از مدیر سالن بخواهید حساب شما را متصل کند.</div>';return;}
      const links=await db.from('staff_service_links').select('service_id').eq('salon_id',profile.salon_id).eq('staff_id',me.data.id);
      if(links.error)throw links.error;
      const ids=[...new Set((links.data||[]).map(x=>x.service_id).filter(Boolean))];
      if(!ids.length){$('servicesPage').innerHTML='<div class="panel empty"><h3>هنوز خدمتی به شما اختصاص داده نشده است.</h3><p class="hint">برای نمایش خدمات، مدیر سالن باید خدمات مربوط به تخصص شما را به حسابتان اختصاص دهد.</p></div>';return;}
      serviceQuery=serviceQuery.in('id',ids);
      team=[me.data];
    }else{
      const teamResult=await db.from('salon_staff').select('id,full_name,job_title,profile_id').eq('salon_id',profile.salon_id).eq('is_active',true).order('full_name');
      if(teamResult.error)throw teamResult.error;team=teamResult.data||[];
    }
    const {data,error}=await serviceQuery;
    if(error)throw error;
    const list=data||[];
    const categories=['مو و رنگ','ناخن','مژه و ابرو','آرایش و گریم','بافت مو','پوست و مراقبت','اصلاح و اپیلاسیون','عروس','سایر خدمات'];
    const fields='<input type="hidden" name="service_id">'+formField('نام خدمت','name')+'<div class="field"><label>دسته‌بندی<select name="category">'+categories.map(c=>'<option>'+c+'</option>').join('')+'</select></label></div>'+formField('مبلغ عددی (تومان) — اختیاری','price','number',false,'min="0" step="1000"')+'<div class="field full-row"><label>متن قیمت / توضیح هزینه<textarea name="price_text" placeholder="مثلاً از ۵۰۰ هزار تومان · قیمت نهایی پس از مشاوره · توافقی"></textarea></label></div>'+formField('مدت (دقیقه)','duration_minutes','number',true,'min="5" step="5"')+'<div class="field"><label><input type="checkbox" name="is_active" checked> نمایش خدمت برای مشتریان و رزرو آنلاین</label></div>'+'<div class="field full-row"><label>متخصصان ارائه‌دهنده این خدمت<select name="staff_ids" multiple size="'+Math.min(5,Math.max(2,team.length))+'">'+team.map(t=>'<option value="'+escapeHtml(t.id)+'">'+escapeHtml(t.full_name+(t.job_title?' · '+t.job_title:''))+'</option>').join('')+'</select><small class="hint">برای رزرو آنلاین، متخصصان مرتبط را انتخاب کنید.</small></label></div><div class="field full-row"><label>توضیحات<textarea name="description"></textarea></label></div>';
    const rows=list.map(x=>'<tr><td>'+escapeHtml(x.name)+'</td><td>'+escapeHtml(x.category||'سایر خدمات')+'</td><td>'+(x.price_text?escapeHtml(x.price_text):(Number(x.price)>0?money(x.price):'تعیین نشده'))+'</td><td>'+(x.duration_minutes?money(x.duration_minutes).replace(' تومان',' دقیقه'):'—')+'</td><td><span class="status '+(x.is_active?'completed':'cancelled')+'">'+(x.is_active?'فعال':'غیرفعال')+'</span></td><td>'+(profile.role==='owner'?'<div class="row-actions"><button class="btn small edit-service" type="button" data-id="'+escapeHtml(x.id)+'">ویرایش</button><button class="btn danger small delete-service" type="button" data-id="'+escapeHtml(x.id)+'">حذف</button></div>':'—')+'</td></tr>');
    $('servicesPage').innerHTML=(profile.role==='owner'?formPanel('افزودن / ویرایش خدمت','serviceForm',fields,'ثبت خدمت'):'<div class="panel"><p class="hint">مشاهده خدمات برای کارکنان فعال است؛ افزودن و ویرایش خدمات فقط در دسترس مدیر سالن است.</p></div>')+
      (profile.role==='owner'&&list.some(x=>!x.is_active)?'<div class="panel"><p class="hint">خدمات غیرفعال در فهرست مدیریت دیده می‌شوند اما برای مشتری نمایش داده نمی‌شوند. پیش از فعال‌سازی، قیمت و مدت را بررسی و در صورت نیاز ویرایش کنید. قیمت صفر به مشتری به‌صورت «قیمت با هماهنگی سالن» نمایش داده می‌شود.</p></div>':'')+tablePanel(profile.role==='owner'?'فهرست خدمات سالن':'خدمات اختصاصی شما',['نام خدمت','دسته‌بندی','قیمت','مدت','وضعیت','عملیات'],rows);
    if(profile.role!=='owner')return;
    const form=$('serviceForm'),submit=form.querySelector('button[type="submit"]');let editingId=null;
    const resetEditor=()=>{editingId=null;form.reset();form.elements.service_id.value='';submit.textContent='ثبت خدمت';const cancel=form.querySelector('[data-cancel-edit]');if(cancel)cancel.remove();};
    const cancel=document.createElement('button');cancel.type='button';cancel.className='btn ghost';cancel.dataset.cancelEdit='1';cancel.textContent='لغو ویرایش';cancel.hidden=true;form.querySelector('.form-actions').appendChild(cancel);cancel.onclick=resetEditor;
    form.onsubmit=async e=>{
      e.preventDefault();const f=new FormData(form);
      const payload={name:String(f.get('name')||'').trim(),category:String(f.get('category')||'سایر خدمات'),price:Number(f.get('price')||0),price_text:String(f.get('price_text')||'').trim()||null,duration_minutes:f.get('duration_minutes')?Number(f.get('duration_minutes')):null,is_active:f.get('is_active')==='on',description:String(f.get('description')||'').trim()||null};
      if(!payload.name||!Number.isFinite(payload.price)||payload.price<0||!Number.isFinite(payload.duration_minutes)||payload.duration_minutes<5){toast('نام، قیمت معتبر و مدت اجرای خدمت را وارد کنید.');return;}
      try{
        const result=editingId?await db.from('services').update(payload).eq('id',editingId).eq('salon_id',profile.salon_id):await db.from('services').insert({...payload,salon_id:profile.salon_id});
        if(result.error)throw result.error;let serviceId=editingId||null;if(!serviceId){const lookup=await db.from('services').select('id').eq('salon_id',profile.salon_id).eq('name',payload.name).order('created_at',{ascending:false}).limit(1).single();if(lookup.error)throw lookup.error;serviceId=lookup.data.id;}const chosen=Array.from(form.elements.staff_ids.selectedOptions).map(o=>o.value);const clearLinks=await db.from('staff_service_links').delete().eq('salon_id',profile.salon_id).eq('service_id',serviceId);if(clearLinks.error)throw clearLinks.error;if(chosen.length){const linked=await db.from('staff_service_links').insert(chosen.map(staff_id=>({salon_id:profile.salon_id,staff_id,service_id:serviceId})));if(linked.error)throw linked.error;}toast(editingId?'خدمت ویرایش شد.':'خدمت جدید ثبت شد.');await services();
      }catch(err){toast(err.message||'ذخیره خدمت ناموفق بود.');}
    };
    form.querySelector('[type="reset"]').onclick=()=>setTimeout(resetEditor,0);
    $('servicesPage').querySelectorAll('.edit-service').forEach(button=>button.onclick=async()=>{
      const item=list.find(x=>x.id===button.dataset.id);if(!item)return;
      editingId=item.id;form.elements.service_id.value=item.id;form.elements.name.value=item.name||'';form.elements.category.value=item.category||'سایر خدمات';form.elements.price.value=item.price??'';form.elements.price_text.value=item.price_text||'';form.elements.duration_minutes.value=item.duration_minutes??'';form.elements.is_active.checked=!!item.is_active;form.elements.description.value=item.description||'';const assigned=await db.from('staff_service_links').select('staff_id').eq('service_id',item.id);if(!assigned.error){const ids=new Set((assigned.data||[]).map(x=>x.staff_id));Array.from(form.elements.staff_ids.options).forEach(o=>o.selected=ids.has(o.value));}
      submit.textContent='ذخیره تغییرات';cancel.hidden=false;form.scrollIntoView({behavior:'smooth',block:'center'});
    });
    $('servicesPage').querySelectorAll('.delete-service').forEach(button=>button.onclick=async()=>{
      const item=list.find(x=>x.id===button.dataset.id);if(!item)return;
      if(!confirm('خدمت «'+item.name+'» حذف شود؟ اگر در سوابق نوبت یا پرداخت استفاده شده باشد، به‌جای حذف دائمی غیرفعال می‌شود.'))return;
      button.disabled=true;
      try{
        const removed=await db.from('services').delete().eq('id',item.id).eq('salon_id',profile.salon_id);
        if(!removed.error){toast('خدمت حذف شد.');await services();return;}
        const disabled=await db.from('services').update({is_active:false}).eq('id',item.id).eq('salon_id',profile.salon_id);
        if(disabled.error)throw disabled.error;
        toast('به‌دلیل وجود سوابق، خدمت به‌جای حذف دائمی غیرفعال شد.');await services();
      }catch(err){toast(err.message||'حذف یا غیرفعال‌سازی خدمت ناموفق بود.');button.disabled=false;}
    });
  }
  async function portfolio(){
    const owner=profile.role==='owner';
    let staffRecord=null;
    if(!owner){
      const me=await db.from('salon_staff').select('id,full_name').eq('salon_id',profile.salon_id).eq('profile_id',user.id).eq('is_active',true).maybeSingle();
      if(me.error)throw me.error;
      staffRecord=me.data;
      if(!staffRecord)throw new Error('پروفایل تخصصی شما به فهرست کارکنان متصل نیست؛ مدیر سالن باید حساب شما را متصل کند.');
    }
    const [items,sr,tr]=await Promise.all([
      db.from('portfolio_items').select('*,services(name),salon_staff(full_name)').eq('salon_id',profile.salon_id).order('created_at',{ascending:false}),
      db.from('services').select('id,name,is_active').eq('salon_id',profile.salon_id).order('name'),
      db.from('salon_staff').select('id,full_name').eq('salon_id',profile.salon_id).eq('is_active',true).order('full_name')
    ]);
    if(items.error)throw items.error;if(sr.error)throw sr.error;if(tr.error)throw tr.error;
    const data=items.data||[];
    const serviceOptions=(sr.data||[]).map(x=>({id:x.id,label:x.name+(x.is_active?'':' · غیرفعال')}));
    const staffOptions=(tr.data||[]).map(x=>({id:x.id,label:x.full_name}));
    const fields='<input type="hidden" name="item_id">'+formField('عنوان نمونه‌کار','title')+
      selectField('خدمت مرتبط','service_id',serviceOptions,true)+
      (owner?selectField('متخصص','staff_id',staffOptions,true):'<input type="hidden" name="staff_id" value="'+escapeHtml(staffRecord.id)+'"><div class="field"><label>متخصص</label><div class="readonly-field">'+escapeHtml(staffRecord.full_name)+'</div></div>')+
      '<div class="field full-row"><label>انتخاب عکس از گالری دستگاه<input name="portfolio_file" type="file" accept="image/jpeg,image/png,image/webp"></label><small class="hint">JPG، PNG یا WEBP · حداکثر ۵ مگابایت</small></div>'+
      formField('آدرس عکس (URL) — در صورت نداشتن فایل','image_url','url',false)+
      '<div class="field full-row"><label>مواد و متریال استفاده‌شده<textarea name="materials"></textarea></label></div>'+
      formField('برند متریال','brand_names','text',false)+
      '<div class="field full-row"><label>توضیحات<textarea name="description"></textarea></label></div>';
    const visibleData=owner?data:data.filter(x=>x.staff_id===staffRecord.id);
    const cards=visibleData.map(x=>'<article class="portfolio-card"><img src="'+escapeHtml(x.image_url)+'" alt="'+escapeHtml(x.title)+'" loading="lazy"><div class="portfolio-copy"><b>'+escapeHtml(x.title)+'</b><small>'+escapeHtml(x.services?.name||'خدمت سالن')+' · '+escapeHtml(x.salon_staff?.full_name||'')+'</small><p>'+escapeHtml(x.description||'')+'</p><p><strong>متریال:</strong> '+escapeHtml(x.materials||'ثبت نشده')+'</p><p><strong>برند:</strong> '+escapeHtml(x.brand_names||'ثبت نشده')+'</p><div class="row-actions"><button class="btn small edit-portfolio" data-id="'+x.id+'" type="button">ویرایش</button><button class="btn danger small delete-portfolio" data-id="'+x.id+'" type="button">حذف</button></div></div></article>').join('');
    $('portfolioPage').innerHTML=formPanel(owner?'ثبت نمونه‌کار جدید':'ثبت نمونه‌کار تخصصی شما','portfolioForm',fields,'ذخیره نمونه‌کار')+
      '<div class="section-head"><h3>'+(owner?'گالری نمونه‌کارها':'نمونه‌کارهای شما')+'</h3></div><div class="portfolio-grid">'+(cards||'<div class="panel empty">هنوز نمونه‌کاری ثبت نشده است.</div>')+'</div>';
    const form=$('portfolioForm');let editing=null;
    form.onsubmit=async e=>{
      e.preventDefault();const v=new FormData(form);const file=form.elements.portfolio_file.files?.[0]||null;
      const payload={salon_id:profile.salon_id,title:String(v.get('title')||'').trim(),service_id:v.get('service_id')||null,staff_id:owner?(v.get('staff_id')||null):staffRecord.id,image_url:String(v.get('image_url')||'').trim(),materials:String(v.get('materials')||'').trim()||null,brand_names:String(v.get('brand_names')||'').trim()||null,description:String(v.get('description')||'').trim()||null,is_published:true};
      if(!payload.title||!payload.service_id||!payload.staff_id){toast('عنوان، خدمت مرتبط و متخصص را انتخاب کنید.');return;}
      if(!owner&&!serviceOptions.some(x=>x.id===payload.service_id)){toast('می‌توانید فقط برای خدمات اختصاص‌یافته به خودتان نمونه‌کار ثبت کنید.');return;}
      if(file){
        if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){toast('عکس باید JPG، PNG یا WEBP و حداکثر ۵ مگابایت باشد.');return;}
        try{
          const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
          const path=owner?profile.salon_id+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext:profile.salon_id+'/'+user.id+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
          const up=await db.storage.from('vida-portfolio').upload(path,file,{upsert:false,contentType:file.type,cacheControl:'3600'});
          if(up.error)throw up.error;payload.image_url=db.storage.from('vida-portfolio').getPublicUrl(path).data.publicUrl;
        }catch(err){toast('بارگذاری عکس ناموفق بود: '+(err.message||'خطای ذخیره‌سازی'));return;}
      }
      if(!/^https?:\/\//i.test(payload.image_url)){toast('یک عکس از گالری انتخاب کنید یا آدرس معتبر عکس وارد کنید.');return;}
      const q=editing?db.from('portfolio_items').update(payload).eq('id',editing).eq('salon_id',profile.salon_id):db.from('portfolio_items').insert(payload);
      const saved=await q;if(saved.error){toast(saved.error.message);return;}toast('نمونه‌کار ذخیره شد.');await portfolio();
    };
    $('portfolioPage').querySelectorAll('.edit-portfolio').forEach(b=>b.onclick=async()=>{
      const x=visibleData.find(z=>z.id===b.dataset.id);if(!x)return;editing=x.id;
      for(const k of ['title','service_id','staff_id','image_url','materials','brand_names','description'])if(form.elements[k])form.elements[k].value=x[k]||'';
      if(!owner)form.elements.staff_id.value=staffRecord.id;
      form.querySelector('[type=submit]').textContent='ذخیره تغییرات';form.scrollIntoView({behavior:'smooth'});
    });
    $('portfolioPage').querySelectorAll('.delete-portfolio').forEach(b=>b.onclick=async()=>{
      if(!confirm('این نمونه‌کار حذف شود؟'))return;
      const r=await db.from('portfolio_items').delete().eq('id',b.dataset.id).eq('salon_id',profile.salon_id);
      if(r.error)toast(r.error.message);else{toast('نمونه‌کار حذف شد.');await portfolio();}
    });
  }
  async function payments(){
    const [p,c,a,team]=await Promise.all([
      db.from('payments').select('*').order('paid_at',{ascending:false}).limit(100),
      db.from('customers').select('id,full_name'),
      db.from('appointments').select('id,starts_at'),
      db.from('salon_staff').select('id,full_name,job_title').eq('salon_id',profile.salon_id).eq('is_active',true).order('full_name')
    ]);
    [p,c,a,team].forEach(x=>{if(x.error)throw x.error;});
    const cm=Object.fromEntries(c.data.map(x=>[x.id,x.full_name]));
    const staffOptions=team.data.map(x=>({id:x.id,label:x.full_name+(x.job_title?' · '+x.job_title:'')}));
    const fields=selectField('مشتری','customer_id',c.data.map(x=>({id:x.id,label:x.full_name})),false)
      +selectField('کارمند ارائه‌دهنده خدمت','staff_member_id',staffOptions)
      +selectField('نوبت مرتبط','appointment_id',a.data.map(x=>({id:x.id,label:faDate(x.starts_at)})),false)
      +formField('مبلغ (تومان)','amount','number',true,'min="1" step="1000"')
      +'<div class="field"><label>روش پرداخت<select name="method"><option value="cash">نقدی</option><option value="card">کارت‌خوان</option><option value="transfer">کارت‌به‌کارت</option><option value="other">سایر</option></select></label></div>'
      +'<div class="field full-row"><label>یادداشت<textarea name="notes"></textarea></label></div>';
    const staffMap=Object.fromEntries(team.data.map(x=>[x.id,x.full_name]));
    $('paymentsPage').innerHTML=formPanel('ثبت دریافت جدید','paymentForm',fields,'ثبت پرداخت')
      +tablePanel('آخرین دریافت‌ها',['مشتری','کارمند','مبلغ','روش','زمان'],p.data.map(x=>'<tr><td>'+escapeHtml(cm[x.customer_id]||'—')+'</td><td>'+escapeHtml(staffMap[x.staff_member_id]||'—')+'</td><td>'+money(x.amount)+'</td><td>'+methodFa(x.method)+'</td><td>'+faDate(x.paid_at)+'</td></tr>'));
    $('paymentForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const {error}=await db.from('payments').insert({salon_id:profile.salon_id,customer_id:f.get('customer_id')||null,staff_member_id:f.get('staff_member_id'),appointment_id:f.get('appointment_id')||null,amount:Number(f.get('amount')),method:f.get('method'),notes:f.get('notes')||null,created_by:user.id});if(error)throw error;toast('دریافت ثبت شد و در حسابداری ماهانه محاسبه می‌شود.');payments().catch(fail);};
  }
  function methodFa(m){return ({cash:'نقدی',card:'کارت‌خوان',transfer:'کارت‌به‌کارت',other:'سایر'})[m]||m;}
  async function finance(){
    const range=financeMonthRange(selectedFinanceMonth);
    const start=range.start,nextDate=range.next;
    const [paymentsData,expensesData,team]=await Promise.all([
      db.from('payments').select('*').eq('salon_id',profile.salon_id).gte('paid_at',range.startISO).lt('paid_at',range.nextISO).order('paid_at',{ascending:false}),
      db.from('financial_entries').select('*').eq('salon_id',profile.salon_id).eq('entry_type','expense').gte('entry_date',start).lt('entry_date',nextDate).order('entry_date',{ascending:false}),
      db.from('salon_staff').select('id,full_name,job_title').eq('salon_id',profile.salon_id).eq('is_active',true).order('full_name')
    ]);
    [paymentsData,expensesData,team].forEach(x=>{if(x.error)throw x.error;});
    const paymentsRows=paymentsData.data||[],expenses=expensesData.data||[],staff=team.data||[];
    const income=paymentsRows.reduce((n,x)=>n+Number(x.amount),0);
    const materials=expenses.filter(x=>x.category==='materials').reduce((n,x)=>n+Number(x.amount),0);
    const other=expenses.filter(x=>x.category==='other').reduce((n,x)=>n+Number(x.amount),0);
    const byStaff=staff.map(s=>{const amount=paymentsRows.filter(x=>x.staff_member_id===s.id).reduce((n,x)=>n+Number(x.amount),0);return Object.assign({},s,{income:amount,commission:amount*.30});}).filter(x=>x.income>0);
    const commission=byStaff.reduce((n,x)=>n+x.commission,0),profit=income-materials-other-commission;
    const expenseForm=formPanel('ثبت خرید متریال یا هزینه','expenseEntryForm','<div class="field"><label>نوع هزینه<select name="category"><option value="materials">خرید وسایل و متریال</option><option value="other">سایر هزینه‌ها</option></select></label></div>'+formField('مبلغ (تومان)','amount','number',true,'min="1" step="1000"')+formField('تاریخ شمسی پرداخت','entry_date','text',true,'inputmode="numeric" placeholder="۱۴۰۵/۰۹/۲۷" pattern="[0-9۰-۹]{4}[/\\-][0-9۰-۹]{1,2}[/\\-][0-9۰-۹]{1,2}"')+formField('شرح خرید یا هزینه','description','text',false,'placeholder="نام کالا یا توضیح هزینه"'),'ثبت هزینه');
    const staffRows=byStaff.map(s=>'<tr><td>'+escapeHtml(s.full_name)+'</td><td>'+money(s.income)+'</td><td>۳۰٪</td><td>'+money(s.commission)+'</td><td>'+money(s.income-s.commission)+'</td></tr>');
    const paymentRows=paymentsRows.map(x=>'<tr><td>'+faDate(x.paid_at)+'</td><td>درآمد خدمات</td><td>'+escapeHtml(staff.find(s=>s.id===x.staff_member_id)?.full_name||'نامشخص')+'</td><td>'+escapeHtml(x.notes||'—')+'</td><td>'+money(x.amount)+'</td></tr>');
    const expenseRows=expenses.map(x=>'<tr><td>'+jalaliDateString(x.entry_date)+'</td><td>'+(x.category==='materials'?'خرید متریال':'سایر هزینه')+'</td><td>—</td><td>'+escapeHtml(x.description||'—')+'</td><td>'+money(x.amount)+'</td></tr>');
    $('financePage').innerHTML='<div class="finance-toolbar"><label>گزارش ماهانه (هجری شمسی) <input id="financeMonth" type="text" inputmode="numeric" placeholder="۱۴۰۵/۰۹" value="'+escapeHtml(selectedFinanceMonth)+'"></label><span class="hint">ماه را به صورت سال/ماه شمسی وارد کنید. درآمد از پرداخت‌ها خوانده می‌شود و کمیسیون هر نفر ۳۰٪ است.</span></div><div class="finance-stats"><div class="stat"><small>کل درآمد خدمات</small><strong>'+money(income)+'</strong></div><div class="stat"><small>خرید وسایل و متریال</small><strong>'+money(materials)+'</strong></div><div class="stat"><small>سایر هزینه‌ها</small><strong>'+money(other)+'</strong></div><div class="stat"><small>کمیسیون کارکنان · ۳۰٪</small><strong>'+money(commission)+'</strong></div><div class="stat profit-stat"><small>سود خالص پس از کمیسیون</small><strong>'+money(profit)+'</strong></div></div>'+expenseForm+tablePanel('محاسبه کمیسیون کارکنان',['نام کارمند','درآمد خدمات','درصد','کمیسیون','سهم پس از کمیسیون'],staffRows,'برای این ماه درآمدی به نام کارکنان ثبت نشده است.')+tablePanel('گردش مالی ماه شمسی انتخاب‌شده',['تاریخ','نوع','کارمند','شرح','مبلغ'],paymentRows.concat(expenseRows),'برای این ماه هنوز درآمد یا هزینه‌ای ثبت نشده است.');
    $('financeMonth').onchange=e=>{try{const normalized=e.target.value.replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace('-','/');financeMonthRange(normalized);selectedFinanceMonth=normalized;finance().catch(fail);}catch(err){toast(err.message);e.target.value=selectedFinanceMonth;}};
    $('expenseEntryForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{const raw=String(f.get('entry_date')||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/-/g,'/');const m=raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);if(!m)throw new Error('تاریخ را به شکل سال/ماه/روز شمسی وارد کنید؛ نمونه: ۱۴۰۵/۰۹/۲۷');const gregorianDate=jalaliToGregorian(Number(m[1]),Number(m[2]),Number(m[3]));const {error}=await db.from('financial_entries').insert({salon_id:profile.salon_id,entry_type:'expense',category:f.get('category'),amount:Number(f.get('amount')),entry_date:gregorianDate,description:f.get('description')||null,created_by:user.id});if(error)throw error;toast('هزینه ثبت شد.');finance().catch(fail);}catch(err){toast(err.message||'ثبت هزینه ناموفق بود.');}};
  }
  async function staff(){
    const {data,error}=await db.from('profiles').select('id,full_name,username,role,job_title,is_active,created_at').eq('salon_id',profile.salon_id).order('created_at');
    if(error)throw error;
    const teamRoles={'آرزو آشوری':'سالن‌دار ارشد','زهرا بهرامی':'لاین رنگ','فاطی بهرامی':'لاین ناخن','رویا شاهمحمدی':'لاین بافت'};
    const cards=data.map((x,i)=>{
      const title=teamRoles[x.full_name]||x.job_title||(x.role==='owner'?'مدیر سالن':'همکار سالن');
      const initials=x.full_name.trim().split(/\s+/).slice(0,2).map(v=>v[0]||'').join('');
      const action=x.role==='staff'
        ? '<button class="btn '+(x.is_active?'danger':'primary')+' staff-status-btn" type="button" data-staff-id="'+escapeHtml(x.id)+'" data-active="'+String(x.is_active)+'">'+(x.is_active?'غیرفعال کردن حساب':'فعال‌سازی حساب')+'</button>'
        : '<small class="muted">حساب مدیر</small>';
      return '<article class="staff-card"><div class="staff-avatar">'+escapeHtml(initials)+'</div><div class="staff-info"><h4>'+escapeHtml(x.full_name)+'</h4><p>'+escapeHtml(title)+'</p><small class="muted">'+(x.username?'@'+escapeHtml(x.username):'مدیر سامانه')+'</small><br><span class="status '+(x.is_active?'completed':'cancelled')+'">'+(x.is_active?'فعال':'غیرفعال')+'</span><div class="staff-status-action">'+action+'</div></div><div class="staff-number">'+String(i+1).padStart(2,'0')+'</div></article>';
    }).join('');
    const hoursStaffResult=await db.from('salon_staff').select('id,full_name').eq('salon_id',profile.salon_id).eq('is_active',true).order('full_name');if(hoursStaffResult.error)throw hoursStaffResult.error;const hoursStaffOptions=(hoursStaffResult.data||[]).map(x=>({id:x.id,label:x.full_name}));
    $('staffPage').innerHTML='<section class="team-hero"><div><span class="eyebrow">VIDA BEAUTY SALON · OUR TEAM</span><h3>تیم حرفه‌ای ویدا</h3><p>همراهی تخصص، ظرافت و زیبایی در هر خدمت</p></div><div class="team-seal">V</div></section><div class="staff-grid">'+(cards||'<div class="panel empty">هنوز عضوی برای نمایش ثبت نشده است.</div>')+'</div><div class="panel invite-panel"><h3>برنامه کاری و ساعات حضور متخصصان</h3><p class="hint">ساعت‌های ثبت‌شده در این بخش مبنای نمایش زمان‌های آزاد به مشتریان است. ساعت پیش‌فرض اعضای تیم ۰۹ تا ۱۸ است.</p><form id="workingHoursForm" class="form-grid">'+selectField('متخصص','staff_id',hoursStaffOptions)+ '<div class="field"><label>روز هفته<select name="weekday"><option value="0">یکشنبه</option><option value="1">دوشنبه</option><option value="2">سه‌شنبه</option><option value="3">چهارشنبه</option><option value="4">پنجشنبه</option><option value="5">جمعه</option><option value="6">شنبه</option></select></label></div>'+formField('شروع کار','start_time','time')+formField('پایان کار','end_time','time')+'<div class="field"><label><input type="checkbox" name="is_working" checked> این روز کاری است</label></div><div class="field full-row"><button class="btn primary" type="submit">ذخیره برنامه کاری</button></div></form><p id="workingHoursMessage" class="hint"></p></div><div class="panel invite-panel"><h3>دعوت کارمند جدید</h3><p class="hint">مدیر یک کد یک‌بارمصرف با اعتبار ۴۸ ساعت می‌سازد و آن را فقط در اختیار کارمند موردنظر قرار می‌دهد.</p><button id="createInviteBtn" class="btn primary" type="button">ساخت کد ثبت‌نام</button><div id="inviteResult" class="invite-result hidden"></div></div>';
    const whForm=$('workingHoursForm');whForm.onsubmit=async e=>{e.preventDefault();const v=new FormData(whForm);const payload={salon_id:profile.salon_id,staff_id:v.get('staff_id'),weekday:Number(v.get('weekday')),start_time:v.get('start_time'),end_time:v.get('end_time'),is_working:v.get('is_working')==='on'};if(!payload.staff_id||!payload.start_time||!payload.end_time||payload.end_time<=payload.start_time){$('workingHoursMessage').textContent='متخصص و بازه زمانی معتبر را انتخاب کنید.';return;}const r=await db.from('staff_working_hours').upsert(payload,{onConflict:'staff_id,weekday'});if(r.error){$('workingHoursMessage').textContent=r.error.message;return;}$('workingHoursMessage').textContent='برنامه کاری ذخیره شد؛ ساعت‌های آزاد مشتری بر اساس این برنامه محاسبه می‌شوند.';whForm.reset();};
    document.querySelectorAll('.staff-status-btn').forEach(button=>{
      button.onclick=async()=>{
        const staffId=button.dataset.staffId;
        const nextActive=button.dataset.active!=='true';
        const action=nextActive?'فعال شود':'غیرفعال شود';
        if(!confirm('حساب این کارمند '+action+'؟'))return;
        button.disabled=true;
        const oldText=button.textContent;
        button.textContent='در حال ذخیره...';
        try{
          const {data:result,error:invokeError}=await db.functions.invoke('set-staff-status',{body:{staff_id:staffId,is_active:nextActive}});
          if(invokeError)throw invokeError;
          if(result?.error)throw new Error(result.error);
          toast(nextActive?'حساب کارمند فعال شد.':'حساب کارمند غیرفعال شد.');
          await staff();
        }catch(err){
          toast(err.message||'تغییر وضعیت حساب انجام نشد.');
          button.disabled=false;
          button.textContent=oldText;
        }
      };
    });
    $('createInviteBtn').onclick=async()=>{
      const b=$('createInviteBtn');b.disabled=true;b.textContent='در حال ساخت کد...';
      try{
        const {data,error}=await db.functions.invoke('create-staff-invite',{body:{}});
        if(error)throw error;if(data?.error)throw new Error(data.error);
        $('inviteResult').classList.remove('hidden');
        $('inviteResult').innerHTML='<p>کد ثبت‌نام (فقط یک‌بار قابل استفاده):</p><strong dir="ltr">'+escapeHtml(data.code)+'</strong><p class="hint">اعتبار کد: ۴۸ ساعت</p><button id="copyInviteBtn" class="btn ghost" type="button">کپی کد</button>';
        $('copyInviteBtn').onclick=async()=>{await navigator.clipboard.writeText(data.code);toast('کد کپی شد.');};
      }catch(err){toast(err.message||'ساخت کد انجام نشد.');}
      finally{b.disabled=false;b.textContent='ساخت کد ثبت‌نام';}
    };
  }
  async function profilePage(){
    const currentAvatar=profile.avatar_url||'';
    $('profilePage').innerHTML=`<div class="profile-layout"><section class="panel profile-card"><div class="profile-photo-wrap"><img id="profilePhotoPreview" src="${escapeHtml(currentAvatar)}" class="${currentAvatar?'':'hidden'}" alt="عکس پروفایل"><div id="profilePhotoFallback" class="profile-photo-fallback ${currentAvatar?'hidden':''}">${escapeHtml((profile.full_name||'K').trim().slice(0,1))}</div></div><h3>${escapeHtml(profile.full_name)}</h3><p class="hint">${profile.role==='owner'?'مدیر سالن':'کارمند سالن'} · ${escapeHtml(profile.job_title||'')}</p><label class="btn ghost profile-file-label" for="profilePhotoFile">انتخاب عکس پروفایل</label><input id="profilePhotoFile" class="hidden" type="file" accept="image/png,image/jpeg,image/webp"><button id="uploadProfilePhoto" class="btn primary full" type="button" disabled>ذخیره عکس</button><p id="profilePhotoMessage" class="hint">فرمت مجاز: JPG، PNG یا WEBP · حداکثر ۳ مگابایت</p></section><section class="panel profile-details"><h3>اطلاعات حساب</h3><div class="profile-detail-row"><span>نام کامل</span><strong>${escapeHtml(managerDisplayName())}</strong></div><div class="profile-detail-row"><span>نام کاربری</span><strong dir="ltr">${escapeHtml(profile.role==='owner'?'AREZOOASHORII':(profile.username||'—'))}</strong></div><div class="profile-detail-row"><span>نقش</span><strong>${profile.role==='owner'?'مدیر سالن':'کارمند سالن'}</strong></div><div class="profile-logout"><p class="hint">برای پایان دادن به نشست فعلی، از دکمه زیر استفاده کن.</p><button id="profileLogoutBtn" class="btn danger full" type="button">↪ خروج از حساب کاربری</button></div></section></div>`;
    const fileInput=$('profilePhotoFile'),preview=$('profilePhotoPreview'),fallback=$('profilePhotoFallback'),upload=$('uploadProfilePhoto'),message=$('profilePhotoMessage');
    let selectedFile=null,previewUrl=null;
    fileInput.onchange=()=>{selectedFile=fileInput.files?.[0]||null;if(previewUrl)URL.revokeObjectURL(previewUrl);if(!selectedFile){upload.disabled=true;return;}if(!['image/jpeg','image/png','image/webp'].includes(selectedFile.type)||selectedFile.size>3*1024*1024){selectedFile=null;fileInput.value='';upload.disabled=true;message.textContent='فقط تصویر JPG، PNG یا WEBP تا حجم ۳ مگابایت مجاز است.';return;}previewUrl=URL.createObjectURL(selectedFile);preview.src=previewUrl;preview.classList.remove('hidden');fallback.classList.add('hidden');upload.disabled=false;message.textContent='عکس انتخاب شد؛ برای ثبت، دکمه ذخیره عکس را بزن.';};
    upload.onclick=async()=>{if(!selectedFile)return;upload.disabled=true;upload.textContent='در حال بارگذاری...';try{const ext=selectedFile.type==='image/png'?'png':selectedFile.type==='image/webp'?'webp':'jpg';const path=user.id+'/profile-avatar-'+Date.now()+'.'+ext;const {error:upErr}=await db.storage.from('vida-avatars').upload(path,selectedFile,{upsert:false,contentType:selectedFile.type,cacheControl:'3600'});if(upErr)throw upErr;const {data}=db.storage.from('vida-avatars').getPublicUrl(path);const avatarUrl=data.publicUrl;const {data:saved,error:saveErr}=await db.from('profiles').update({avatar_url:avatarUrl}).eq('id',user.id).select('avatar_url').single();if(saveErr)throw saveErr;if(!saved?.avatar_url)throw new Error('عکس بارگذاری شد اما ذخیره نشانی آن در پروفایل تأیید نشد.');profile.avatar_url=saved.avatar_url;paintAvatar(saved.avatar_url);message.textContent='عکس پروفایل با موفقیت ذخیره شد.';toast('عکس پروفایل به‌روزرسانی شد.');}catch(err){message.textContent=err.message||'بارگذاری عکس ناموفق بود.';}finally{upload.disabled=!selectedFile;upload.textContent='ذخیره عکس';}};
    $('profileLogoutBtn').onclick=logout;
  }

  async function showGuest(){
    $('loginView').classList.add('hidden');$('appView').classList.add('hidden');$('guestView').classList.remove('hidden');const host=$('guestContent');
    if(!db){host.innerHTML='<div class="panel">اتصال در حال آماده‌سازی است.</div>';return;}host.innerHTML='<div class="panel">در حال دریافت خدمات و نمونه‌کارها...</div>';
    try{
      const [{data:services,error},{data:portfolio,error:pe},{data:directory,error:de}]=await Promise.all([db.rpc('vida_public_services',{p_salon_slug:'vida-mehran'}),db.from('portfolio_items').select('id,title,image_url,description,materials,brand_names,service_id').eq('is_published',true).order('created_at',{ascending:false}).limit(60),db.rpc('vida_public_service_directory',{p_salon_slug:'vida-mehran'})]);
      if(error)throw error;if(pe)throw pe;if(de)throw de;const list=services||[];const directoryRows=directory||[];const directoryMap=new Map();directoryRows.forEach(x=>{const key=(x.category||'سایر خدمات')+'||'+x.service_name;const current=directoryMap.get(key)||{category:x.category||'سایر خدمات',name:x.service_name,specialists:[],bookable:!!x.is_bookable};if(x.specialist_name&&!current.specialists.includes(x.specialist_name))current.specialists.push(x.specialist_name);current.bookable=current.bookable||!!x.is_bookable;directoryMap.set(key,current);});const directoryGroups=[...new Set([...directoryMap.values()].map(x=>x.category))];const directoryMarkup='<section class="panel guest-directory"><div class="guest-directory-head"><div><h3>فهرست خدمات و متخصصان ویدا</h3><p class="hint">برای اطلاع از قیمت و جزئیات هر خدمت با سالن تماس بگیرید.</p></div><a class="btn primary" href="tel:09183465882">تماس برای استعلام قیمت · 09183465882</a></div>'+(directoryGroups.length?directoryGroups.map(cat=>'<div class="guest-directory-group"><h4>'+escapeHtml(cat)+'</h4><div class="guest-directory-grid">'+[...directoryMap.values()].filter(x=>x.category===cat).map(x=>'<article class="guest-directory-item"><b>'+escapeHtml(x.name)+'</b><span>متخصص: '+escapeHtml(x.specialists.join('، ')||'با هماهنگی سالن')+'</span><small>'+(x.bookable?'قابل رزرو آنلاین':'جهت قیمت و هماهنگی تماس بگیرید')+'</small></article>').join('')+'</div></div>').join(''):'<p class="empty">در حال حاضر فهرست خدمات ثبت نشده است.</p>')+'</section>';const groups=[...new Set(list.map(x=>x.category||'سایر خدمات'))];const serviceCards=groups.map(cat=>'<section class="service-category"><h4>'+escapeHtml(cat)+'</h4><div class="guest-services">'+list.filter(x=>(x.category||'سایر خدمات')===cat).map(x=>'<button type="button" class="guest-service guest-service-choice" data-service="'+escapeHtml(x.id)+'"><b>'+escapeHtml(x.name)+'</b><strong>'+(x.price_text?escapeHtml(x.price_text):(Number(x.price)>0?money(x.price):'قیمت با هماهنگی سالن'))+'</strong><small>'+escapeHtml(x.description||'')+' · '+(x.duration_minutes||'مدت ثبت نشده')+' دقیقه</small><span class="hint">انتخاب خدمت ←</span></button>').join('')+'</div></section>').join('');
      const cards=(portfolio||[]).map(x=>'<article class="portfolio-card"><img src="'+escapeHtml(x.image_url)+'" alt="'+escapeHtml(x.title)+'" loading="lazy"><div class="portfolio-copy"><b>'+escapeHtml(x.title)+'</b><small>'+'نمونه‌کار ویدا'+'</small><p>'+escapeHtml(x.description||'')+'</p><p><strong>متریال:</strong> '+escapeHtml(x.materials||'ثبت نشده')+'</p><p><strong>برند:</strong> '+escapeHtml(x.brand_names||'ثبت نشده')+'</p></div></article>').join('');
      host.innerHTML=directoryMarkup+'<div class="guest-tabs"><button type="button" class="btn primary" data-guest-tab="services">خدمات و رزرو</button><button type="button" class="btn ghost" data-guest-tab="portfolio">نمونه‌کارها و متریال</button></div><section id="guestServicesPanel"><div class="panel"><h3>خدمات سالن ویدا</h3><div class="guest-services">'+serviceCards+'</div></div><div class="panel guest-booking"><h3>رزرو نوبت</h3><p class="hint">خدمت، متخصص، روز و یکی از ساعت‌های آزاد را انتخاب کنید. درخواست نهایی برای تأیید مدیر ارسال می‌شود.</p><form id="guestBookingForm" class="form-grid"><div class="field"><label>نام و نام خانوادگی<input name="customer_name" required minlength="2" maxlength="100"></label></div><div class="field"><label>شماره تماس<input name="phone" type="tel" required inputmode="tel" placeholder="09xxxxxxxxx"></label></div><div class="field"><label>خدمت<select name="service_id" required><option value="">انتخاب خدمت</option>'+list.map(x=>'<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.name)+' · '+(Number(x.price)>0?money(x.price):'قیمت با هماهنگی')+' · '+(x.duration_minutes||'؟')+' دقیقه</option>').join('')+'</select></label></div><div class="field"><label>متخصص<select name="staff_id" required disabled><option value="">ابتدا خدمت را انتخاب کنید</option></select></label></div><div class="field"><label>تاریخ شمسی<input name="jalali_date" required inputmode="numeric" placeholder="۱۴۰۵/۱۰/۰۵"></label></div><div class="field"><label>ساعت آزاد<select name="slot" required disabled><option value="">ابتدا تاریخ را انتخاب کنید</option></select></label></div><div class="field full-row"><button class="btn ghost" id="findSlotsBtn" type="button">نمایش ساعت‌های خالی</button><button class="btn primary" type="submit">ارسال درخواست رزرو</button></div></form><p id="guestBookingMessage" class="hint"></p></div></section><section id="guestPortfolioPanel" class="hidden"><div class="panel"><h3>نمونه‌کارها و متریال مصرفی</h3></div><div class="portfolio-grid">'+(cards||'<div class="panel empty">نمونه‌کاری ثبت نشده است.</div>')+'</div></section>';
      host.querySelectorAll('[data-guest-tab]').forEach(b=>b.onclick=()=>{const show=b.dataset.guestTab==='portfolio';$('guestServicesPanel').classList.toggle('hidden',show);$('guestPortfolioPanel').classList.toggle('hidden',!show);host.querySelectorAll('[data-guest-tab]').forEach(x=>x.className='btn '+(x===b?'primary':'ghost'));});
      const form=$('guestBookingForm'),staff=form.elements.staff_id,service=form.elements.service_id,date=form.elements.jalali_date,slot=form.elements.slot;
      host.querySelectorAll('[data-service]').forEach(b=>b.onclick=()=>{service.value=b.dataset.service;service.dispatchEvent(new Event('change'));form.scrollIntoView({behavior:'smooth',block:'center'});});
      service.onchange=async()=>{staff.disabled=true;staff.innerHTML='<option value="">در حال دریافت متخصصان...</option>';slot.disabled=true;slot.innerHTML='<option value="">ابتدا متخصص و تاریخ را انتخاب کنید</option>';if(!service.value)return;const r=await db.rpc('vida_public_staff_for_service',{p_salon_slug:'vida-mehran',p_service_id:service.value});if(r.error)throw r.error;staff.innerHTML='<option value="">انتخاب متخصص</option>'+(r.data||[]).map(x=>'<option value="'+x.id+'">'+escapeHtml(x.full_name)+(x.job_title?' · '+escapeHtml(x.job_title):'')+'</option>').join('');staff.disabled=false;};
      $('findSlotsBtn').onclick=async()=>{const n=String(date.value||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)),m=n.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);if(!service.value||!staff.value||!m){$('guestBookingMessage').textContent='خدمت، متخصص و تاریخ شمسی معتبر را انتخاب کنید.';return;}try{const day=jalaliToGregorian(+m[1],+m[2],+m[3]);const r=await db.rpc('vida_available_slots',{p_salon_slug:'vida-mehran',p_service_id:service.value,p_staff_id:staff.value,p_date:day});if(r.error)throw r.error;slot.innerHTML='<option value="">انتخاب ساعت آزاد</option>'+(r.data||[]).map(x=>'<option value="'+x.slot_start+'">'+new Intl.DateTimeFormat('fa-IR',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tehran'}).format(new Date(x.slot_start))+'</option>').join('');slot.disabled=false;$('guestBookingMessage').textContent=r.data?.length?'ساعت‌های آزاد نمایش داده شد.':'برای این روز ساعت آزادی ثبت نشده است.';}catch(err){$('guestBookingMessage').textContent=err.message||'دریافت ساعت‌ها ناموفق بود.';}};
      form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('[type=submit]'),v=new FormData(form);if(!v.get('slot')){$('guestBookingMessage').textContent='ابتدا ساعت آزاد را انتخاب کنید.';return;}button.disabled=true;button.textContent='در حال ثبت...';try{const {data:id,error:be}=await db.rpc('vida_guest_booking',{p_salon_slug:'vida-mehran',p_customer_name:String(v.get('customer_name')).trim(),p_phone:String(v.get('phone')).trim().replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)),p_service_id:v.get('service_id'),p_staff_id:v.get('staff_id'),p_starts_at:v.get('slot')});if(be)throw be;$('guestBookingMessage').textContent='درخواست شما با شماره پیگیری '+id+' ثبت شد. پس از تأیید مدیر، نوبت قطعی می‌شود.';form.reset();staff.disabled=true;slot.disabled=true;}catch(err){$('guestBookingMessage').textContent=err.message||'ثبت درخواست ناموفق بود.';}finally{button.disabled=false;button.textContent='ارسال درخواست رزرو';}};
    }catch(err){host.innerHTML='<div class="panel error">'+escapeHtml(err.message||'دریافت اطلاعات ناموفق بود.')+'</div>';}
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
    // Bind login submit before any network request so the browser never reloads
    // the page and clears the entered credentials while the SDK is loading.
    $('loginForm').addEventListener('submit',async e=>{
      window.__kaspinoLoginHandled = true;
      e.preventDefault();
      const form=e.currentTarget;
      const b=e.submitter||form.querySelector('button[type="submit"]');
      $('loginError').textContent='';
      if(!db){$('loginError').textContent='اتصال هنوز آماده نشده است. چند ثانیه صبر کنید و دوباره بزنید.';return;}
      if(b){b.disabled=true;b.textContent='در حال ورود...';}
      try{await login($('loginUsername').value,$('loginPassword').value);}
      catch(err){$('loginError').textContent=err.message||'ورود ناموفق بود.';}
      finally{if(b){b.disabled=false;b.textContent='ورود به پنل';}}
    });
    // Make the lower login controls responsive immediately, even while the online SDK is loading.
    $('showRegisterBtn').onclick=()=>{$('loginForm').classList.add('hidden');$('forgotPasswordBtn').classList.add('hidden');$('showRegisterBtn').classList.add('hidden');$('registerStaffForm').classList.remove('hidden');$('loginError').textContent='';};
    $('cancelRegisterBtn').onclick=()=>{$('registerStaffForm').classList.add('hidden');$('loginForm').classList.remove('hidden');$('forgotPasswordBtn').classList.remove('hidden');$('showRegisterBtn').classList.remove('hidden');};
    $('forgotPasswordBtn').onclick=async()=>{if(!db){$('loginError').textContent='اتصال هنوز آماده نشده است؛ چند لحظه صبر کنید و دوباره بزنید.';return;}const email=prompt('ایمیل حساب کاربری را وارد کنید:');if(!email)return;const b=$('forgotPasswordBtn');b.disabled=true;try{const {error}=await db.auth.resetPasswordForEmail(email.trim(),{redirectTo:location.origin+location.pathname});if(error)throw error;$('loginError').textContent='اگر ایمیل با حسابی ثبت‌شده باشد، لینک بازیابی ارسال می‌شود.';}catch(err){$('loginError').textContent=err.message||'ارسال لینک بازیابی ناموفق بود.';}finally{b.disabled=false;}};
    $('registerStaffForm').onsubmit=e=>{e.preventDefault();$('registerError').textContent=db?'در حال آماده‌سازی فرم ثبت‌نام...':'اتصال هنوز آماده نشده است؛ چند لحظه صبر کنید و دوباره تلاش کنید.';};
    $('loginError').textContent='در حال آماده‌سازی اتصال امن...';
    if(!cfg.supabaseUrl || !cfg.supabasePublishableKey){$('loginError').textContent='تنظیمات اتصال داخل صفحه پیدا نشد. نسخه سایت را به‌روزرسانی کنید.';return;}
    try{await loadSupabaseSdk();}catch(error){$('loginError').textContent=error.message;return;}
    try{
      if(localStorage.getItem(REMEMBER_KEY)!=='1'){localStorage.removeItem(AUTH_KEY);sessionStorage.removeItem(AUTH_KEY);}
      $('rememberMe').checked=localStorage.getItem(REMEMBER_KEY)==='1';
      db=window.supabase.createClient(cfg.supabaseUrl,cfg.supabasePublishableKey,{auth:{storage:authStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    }catch(error){$('loginError').textContent='ساخت اتصال به پایگاه داده ناموفق بود. تنظیمات اتصال را بررسی کنید.';console.error(error);return;}
    $('loginError').textContent='';
    // Login handler is attached at the start of init, before network loading.
    $('forgotPasswordBtn').onclick=async()=>{const email=prompt('ایمیل حساب کاربری را وارد کنید:');if(!email)return;const b=$('forgotPasswordBtn');b.disabled=true;try{const {error}=await db.auth.resetPasswordForEmail(email.trim(),{redirectTo:location.origin+location.pathname});if(error)throw error;$('loginError').textContent='اگر ایمیل با حسابی ثبت‌شده باشد، لینک بازیابی ارسال می‌شود.';}catch(err){$('loginError').textContent=err.message||'ارسال لینک بازیابی ناموفق بود.';}finally{b.disabled=false;}};
    $('passwordUpdateView').onsubmit=async e=>{e.preventDefault();const password=$('newPassword').value;if(password.length<8){$('passwordUpdateError').textContent='رمز جدید باید حداقل ۸ کاراکتر باشد.';return;}const {error}=await db.auth.updateUser({password});if(error){$('passwordUpdateError').textContent=error.message;return;}await db.auth.signOut({scope:'local'});$('passwordUpdateView').classList.add('hidden');$('loginForm').classList.remove('hidden');$('forgotPasswordBtn').classList.remove('hidden');$('showRegisterBtn').classList.remove('hidden');$('loginError').textContent='رمز عبور تغییر کرد. اکنون وارد شوید.';};
    $('showRegisterBtn').onclick=()=>{$('loginForm').classList.add('hidden');$('forgotPasswordBtn').classList.add('hidden');$('showRegisterBtn').classList.add('hidden');$('registerStaffForm').classList.remove('hidden');$('loginError').textContent='';};
    $('cancelRegisterBtn').onclick=()=>{$('registerStaffForm').classList.add('hidden');$('loginForm').classList.remove('hidden');$('forgotPasswordBtn').classList.remove('hidden');$('showRegisterBtn').classList.remove('hidden');};
    $('registerStaffForm').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),values=Object.fromEntries(new FormData(form).entries());if(values.password!==values.password_confirm){$('registerError').textContent='رمز عبور و تکرار آن یکسان نیستند.';return;}if(values.password.length<8){$('registerError').textContent='رمز عبور باید حداقل ۸ کاراکتر باشد.';return;}delete values.password_confirm;button.disabled=true;button.textContent='در حال ساخت حساب...';$('registerError').textContent='';try{const {data,error}=await db.functions.invoke('register-staff',{body:values});if(error){const detail=error.context?.body?.error||error.message;throw new Error(detail||'ساخت حساب انجام نشد.');}if(data?.error)throw new Error(data.error);form.reset();form.classList.add('hidden');$('loginForm').classList.remove('hidden');$('forgotPasswordBtn').classList.remove('hidden');$('showRegisterBtn').classList.remove('hidden');$('loginError').textContent='حساب کارمند با موفقیت ساخته شد. کارمند می‌تواند با نام کاربری و رمز عبور وارد شود.';}catch(err){$('registerError').textContent=err.message||'ثبت‌نام انجام نشد.';}finally{button.disabled=false;button.textContent='ساخت حساب کارمند';}};
    $('logoutBtn').onclick=logout;$('topLogoutBtn').onclick=e=>{e.preventDefault();e.stopPropagation();logout();};$('topLogoutBtn').hidden=false;$('topLogoutBtn').style.display='inline-flex';$('topUserProfile').onclick=()=>navigate('profile');$('topUserProfile').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();navigate('profile');}};
    $('mainNav').querySelectorAll('[data-tab]').forEach(b=>{b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();navigate(b.dataset.tab);});});
    $('appView').addEventListener('click',e=>{const target=e.target.closest('[data-go]');if(!target||!$('appView').contains(target))return;const tab=target.dataset.go;if(tab&&titles[tab]){e.preventDefault();navigate(tab);}});
    $('menuToggle').onclick=()=>$('sidebar').classList.toggle('open');$('guestAccessBtn').onclick=()=>{history.pushState({kaspinoGuest:true},'',location.pathname+location.search+'#guest');showGuest();};$('guestBackBtn').onclick=()=>{$('guestView').classList.add('hidden');$('loginView').classList.remove('hidden');};window.addEventListener('popstate',event=>{if(!$('guestView').classList.contains('hidden')){$('guestView').classList.add('hidden');$('loginView').classList.remove('hidden');history.pushState({kaspinoGuard:true},'',location.pathname+location.search);}else if(!$('appView').classList.contains('hidden')){if(event.state?.kaspinoTab)navigate(event.state.kaspinoTab,false);else{history.pushState({kaspinoGuard:true},'',location.pathname+location.search+location.hash);if(activeTab!=='dashboard')navigate('dashboard',false);}}});
    db.auth.onAuthStateChange((event,session)=>{if(event==='PASSWORD_RECOVERY'||(event==='SIGNED_IN'&&location.hash.includes('type=invite'))){passwordRecovery=true;$('appView').classList.add('hidden');$('loginView').classList.remove('hidden');$('loginForm').classList.add('hidden');$('forgotPasswordBtn').classList.add('hidden');$('showRegisterBtn').classList.add('hidden');$('passwordUpdateView').classList.remove('hidden');}if(event==='SIGNED_OUT'||(!session&&loggingOut)){$('appView').classList.add('hidden');$('loginView').classList.remove('hidden');user=null;profile=null;salon=null;}});
    const {data,error}=await db.auth.getSession();
    if(error){$('loginError').textContent='برقراری ارتباط با پایگاه داده ناموفق بود: '+error.message;return;}
    if(data.session&&!passwordRecovery){
      if(new URLSearchParams(location.search).get('welcome')==='1'){
        passwordRecovery=true;$('appView').classList.add('hidden');$('loginView').classList.remove('hidden');$('loginForm').classList.add('hidden');$('forgotPasswordBtn').classList.add('hidden');$('showRegisterBtn').classList.add('hidden');$('passwordUpdateView').classList.remove('hidden');
      }else{
        user=data.session.user;try{await getProfile();if(profile.is_active)showApp();else await logout();}catch(e){await db.auth.signOut();$('loginError').textContent='حساب شما در فهرست کاربران فعال سالن پیدا نشد. با مدیر سامانه تماس بگیرید.';}
      }
    }
  }

  const startKaspino = () => {
    init().catch((error) => {
      console.error('KASPINO initialization failed:', error);
      const message = $('loginError');
      if (message) message.textContent = error?.message || 'راه‌اندازی برنامه ناموفق بود. صفحه را دوباره بارگذاری کنید.';
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startKaspino, { once: true });
  } else {
    startKaspino();
  }
})();
