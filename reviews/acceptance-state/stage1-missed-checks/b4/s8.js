const ex=S.ex; await ex.getByRole('button',{name:'Відхилити'}).click(); await ex.waitForTimeout(1200);
const sel=ex.locator('main select'); const out={sel:await sel.count(), opts:await sel.first().locator('option').allInnerTexts(), t:await S.txt(ex)};
out.boxes=await ex.locator('main textarea, main input, [role=combobox]').evaluateAll(e=>e.map(x=>x.tagName+':'+(x.id)+':'+(x.getAttribute('aria-label')||x.labels?.[0]?.innerText)));
return out;
