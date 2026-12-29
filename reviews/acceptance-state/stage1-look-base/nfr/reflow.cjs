const L=require('./lib.cjs');const {U,pw,go,ctx,measure,walk,walkSummary,D}=L;
const SPACING='*{line-height:1.5!important;letter-spacing:0.12em!important;word-spacing:0.16em!important}p{margin-bottom:2em!important}';
const pages=[['res','/sign-in'],['res','/register'],['res','/check-email'],['res','/confirm-email'],['res','/confirm-email#t=bad'],['res','/forgot-password'],['res','/reset-password'],['res','/reset-password#t=bad'],
 ['portal','/sign-in'],['portal','/forgot-password'],['portal','/set-password#t=bad'],['portal','/request-access'],['portal','/2fa'],['panel','/sign-in'],['panel','/2fa'],['panel','/setup-needed']];
module.exports={SPACING,pages};
if(require.main===module)(async()=>{const b=await pw.chromium.launch();
for(const loc of ['uk','en'])for(const [w,h,sp] of [[320,640,1],[320,256,0],[640,480,1],[360,640,0]]){const p=await ctx(b,{locale:loc,width:w,height:h});
 for(const [a,path] of pages){await p.goto('about:blank');await go(p,U[a]+path);if(sp)await p.addStyleTag({content:SPACING});
  const sub=p.locator('main form button[type=submit]');
  for(const state of ['', ' ERR']){
   if(state){if(!await sub.count())break;await sub.first().click();await p.waitForTimeout(600);}
   const m=await p.evaluate(measure);const s=walkSummary(await walk(p));
   const bad=s.bad.filter(x=>!/^(УК|EN) –/.test(x));
   const out={overflow:m.overflow,clipped:m.clipped,overlap:m.overlap,small:m.small,targets:m.targets,bad};
   if(out.overflow||out.clipped.length||out.overlap.length||out.small.length||out.targets.length||bad.length)console.log(loc,w+'x'+h,sp?'spaced':'',a,path+state,JSON.stringify(out).slice(0,900));
   if(sp&&w===320)await p.screenshot({path:D+`/shots/r320_${loc}_${a}${path.replace(/\W+/g,'_')}${state.trim()}.png`,fullPage:true});
  }
 }
 await p.context().close();console.log('done',loc,w,h,sp);}
await b.close();})();
