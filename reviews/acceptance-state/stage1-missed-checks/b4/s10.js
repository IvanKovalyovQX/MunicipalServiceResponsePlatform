const ex=S.ex; 
S.confirm=async(pg=S.ex)=>{ await pg.getByRole('heading',{name:/Відхилити звернення/}).locator('..').getByRole('button',{name:'Відхилити'}).click(); await pg.waitForTimeout(2500); };
await S.confirm();
await ex.screenshot({path:S.d+'ac03-card.png',fullPage:true});
return {at:new Date().toISOString(), card:await S.txt(ex)};
