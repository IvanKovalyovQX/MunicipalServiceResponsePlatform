const p=S.pl, ex=S.ex; const out={reset:await S.ctl('reset')};
await p.bringToFront(); await p.goto(S.url); await p.waitForTimeout(1500); if((await S.txt()).includes('Причини відхилення')){await p.getByRole('button',{name:/^EN/}).click(); await p.waitForTimeout(600);}
out.start=await S.txt(); const d=p.getByRole('dialog');
for(const n of ['Not a municipal problem','Duplicate','Insufficient information']){ await p.getByRole('button',{name:'Disable: '+n}).click(); await d.getByRole('button',{name:'Disable'}).click(); await p.waitForTimeout(1200); }
const reqs=[]; const h=async r=>{ if(r.request().method()==='PUT') reqs.push(r.status()+' '+await r.text()); }; p.on('response',h);
const before=await S.fp();
await p.getByRole('button',{name:'Disable: Spam'}).click(); await d.getByRole('button',{name:'Disable'}).click(); await p.waitForTimeout(1500);
out.last={dialogs:await d.count(), dlg:await d.innerText(), same:before===await S.fp(), reqs, alerts:await d.getByRole('alert').allInnerTexts()};
await p.screenshot({path:S.d+'ac07-last.png'}); p.off('response',h);
await d.getByRole('button',{name:'Cancel'}).click();
const C4=await S.mk('b4 C4: остання причина'); await S.open(C4.id,ex); out.opts=await ex.locator('main select option').allInnerTexts(); await ex.locator('main select').selectOption({label:'Спам'}); await ex.locator('main textarea').fill('COMMENT-B4-C4'); await ex.locator('main form').getByRole('button',{name:'Відхилити'}).click(); await S.confirm(); out.c4=(await S.txt(ex)).split('Фото та відео')[1];
await p.bringToFront(); await p.getByRole('button',{name:'Enable: Duplicate'}).click(); await p.waitForTimeout(1200); out.two=await S.txt();
out.all=await S.ctl('disableAll'); await p.reload(); await p.waitForTimeout(1500); out.allOff=await S.txt(); await p.screenshot({path:S.d+'ac07-alloff.png',fullPage:true});
await p.getByRole('button',{name:'Enable: Spam'}).click(); await p.waitForTimeout(1500); out.enabled=[await p.getByRole('status').allInnerTexts(), await S.txt()];
out.reset2=await S.ctl('reset');
return out;
