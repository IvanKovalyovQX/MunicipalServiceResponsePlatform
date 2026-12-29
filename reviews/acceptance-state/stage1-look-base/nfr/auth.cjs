const L=require('./lib.cjs');const {U,pw,go,ctx,D}=L;
(async()=>{const b=await pw.chromium.launch();
const dump=async(p,l)=>console.log(l,p.url(),JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('a[href],button,select')].map(e=>(e.getAttribute('href')||e.tagName)+'='+(e.innerText||e.getAttribute('aria-label')||'').replace(/\s+/g,' ').slice(0,30)).slice(0,50))));
const people={r2:async p=>L.signInRes(p,'r2@example.test'),exw:p=>L.signInStaff(p,'ex-w@example.test'),ctrl:p=>L.signInStaff(p,'ctrl-a@example.test'),pa:p=>L.signInStaff(p,'pa-a@example.test'),root:p=>L.signInStaff(p,'root@example.test'),panel:p=>L.signInStaff(p,'root@example.test',U.panel),noacc:p=>L.signInStaff(p,'pa-a2@example.test',U.panel)};
for(const [n,f] of Object.entries(people)){const p=await ctx(b,{locale:'en'});try{await f(p);await dump(p,n);await p.context().storageState({path:D+`/state_${n}.json`});}catch(e){console.log(n,e.message.slice(0,300),p.url())}}
await b.close();})();
