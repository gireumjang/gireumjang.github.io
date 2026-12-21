// 로고 '종지 한 줄' + 얇은 한글 '기름장' (2026-12-21) → 시작 화면·탭 아이콘·홈 화면 아이콘·카톡 미리보기를 한 그림에서 뽑음
//   실행: node scripts/build_logo.mjs   (크롬 필요)
//   만드는 것: index.html 의 <!--LOGO-->(시작 화면)·<!--HOME-->(홈 버튼), favicon.svg, favicon-32.png, apple-touch-icon.png, og.png  → 바꾸면 index.html 의 ?v= 올릴 것 (브라우저·카톡 캐시)
//   글자 굵기 = word() 의 m(세로)·h(가로), 자간 = GAP. 움직임은 index.html 의 SPLASH
import fs from 'fs';import os from 'os';import path from 'path';import {spawn} from 'child_process';import {fileURLToPath} from 'url';
const APP=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','app'),GAP=18;
const bez=(p,t)=>{if(p.length==2)return[p[0][0]+(p[1][0]-p[0][0])*t,p[0][1]+(p[1][1]-p[0][1])*t];const u=1-t,c=[u*u*u,3*u*u*t,3*u*t*t,t*t*t];return[0,1].map(i=>c.reduce((s,k,j)=>s+k*p[j][i],0))};
// 획 하나: 가운데선 p, 굵기 w=[시작,중간,끝], c0·c1 = 양 끝을 비스듬히 자르는 정도
const S=(p,w,r,c0=0,c1=0)=>{const N=24,L=[],R=[];for(let i=0;i<=N;i++){const t=i/N,[x,y]=bez(p,t),a=bez(p,Math.max(0,t-.01)),b=bez(p,Math.min(1,t+.01));let dx=b[0]-a[0],dy=b[1]-a[1];const l=Math.hypot(dx,dy);dx/=l;dy/=l;
 const W=((1-t)*(1-2*t)*w[0]+4*t*(1-t)*w[1]+t*(2*t-1)*w[2])/2-r,s=i==0?-c0:i==N?c1:0;L.push([x+dy*W+dx*s,y-dx*W+dy*s]);R.push([x-dy*W-dx*s,y+dx*W-dy*s])}
 return `<path stroke-width="${2*r}" d="M${[...L,...R.reverse()].map(q=>q.map(n=>n.toFixed(2)).join(' ')).join('L')}Z"/>`};
function word(v,col,oil,dot){const r=[1.2,2,2.6][v],T=[0,2.2,5][v],m=11.5,h=9.4,k=[0,1,2][v];
 const hz=(x0,x1,y,w=h)=>S([[x0,y+T/2],[x1,y-T/2]],[w*(1+.08*k),w*(1-.05*k),w*(1+.05*k)],r,k*1.6,k*1.2);
 const vt=(x,y0,y1,w=m)=>S([[x-k*.5,y0],[x+k*.2,y1]],[w*(1+.1*k),w*(1-.03*k),w*(1-.12*k)],r,-k*2.6,-k*1.4);
 const iv=(x,y0,y1)=>S([[x+k*.4,y0],[x-k*.4,y1]],[m*(1-.03*k),m*(1-.05*k),m*(1-.08*k)],r);
 const gi=S([[54,18-T/2],[54,56],[38,84],[8-k,101]],[m,m,m*(1-.2*k)],r,0,0)+hz(6,61.2,19)+vt(88,3-k,119+k);
 const re=hz(13,88,12)+iv(80.5,13-T*.35,31-T*.35)+hz(13,88,31.5)+iv(20.7,32+T*.35,51+T*.35)+hz(13,90,51)+hz(-2,102,72)+iv(20.7,91+T*.35,113+T*.35)+iv(79.8,91-T*.35,113-T*.35)+hz(13,87.5,90.5)+hz(13,87.5,113.5);
 const ja=S([[33,17],[33,36],[22,49],[3-k,59]],[m,m,m*(1-.22*k)],r)+S([[33,20],[34,36],[46,48],[63+k,56]],[m*.9,m,m*(1+.08*k)],r)+hz(4,64,15)+vt(86,3-k,66+k)+(dot?'':hz(86,109,33));
 const R=25.5,ry=R-k*.8,q=m*.86;   // ㅇ: 위는 얇고 아래는 도톰
 const ring=`<path fill-rule="evenodd" stroke="none" d="M${54-R-k} 94A${R+k} ${ry} 0 1 1 ${54+R+k} 94A${R+k} ${ry} 0 1 1 ${54-R-k} 94ZM${54-R+q} ${94-k*.9}A${R-q} ${ry-q+k*.4} 0 1 0 ${54+R-q} ${94-k*.9}A${R-q} ${ry-q+k*.4} 0 1 0 ${54-R+q} ${94-k*.9}Z"/>`;
 const dr=`<path fill="#ffc83c" transform="translate(54 ${94+ry-3}) scale(.36) translate(-50 -6)" d="M50 6C58 24 80 38 80 62A30 30 0 0 1 20 62C20 38 42 24 50 6Z"/>`;
 return `<g fill="${col}" stroke="${col}" stroke-linejoin="round">${gi}<g transform="translate(${114+GAP} 0)">${re}</g><g transform="translate(${230+GAP*2} 0)">${ja}${ring}</g></g>${oil?`<g transform="translate(${230+GAP*2} 0)">${dr}</g>`:''}`}

// 종지: 가운데 소용돌이에서 시작해 테두리 → 바닥 → 오른쪽 끝까지 선 하나. IN = 기름이 담기는 안쪽
const LINE='M100 84C88 84 80 89 83 94C88 101 124 99 124 88C124 74 58 70 34 82C18 90 22 104 34 122C48 142 72 150 100 150C128 150 152 142 166 122C176 107 182 96 176 84';
const IN='M34 82C18 90 22 104 34 122C48 142 72 150 100 150C128 150 152 142 166 122C176 107 182 96 176 84Z',OIL='#ffc83c';
const line=(c,w,a='')=>`<path${a} d="${LINE}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const bowl=(c,w)=>`<clipPath id="in"><path d="${IN}"/></clipPath><path clip-path="url(#in)" fill="${OIL}" d="M0 111Q100 105 200 111V160H0Z"/>${line(c,w)}`;
const name=c=>`<g transform="translate(52.9 188) scale(.25)">${word(1,c,0)}</g>`;
const icon=(size,w,r)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${r}" fill="#000"/><g transform="translate(${size/2-99.5} ${size/2-112})">${bowl('#fff',w)}</g></svg>`;
// 시작 화면: 200단위 → U배 px. 기름·방울은 HTML 층(transform 만 움직여서 앱이 바빠도 안 끊김)
const U=.84,scale=d=>{let i=0;return d.replace(/-?[\d.]+/g,n=>((i++%2?+n-30:+n)*U).toFixed(1))};
const splash=`<div id="spLogo"><div class="spoilbox" style="clip-path:path('${scale(IN)}')"><i id="spOil"></i></div><svg id="spFall" viewBox="0 0 100 100"><path fill="${OIL}" d="M50 6C58 24 80 38 80 62A30 30 0 0 1 20 62C20 38 42 24 50 6Z"/></svg><svg class="spbowl" viewBox="0 30 200 126">${line('#fff',7,' id="spLine" pathLength="1"')}</svg><svg id="spName" viewBox="52 186 96 36">${name('#fff')}</svg></div>`;
const f=path.join(APP,'index.html'),old=fs.readFileSync(f,'utf8'),re=/<!--LOGO-->[\s\S]*?<!--\/LOGO-->/,re2=/<!--HOME-->[\s\S]*?<!--\/HOME-->/;
// 검색창 옆 홈 버튼의 채워진 종지 (선은 글자색을 따라가서 밝은 모드에선 검정)
const home=`<svg viewBox="16 66 168 94" aria-hidden="true"><clipPath id="hin"><path d="${IN}"/></clipPath><g clip-path="url(#hin)"><path class="hoil" fill="${OIL}" d="M0 111Q100 105 200 111V160H0Z"/></g>${line('currentColor',10.5)}</svg>`;
if(!re.test(old)||!re2.test(old)){console.error('index.html 에 LOGO 자리가 없음');process.exit(1)}
fs.writeFileSync(f,old.replace(re,()=>`<!--LOGO-->${splash}<!--/LOGO-->`).replace(re2,()=>`<!--HOME-->${home}<!--/HOME-->`));
const fav=icon(184,11,40);fs.writeFileSync(path.join(APP,'favicon.svg'),fav+'\n');
// PNG 는 크롬으로 찍음
const wait=ms=>new Promise(r=>setTimeout(r,ms)),dir=fs.mkdtempSync(path.join(os.tmpdir(),'logo-'));
const chrome=['C:/Program Files/Google/Chrome/Application/chrome.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(f=>fs.existsSync(f));
const ps=spawn(chrome,['--headless=new','--remote-debugging-port=29877','--user-data-dir='+dir,'about:blank']);
let t;for(let i=0;i<40&&!t;i++){await wait(250);try{t=(await(await fetch('http://localhost:29877/json')).json()).find(x=>x.type=='page')}catch{}}
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const cdp=(method,params={})=>new Promise(r=>{const i=++id;ws.addEventListener('message',function h(m){const d=JSON.parse(m.data);if(d.id==i){ws.removeEventListener('message',h);r(d.result)}});ws.send(JSON.stringify({id:i,method,params}))});
const png=async(file,w,h,svg)=>{await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});await cdp('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});
 await cdp('Runtime.evaluate',{expression:`document.open();document.write(${JSON.stringify(`<!doctype html><style>*{margin:0}svg{display:block;width:${w}px;height:${h}px}</style>${svg}`)});document.close();new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`,awaitPromise:true});
 fs.writeFileSync(path.join(APP,file),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));console.log(file)};
await png('favicon-32.png',32,32,fav);
await png('apple-touch-icon.png',180,180,icon(214,8.5,0));   // 모서리는 아이폰이 깎음
// 카톡 미리보기: 흰 바탕, 로고는 가운데 400px 안 (카톡이 정사각형으로 잘라도 보이게)
await png('og.png',800,420,`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 420"><rect width="800" height="420" fill="#fff"/><g transform="translate(${400-99.5*1.65} ${210-147*1.65}) scale(1.65)">${bowl('#111',7)}${name('#111')}</g></svg>`);
ws.close();ps.kill();process.exit();
