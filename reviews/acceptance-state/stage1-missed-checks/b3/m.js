const d='/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-missed-checks/b3/';
const ctx=await browser.newContext({viewport:{width:640,height:480}}); const p=await ctx.newPage();
for (const [n,c] of [['r1a','#c22'],['r2a','#2a2'],['r2b','#22c'],['r3a','#c80']]) { await p.setContent(`<body style="margin:0;background:${c};color:#fff;font:bold 90px sans-serif;display:flex;height:480px;align-items:center;justify-content:center">${n.toUpperCase()}</body>`); await p.screenshot({path:d+n+'.jpg',type:'jpeg'}); }
await ctx.close();
// video for evidence: the product's own test video, taken from a resident complaint
const f=await S.ctl('files',{who:'r1',photos:0,videos:1}); const vid=f.match(/"([0-9a-f-]+)"/)[1];
const r=await S.ctl('submitText',{who:'r1',category:'Road surfacing',district:'West',text:'video source for tester',mediaIds:JSON.stringify([vid]),objectId:''});
const id=r.match(/"id":"([^"]+)"/)[1];
const g=S.r1; await g.goto('http://localhost:8373/my-complaints/'+id); await g.waitForTimeout(2500);
const src=await g.locator('video').evaluate(v=>v.currentSrc||v.querySelector('source')?.src);
const res=await g.request.get(src); (await import('node:fs')).writeFileSync(d+'video.mp4', await res.body());
return [res.status(), res.headers()['content-type']];
