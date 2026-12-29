const ex=await S.page('ex'); await ex.goto('http://localhost:8374/complaints/'+S.C.id); await ex.waitForTimeout(1200);
if(ex.url().includes('sign-in')){ await S.signin(ex,'ex-w@example.test','Quiet-Meadow-2026'); await ex.goto('http://localhost:8374/complaints/'+S.C.id); await ex.waitForTimeout(1500);}
return [await S.txt(ex), await ex.locator('main button').allInnerTexts()];
