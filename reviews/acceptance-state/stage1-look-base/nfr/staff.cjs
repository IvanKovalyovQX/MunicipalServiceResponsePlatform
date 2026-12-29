const L=require('./lib.cjs');const {U,pw,go,D}=L;const {check,SPACING}=require('./res.cjs');
const CITY=U.panel+'/cities/11111111-1111-4111-8111-111111111111';
const ID='99cbac3b-3614-4692-8dc3-0363611058ba';
const who=process.argv[2].split(',');
const plan={
 exw:{base:U.portal,pages:['/','/complaints','/complaints/'+ID,'/help','/help/complaints-executor']},
 ctrl:{base:U.portal,pages:['/complaints/unrouted']},
 pa:{base:U.portal,pages:['/','/moderation','/requests','/staff']},
 root:{base:U.portal,pages:['/','/staff']},
 panel:{base:U.panel,pages:['/',CITY.slice(U.panel.length),CITY.slice(U.panel.length)+'/departments',CITY.slice(U.panel.length)+'/routes',CITY.slice(U.panel.length)+'/settings',CITY.slice(U.panel.length)+'/rejection-reasons','/help','/help/departments']},
 noacc:{base:U.panel,pages:['/']},
};
(async()=>{const b=await pw.chromium.launch();
for(const n of who){const {base,pages}=plan[n];
 for(const loc of ['en','uk']){
  const c=await b.newContext({storageState:D+`/state_${n}.json`,viewport:{width:1280,height:800}});await c.addInitScript(l=>localStorage.setItem('msrp.locale',l),loc);const p=await c.newPage();p.setDefaultTimeout(8000);
  for(const [w,h] of [[1280,800],[360,640],[320,640]]){await p.setViewportSize({width:w,height:h});
   for(const path of pages){try{await go(p,base+path);await p.waitForTimeout(500);if(w===320)await p.addStyleTag({content:SPACING});
     await check(p,`${loc} ${w} ${n} ${path.replace(/[0-9a-f-]{36}/,'ID')}`,{walkIt:w===1280&&loc==='en'||w===320&&loc==='uk',axeIt:w===1280,shot:true});
    }catch(e){console.log('FAIL',loc,w,n,path,e.message.slice(0,200));}}
  }
  await c.close();}
}
await b.close();})();
