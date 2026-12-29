#!/usr/bin/env node
// Print complaint emails without links. Usage: node mail.sh <since ISO> [needle]
(async () => {
  const base = 'http://localhost:8326/api/v1';
  const since = process.argv[2] || '';
  const list = (await (await fetch(`${base}/messages?limit=100`)).json()).messages;
  for (const m of list.filter((x) => x.Created >= since).reverse()) {
    const d = await (await fetch(`${base}/message/${m.ID}`)).json();
    const text = d.Text.replace(/https?:\/\/\S+/g, '<link>').replace(/\n\s*\n+/g, '\n');
    console.log(`--- ${m.Created} to ${m.To[0].Address} | ${m.Subject}\n${text}`);
  }
})();
