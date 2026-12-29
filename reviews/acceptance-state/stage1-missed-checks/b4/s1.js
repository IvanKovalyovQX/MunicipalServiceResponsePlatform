S.A='11111111-1111-4111-8111-111111111111';
S.url='http://localhost:8375/cities/'+S.A+'/rejection-reasons';
const p=await S.page('pl');
await p.goto(S.url); await p.waitForTimeout(1500);
return [p.url(), await p.locator('body').innerText()];
