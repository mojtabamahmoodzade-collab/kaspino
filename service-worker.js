self.addEventListener('install',event=>{self.skipWaiting();});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim());});
self.addEventListener('push',event=>{
  let payload={title:'سالن زیبایی ویدا',body:'اعلان جدید برای شما ثبت شده است.'};
  try{if(event.data)payload={...payload,...event.data.json()};}catch(_){}
  event.waitUntil(self.registration.showNotification(payload.title||'سالن زیبایی ویدا',{
    body:payload.body||'اعلان جدید',
    icon:'./icons/kaspino.svg',
    badge:'./icons/kaspino.svg',
    data:{url:payload.url||'./'}
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const target=event.notification.data?.url||'./';
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const client of list){if('focus' in client)return client.focus();}
    return self.clients.openWindow?self.clients.openWindow(target):undefined;
  }));
});
