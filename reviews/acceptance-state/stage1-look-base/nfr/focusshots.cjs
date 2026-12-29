const L=require('./lib.cjs');const {U,pw,go,ctx,D}=L;
(async()=>{const b=await pw.chromium.launch();
const shot=async(p,name,n)=>{await p.evaluate(()=>{document.activeElement?.blur();document.body.tabIndex=-1;document.body.focus();document.body.removeAttribute('tabindex')});for(let i=0;i<n;i++)await p.keyboard.press('Tab');await p.waitForTimeout(100);await p.screenshot({path:D+`/shots/focus_${name}.png`});};
let p=await ctx(b,{locale:'uk',width:320,height:640});await go(p,U.res+'/sign-in');
await shot(p,'320_brand',1);await shot(p,'320_navsignin',2);
const links=await p.locator('main a').count();await p.locator('main a').last().focus();await p.keyboard.press('Shift+Tab');await p.screenshot({path:D+'/shots/focus_320_link_register.png'});await p.keyboard.press('Tab');await p.screenshot({path:D+'/shots/focus_320_link_forgot.png'});
p=await ctx(b,{locale:'en',width:1280,height:700});await go(p,U.res+'/register');await shot(p,'1280_lang',3);await shot(p,'1280_password_hint',6);
await go(p,U.res+'/sign-in');await p.locator('main a').last().focus();await p.keyboard.press('Shift+Tab');await p.locator('main a').last().hover();await p.screenshot({path:D+'/shots/focus_1280_link_hover.png'});
await b.close();})();
