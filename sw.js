"use strict";
/* sw.js — アプリシェルのキャッシュ（タイドリード方式）。
   HTMLはnetwork-first: オンライン時は最新を取り、失敗時だけキャッシュ。
   manifest/iconsはstale-while-revalidate。それ以外は素通し。 */
const VERSION = "v4";
const SHELL_CACHE = "tohan-shell-" + VERSION;
const SHELL_ASSETS = ["./","./index.html","./manifest.webmanifest",
  "./icons/icon-192.png","./icons/icon-512.png",
  "./icons/icon-maskable-512.png","./icons/apple-touch-icon.png"];
const SCOPE_PATH = new URL(self.registration.scope).pathname;
function isShellNavigation(url){return url.origin===self.location.origin&&(url.pathname===SCOPE_PATH||url.pathname===SCOPE_PATH+"index.html");}
function isShellAsset(url){return url.origin===self.location.origin&&(url.pathname===SCOPE_PATH+"manifest.webmanifest"||url.pathname.startsWith(SCOPE_PATH+"icons/"));}
self.addEventListener("install",(event)=>{event.waitUntil((async()=>{
  const cache=await caches.open(SHELL_CACHE);
  await Promise.all(SHELL_ASSETS.map(async(u)=>{try{const r=await fetch(u);if(r&&r.ok)await cache.put(u,r);}catch(e){}}));
  await self.skipWaiting();})());});
self.addEventListener("activate",(event)=>{event.waitUntil((async()=>{
  const names=await caches.keys();
  await Promise.all(names.filter(n=>n.indexOf("tohan-")===0&&n!==SHELL_CACHE).map(n=>caches.delete(n)));
  await self.clients.claim();})());});
self.addEventListener("fetch",(event)=>{
  const req=event.request; if(!req||req.method!=="GET")return;
  let url; try{url=new URL(req.url);}catch(e){return;}
  if(req.mode==="navigate"){
    if(!isShellNavigation(url))return;
    const network=fetch(req).then(res=>{
      if(res&&res.ok){const a=res.clone(),b=res.clone();
        event.waitUntil(caches.open(SHELL_CACHE).then(async c=>{await c.put("./index.html",a);await c.put("./",b);}).catch(()=>{}));}
      return res;});
    const timeout=new Promise(r=>setTimeout(()=>r(null),5000));
    event.respondWith((async()=>{
      let first=null; try{first=await Promise.race([network,timeout]);}catch(e){}
      if(first)return first;
      const cache=await caches.open(SHELL_CACHE);
      const cached=(await cache.match(req,{ignoreSearch:true}))||(await cache.match("./index.html"))||(await cache.match("./"));
      if(cached){network.catch(()=>{});return cached;}
      return network;})());
    return;
  }
  if(isShellAsset(url)){
    event.respondWith((async()=>{
      const cache=await caches.open(SHELL_CACHE);
      const cached=await cache.match(req);
      const network=fetch(req).then(async res=>{if(res&&res.ok)await cache.put(req,res.clone());return res;});
      if(cached){event.waitUntil(network.catch(()=>{}));return cached;}
      return network;})());
  }
});
