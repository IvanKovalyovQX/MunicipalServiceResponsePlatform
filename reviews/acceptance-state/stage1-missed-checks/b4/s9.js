const p=S.pl; await p.getByRole('button',{name:'Enable: Duplicate'}).click(); await p.waitForTimeout(1200);
const ex=S.ex; await ex.reload(); await ex.waitForTimeout(1500); await ex.getByRole('button',{name:'Відхилити'}).click(); await ex.waitForTimeout(1200);
const opts=await ex.locator('main select option').allInnerTexts();
await ex.locator('main select').selectOption({label:'Приватна територія'}); await ex.locator('main textarea').fill('COMMENT-B4-C приватний двір');
await ex.screenshot({path:S.d+'ac03-form.png',fullPage:true});
await ex.locator('main form').getByRole('button',{name:'Відхилити'}).click(); await ex.waitForTimeout(1500);
const conf=(await ex.getByRole('dialog').count())? await ex.getByRole('dialog').innerText():'';
if(conf) { await ex.getByRole('dialog').getByRole('button',{name:'Відхилити'}).click(); await ex.waitForTimeout(2000);}
await ex.screenshot({path:S.d+'ac03-card.png',fullPage:true});
return {done:await p.getByRole('status').allInnerTexts(), opts, conf, card:await S.txt(ex)};
