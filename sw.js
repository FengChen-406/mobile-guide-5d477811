'use strict';
const version='13aacbd8a6aa';
const root=self.registration.scope;
const name='pocket-shell:'+root+':'+version;
const icons=['i180.png','i192.png','i512.png'].map(x=>root+x);
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const store=await caches.open(name);
  const doc=await fetch(root+'index.html?build='+version,{cache:'no-store',credentials:'omit'});
  if(!doc.ok||!(await doc.clone().text()).includes('name="guide-release" content="'+version+'"'))throw Error('stale shell');
  await store.put(root,doc);
  await Promise.all(icons.map(async url=>{
    try{const r=await fetch(url,{credentials:'omit'});if(r.ok)await store.put(url,r)}catch{}
  }));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  url.hash='';url.search='';
  const page=req.mode==='navigate'&&(url.href===root||url.href===root+'index.html');
  if(!page&&!icons.includes(url.href))return;
  e.respondWith((async()=>{
    const store=await caches.open(name);
    const hit=await store.match(page?root:url.href);
    if(hit)return hit;
    return fetch(req);
  })());
});
self.addEventListener('message',event=>{
  if(event.data==='version'&&event.ports[0]) event.ports[0].postMessage(version);
});
