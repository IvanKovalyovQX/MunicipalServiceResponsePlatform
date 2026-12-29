const p=S.pl; await p.getByRole('button',{name:/^EN/}).click(); await p.waitForTimeout(600); await p.reload(); await p.waitForTimeout(1200); return (await S.txt()).slice(0,200);
