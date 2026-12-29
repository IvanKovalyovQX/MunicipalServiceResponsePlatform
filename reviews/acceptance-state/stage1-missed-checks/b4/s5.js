const p=S.pl; const out={}; out.retry=await S.txt();
await p.reload(); await p.waitForTimeout(1500); out.reload=[p.url(), (await S.txt()).includes('Add reason'), await S.nav()];
out.buttons=await p.locator('main button').evaluateAll(b=>b.map(x=>x.getAttribute('aria-label')||x.innerText));
await p.screenshot({path:S.d+'ac02-page-en.png',fullPage:true});
await p.getByRole('button',{name:/^УК/}).click(); await p.waitForTimeout(800); out.uk=await S.txt(); await p.screenshot({path:S.d+'ac02-page-uk.png',fullPage:true});
await p.getByRole('button',{name:/^EN/}).click(); await p.waitForTimeout(800); out.en=(await S.txt()).slice(0,100);
const x=await S.page('adm_pa'); await x.getByRole('button',{name:/^EN/}).click(); await x.waitForTimeout(800); out.noaccessEn=await S.txt(x);
return out;
