const p=S.pl; await p.goto('http://localhost:8375/'); await p.waitForTimeout(1200);
const links=await p.locator('main a').evaluateAll(a=>a.map(x=>x.innerText+' '+x.getAttribute('href')));
const hrefB=links.map(l=>l.split(' ').pop()).find(h=>h.startsWith('/cities/')&&!h.includes(S.A));
await p.goto('http://localhost:8375'+hrefB.match(/\/cities\/[^/]+/)[0]+'/rejection-reasons'); await p.waitForTimeout(1500);
const out={links}; out.two=await S.tryAdd('Ще','Ox'); out.eighty=await S.tryAdd('Ж'.repeat(80),'W'.repeat(80)); out.page=await S.txt();
return out;
