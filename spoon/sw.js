/* SPOON service worker: the app shell works offline. Bump V when you change any shell file. */
const V='spoon-v21';
const SHELL=['./','index.html','style.css','app.js','inter-latin-wght-normal.woff2','inter-latin-ext-wght-normal.woff2','db.js','manifest.webmanifest','logo.png','icon-192.png','icon-512.png','apple-touch-icon.png','data/foods.json'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(SHELL.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin)return;          // never touch API calls (Open Food Facts etc.)
  if(u.pathname.includes('/data/packs'))return;                     // packs: plain network, the app stores them itself
  /* network-first: you always get the newest files when online, the cached copy when offline or slow */
  e.respondWith((async()=>{
    const c=await caches.open(V);
    const net=fetch(r,{cache:'no-cache'}).then(res=>{if(res.ok)c.put(r,res.clone());return res});
    try{return await Promise.race([net,new Promise((_,no)=>setTimeout(no,4000))])}
    catch(err){
      const hit=await c.match(r,{ignoreSearch:true});
      if(hit){net.catch(()=>{});return hit}
      try{return await net}catch(e2){return r.mode==='navigate'?(await c.match('index.html'))||Response.error():Response.error()}
    }})())});
