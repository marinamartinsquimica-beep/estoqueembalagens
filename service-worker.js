const CACHE_NAME = "embalagens-profissional-2026.10.25.18";
const URLS_TO_CACHE = [
  "./",
  "./index.html",
  "./manifest.json",
  "./version.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(URLS_TO_CACHE)));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    Promise.all([
      caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))),
      self.clients.claim()
    ])
  );
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  // Não armazena respostas externas em cache.
  if (url.origin !== self.location.origin) return;
  const isVersionFile = url.pathname.endsWith("/version.json");

  if (isVersionFile) {
    event.respondWith(fetch(event.request, { cache: "no-store" }).catch(() => caches.match(event.request)));
    return;
  }

  event.respondWith(
    fetch(event.request, event.request.mode === "navigate" ? { cache: "no-store" } : undefined)
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(event.request).then(resp => resp || caches.match("./index.html")))
  );
});

// Notificações reais, independentes de abas abertas. Exclusivas deste PWA.
const PUSH_APP='controle', PUSH_DB='emb-notificacoes-'+PUSH_APP;
function pushDB(){return new Promise((res,rej)=>{const r=indexedDB.open(PUSH_DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('dados');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function reservarEvento(p){
 const db=await pushDB();
 try{return await new Promise((res,rej)=>{
  const tx=db.transaction('dados','readwrite'), st=tx.objectStore('dados'), r=st.get('estado');let ok=false;
  r.onsuccess=()=>{
   if(!r.result?.ativo||r.result.inscricao!==p.subscription)return;
   const k=st.get('event:'+p.event);k.onsuccess=()=>{
    if(k.result!==undefined)return;
    st.put(Date.now(),'event:'+p.event);ok=true;
    const c=st.openCursor();c.onsuccess=()=>{const v=c.result;if(v){if(typeof v.key==='string'&&v.key.startsWith('event:')&&v.value<Date.now()-30*86400000)v.delete();v.continue()}};
   }
  };
  tx.oncomplete=()=>res(ok);tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);
 })}finally{db.close()}
}
async function liberarEvento(p){
 const db=await pushDB();try{await new Promise((res,rej)=>{const tx=db.transaction('dados','readwrite');tx.objectStore('dados').delete('event:'+p.event);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)})}finally{db.close()}
}
const idPush=v=>typeof v==='string'&&/^[0-9a-f-]{36}$/i.test(v);
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  let p;try{p=event.data?.json()}catch{return}
  if(!p||p.v!==1||p.app!==PUSH_APP||!idPush(p.event)||!idPush(p.subscription))return;
  const titulo=p.tipo==='novo_pedido'&&PUSH_APP==='galpao'?'Novo pedido de embalagens':p.tipo==='atendimento_integral'&&PUSH_APP==='controle'?'Atendimento finalizado':p.tipo==='atendimento_excedente'&&PUSH_APP==='controle'?'Atendimento finalizado com excedente':null;
  if(!titulo||!await reservarEvento(p))return;
  try{await self.registration.showNotification('Controle de Embalagens',{body:titulo+'. Toque para conferir.',icon:'./icons/icon-192.png',tag:'emb-'+p.event,renotify:false,data:{app:PUSH_APP,event:p.event},timestamp:Date.now()})}catch(e){await liberarEvento(p);throw e}
 })().catch(()=>{}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 if(event.notification.data?.app!==PUSH_APP)return;
 event.waitUntil((async()=>{
  const scope=new URL(self.registration.scope);
  const wins=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const w=wins.find(c=>{try{const u=new URL(c.url);return u.origin===scope.origin&&u.pathname.startsWith(scope.pathname)}catch{return false}});
  if(w){w.postMessage({type:'EMB_PUSH_CLICADO',app:PUSH_APP});return w.focus()}
  const u=new URL('./?notificacao=1',scope);return self.clients.openWindow(u.href);
 })());
});
