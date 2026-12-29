const p=S.pl; const out={};
await p.goto('http://localhost:8375/cities/'+S.A); await p.waitForTimeout(1200); out.cat=[await S.nav(), (await S.txt()).slice(0,150)];
await p.locator('nav a',{hasText:'Rejection reasons'}).click(); await p.waitForTimeout(1200); out.fromCat=[p.url(), await S.nav()];
return out;
