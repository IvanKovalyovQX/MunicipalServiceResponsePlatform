const p=S.pl; const out=[];
const pad=(s,n=80)=>(s+' '+'дуже довга назва причини відхилення звернення мешканця міста '.repeat(3)).slice(0,n).trim().padEnd(n,'я');
const names=[
 ['spaces80', pad('Приватна'), pad('Private')],
 ['nospace80', 'Ж'.repeat(80), 'W'.repeat(80)],
 ['over81', 'Щ'.repeat(81), 'M'.repeat(81)],
 ['lookalike-mixed', 'Дублiкат', 'Duplicatе'],
 ['lookalike-space', '  дублікат  ', 'DUPLICATE '],
 ['lookalike-dot', 'Дублікат.', 'Duplicate.'],
 ['lookalike-zw', 'Спа\u200Bм', 'Spa\u200Bm'],
 ['lookalike-nbsp', 'Недостатньо\u00A0інформації', 'Insufficient\u00A0information'],
 ['apos1', 'Об’єкт приватний', 'Owner’s property'],
 ['apos2', "Об'єкт приватний", "Owner's property"],
 ['emoji', '🚧'.repeat(80), 'Road works 🚧👷‍♀️'],
 ['web', 'Див. http://example.test/ne-nasha-sprava або www.example.com', 'See https://example.test/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'],
 ['markup', '<b>Жирна</b> {{reason}} &amp;', '<a href="http://example.test">click</a>'],
];
for (const [k,uk,en] of names) {
  const add=p.getByRole('button',{name:'Додати причину'});
  let d=p.getByRole('dialog');
  if(!(await d.count())) { await add.click(); await p.waitForTimeout(500); }
  await d.getByRole('textbox',{name:'Назва українською'}).fill(uk); await d.getByRole('textbox',{name:'Назва англійською'}).fill(en);
  const vals=[await d.getByRole('textbox',{name:'Назва українською'}).inputValue().then(v=>[...v].length), await d.getByRole('textbox',{name:'Назва англійською'}).inputValue().then(v=>[...v].length)];
  await d.getByRole('button',{name:'Зберегти'}).click(); await p.waitForTimeout(1200);
  const open=await p.getByRole('dialog').count();
  const msg=open? (await p.getByRole('dialog').innerText()).replace(/\n+/g,' | ') : (await p.locator('main [role=status]').first().innerText().catch(()=>''));
  const sw=await p.evaluate(()=>[document.documentElement.scrollWidth, window.innerWidth, ...[...document.querySelectorAll('[role=dialog]')].map(e=>e.scrollWidth+'/'+e.clientWidth)]);
  out.push({k,vals,saved:!open,msg:msg.slice(0,250),sw});
  if(open){ await p.screenshot({path:`/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-missed-checks/b3/ch4-dialog-${k}.png`}); await p.getByRole('dialog').getByRole('button',{name:'Скасувати'}).click(); await p.waitForTimeout(500); }
}
await p.screenshot({path:'/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-missed-checks/b3/ch4-admin-list-360.png',fullPage:true});
out.push({sw:await p.evaluate(()=>[document.documentElement.scrollWidth, window.innerWidth]), names:await p.locator('main article h2').allInnerTexts()});
return out;
