const p=S.ex; const out=[]; const d='/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-missed-checks/b3/';
await p.setViewportSize({width:360,height:740});
await p.goto('http://localhost:8374/'); await p.getByRole('button',{name:'УК – Українська'}).click().catch(()=>{});
const picks=[/^Ж+$/, /^Див\./, /^🚧+$/];
for (let i=0;i<3;i++){
  await p.goto('http://localhost:8374/complaints/'+S.c4[i]); await p.waitForTimeout(1500);
  await p.getByRole('button',{name:'Відхилити',exact:true}).click(); await p.waitForTimeout(800);
  const f=p.getByRole('form',{name:'Відхилити'});
  const sel=f.getByRole('combobox');
  if(i===0) out.push({tag:await sel.count()?await sel.evaluate(e=>e.tagName):'radio', options:await sel.locator('option').allInnerTexts()});
  const labels=await sel.locator('option').allInnerTexts(); await sel.selectOption({label:labels.find(l=>picks[i].test(l))});
  await f.getByRole('textbox').fill('Коментар '+i);
  await p.screenshot({path:d+`ch4-reject-form-${i}.png`});
  const sw=await p.evaluate(()=>document.documentElement.scrollWidth);
  await f.getByRole('button',{name:'Відхилити',exact:true}).click(); await p.waitForTimeout(800);
  const dlg=p.getByRole('alertdialog').or(p.getByRole('dialog')); if(await dlg.count()){ await p.screenshot({path:d+`ch4-reject-confirm-${i}.png`}); await dlg.getByRole('button',{name:'Відхилити'}).click(); } await p.waitForTimeout(1800);
  await p.screenshot({path:d+`ch4-card-${i}.png`,fullPage:true});
  out.push({i,sw,after:await p.evaluate(()=>document.documentElement.scrollWidth), line:(await p.locator('main').innerText()).split('\n').filter(l=>l.includes('Причина'))});
}
return out;
