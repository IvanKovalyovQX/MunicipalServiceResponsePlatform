const p=S.pl; const out={};
await p.goto(S.url); await p.waitForTimeout(1200);
await p.locator('nav a',{hasText:'Settings'}).click(); await p.waitForTimeout(1200); out.settings=[p.url(), await S.nav()];
await p.locator('nav a',{hasText:'Rejection reasons'}).click(); await p.waitForTimeout(1200); out.back=[p.url(), await S.nav()];
for (const n of ['Categories','Departments','Routes']) { await p.locator('nav a',{hasText:n}).click(); await p.waitForTimeout(1200); out[n]=[p.url(), await S.nav()]; }
await p.goto('http://localhost:8375/cities/00000000-0000-4000-8000-000000000000/rejection-reasons'); await p.waitForTimeout(1500); out.unknown=await S.txt(); out.unknownLinks=await p.locator('main a').evaluateAll(a=>a.map(x=>x.innerText+' '+x.getAttribute('href')));
await p.screenshot({path:S.d+'ac02-unknown.png'});
out.stop=await S.ctl('stop',{service:'catalog-service'});
await p.goto(S.url); await p.waitForTimeout(7000); out.stopped=await S.txt(); await p.screenshot({path:S.d+'ac02-stopped.png'});
out.start=await S.ctl('start',{service:'catalog-service'}); await p.waitForTimeout(3000);
await p.getByRole('button',{name:'Try again'}).click(); await p.waitForTimeout(2500); out.retry=(await S.txt()).slice(0,300);
return out;
