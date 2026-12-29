S.signin=async(p,email,pw)=>{ await p.getByLabel(/Електронна пошта|Email/).fill(email); await p.getByLabel(/^(Пароль|Password)$/).fill(pw); await p.getByRole('button',{name:/^(Увійти|Sign in)$/}).click(); await p.waitForTimeout(1500);
  if(await p.getByLabel(/Код|code/i).count()){ await p.getByLabel(/Код|code/i).first().fill(await S.code(email)); await p.getByRole('button',{name:/Підтверд|Увійти|Confirm|Verify|Sign in/}).click(); await p.waitForTimeout(1800);} };
const p=S.pl; await S.signin(p,'root@example.test','Root-Harbor-2026');
return [p.url(), await p.locator('body').innerText()];
