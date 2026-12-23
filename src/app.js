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
  const LOGOUT_KEY = 'kaspino-explicitly-logged-out';
  const AUTH_KEY = 'sb-fwwsctovexpinidemszy-auth-token';
  const authStorage = {
    getItem: key => localStorage.getItem(key) || sessionStorage.getItem(key),
    setItem: (key, value) => {
      localStorage.setItem(REMEMBER_KEY,'1');
      localStorage.setItem(key,value);
      sessionStorage.removeItem(key);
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
  function showApp(){ $('loginView').classList.add('hidden');$('guestView')?.classList.add('hidden');$('appView').classList.remove('hidden');try{if('serviceWorker' in navigator)navigator.serviceWorker.register('./service-worker.js',{scope:'./'}).catch(err=>console.warn('PWA service worker:',err));}catch(_){}const headerExit=$('topLogoutBtn');if(headerExit){headerExit.hidden=false;headerExit.style.display='inline-flex';headerExit.onclick=e=>{e.preventDefault();e.stopPropagation();logout();};headerExit.setAttribute('aria-label','خروج از حساب کاربری');} $('sideUserName').textContent=managerDisplayName();$('topUserName').textContent=managerDisplayName();$('sideUserRole').textContent=profile.role==='owner'?'مدیر سالن':'کارمند سالن';paintAvatar(profile.avatar_url);document.querySelectorAll('.owner-only').forEach(el=>el.classList.toggle('hidden',profile.role!=='owner'));if(profile.role==='owner'&&!managerNotificationChannel){managerNotificationChannel=db.channel('vida-manager-notifications').on('postgres_changes',{event:'INSERT',schema:'public',table:'manager_notifications',filter:'salon_id=eq.'+profile.salon_id},payload=>{toast(payload.new?.message||'اعلان جدید مدیر');if(activeTab==='dashboard')dashboard().catch(fail);}).subscribe();}navigate('dashboard');if(profile.role==='staff')setupStaffNotifications(); }
  async function login(username,password){localStorage.removeItem(LOGOUT_KEY);loggingOut=false;const normalized=String(username||'').trim().toLowerCase();let data;if(normalized===MANAGER_USERNAME||normalized===MANAGER_EMAIL){const result=await db.auth.signInWithPassword({email:MANAGER_EMAIL,password});if(result.error)throw result.error;data=result.data;}else if(normalized.includes('@')){const result=await db.auth.signInWithPassword({email:normalized,password});if(result.error)throw result.error;data=result.data;}else{const result=await db.functions.invoke('staff-login',{body:{username:normalized,password}});if(result.error)throw result.error;if(result.data?.error)throw new Error(result.data.error);if(!result.data?.access_token||!result.data?.refresh_token)throw new Error('پاسخ ورود معتبر نیست.');const session=await db.auth.setSession({access_token:result.data.access_token,refresh_token:result.data.refresh_token});if(session.error)throw session.error;data=session.data;}user=data.user||data.session?.user;await getProfile();if(profile.role==='staff'){const note=await db.from('manager_notifications').insert({salon_id:profile.salon_id,actor_id:user.id,actor_name:profile.full_name,event_type:'staff_login',message:'ورود کارمند: '+profile.full_name,details:{username:profile.username||null}});if(note.error)console.warn('Staff login notification:',note.error.message);}if(!profile.is_active){await db.auth.signOut({scope:'local'});throw new Error('حساب کاربری شما غیرفعال است.');}showApp();}
  async function logout(){
    loggingOut=true;
    // Persist an explicit logout choice so a restored Supabase session cannot reopen the panel on reload.
    try{localStorage.setItem(LOGOUT_KEY,'1');}catch(_){}
    if(staffNotificationChannel){try{await db.removeChannel(staffNotificationChannel);}catch(_){}staffNotificationChannel=null;}
    user=null;profile=null;salon=null;
    $('appView').classList.add('hidden');$('loginView').classList.remove('hidden');$('loginPassword').value='';
    const b=$('logoutBtn');if(b){b.disabled=true;b.textContent='در حال خروج...';}
    try{const {error}=await db.auth.signOut({scope:'local'});if(error)throw error;}
    catch(error){console.error('Local sign-out:',error);authStorage.removeItem('sb-fwwsctovexpinidemszy-auth-token');}
    finally{if(b){b.disabled=false;b.textContent='↪ خروج از حساب';}}
  }
  function navigate(tab,push=true){if(!profile)return;if((tab==='payments'||tab==='staff'||tab==='finance')&&profile.role!=='owner')return;activeTab=tab;if(push){try{history.pushState({kaspinoTab:tab},'',location.pathname+location.search+'#'+tab);}catch(_){}}$('pageTitle').textContent=titles[tab];document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));document.querySelectorAll('.lux-menu-card').forEach(b=>b.classList.toggle('active',b.dataset.go===tab));document.querySelectorAll('.page').forEach(p=>p.classList.add('hidden'));$(tab+'Page').classList.remove('hidden');const quickMenu=document.querySelector('.lux-menu-shell');if(quickMenu)quickMenu.classList.toggle('hidden',tab!=='dashboard');$('sidebar').classList.remove('open');window.scrollTo({top:0,behavior:'smooth'});loadTab(tab).catch(fail);}
  async function loadTab(tab){if(tab==='dashboard')return dashboard();if(tab==='appointments')return appointments();if(tab==='customers')return customers();if(tab==='services')return services();if(tab==='portfolio')return portfolio();if(tab==='payments')return payments();if(tab==='staff')return staff();if(tab==='finance')return finance();if(tab==='profile')return profilePage();}
  async function dashboard(){const today=new Date();today.setHours(0,0,0,0);const tomorrow=new Date(today);tomorrow.setDate(tomorrow.getDate()+1);const [a,c,s,p,n,g]=await Promise.all([db.from('appointments').select('id,status,starts_at').gte('starts_at',today.toISOString()).lt('starts_at',tomorrow.toISOString()),db.from('customers').select('id',{count:'exact',head:true}),db.from('services').select('id',{count:'exact',head:true}),profile.role==='owner'?db.from('payments').select('amount').gte('paid_at',today.toISOString()).lt('paid_at',tomorrow.toISOString()):Promise.resolve({data:[]}),profile.role==='owner'?db.from('manager_notifications').select('*').order('created_at',{ascending:false}).limit(10):Promise.resolve({data:[]}),profile.role==='owner'?db.from('guest_booking_requests').select('*,salon_staff(full_name)').order('created_at',{ascending:false}).limit(10):Promise.resolve({data:[]})]);[a,c,s,p,n,g].forEach(x=>{if(x.error)throw x.error});const rev=(p.data||[]).reduce((n,x)=>n+Number(x.amount),0);const upcoming=(a.data||[]).filter(x=>!['cancelled','no_show'].includes(x.status)).length;$('dashboardPage').innerHTML=`<div class="welcome"><h3>خوش آمدید، ${escapeHtml(managerDisplayName())} 🌷</h3><p>${escapeHtml(salon.name)} · ${escapeHtml(salon.address||'')} · پنل ${profile.role==='owner'?'مدیریت':'کارکنان'}</p></div><div class="stats"><div class="stat" data-go="appointments"><span class="stat-icon">◷</span><small>نوبت‌های امروز</small><strong>${money(upcoming).replace(' تومان','')}</strong></div><div class="stat" data-go="customers"><span class="stat-icon">♙</span><small>تعداد مشتریان</small><strong>${money(c.count||0).replace(' تومان','')}</strong></div><div class="stat" data-go="services"><span class="stat-icon">✧</span><small>خدمات فعال</small><strong>${money(s.count||0).replace(' تومان','')}</strong></div><div class="stat" data-go="payments"><span class="stat-icon">ت</span><small>دریافتی امروز ${profile.role==='owner'?'':'(ویژه مدیر)'}</small><strong>${profile.role==='owner'?money(rev):'—'}</strong></div></div><div class="panel-grid"><div class="panel"><h3>دسترسی سریع</h3><p class="hint">از منوی کناری برای ثبت نوبت، افزودن مشتری و مشاهده خدمات استفاده کنید. اطلاعات به‌صورت آنلاین در پایگاه داده سالن ذخیره می‌شود.</p><div class="inline-tools"><button class="btn primary" data-go="appointments">ثبت نوبت جدید</button><button class="btn" data-go="customers">افزودن مشتری</button></div></div><div class="panel"><h3>اطلاعات سالن</h3><p class="hint">نام: ${escapeHtml(salon.name)}<br>نشانی: ${escapeHtml(salon.address||'ثبت نشده')}<br>شناسه سالن: ${escapeHtml(salon.slug)}</p></div></div>`;if(profile.role==='owner')$('dashboardPage').innerHTML+=tablePanel('اعلان‌های اخیر مدیر',['رویداد','جزئیات','زمان'],(n.data||[]).map(x=>'<tr><td>'+escapeHtml(x.message)+'</td><td>'+escapeHtml([x.details?.phone?'تماس: '+x.details.phone:'',x.details?.service_name?'خدمت: '+x.details.service_name:'',x.details?.starts_at?'زمان: '+faDate(x.details.starts_at):'',x.details?.job_title?'سمت: '+x.details.job_title:''].filter(Boolean).join(' · ')||'—')+'</td><td>'+faDate(x.created_at)+'</td></tr>'),'اعلان جدیدی ثبت نشده است.');if(profile.role==='owner')$('dashboardPage').innerHTML+=tablePanel('درخواست‌های نوبت مهمان',['مشتری','تماس','خدمت','متخصص','مبلغ','زمان درخواستی','وضعیت','عملیات'],(g.data||[]).map(x=>'<tr><td>'+escapeHtml(x.customer_name)+(x.customer_message?'<small>'+escapeHtml(x.customer_message)+'</small>':'')+'</td><td>'+escapeHtml(x.phone)+'</td><td>'+escapeHtml(x.service_name)+'</td><td>'+escapeHtml(x.salon_staff?.full_name||x.details?.staff_name||'—')+'</td><td>'+money(x.service_price)+'</td><td>'+faDate(x.starts_at)+'</td><td><span class="status '+(x.status==='confirmed'?'completed':x.status==='rejected'?'cancelled':'')+'">'+(x.status==='pending'?'در انتظار بررسی':x.status==='confirmed'?'تأیید شده':'رد شده')+'</span></td><td>'+(x.status==='pending'?'<div class="row-actions"><button class="btn primary small guest-request-confirm" data-id="'+x.id+'">تأیید</button><button class="btn danger small guest-request-reject" data-id="'+x.id+'">رد</button></div>':'—')+'</td></tr>'),'درخواست مهمانی ثبت نشده است.');
    const reviewGuestRequest=async(button,decision)=>{
      const req=(g.data||[]).find(x=>String(x.id)===String(button.dataset.id));
      if(!req||req.status!=='pending'){toast('این درخواست قبلاً بررسی شده یا پیدا نشد.');return;}
      const oldText=button.textContent;
      button.disabled=true;
      button.textContent=decision==='confirmed'?'در حال تأیید...':'در حال رد...';
      try{
        const result=await db.rpc('vida_review_guest_booking',{p_request_id:req.id,p_decision:decision});
        if(result.error)throw result.error;
        if(!result.data||result.data.success!==true)throw new Error(result.data?.message||'سرور وضعیت موفقیت را برنگرداند.');
        toast(decision==='confirmed'?'نوبت تأیید و در تقویم ثبت شد.':'درخواست رزرو رد شد.');
        await dashboard();
        if(activeTab==='appointments')await appointments();
      }catch(err){
        console.error('Guest booking review failed:',err);
        toast((decision==='confirmed'?'خطا در تأیید: ':'خطا در رد درخواست: ')+(err.message||'عملیات انجام نشد'));
        button.disabled=false;
        button.textContent=oldText;
      }
    };
    $('dashboardPage').querySelectorAll('.guest-request-confirm').forEach(button=>{button.onclick=()=>reviewGuestRequest(button,'confirmed');});
    $('dashboardPage').querySelectorAll('.guest-request-reject').forEach(button=>{button.onclick=()=>reviewGuestRequest(button,'rejected');});
    if(profile.role==='staff'){
      const staffLink=await db.from('salon_staff').select('id').eq('salon_id',profile.salon_id).eq('profile_id',user.id).maybeSingle();
      if(staffLink.error)throw staffLink.error;
      let ownRequests=[];
      if(staffLink.data){
        const requests=await db.from('guest_booking_requests').select('id,customer_name,phone,service_name,service_price,starts_at,status,customer_message,terms_accepted_at').eq('salon_id',profile.salon_id).eq('staff_id',staffLink.data.id).order('created_at',{ascending:false}).limit(30);
        if(requests.error)throw requests.error;
        ownRequests=requests.data||[];
      }
      $('dashboardPage').innerHTML+=tablePanel('درخواست‌های رزرو مشتریان',['مشتری','تماس','خدمت','مبلغ','زمان درخواستی','پیام مشتری','توافق‌نامه','وضعیت','عملیات'],ownRequests.map(x=>'<tr><td>'+escapeHtml(x.customer_name)+'</td><td>'+escapeHtml(x.phone)+'</td><td>'+escapeHtml(x.service_name)+'</td><td>'+money(x.service_price)+'</td><td>'+faDate(x.starts_at)+'</td><td>'+escapeHtml(x.customer_message||'—')+'</td><td>'+(x.terms_accepted_at?'تأیید شده':'ثبت نشده')+'</td><td><span class="status '+(x.status==='confirmed'?'completed':x.status==='rejected'?'cancelled':'')+'">'+(x.status==='pending'?'در انتظار بررسی':x.status==='confirmed'?'تأیید شده':'رد شده')+'</span></td><td>'+(x.status==='pending'?'<div class="row-actions"><button type="button" class="btn primary small staff-request-confirm" data-id="'+escapeHtml(x.id)+'">تأیید</button><button type="button" class="btn danger small staff-request-reject" data-id="'+escapeHtml(x.id)+'">رد</button></div>':'—')+'</td></tr>').join(''),'درخواست رزروی برای خدمات شما ثبت نشده است.');
      const reviewOwnRequest=async(btn,decision)=>{
        const req=ownRequests.find(x=>String(x.id)===String(btn.dataset.id));if(!req||req.status!=='pending'){toast('این درخواست قبلاً بررسی شده یا پیدا نشد.');return;}
        const old=btn.textContent;btn.disabled=true;btn.textContent=decision==='confirmed'?'در حال تأیید...':'در حال رد...';
        try{const {data,error}=await db.rpc('vida_review_guest_booking',{p_request_id:req.id,p_decision:decision});if(error)throw error;if(!data?.success)throw new Error(data?.message||'عملیات انجام نشد.');toast(decision==='confirmed'?'درخواست تأیید و نوبت ثبت شد.':'درخواست رد شد.');await dashboard();}
        catch(err){toast((decision==='confirmed'?'خطا در تأیید: ':'خطا در رد: ')+(err.message||'عملیات انجام نشد'));btn.disabled=false;btn.textContent=old;}
      };
      $('dashboardPage').querySelectorAll('.staff-request-confirm').forEach(b=>b.onclick=()=>reviewOwnRequest(b,'confirmed'));
      $('dashboardPage').querySelectorAll('.staff-request-reject').forEach(b=>b.onclick=()=>reviewOwnRequest(b,'rejected'));
    }$('dashboardPage').querySelectorAll('.stat[data-go]').forEach(b=>{b.setAttribute('role','button');b.setAttribute('tabindex','0');b.setAttribute('aria-label','رفتن به '+(titles[b.dataset.go]||'بخش مربوط'));b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();navigate(b.dataset.go);}};});if(profile.role==='staff')addStaffNotificationPrompt();if(profile.role==='owner')await rechargeRemindersPanel();}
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
  async function appointments(){
    const {data:requests,error}=await db.from('guest_booking_requests')
      .select('*,salon_staff(full_name)')
      .eq('salon_id',profile.salon_id)
      .order('created_at',{ascending:false}).limit(150);
    if(error)throw error;
    let myStaffId=null;
    if(profile.role==='staff'){
      const mine=await db.from('salon_staff').select('id').eq('salon_id',profile.salon_id).eq('profile_id',user.id).eq('is_active',true).maybeSingle();
      if(mine.error)throw mine.error;myStaffId=mine.data?.id||null;
    }
    const rows=(requests||[]).map(x=>{
      const pending=x.status==='pending',confirmed=x.status==='confirmed';
      const canReview=pending&&(profile.role==='owner'||(profile.role==='staff'&&myStaffId&&x.staff_id===myStaffId));
      const phone=String(x.phone||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^0-9+]/g,'');
      const message='نوبت شما برای روز '+faDate(x.starts_at)+' رزرو شده است. در صورت تأیید تماس بگیرید. مدیریت سالن زیبایی ویدا';
      const sms=confirmed&&phone?'<button type="button" class="btn ghost small send-booking-sms" data-phone="'+escapeHtml(phone)+'" data-message="'+escapeHtml(message)+'">ارسال پیامک رزرو</button>':'—';
      const actions=canReview?'<div class="row-actions"><button type="button" class="btn primary small guest-request-confirm" data-id="'+escapeHtml(x.id)+'">تأیید</button><button type="button" class="btn danger small guest-request-reject" data-id="'+escapeHtml(x.id)+'">رد</button></div>':(pending?'در انتظار بررسی متخصص / مدیر':sms);
      const status=pending?'در انتظار بررسی':confirmed?'تأیید شده':x.status==='rejected'?'رد شده':escapeHtml(x.status||'—');
      return '<tr><td>'+escapeHtml(x.customer_name||'—')+'</td><td>'+escapeHtml(x.phone||'—')+'</td><td>'+escapeHtml(x.service_name||'—')+'</td><td>'+escapeHtml(x.salon_staff?.full_name||x.details?.staff_name||'—')+'</td><td>'+faDate(x.starts_at)+'</td><td>'+(x.terms_accepted_at?'تأیید شده':'ثبت نشده')+'</td><td><span class="status '+(confirmed?'completed':x.status==='rejected'?'cancelled':'')+'">'+status+'</span></td><td>'+actions+'</td></tr>';
    });
    $('appointmentsPage').innerHTML=tablePanel('درخواست‌ها و نوبت‌های ورودی پنل مشتری',['نام مشتری','شماره تماس','خدمت','متخصص','روز و ساعت','توافق‌نامه','وضعیت','عملیات'],rows,'هنوز هیچ درخواست نوبتی از پنل مشتری ثبت نشده است.');
    const review=async(btn,decision)=>{
      const req=(requests||[]).find(x=>String(x.id)===String(btn.dataset.id));
      if(!req||req.status!=='pending'){toast('این درخواست قبلاً بررسی شده یا پیدا نشد.');return;}
      const old=btn.textContent;btn.disabled=true;btn.textContent=decision==='confirmed'?'در حال تأیید...':'در حال رد...';
      try{
        const {data,error}=await db.rpc('vida_review_guest_booking',{p_request_id:req.id,p_decision:decision});
        if(error)throw error;
        if(!data||data.success!==true)throw new Error(data?.message||'سرور وضعیت موفقیت را برنگرداند.');
        toast(decision==='confirmed'?'نوبت تأیید و در تقویم ثبت شد.':'درخواست رزرو رد شد.');
        await appointments();
        if(activeTab==='dashboard')await dashboard();
      }catch(err){console.error('Guest booking review failed:',err);toast((decision==='confirmed'?'خطا در تأیید: ':'خطا در رد درخواست: ')+(err.message||'عملیات انجام نشد'));btn.disabled=false;btn.textContent=old;}
    };
    $('appointmentsPage').querySelectorAll('.guest-request-confirm').forEach(btn=>btn.onclick=()=>review(btn,'confirmed'));
    $('appointmentsPage').querySelectorAll('.guest-request-reject').forEach(btn=>btn.onclick=()=>review(btn,'rejected'));
    $('appointmentsPage').querySelectorAll('.send-booking-sms').forEach(btn=>btn.onclick=()=>{
      const phone=btn.dataset.phone,body=btn.dataset.message;
      if(!phone){toast('شماره همراه مشتری ثبت نشده است.');return;}
      const link=document.createElement('a');link.href='sms:'+phone+'?body='+encodeURIComponent(body);link.style.display='none';document.body.appendChild(link);
      try{link.click();toast('پیام آماده شد؛ برای ارسال، دکمه ارسال را در برنامه پیامک گوشی بزنید.');}
      catch(err){toast('بازکردن برنامه پیامک ممکن نشد.');}
      finally{link.remove();}
    });
  }
  function statusFa(s){return ({booked:'رزرو شده',confirmed:'تأیید شده',completed:'انجام شده',cancelled:'لغو شده',no_show:'عدم مراجعه'})[s]||s;}
  async function customers(){
    const customerResult=await db.from('customers').select('*').order('created_at',{ascending:false}).limit(200);
    if(customerResult.error)throw customerResult.error;
    const data=customerResult.data||[];
    const fields='<input type="hidden" name="customer_id">'+formField('نام و نام خانوادگی','full_name')+
      formField('شماره تماس','phone','tel',false,'placeholder="09..."')+
      '<div class="field full-row"><label>یادداشت / توضیحات پزشکی<textarea name="notes" placeholder="در صورت تمایل، بیماری خاص، حساسیت دارویی یا پوستی و نکات مهم مربوط به مشتری را ثبت کنید."></textarea></label></div>';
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
      (profile.role==='owner'&&list.some(x=>!x.is_active)?'<div class="panel"><p class="hint">خدمات غیرفعال در فهرست مدیریت دیده می‌شوند اما برای مشتری نمایش داده نمی‌شوند. پیش از فعال‌سازی، قیمت و مدت را بررسی و در صورت نیاز ویرایش کنید. قیمت صفر به مشتری به‌صورت «قیمت با هماهنگی سالن» نمایش داده می‌شود.</p></div>':'')+
      '<div class="panel service-list-search"><div class="field"><label>جستجوی خدمات<input id="serviceListSearch" type="search" placeholder="نام یا دسته‌بندی خدمت را جستجو کنید..."></label></div></div>'+
      tablePanel(profile.role==='owner'?'فهرست خدمات سالن':'خدمات اختصاصی شما',['نام خدمت','دسته‌بندی','قیمت','مدت','وضعیت','عملیات'],rows);
    const serviceListSearch=$('serviceListSearch');
    if(serviceListSearch)serviceListSearch.oninput=()=>{
      const q=serviceListSearch.value.trim().toLocaleLowerCase('fa');
      $('servicesPage').querySelectorAll('table tbody tr').forEach(row=>{
        row.hidden=!row.textContent.toLocaleLowerCase('fa').includes(q);
      });
    };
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
      '<div class="field full-row"><label>جستجوی خدمت<input name="service_search" type="search" placeholder="نام خدمت را بنویسید..."></label><label>خدمت مرتبط<select name="service_id" required><option value="">انتخاب کنید</option>'+serviceOptions.map(x=>'<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.label)+'</option>').join('')+'</select></label></div>'+
      (owner?selectField('متخصص','staff_id',staffOptions,true):'<input type="hidden" name="staff_id" value="'+escapeHtml(staffRecord.id)+'"><div class="field"><label>متخصص</label><div class="readonly-field">'+escapeHtml(staffRecord.full_name)+'</div></div>')+
      '<div class="field full-row"><label>انتخاب عکس از گالری دستگاه<input name="portfolio_file" type="file"></label><small class="hint">محدودیت پسوند یا حجم در فرم اعمال نمی‌شود؛ محدودیت‌های خود فضای ذخیره‌سازی همچنان ممکن است اعمال شوند.</small></div>'+
      formField('آدرس عکس (URL) — در صورت نداشتن فایل','image_url','url',false)+
      '<div class="field full-row"><label>مواد و متریال استفاده‌شده<textarea name="materials"></textarea></label></div>'+
      formField('برند متریال','brand_names','text',false)+
      '<div class="field full-row"><label>توضیحات<textarea name="description"></textarea></label></div>';
    const visibleData=owner?data:data.filter(x=>x.staff_id===staffRecord.id);
    const cards=visibleData.map(x=>'<article class="portfolio-card"><img src="'+escapeHtml(x.image_url)+'" alt="'+escapeHtml(x.title)+'" loading="lazy"><div class="portfolio-copy"><b>'+escapeHtml(x.title)+'</b><small>'+escapeHtml(x.services?.name||'خدمت سالن')+' · '+escapeHtml(x.salon_staff?.full_name||'')+'</small><p>'+escapeHtml(x.description||'')+'</p><p><strong>متریال:</strong> '+escapeHtml(x.materials||'ثبت نشده')+'</p><p><strong>برند:</strong> '+escapeHtml(x.brand_names||'ثبت نشده')+'</p><div class="row-actions"><button class="btn small edit-portfolio" data-id="'+x.id+'" type="button">ویرایش</button><button class="btn danger small delete-portfolio" data-id="'+x.id+'" type="button">حذف</button></div></div></article>').join('');
    $('portfolioPage').innerHTML=formPanel(owner?'ثبت نمونه‌کار جدید':'ثبت نمونه‌کار تخصصی شما','portfolioForm',fields,'ذخیره نمونه‌کار')+
      '<div class="section-head"><h3>'+(owner?'گالری نمونه‌کارها':'نمونه‌کارهای شما')+'</h3></div><div class="portfolio-grid">'+(cards||'<div class="panel empty">هنوز نمونه‌کاری ثبت نشده است.</div>')+'</div>';
    const form=$('portfolioForm');let editing=null;
    const serviceSearch=form.elements.service_search;
    const serviceSelect=form.elements.service_id;
    const allServiceOptions=Array.from(serviceSelect.options).map(o=>({value:o.value,text:o.text}));
    serviceSearch.oninput=()=>{
      const query=serviceSearch.value.trim().toLocaleLowerCase('fa');
      const selected=serviceSelect.value;
      serviceSelect.innerHTML=allServiceOptions.filter(o=>!o.value||o.text.toLocaleLowerCase('fa').includes(query)).map(o=>'<option value="'+escapeHtml(o.value)+'">'+escapeHtml(o.text)+'</option>').join('');
      serviceSelect.value=selected;
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type=submit]');
      if(submit.disabled)return;
      const v=new FormData(form);
      const file=form.elements.portfolio_file.files?.[0]||null;
      const previous=editing?visibleData.find(x=>String(x.id)===String(editing)):null;
      const payload={salon_id:profile.salon_id,title:String(v.get('title')||'').trim(),service_id:v.get('service_id')||null,staff_id:owner?(v.get('staff_id')||null):staffRecord.id,image_url:String(v.get('image_url')||'').trim()||(previous?.image_url||''),materials:String(v.get('materials')||'').trim()||null,brand_names:String(v.get('brand_names')||'').trim()||null,description:String(v.get('description')||'').trim()||null,is_published:true};
      if(!payload.title||!payload.service_id||!payload.staff_id){toast('عنوان، خدمت مرتبط و متخصص را انتخاب کنید.');return;}
      if(!owner&&!serviceOptions.some(x=>x.id===payload.service_id)){toast('می‌توانید فقط برای خدمات اختصاص‌یافته به خودتان نمونه‌کار ثبت کنید.');return;}
      submit.disabled=true;
      const oldLabel=submit.textContent;
      submit.textContent='در حال ذخیره...';
      try{
        if(file){
          const originalExt=(file.name.match(/\.([a-z0-9]{1,10})$/i)||[])[1];
          const mimeExt={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/heic':'heic','image/heif':'heif','image/avif':'avif'};
          const ext=(originalExt||mimeExt[file.type]||'file').toLowerCase();
          const path=owner?profile.salon_id+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext:profile.salon_id+'/'+user.id+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
          const up=await db.storage.from('vida-portfolio').upload(path,file,{upsert:false,contentType:file.type||'application/octet-stream',cacheControl:'3600'});
          if(up.error)throw up.error;
          payload.image_url=db.storage.from('vida-portfolio').getPublicUrl(path).data.publicUrl;
        }
        if(!/^https?:\/\//i.test(payload.image_url))throw new Error('یک عکس از گالری انتخاب کنید یا آدرس معتبر عکس وارد کنید.');
        const saved=editing
          ?await db.from('portfolio_items').update(payload).eq('id',editing).eq('salon_id',profile.salon_id)
          :await db.from('portfolio_items').insert(payload);
        if(saved.error)throw saved.error;
        toast(editing?'تغییرات نمونه‌کار ذخیره شد.':'نمونه‌کار با موفقیت ذخیره شد.');
        await portfolio();
      }catch(err){
        console.error('Portfolio save failed:',err);
        toast('ذخیره نمونه‌کار انجام نشد: '+(err.message||'خطای نامشخص'));
      }finally{
        submit.disabled=false;
        submit.textContent=oldLabel;
      }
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
    $('staffPage').innerHTML='<section class="team-hero"><div><span class="eyebrow">VIDA BEAUTY SALON · OUR TEAM</span><h3>تیم حرفه‌ای ویدا</h3><p>همراهی تخصص، ظرافت و زیبایی در هر خدمت</p></div><div class="team-seal">V</div></section><div class="staff-grid">'+(cards||'<div class="panel empty">هنوز عضوی برای نمایش ثبت نشده است.</div>')+'</div><div class="panel invite-panel"><h3>برنامه کاری و ساعات حضور متخصصان</h3><p class="hint">ساعت حضور پیش‌فرض: هر روز از ۱۱ صبح تا ۱۱ شب. برای هر متخصص می‌توانید یک یا چند روز هفته را هم‌زمان انتخاب کنید.</p><form id="workingHoursForm" class="form-grid">'+selectField('متخصص','staff_id',hoursStaffOptions)+'<div class="field full-row"><label class="day-select-all"><input type="checkbox" id="selectAllWorkingDays"> تمام ایام هفته</label></div><div class="field full-row"><span class="field-label">روزهای کاری (امکان انتخاب چند روز)</span><div class="weekday-multi" id="workingWeekdays"><label><input type="checkbox" name="weekdays" value="0"> یکشنبه</label><label><input type="checkbox" name="weekdays" value="1"> دوشنبه</label><label><input type="checkbox" name="weekdays" value="2"> سه‌شنبه</label><label><input type="checkbox" name="weekdays" value="3"> چهارشنبه</label><label><input type="checkbox" name="weekdays" value="4"> پنجشنبه</label><label><input type="checkbox" name="weekdays" value="5"> جمعه</label><label><input type="checkbox" name="weekdays" value="6"> شنبه</label></div></div><div class="field"><label>شروع کار<input name="start_time" type="time" value="11:00" required></label></div><div class="field"><label>پایان کار<input name="end_time" type="time" value="23:00" required></label></div><div class="field full-row"><label><input type="checkbox" name="is_working" checked> روزهای انتخاب‌شده روز کاری هستند</label></div><div class="field full-row"><button class="btn primary" type="submit">ذخیره برنامه کاری</button></div></form><p id="workingHoursMessage" class="hint"></p></div><div class="panel invite-panel"><h3>دعوت کارمند جدید</h3><p class="hint">مدیر یک کد یک‌بارمصرف با اعتبار ۴۸ ساعت می‌سازد و آن را فقط در اختیار کارمند موردنظر قرار می‌دهد.</p><button id="createInviteBtn" class="btn primary" type="button">ساخت کد ثبت‌نام</button><div id="inviteResult" class="invite-result hidden"></div></div>';
    const whForm=$('workingHoursForm');const allDays=$('selectAllWorkingDays');const dayChecks=[...whForm.querySelectorAll('input[name="weekdays"]')];allDays.onchange=()=>{dayChecks.forEach(c=>c.checked=allDays.checked);};dayChecks.forEach(c=>c.onchange=()=>{allDays.checked=dayChecks.every(x=>x.checked);allDays.indeterminate=dayChecks.some(x=>x.checked)&&!allDays.checked;});whForm.onsubmit=async e=>{e.preventDefault();const v=new FormData(whForm);const days=v.getAll('weekdays').map(Number);const staffId=v.get('staff_id');const startTime=v.get('start_time');const endTime=v.get('end_time');if(!staffId||!days.length||!startTime||!endTime||endTime<=startTime){$('workingHoursMessage').textContent='متخصص، حداقل یک روز و بازه زمانی معتبر را انتخاب کنید.';return;}const saveButton=whForm.querySelector('button[type="submit"]');saveButton.disabled=true;saveButton.textContent='در حال ذخیره...';try{const payload=days.map(weekday=>({salon_id:profile.salon_id,staff_id:staffId,weekday,start_time:startTime,end_time:endTime,is_working:v.get('is_working')==='on'}));const r=await db.from('staff_working_hours').upsert(payload,{onConflict:'staff_id,weekday'});if(r.error)throw r.error;$('workingHoursMessage').textContent='برنامه کاری برای '+days.length+' روز ذخیره شد: '+startTime+' تا '+endTime+'؛ زمان‌های آزاد مشتری بر اساس این برنامه محاسبه می‌شوند.';whForm.reset();whForm.elements.start_time.value='11:00';whForm.elements.end_time.value='23:00';allDays.checked=false;allDays.indeterminate=false;}catch(err){$('workingHoursMessage').textContent='ذخیره برنامه انجام نشد: '+(err.message||'خطای نامشخص');}finally{saveButton.disabled=false;saveButton.textContent='ذخیره برنامه کاری';}};
    
    $('staffPage').querySelectorAll('.staff-status-btn').forEach(button=>{
      button.onclick=async()=>{
        const staffId=button.dataset.staffId;
        const nextActive=button.dataset.active!=='true';
        const action=nextActive?'فعال شود':'غیرفعال شود';
        if(!confirm('حساب این کارمند '+action+'؟'))return;
        button.disabled=true;
        const oldText=button.textContent;
        button.textContent='در حال ذخیره...';
        try{
          const profileUpdate=await db.from('profiles')
            .update({is_active:nextActive})
            .eq('id',staffId)
            .eq('salon_id',profile.salon_id)
            .eq('role','staff')
            .select('id,is_active')
            .maybeSingle();
          if(profileUpdate.error)throw profileUpdate.error;
          if(!profileUpdate.data||profileUpdate.data.is_active!==nextActive)
            throw new Error('تغییر وضعیت حساب ذخیره نشد؛ دسترسی مدیر یا شناسه کارمند را بررسی کنید.');
          const directoryUpdate=await db.from('salon_staff')
            .update({is_active:nextActive})
            .eq('profile_id',staffId)
            .eq('salon_id',profile.salon_id);
          if(directoryUpdate.error){
            await db.from('profiles').update({is_active:!nextActive}).eq('id',staffId).eq('salon_id',profile.salon_id);
            throw directoryUpdate.error;
          }
          toast(nextActive?'حساب کارمند فعال شد.':'حساب کارمند غیرفعال شد.');
          await staff();
        }catch(err){
          console.error('Staff status update failed:',err);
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
    $('loginView').classList.add('hidden');
    $('appView').classList.add('hidden');
    $('guestView').classList.remove('hidden');
    const host=$('guestContent');
    if(!db){host.innerHTML='<div class="panel">اتصال در حال آماده‌سازی است.</div>';return;}
    host.innerHTML='<div class="panel">در حال دریافت فهرست خدمات و متخصصان...</div>';
    try{
      const [catalogResult,portfolioResult]=await Promise.all([
        db.rpc('vida_public_catalog',{p_salon_slug:'vida-mehran'}),
        db.from('portfolio_items').select('id,title,image_url,description,materials,brand_names,service_id,staff_id').eq('is_published',true).order('created_at',{ascending:false}).limit(100)
      ]);
      if(catalogResult.error)throw catalogResult.error;
      if(portfolioResult.error)throw portfolioResult.error;
      const catalog=catalogResult.data||[];
      const portfolio=portfolioResult.data||[];
      const mainGroups=[
        {title:'مو و رنگ',keys:['مو و رنگ','بافت مو'],icon:'✂'},
        {title:'ناخن',keys:['ناخن'],icon:'💅'},
        {title:'آرایش و عروس',keys:['آرایش و گریم','عروس'],icon:'💄'},
        {title:'مژه و ابرو',keys:['مژه و ابرو','اصلاح و خدمات تکمیلی'],icon:'✧'},
        {title:'پوست و سایر خدمات',keys:['پوست مراقبت زیبایی','سایر خدمات'],icon:'🌸'}
      ];
      const monthNames=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
      const weekNames=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'];
      const current=jalaliParts(new Date());
      let step=0,selectedGroup=null,selectedStaff=null,selectedService=null;
      let calendarYear=current.year,calendarMonth=current.month,selectedIso='',selectedJalali='',selectedSlot='';
      let slotOptions=[],slotLoading=false,bookingMessage='',monthSlots=[],monthLoaded=false,monthLoading=false;
      const bookingForm={customer_name:'',phone:'',message:''};
      const priceText=x=>x.price_text?escapeHtml(x.price_text):(Number(x.price)>0?money(x.price):'جهت قیمت تماس بگیرید');
      const groupRows=g=>catalog.filter(x=>g.keys.includes(x.category));
      const uniqueBy=(rows,key)=>{const map=new Map();rows.forEach(x=>{if(x[key]&&!map.has(x[key]))map.set(x[key],x);});return [...map.values()];};
      const goTop=()=>window.scrollTo({top:0,behavior:'smooth'});
      const backButton=()=>step>0?'<button type="button" class="btn ghost guest-wizard-back" id="guestWizardBack">← مرحله قبل</button>':'';
      const shell=(title,subtitle,body)=>'<div class="guest-wizard"><div class="guest-wizard-top">'+backButton()+'<div class="guest-wizard-brand"><span>VIDA</span><small>رزرو آنلاین خدمات زیبایی</small></div></div><div class="guest-wizard-progress"><span class="'+(step>=0?'active':'')+'"></span><span class="'+(step>=1?'active':'')+'"></span><span class="'+(step>=2?'active':'')+'"></span><span class="'+(step>=3?'active':'')+'"></span><span class="'+(step>=4?'active':'')+'"></span></div><div class="guest-wizard-title"><small>مرحله '+(step+1)+' از ۵</small><h2>'+title+'</h2><p>'+subtitle+'</p></div>'+body+'<div class="guest-wizard-contact">برای راهنمایی و استعلام قیمت: <a href="tel:09183465882">۰۹۱۸۳۴۶۵۸۸۲</a></div></div>';
      function renderCategories(){
        step=0;
        const cards=mainGroups.map((g,i)=>{
          const rows=groupRows(g),count=new Set(rows.map(x=>x.service_id)).size;
          return '<button type="button" class="guest-main-category" data-group="'+i+'"><span class="guest-main-icon">'+g.icon+'</span><span class="guest-main-copy"><b>'+g.title+'</b><small>'+count+' خدمت ثبت‌شده</small></span><span class="guest-main-arrow">←</span></button>';
        }).join('');
        host.innerHTML=shell('چه خدمتی می‌خواهید؟','ابتدا یکی از پنج دسته اصلی خدمات ویدا را انتخاب کنید.','<div class="guest-main-categories">'+cards+'</div>');
        host.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{selectedGroup=mainGroups[Number(b.dataset.group)];renderSpecialists();});
        bindBack();
      }
      function renderSpecialists(){
        step=1;
        const rows=groupRows(selectedGroup);
        const staffRows=uniqueBy(rows.filter(x=>x.staff_id),'staff_id');
        const cards=staffRows.map(x=>{
          const available=!!x.staff_profile_ready;
          const count=new Set(rows.filter(r=>r.staff_id===x.staff_id).map(r=>r.service_id)).size;
          return '<button type="button" class="guest-choice-card '+(available?'':'unavailable')+'" data-staff="'+escapeHtml(x.staff_id)+'" '+(available?'':'disabled')+'><span class="guest-choice-avatar">'+escapeHtml((x.specialist_name||'').trim().slice(0,1)||'V')+'</span><span class="guest-choice-copy"><b>'+escapeHtml(x.specialist_name||'متخصص ویدا')+'</b><small>'+escapeHtml(x.job_title||'متخصص خدمات زیبایی')+'</small><small>'+count+' خدمت</small></span><span class="guest-choice-status">'+(available?'انتخاب متخصص':'حساب کاربری فعال نیست')+'</span></button>';
        }).join('');
        host.innerHTML=shell('متخصص خود را انتخاب کنید','فقط متخصصانی که خدمات این دسته را ارائه می‌کنند نمایش داده می‌شوند.','<div class="guest-choice-list">'+(cards||'<div class="panel empty">برای این دسته هنوز متخصصی ثبت نشده است.</div>')+'</div><p class="hint">اگر متخصص موردنظر در فهرست قابل انتخاب نیست، برای رزرو با سالن تماس بگیرید.</p>');
        host.querySelectorAll('[data-staff]').forEach(b=>b.onclick=()=>{selectedStaff=staffRows.find(x=>x.staff_id===b.dataset.staff);renderServices();});
        bindBack();
      }
      function renderServices(){
        step=2;
        const rows=groupRows(selectedGroup).filter(x=>x.staff_id===selectedStaff.staff_id);
        const services=uniqueBy(rows,'service_id');
        const cards=services.map(x=>{
          const ready=!!x.is_active&&Number(x.duration_minutes)>0&&!!selectedStaff.staff_profile_ready;
          return '<button type="button" class="guest-service-option '+(ready?'':'unavailable')+'" data-service="'+escapeHtml(x.service_id)+'" '+(ready?'':'disabled')+'><span class="guest-service-option-copy"><b>'+escapeHtml(x.service_name)+'</b><small>'+escapeHtml(x.description||'')+'</small><small>'+priceText(x)+'</small></span><span class="guest-service-option-action">'+(ready?'مشاهده جزئیات ←':'فعلاً قابل رزرو نیست')+'</span></button>';
        }).join('');
        host.innerHTML=shell('خدمات '+escapeHtml(selectedStaff.specialist_name),'خدمت موردنظر را از فهرست زیر انتخاب کنید.','<div class="guest-choice-list">'+(cards||'<div class="panel empty">خدمتی برای این متخصص در این دسته ثبت نشده است.</div>')+'</div>');
        host.querySelectorAll('[data-service]').forEach(b=>b.onclick=()=>{selectedService=services.find(x=>x.service_id===b.dataset.service);renderServiceDetails();});
        bindBack();
      }
      function renderServiceDetails(){
        step=3;
        let items=portfolio.filter(x=>x.service_id===selectedService.service_id&&(!x.staff_id||x.staff_id===selectedStaff.staff_id));
        if(!items.length)items=portfolio.filter(x=>x.staff_id===selectedStaff.staff_id);
        const cards=items.map(x=>'<article class="guest-work-card"><img src="'+escapeHtml(x.image_url||'')+'" alt="'+escapeHtml(x.title||'نمونه‌کار')+'" loading="lazy"><div><b>'+escapeHtml(x.title||'نمونه‌کار')+'</b><p>'+escapeHtml(x.description||'')+'</p>'+(x.materials?'<small>متریال: '+escapeHtml(x.materials)+'</small>':'')+(x.brand_names?'<small>برند: '+escapeHtml(x.brand_names)+'</small>':'')+'</div></article>').join('');
        const body='<div class="guest-selected-service"><div><small>متخصص انتخاب‌شده</small><b>'+escapeHtml(selectedStaff.specialist_name)+'</b></div><div><small>خدمت انتخاب‌شده</small><b>'+escapeHtml(selectedService.service_name)+'</b></div><div><small>هزینه خدمت</small><strong>'+priceText(selectedService)+'</strong></div><div><small>مدت تقریبی</small><b>'+((selectedService.duration_minutes||'—')+' دقیقه')+'</b></div></div><section class="guest-works-section"><h3>نمونه‌کارهای این خدمت</h3><div class="guest-work-grid">'+(cards||'<div class="panel empty">برای این خدمت هنوز نمونه‌کاری ثبت نشده است.</div>')+'</div></section><button type="button" class="btn primary guest-next-booking" id="guestGoBooking">انتخاب تاریخ و رزرو نوبت</button>';
        host.innerHTML=shell('جزئیات خدمت و نمونه‌کارها','نمونه‌کارها و هزینه را بررسی کنید و در صورت تمایل به رزرو بروید.',body);
        $('guestGoBooking').onclick=()=>{selectedIso='';selectedJalali='';selectedSlot='';slotOptions=[];bookingMessage='';calendarYear=current.year;calendarMonth=current.month;renderBooking();};
        bindBack();
      }
      function monthDayCount(year,month){
        for(let d=31;d>=28;d--){try{jalaliToGregorian(year,month,d);return {days:d,first:jalaliToGregorian(year,month,1)};}catch(_){}}
        return {days:29,first:jalaliToGregorian(year,month,1)};
      }
      function calendarMarkup(){
        const info=monthDayCount(calendarYear,calendarMonth);
        const firstDow=new Date(info.first+'T12:00:00Z').getUTCDay();
        const offset=(firstDow+1)%7;
        const todayParts=jalaliParts(new Date());
        const todayIso=jalaliToGregorian(todayParts.year,todayParts.month,todayParts.day);
        const maxIso=new Date(Date.now()+90*86400000).toISOString().slice(0,10);
        let days=weekNames.map(x=>'<span class="guest-calendar-weekday">'+x+'</span>').join('');
        for(let i=0;i<offset;i++)days+='<span class="guest-calendar-empty"></span>';
        for(let d=1;d<=info.days;d++){
          const iso=jalaliToGregorian(calendarYear,calendarMonth,d);
          const rows=monthSlots.filter(x=>String(x.day_date)===iso);
          const free=rows.filter(x=>x.is_available).length;
          const state=!monthLoaded?'loading':(!rows.length?'closed':(free?'available':'full'));
          const disabled=iso<todayIso||iso>maxIso||state==='closed'||state==='loading';
          days+='<button type="button" title="'+(state==='available'?free+' ساعت آزاد':state==='full'?'ظرفیت تکمیل شده':state==='closed'?'تعطیل':'در حال بررسی')+'" class="guest-calendar-day '+state+' '+(iso===selectedIso?'selected':'')+'" data-day="'+iso+'" '+(disabled?'disabled':'')+'>'+d+'</button>';
        }
        return '<div class="guest-calendar"><div class="guest-calendar-head"><button type="button" data-month="-1" aria-label="ماه قبل">‹</button><b>'+monthNames[calendarMonth-1]+' '+calendarYear+'</b><button type="button" data-month="1" aria-label="ماه بعد">›</button></div><div class="guest-calendar-grid">'+days+'</div><div class="guest-calendar-legend"><span><i class="free"></i> روز دارای ساعت خالی</span><span><i class="full"></i> تکمیل ظرفیت</span><span><i class="closed"></i> تعطیل</span></div></div>';
      }
      function renderBooking(){
        step=4;
        const dateText=selectedIso?selectedJalali+' · '+new Intl.DateTimeFormat('fa-IR',{weekday:'long',timeZone:'Asia/Tehran'}).format(new Date(selectedIso+'T12:00:00+03:30')):'ابتدا روز موردنظر را از تقویم انتخاب کنید.';
        const slots=slotOptions.map(x=>{
          const time=new Intl.DateTimeFormat('fa-IR',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tehran'}).format(new Date(x.slot_start));
          return '<button type="button" class="guest-time-slot '+(x.is_available?'free':'booked')+' '+(selectedSlot===x.slot_start?'selected':'')+'" data-slot="'+escapeHtml(x.slot_start)+'" '+(!x.is_available?'disabled':'')+'><span>'+time+'</span><small>'+(x.is_available?'آزاد':'رزرو شده')+'</small></button>';
        }).join('');
        const terms='<section class="guest-terms-card" style="margin:18px 0;padding:18px;border:1px solid rgba(198,166,99,.55);border-radius:16px;background:linear-gradient(145deg,#211d16,#171513);color:#eee;line-height:2;font-family:inherit"><h3 style="margin:0 0 10px;color:#d9bd7a;font-size:1.08rem">✦ توافق‌نامه و نکات مهم رزرو خدمات ویدا</h3><p style="margin:0 0 10px;color:#cfc7b8">لطفاً موارد زیر را با دقت مطالعه کنید:</p><ol style="padding-right:22px;margin:0;color:#eee"><li>در صورت داشتن بیماری پوستی خاص، حساسیت شناخته‌شده یا بیماری عفونیِ قابل انتقال از راه تماس با پوست، ترشحات دهان، تنفس یا خون، پیش از دریافت خدمت موضوع را صادقانه به سالن و متخصص اطلاع می‌دهم تا امکان ارائه ایمن خدمت بررسی شود.</li><li>متعهد می‌شوم در روز و ساعت رزرو، به‌موقع در سالن حاضر شوم. در صورت تأخیر یا عدم حضور، ممکن است نوبت با هماهنگی سالن جابه‌جا یا لغو شود.</li><li>اگر روش، مواد یا نتیجه‌ای خاص درخواست کنم که با وجود توضیح متخصص و تأیید مسئول سالن انتخاب می‌شود، از محدودیت‌ها، ریسک‌های متعارف و مراقبت‌های لازم آگاه می‌شوم و مسئولیت تصمیم شخصی خود را می‌پذیرم؛ این بند مسئولیت قانونی سالن در قبال قصور یا تخلف را ساقط نمی‌کند.</li><li>در خدمات رنگ و دکلره، نتیجه و ماندگاری رنگ می‌تواند تحت تأثیر سابقه رنگ و مواد قبلی، جنس و تخلخل مو، وضعیت پوست و مو و برخی عوامل جسمی یا هورمونی باشد؛ بنابراین نتیجه دقیق یا یکسان برای همه قابل تضمین نیست و متخصص پیش از شروع، محدودیت‌های قابل تشخیص را توضیح می‌دهد.</li><li>در صورت سابقه حساسیت به رنگ، چسب، مواد شیمیایی یا محصولات آرایشی، موضوع را قبل از شروع اعلام می‌کنم و در صورت توصیه متخصص، تست حساسیت یا تست رشته مو را می‌پذیرم. انجام تست نیز تضمین‌کننده نبود واکنش در همه شرایط نیست.</li><li>اطلاعاتی که درباره سوابق خدمات، مواد استفاده‌شده، حساسیت‌ها و وضعیت پوست و مو ارائه می‌کنم تا حد اطلاع خودم صحیح و کامل است.</li><li>دستورالعمل‌های مراقبت پس از خدمت را رعایت می‌کنم و در صورت بروز واکنش غیرعادی یا مشکل، موضوع را سریعاً به سالن اطلاع می‌دهم و در صورت نیاز از خدمات درمانی مناسب کمک می‌گیرم.</li><li>هزینه، مدت تقریبی و جزئیات خدمت پیش از شروع با من هماهنگ می‌شود؛ هر تغییر مهم در خدمت یا هزینه باید با اطلاع و موافقت من باشد.</li></ol><p style="margin:12px 0 0;color:#d9bd7a;font-size:.88rem">تأیید این موارد به معنی چشم‌پوشی از حقوق قانونی مشتری یا سلب مسئولیت‌های قانونی سالن نیست.</p></section><label class="guest-terms-accept" style="display:flex;gap:10px;align-items:flex-start;padding:12px;border:1px solid rgba(198,166,99,.45);border-radius:12px;background:#201d18;color:#f5e8c8;line-height:1.8"><input type="checkbox" name="terms_accepted" required style="width:20px;height:20px;flex:0 0 20px;margin-top:4px;accent-color:#c9a85d"><span>توافق‌نامه، قوانین و نکات مربوط به خدمت را مطالعه کردم، متوجه شدم و می‌پذیرم.</span></label>';
        const form='<div class="guest-booking-layout"><div class="guest-calendar-wrap"><h3>تاریخ رزرو شمسی</h3>'+calendarMarkup()+'<p class="guest-selected-date">'+dateText+'</p><h3 class="guest-hours-title">ساعت‌های کاری و رزرو</h3><div class="guest-time-grid">'+(slotLoading?'<p class="hint">در حال دریافت ساعت‌ها...</p>':(slots||'<p class="hint">برای این روز ساعت کاری ثبت نشده یا ظرفیتی وجود ندارد.</p>'))+'</div><p class="hint">'+escapeHtml(bookingMessage)+'</p></div><form id="guestFinalBookingForm" class="guest-final-form"><h3>اطلاعات مشتری</h3><div class="field"><label>نام و نام خانوادگی<input name="customer_name" required minlength="2" maxlength="100" value="'+escapeHtml(bookingForm.customer_name)+'"></label></div><div class="field"><label>شماره تماس<input name="phone" type="tel" required inputmode="tel" maxlength="15" placeholder="09xxxxxxxxx" value="'+escapeHtml(bookingForm.phone)+'"></label></div><div class="field"><label>پیام یا نکته مهم برای متخصص<textarea name="message" maxlength="500" rows="4" placeholder="در صورت وجود حساسیت، محدودیت یا توضیح مهم درباره خدمت، اینجا اطلاع دهید...">'+escapeHtml(bookingForm.message)+'</textarea></label></div>'+terms+'<button type="submit" class="btn primary" '+(!selectedSlot?'disabled':'')+'>ثبت درخواست رزرو</button></form></div>';
        host.innerHTML=shell('انتخاب روز و ساعت','روزهای سبز دارای ظرفیت آزاد و روزهای قرمز تکمیل‌شده هستند. ساعت‌های رزروشده نیز قرمز نمایش داده می‌شوند.',form);
        host.querySelectorAll('[data-month]').forEach(b=>b.onclick=()=>{let m=calendarMonth+Number(b.dataset.month),y=calendarYear;if(m<1){m=12;y--;}if(m>12){m=1;y++;}calendarMonth=m;calendarYear=y;selectedIso='';selectedJalali='';selectedSlot='';slotOptions=[];monthSlots=[];monthLoaded=false;bookingMessage='';renderBooking();loadGuestMonth();});
        host.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>loadGuestSlots(b.dataset.day));
        host.querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>{selectedSlot=b.dataset.slot;renderBooking();});
        const formEl=$('guestFinalBookingForm');
        formEl.querySelector('[name=customer_name]').oninput=e=>bookingForm.customer_name=e.target.value;
        formEl.querySelector('[name=phone]').oninput=e=>bookingForm.phone=e.target.value;
        formEl.querySelector('[name=message]').oninput=e=>bookingForm.message=e.target.value;
        formEl.onsubmit=async e=>{
          e.preventDefault();
          if(!selectedSlot){bookingMessage='ابتدا یک ساعت سبز و آزاد انتخاب کنید.';renderBooking();return;}
          const button=formEl.querySelector('[type=submit]');button.disabled=true;button.textContent='در حال ثبت درخواست...';
          try{
            const phone=String(bookingForm.phone||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
            const {data:id,error}=await db.rpc('vida_guest_booking',{
              p_salon_slug:'vida-mehran',p_customer_name:String(bookingForm.customer_name||'').trim(),
              p_phone:phone,p_service_id:selectedService.service_id,p_staff_id:selectedStaff.staff_id,
              p_starts_at:selectedSlot,p_message:'[[VIDA_TERMS_V1_ACCEPTED]]'+String(bookingForm.message||'').trim()
            });
            if(error)throw error;
            host.innerHTML=shell('درخواست شما ثبت شد 🌷','درخواست برای متخصص انتخاب‌شده ارسال شد و پس از بررسی متخصص یا مدیر نتیجه اعلام می‌شود.','<div class="guest-booking-success"><strong>شماره پیگیری: '+escapeHtml(id)+'</strong><p>پس از بررسی و تأیید مدیر، نوبت شما قطعی خواهد شد.</p><button type="button" class="btn primary" id="guestStartAgain">بازگشت به خدمات</button></div>');
            $('guestStartAgain').onclick=()=>{selectedGroup=null;selectedStaff=null;selectedService=null;renderCategories();};
          }catch(err){
            bookingMessage=err.message||'ثبت درخواست ناموفق بود.';
            renderBooking();
          }
        };
        bindBack();
        if(!monthLoaded&&!monthLoading)loadGuestMonth();
      }
      async function loadGuestMonth(){
        if(monthLoading)return;
        monthLoading=true;monthLoaded=false;renderBooking();
        try{
          const monthStart=jalaliToGregorian(calendarYear,calendarMonth,1);
          const r=await db.rpc('vida_guest_calendar',{p_salon_slug:'vida-mehran',p_service_id:selectedService.service_id,p_staff_id:selectedStaff.staff_id,p_month_start:monthStart});
          if(r.error)throw r.error;
          monthSlots=r.data||[];
          monthLoaded=true;
          if(selectedIso)slotOptions=monthSlots.filter(x=>String(x.day_date)===selectedIso);
          bookingMessage=monthSlots.length?'روزهای سبز ساعت آزاد دارند؛ روزهای قرمز ظرفیتشان تکمیل شده است.':'برای این ماه ساعت کاری ثبت‌شده‌ای وجود ندارد.';
        }catch(err){bookingMessage=err.message||'دریافت تقویم ناموفق بود.';monthSlots=[];}
        finally{monthLoading=false;renderBooking();}
      }
      async function loadGuestSlots(iso){
        selectedIso=iso;selectedSlot='';
        const p=jalaliParts(new Date(iso+'T12:00:00+03:30'));
        selectedJalali=String(p.year)+'/'+String(p.month).padStart(2,'0')+'/'+String(p.day).padStart(2,'0');
        slotLoading=true;
        slotOptions=monthSlots.filter(x=>String(x.day_date)===iso);
        bookingMessage=slotOptions.some(x=>x.is_available)?'ساعت سبز را برای رزرو انتخاب کنید.':'تمام ساعت‌های این روز رزرو شده‌اند.';
        slotLoading=false;renderBooking();
      }
      function bindBack(){
        const b=$('guestWizardBack');if(!b)return;
        b.onclick=()=>{if(step===1)renderCategories();else if(step===2)renderSpecialists();else if(step===3)renderServices();else if(step===4)renderServiceDetails();goTop();};
      }
      renderCategories();
    }catch(err){
      host.innerHTML='<div class="panel error">'+escapeHtml(err.message||'دریافت اطلاعات ناموفق بود.')+'</div>';
    }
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
      $('rememberMe').checked=true;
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
    $('appView').addEventListener('click',e=>{const target=e.target.closest('[data-go]');if(!target||!$('appView').contains(target))return;const tab=target.dataset.go;if(tab&&titles[tab]){e.preventDefault();document.querySelectorAll('.lux-dropdown').forEach(menu=>menu.open=false);navigate(tab);}});
    $('menuToggle').onclick=()=>$('sidebar').classList.toggle('open');$('appView').addEventListener('click',e=>{const side=$('sidebar'),toggle=$('menuToggle');if(side.classList.contains('open')&&!side.contains(e.target)&&!toggle.contains(e.target))side.classList.remove('open');});$('guestAccessBtn').onclick=()=>{history.pushState({kaspinoGuest:true},'',location.pathname+location.search+'#guest');showGuest();};$('guestBackBtn').onclick=()=>{$('guestView').classList.add('hidden');$('loginView').classList.remove('hidden');};let lastExitBackAt=0;
    window.addEventListener('popstate',event=>{
      if(profile&&!$('appView').classList.contains('hidden')){
        const previous=event.state?.kaspinoTab;
        if(previous&&titles[previous]){lastExitBackAt=0;navigate(previous,false);return;}
        const now=Date.now();
        if(lastExitBackAt&&now-lastExitBackAt<=2000){lastExitBackAt=0;return;}
        lastExitBackAt=now;toast('برای خروج از برنامه، یک بار دیگر دکمه برگشت گوشی را بزنید.');
        history.pushState({kaspinoTab:activeTab,kaspinoExitGuard:true},'',location.pathname+location.search+'#'+activeTab);return;
      }
      if(!$('guestView').classList.contains('hidden')){
        const now=Date.now();if(lastExitBackAt&&now-lastExitBackAt<=2000){lastExitBackAt=0;return;}
        lastExitBackAt=now;toast('برای خروج از پنل مهمان، یک بار دیگر دکمه برگشت را بزنید.');
        history.pushState({kaspinoGuest:true},'',location.pathname+location.search+'#guest');
      }
    });
    db.auth.onAuthStateChange((event,session)=>{if(event==='PASSWORD_RECOVERY'||(event==='SIGNED_IN'&&location.hash.includes('type=invite'))){passwordRecovery=true;$('appView').classList.add('hidden');$('loginView').classList.remove('hidden');$('loginForm').classList.add('hidden');$('forgotPasswordBtn').classList.add('hidden');$('showRegisterBtn').classList.add('hidden');$('passwordUpdateView').classList.remove('hidden');}if(event==='SIGNED_OUT'||(!session&&loggingOut)){$('appView').classList.add('hidden');$('loginView').classList.remove('hidden');user=null;profile=null;salon=null;}});
    const {data,error}=await db.auth.getSession();
    if(error){$('loginError').textContent='برقراری ارتباط با پایگاه داده ناموفق بود: '+error.message;return;}
    const explicitlyLoggedOut=localStorage.getItem(LOGOUT_KEY)==='1';
    if(explicitlyLoggedOut){
      // A user-requested logout always wins over any stale/restored browser session.
      try{await db.auth.signOut({scope:'local'});}catch(e){console.warn('Clear stale session after logout:',e);}
      authStorage.removeItem(AUTH_KEY);
      user=null;profile=null;salon=null;
      $('appView').classList.add('hidden');$('guestView').classList.add('hidden');$('loginView').classList.remove('hidden');
    }else if(data.session&&!passwordRecovery){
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
