// node test-b-r2-api.mjs register|login|delete <email>   (invented accounts of the disposable system accb)
const API = 'http://127.0.0.1:52203/api/v1';
const MAIL = 'http://127.0.0.1:51201/api/v1';
const PW = 'Sunny-Harbor-2026';
const [cmd, email] = process.argv.slice(2);

const call = async (method, path, body, cookie) => {
  const headers = { origin: 'http://localhost:5173', 'x-msrp-csrf': '1', 'content-type': 'application/json' };
  if (cookie) headers.cookie = cookie;
  const r = await fetch(API + path, { method, headers, body: body && JSON.stringify(body) });
  return { s: r.status, c: r.headers.get('set-cookie')?.split(';')[0], t: await r.text() };
};
const login = () => call('POST', '/auth/login', { email, password: PW });
const json = async (url) => (await fetch(url)).json();
const mailToken = async () => {
  for (let i = 0; i < 30; i++) {
    const list = await json(`${MAIL}/search?query=${encodeURIComponent('to:' + email)}`);
    if (list.messages?.length) {
      const message = await json(`${MAIL}/message/${list.messages[0].ID}`);
      const token = /#t=([A-Za-z0-9._-]+)/.exec(message.Text)?.[1];
      if (token) return token;
    }
    await new Promise((done) => setTimeout(done, 1000));
  }
  throw new Error('no mail with a link');
};

if (cmd === 'register') {
  const r = await call('POST', '/auth/register', { email, password: PW, locale: 'en' });
  const c = await call('POST', '/auth/email/confirm', { token: await mailToken(), password: PW });
  console.log(email, 'register', r.s, 'confirm', c.s);
}
if (cmd === 'login') {
  const r = await login();
  console.log(email, 'login', r.s, r.s === 200 ? '' : JSON.parse(r.t).code);
}
if (cmd === 'delete') {
  const r = await login();
  const d = await call('DELETE', '/me', { password: PW }, r.c);
  console.log(email, 'login', r.s, 'delete', d.s, d.t.slice(0, 200));
}
