/* Optional offline launch. Keep this worker inside /island/. It handles only
   named public app assets. Never intercept stats, API calls or third-party art. */
const CACHE='moonlit-drop-island-shell-hunt-2';
const base=self.registration.scope;
const pages=[
  'index.html','garden.css','garden.js','jar.js','chimes.js','sky.js','backup.js',
  'icon-180.png','icon-192.png','icon-512.png','manifest.webmanifest',
  'img/solstice.webp','img/blossom.webp','img/firefly.webp',
  'img/harvest.webp','img/vessel.webp','img/seal.webp',
  'img/observatory.webp','img/atelier.webp','img/nocturne.webp',
  'img/rosewindow.webp','img/reliquary.webp','fonts/moon-sans.woff2',
  'fonts/moon-serif.woff2','fonts/moon-script.woff2','starlight.css','hunt.css','hunt.js',
  'data/sprites.json','data/events.json','data/event-feed.json'
];
const files=new Set(pages.map(path=>new URL(path,base).href));
const canonical=base+'index.html';
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(Array.from(files,url=>new Request(url,{credentials:'omit',cache:'reload',redirect:'error'})));
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k!==CACHE&&k.startsWith('moonlit-drop-island-shell-')).map(k=>caches.delete(k)));
    // Do not claim unrelated tabs. A normal launch picks up the new shell.
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||req.headers.has('authorization')||req.headers.has('range'))return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  const name=url.origin+url.pathname;
  const key=name===base?canonical:name;
  if(!files.has(key))return;
  if(url.search && !(/^\?v=\d+$/.test(url.search) && name.startsWith(base+'data/')))return;
  event.respondWith((async()=>{
    // Always prefer the site, including on rollback. A broken connection or a
    // temporary server failure can fall back to the last installed version.
    try{
      const res=await fetch(req);
      if(res.status<500)return res;
      return (await caches.match(key,{cacheName:CACHE}))||res;
    }catch{
      return (await caches.match(key,{cacheName:CACHE}))||Response.error();
    }
  })());
});
