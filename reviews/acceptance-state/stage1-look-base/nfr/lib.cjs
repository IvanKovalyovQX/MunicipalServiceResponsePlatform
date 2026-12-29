const R='/Users/ivn/Documents/github/mspr';
const pw=require(R+'/tests/e2e/node_modules/@playwright/test');
const AXE=R+'/node_modules/.pnpm/axe-core@4.14.1/node_modules/axe-core/axe.min.js';
const fs=require('fs');
const D=__dirname;
const U={res:'http://localhost:8773',portal:'http://localhost:8774',panel:'http://localhost:8775',mail:'http://localhost:8726',ctl:'http://localhost:8790'};
const PW={res:'Sunny-Harbor-2026',staff:'Quiet-Meadow-2026',root:'Root-Harbor-2026'};
async function codes(){const t=await (await fetch(U.ctl)).text();const m={};for(const x of t.matchAll(/<tr><td>([^<]+@example\.test)<\/td><td>(\d{6})/g))m[x[1]]=x[2];return m;}
const used=new Map();
async function freshCode(e){for(;;){const c=(await codes())[e];if(c&&used.get(e)!==c){used.set(e,c);return c;}await new Promise(r=>setTimeout(r,3000));}}
async function ctx(browser,{locale='en',width=1280,height=900,...o}={}){
  const c=await browser.newContext({viewport:{width,height},...o});
  await c.addInitScript(l=>{if(!sessionStorage.getItem('nfr')){localStorage.setItem('msrp.locale',l);sessionStorage.setItem('nfr','1');}},locale);
  const p=await c.newPage();p.setDefaultTimeout(10000);return p;}
async function settle(p){await p.waitForLoadState('load');await p.waitForSelector('h1',{timeout:8000}).catch(()=>{});await p.waitForTimeout(700);}
async function go(p,u){await p.goto(u);await settle(p);}
async function signInRes(p,email){await go(p,U.res+'/sign-in');await p.fill('input[type=email]',email);await p.fill('input[type=password]',PW.res);await p.locator('form button[type=submit]').click();await p.waitForTimeout(1500);}
async function signInStaff(p,email,base=U.portal){await go(p,base+'/sign-in');await p.fill('input[type=email]',email);await p.fill('input[type=password]',email.startsWith('root')?PW.root:PW.staff);await p.locator('form button[type=submit]').click();await p.waitForURL('**/2fa**');await settle(p);await p.locator('form input').first().fill(await freshCode(email));await p.locator('form button[type=submit]').click();await p.waitForTimeout(2000);await settle(p);}

// ---- in-page measurement ----
function measure(){
  const parse=s=>{const m=s.match(/rgba?\(([^)]+)\)/);if(!m)return null;const a=m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);return {r:a[0],g:a[1],b:a[2],a:a.length>3?a[3]:1};};
  const over=(t,b)=>({r:t.r*t.a+b.r*(1-t.a),g:t.g*t.a+b.g*(1-t.a),b:t.b*t.a+b.b*(1-t.a),a:1});
  const bgOf=el=>{const st=[];for(let e=el;e;e=e.parentElement){const c=parse(getComputedStyle(e).backgroundColor);if(c&&c.a>0){st.push(c);if(c.a>=1)break;}}let b={r:255,g:255,b:255,a:1};for(let i=st.length-1;i>=0;i--)b=over(st[i],b);return b;};
  const L=c=>{const f=v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b);};
  const ratio=(a,b)=>{const x=L(a),y=L(b);return Math.round((Math.max(x,y)+.05)/(Math.min(x,y)+.05)*100)/100;};
  const hex=c=>'#'+[c.r,c.g,c.b].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
  const vis=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>1&&r.height>1&&s.visibility!=='hidden'&&s.display!=='none'&&!el.closest('[aria-hidden=true] svg');};
  const inMap=el=>!!el.closest('.maplibregl-map,[class*=attrib]');
  const name=el=>(el.getAttribute('aria-label')||el.labels?.[0]?.innerText||el.innerText||el.value||el.getAttribute('name')||el.tagName).replace(/\s+/g,' ').trim().slice(0,50);
  const out={text:[],minText:99,small:[],borders:[],icons:[],targets:[],overflow:0,clipped:[],headings:[],landmarks:[],small16:[]};
  const root=document.querySelector('dialog[open]')||document.body;
  for(const el of root.querySelectorAll('*')){
    if(!vis(el)||inMap(el))continue;const s=getComputedStyle(el);
    const own=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||(el.matches('input,textarea,select')&&!['checkbox','radio','file'].includes(el.type));
    if(own&&!el.closest('svg,option,[aria-disabled=true],[disabled]')&&!el.matches('option')){
      const bg=bgOf(el),fg=parse(s.color);if(fg){const r=ratio(over(fg,bg),bg);if(r<4.5)out.text.push([name(el),r,hex(fg),hex(bg)]);}
      const fs_=parseFloat(s.fontSize);if(el.getBoundingClientRect().width>2){out.minText=Math.min(out.minText,fs_);if(fs_<14)out.small.push([name(el),fs_]);}
      if(el.matches('input,textarea,select')&&fs_<16)out.small16.push([name(el),fs_]);
    }
  }
  const off=el=>el.matches('[aria-disabled=true],[disabled],[aria-busy=true]');
  for(const el of root.querySelectorAll('input,textarea,select,button,[class*=_button_],[class*=_language_],summary')){
    if(!vis(el)||off(el)||inMap(el))continue;const s=getComputedStyle(el);const r=el.getBoundingClientRect();
    const outside=bgOf(el.parentElement),inside=bgOf(el);
    const bw=parseFloat(s.borderTopWidth);const bc=parse(s.borderTopColor);
    if(!['checkbox','radio','file'].includes(el.type)){
      const br=bw&&bc&&bc.a?Math.max(ratio(over(bc,outside),outside),0):0;
      const fill=ratio(inside,outside);
      if(Math.max(br,fill)<3)out.borders.push([el.tagName+' '+name(el),'border',br,'fill',fill,bc&&hex(bc),hex(outside)]);
    }
  }
  for(const el of root.querySelectorAll('svg')){if(!vis(el)||inMap(el))continue;const s=getComputedStyle(el);const c=parse(s.color);const bg=bgOf(el);if(c&&ratio(over(c,bg),bg)<3)out.icons.push([el.parentElement.innerText.slice(0,30),ratio(over(c,bg),bg)]);}
  for(const el of root.querySelectorAll('a[href],button,input,select,textarea,summary,[role=tab]')){
    if(!vis(el)||inMap(el))continue;let t=el;if(['checkbox','radio'].includes(el.type))t=el.closest('label')||el;
    if(el.type==='file')continue;const r=t.getBoundingClientRect();
    if(r.height<43.5||r.width<43.5)out.targets.push([el.tagName+' '+name(el),Math.round(r.width),Math.round(r.height)]);
  }
  const de=document.documentElement;out.overflow=de.scrollWidth-de.clientWidth;
  const dlg=document.querySelector('dialog[open]');if(dlg)out.dialogOverflow=dlg.scrollWidth-dlg.clientWidth;
  for(const el of root.querySelectorAll('*')){if(!vis(el)||inMap(el)||el.closest('select,textarea')||el.matches('input'))continue;const s=getComputedStyle(el);const r=el.getBoundingClientRect();
    if(s.clipPath!=='none')continue;
    if((s.overflowX!=='visible'&&el.scrollWidth>el.clientWidth+1)||(s.overflowY==='hidden'&&el.scrollHeight>el.clientHeight+1))out.clipped.push([el.tagName+'.'+el.className+' '+name(el),el.scrollWidth,el.clientWidth,el.scrollHeight,el.clientHeight]);
    else if(r.right>de.clientWidth+1||r.left<-1)out.clipped.push(['outside '+el.tagName+' '+name(el),Math.round(r.left),Math.round(r.right)]);}
  // overlap among controls and text blocks
  const ctl=[...root.querySelectorAll('a[href],button,input,select,textarea,h1,h2,p,label')].filter(e=>vis(e)&&!inMap(e)&&e.getBoundingClientRect().width>2);
  out.overlap=[];for(let i=0;i<ctl.length;i++)for(let j=i+1;j<ctl.length;j++){const a=ctl[i],b=ctl[j];if(a.contains(b)||b.contains(a))continue;const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();const w=Math.min(x.right,y.right)-Math.max(x.left,y.left),h=Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top);if(w>2&&h>2)out.overlap.push([name(a),name(b),Math.round(w),Math.round(h)]);}
  out.headings=[...document.querySelectorAll('h1,h2,h3,h4')].filter(vis).map(h=>h.tagName+':'+h.innerText.slice(0,40)+':'+getComputedStyle(h).fontSize);
  out.landmarks=[...document.querySelectorAll('header,nav,main,aside,footer,dialog[open],[role=region]')].map(e=>e.tagName+(e.getAttribute('aria-label')?'['+e.getAttribute('aria-label')+']':''));
  out.title=document.title;out.lang=document.documentElement.lang;
  return out;
}
async function axe(p){await p.addScriptTag({path:AXE}).catch(()=>{});return p.evaluate(async()=>{const r=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}});return r.violations.map(v=>[v.id,v.impact,v.nodes.length,v.nodes[0].target.join(' ').slice(0,100),v.nodes[0].failureSummary?.slice(0,160)]);});}

function focusInfo(){
  let el=document.activeElement;if(!el||el===document.body)return null;
  const parse=s=>{const m=s.match(/rgba?\(([^)]+)\)/);if(!m)return null;const a=m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);return {r:a[0],g:a[1],b:a[2],a:a.length>3?a[3]:1};};
  const L=c=>{const f=v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b);};
  const ratio=(a,b)=>{const x=L(a),y=L(b);return Math.round((Math.max(x,y)+.05)/(Math.min(x,y)+.05)*100)/100;};
  let box=el;if(el.type==='file'){box=el.closest('label')||el.nextElementSibling||el.parentElement;}
  let s=getComputedStyle(box);
  if(s.outlineStyle==='none'&&box!==el.parentElement){const p=el.parentElement;if(getComputedStyle(p).outlineStyle!=='none'){box=p;s=getComputedStyle(p);}}
  const r=box.getBoundingClientRect();const w=parseFloat(s.outlineWidth),o=parseFloat(s.outlineOffset),ext=s.outlineStyle==='none'?0:w+o;
  const nm=(el.getAttribute('aria-label')||el.labels?.[0]?.innerText||el.innerText||el.value||el.tagName).replace(/\s+/g,' ').trim().slice(0,40);
  const cut=[];
  for(let a=box.parentElement;a&&a!==document.body&&a!==document.documentElement;a=a.parentElement){const cs=getComputedStyle(a);if(cs.overflowX!=='visible'||cs.overflowY!=='visible'){const q=a.getBoundingClientRect();const d=[r.left-ext-(q.left+a.clientLeft),r.top-ext-(q.top+a.clientTop),q.left+a.clientLeft+a.clientWidth-(r.right+ext),q.top+a.clientTop+a.clientHeight-(r.bottom+ext)].map(Math.round);if(d.some(x=>x<0))cut.push([a.tagName+'.'+a.className,d]);}}
  const vw=document.documentElement.clientWidth,vh=innerHeight;
  if(r.left-ext<-0.5||r.right+ext>vw+0.5)cut.push(['viewport-x',Math.round(r.left-ext),Math.round(r.right+ext),vw]);
  if(r.top-ext<-0.5||r.bottom+ext>vh+0.5)cut.push(['viewport-y',Math.round(r.top-ext),Math.round(r.bottom+ext),vh]);
  const covered=new Set();const e=ext?o+w/2:-1;
  for(let i=0;i<=10;i++){const fx=r.left+r.width*i/10,fy=r.top+r.height*i/10;for(const [x,y] of [[fx,r.top-e],[fx,r.bottom+e],[r.left-e,fy],[r.right+e,fy]]){if(x<0||y<0||x>=vw||y>=vh)continue;const h=document.elementFromPoint(x,y);if(h&&h!==box&&!box.contains(h)&&!h.contains(box)){const hr=h.getBoundingClientRect();covered.add(h.tagName+':'+(h.innerText||h.className?.baseVal||h.className||'').toString().slice(0,25)+` [${Math.round(hr.left)},${Math.round(hr.top)},${Math.round(hr.right)},${Math.round(hr.bottom)}] box[${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);}}}
  let bg={r:255,g:255,b:255,a:1};for(let a=box.parentElement;a;a=a.parentElement){const c=parse(getComputedStyle(a).backgroundColor);if(c&&c.a>=1){bg=c;break;}}
  const oc=parse(s.outlineColor);
  return {tag:el.tagName,nm,style:s.outlineStyle,w,o,ratio:oc?ratio(oc,bg):null,cut,covered:[...covered],x:Math.round(r.left),y:Math.round(r.top+scrollY),map:!!el.closest('.maplibregl-map')};
}
async function walk(p,max=80){const seq=[];await p.evaluate(()=>{document.activeElement?.blur();scrollTo(0,0);const d=document.querySelector('dialog[open]');if(!d){const b=document.body;b.tabIndex=-1;b.focus();b.removeAttribute('tabindex');}});
  const seen=new Set();for(let i=0;i<max;i++){await p.keyboard.press('Tab');await p.waitForTimeout(40);const f=await p.evaluate(focusInfo);if(!f)break;const k=f.tag+f.nm+f.x+','+f.y;if(seen.has(k))break;seen.add(k);seq.push(f);}return seq;}
function walkSummary(seq){const bad=[];for(const f of seq){if(f.map)continue;const why=[];if(f.style==='none')why.push('no outline');else{if(f.w<2)why.push('w'+f.w);if(f.ratio<3)why.push('ratio'+f.ratio);}if(f.cut.length)why.push('cut '+JSON.stringify(f.cut));if(f.covered.length)why.push('covered '+f.covered.slice(0,3).join(' | '));if(why.length)bad.push(f.nm+': '+why.join('; '));}
  return {order:seq.map(f=>f.nm+'@'+f.x+','+f.y).join(' > '),minRatio:Math.min(...seq.filter(f=>f.style!=='none'&&!f.map).map(f=>f.ratio)),bad};}
function brief(m){const o={};for(const [k,v] of Object.entries(m)){if(Array.isArray(v)){if(v.length)o[k]=v.slice(0,12);}else o[k]=v;}return o;}
const report=(label,m)=>console.log('## '+label+' '+JSON.stringify(brief(m)));
async function check(p,label,{walkIt=true,axeIt=true,shot=true}={}){
  report(label,await p.evaluate(measure));
  if(axeIt){const a=await axe(p);if(a.length)console.log('  axe',JSON.stringify(a));}
  if(shot)await p.screenshot({path:D+'/shots/'+label.replace(/[^\w-]+/g,'_')+'.png',fullPage:true});
  if(walkIt){const s=walkSummary(await walk(p));console.log('  tab',s.order);console.log('  focus minRatio',s.minRatio,'bad',JSON.stringify(s.bad));}
}
module.exports={pw,U,PW,D,fs,codes,freshCode,ctx,settle,go,signInRes,signInStaff,measure,axe,walk,walkSummary,focusInfo,check,report,brief};
