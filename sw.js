'use strict';
// Keep one committed entry document for all future releases. Only the reader
// holds the fragment key and can authenticate the encrypted packs before a swap.
const root=self.registration.scope;
const shell='pocket-shell:'+root+':active';
const icons=['i180.png','i192.png','i512.png'].map(x=>root+x);
async function ensureShell(){
  const store=await caches.open(shell);
  if(await store.match(root))return;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
  try{
    const doc=await fetch(root+'index.html?boot='+Date.now(),{cache:'no-store',credentials:'omit',signal:controller.signal});
    if(!doc.ok||doc.redirected)throw Error('bootstrap');
    let html=await doc.text();
    if(!html.includes('id="guide-files"')||!html.includes('name="guide-revision"'))throw Error('stale bootstrap');
    // A v1 installation may skip several releases before joining auto-update.
    // Keep its known-good package list for the first launch if the data changed.
    const legacy='pocket-shell:'+root+':13aacbd8a6aa';
    if((await caches.keys()).includes(legacy)){
      const old=await (await caches.open(legacy)).match(root);
      const list=old&&(await old.text()).match(/const release='13aacbd8a6aa',files=(\[\[.+?\]\]);/);
      if(list&&!html.includes(list[1])){
        const oldFiles=JSON.parse(list[1]);
        const saved=new Set((await(await caches.open('pocket-data:'+root)).keys()).map(r=>r.url));
        if(oldFiles.every(([name])=>saved.has(root+name))){
          html=html.replace(/(<script id="guide-files" type="application\/json">).*?(<\/script>)/,(_,a,b)=>a+list[1]+b)
            .replace(/name="guide-release" content="[a-f0-9]+"/,'name="guide-release" content="13aacbd8a6aa"')
            .replace(/name="guide-revision" content="\d+"/,'name="guide-revision" content="1"');
        }
      }
    }
    if(!await store.match(root))await store.put(root,new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}}));
  }finally{clearTimeout(timer)}
  await Promise.all(icons.map(async url=>{
    const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),6000);
    try{const r=await fetch(url,{credentials:'omit',signal:abort.signal});if(r.ok)await store.put(url,r)}catch{}finally{clearTimeout(timeout)}
  }));
}
self.addEventListener('install',e=>e.waitUntil(ensureShell().then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  url.hash='';url.search='';
  const page=req.mode==='navigate'&&(url.href===root||url.href===root+'index.html');
  if(!page&&!icons.includes(url.href))return;
  e.respondWith((async()=>{
    const store=await caches.open(shell);
    const hit=await store.match(page?root:url.href);
    if(hit)return hit;
    return fetch(req);
  })());
});
// Let the original manual updater recognize the first upgrade, too.
self.addEventListener('message',event=>{
  if(event.data==='version'&&event.ports[0])event.waitUntil((async()=>{
    const html=await (await caches.open(shell)).match(root);
    const match=html&&(await html.text()).match(/name="guide-release" content="([a-f0-9]+)"/);
    event.ports[0].postMessage(match?.[1]||null);
  })());
});
