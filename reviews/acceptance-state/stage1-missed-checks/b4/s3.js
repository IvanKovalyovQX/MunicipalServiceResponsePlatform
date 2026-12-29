const out={};
for(const [k,e] of [['adm_ex','ex-w'],['adm_ctrl','ctrl-a'],['adm_pa','pa-a']]){ const p=await S.page(k); await p.goto(S.url); await p.waitForTimeout(1000); if(p.url().includes('sign-in')) await S.signin(p,e+'@example.test','Quiet-Meadow-2026'); await p.waitForTimeout(800);
 const first=[p.url(), await p.locator('body').innerText()]; await p.goto(S.url); await p.waitForTimeout(1500); out[e]={afterSignin:first, direct:[p.url(), await p.locator('body').innerText()]}; await p.screenshot({path:'/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-missed-checks/b4/ac01-'+e+'.png'}); }
return out;
