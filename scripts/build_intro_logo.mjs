// 시작 화면의 한글 '기름장' (2026-12-21). 글자를 직접 그려서 '물드는 순서 지도'로 구워 index.html 에 넣음.
//   실행: node scripts/build_intro_logo.mjs   (크롬 필요. 글자 모양·자간(GAP)을 고치면 다시 실행)
// 지도 = 불투명 PNG: 빨강 = 방울이 닿은 점에서 획을 따라간 거리(0~255, 획 안은 빠르고 틈은 느림), 초록 = 글자 진하기
import fs from 'fs';import os from 'os';import path from 'path';import {spawn} from 'child_process';import {fileURLToPath} from 'url';
const GAP=18;   // 자간: 처음 시안보다 넓힌 만큼 (글자 하나가 약 100)
const bez=(p,t)=>{if(p.length==2)return[p[0][0]+(p[1][0]-p[0][0])*t,p[0][1]+(p[1][1]-p[0][1])*t];const u=1-t,c=[u*u*u,3*u*u*t,3*u*t*t,t*t*t];return[0,1].map(i=>c.reduce((s,k,j)=>s+k*p[j][i],0))};
// 획 하나: 가운데선 p, 굵기 w=[시작,중간,끝], c0·c1 = 양 끝을 비스듬히 자르는 정도
const S=(p,w,r,c0=0,c1=0)=>{const N=24,L=[],R=[];for(let i=0;i<=N;i++){const t=i/N,[x,y]=bez(p,t),a=bez(p,Math.max(0,t-.01)),b=bez(p,Math.min(1,t+.01));let dx=b[0]-a[0],dy=b[1]-a[1];const l=Math.hypot(dx,dy);dx/=l;dy/=l;
 const W=((1-t)*(1-2*t)*w[0]+4*t*(1-t)*w[1]+t*(2*t-1)*w[2])/2-r,s=i==0?-c0:i==N?c1:0;L.push([x+dy*W+dx*s,y-dx*W+dy*s]);R.push([x-dy*W-dx*s,y+dx*W-dy*s])}
 return `<path stroke-width="${2*r}" d="M${[...L,...R.reverse()].map(q=>q.map(n=>n.toFixed(2)).join(' ')).join('L')}Z"/>`};
function word(v,col,oil,dot){const r=[1.2,2,2.6][v],T=[0,2.2,5][v],m=15.5,h=12.5,k=[0,1,2][v];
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
const VB='-6 -8 356 166',lg=(v,c,w,oil=1)=>`<svg viewBox="${VB}" width="${w}" xmlns="http://www.w3.org/2000/svg">${word(v,c,oil)}</svg>`;

const CH=130,CW=341+GAP*2+6,K=4*84/341,W=Math.round(CW*K),H=Math.round(CH*K);
const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -4 ${CW} ${CH}" width="${W}" height="${H}">${word(1,'#000',0)}</svg>`;
const page=`(async()=>{const cw=${W},ch=${H},im=new Image();im.src='data:image/svg+xml,'+encodeURIComponent(${JSON.stringify(svg)});await im.decode();
const c=document.createElement('canvas');c.width=cw;c.height=ch;const x=c.getContext('2d');x.drawImage(im,0,0);const a=x.getImageData(0,0,cw,ch),n=cw*ch,ink=p=>a.data[p*4+3]>100;
let ox=Math.round(cw*.5),oy=0;while(oy<ch-1&&!ink(oy*cw+ox))oy++;
const D=new Int32Array(n).fill(1e9),B=[[oy*cw+ox]];D[oy*cw+ox]=0;
for(let k=0;k<B.length;k++)for(const p of B[k]||[]){if(D[p]<k)continue;const u=p%cw,v=p/cw|0;for(let dx=-1;dx<2;dx++)for(let dy=-1;dy<2;dy++){const X=u+dx,Y=v+dy;if(X<0||Y<0||X>=cw||Y>=ch||(!dx&&!dy))continue;const q=Y*cw+X,z=k+(dx&&dy?3:2)*(ink(q)?1:3);if(z<D[q]){D[q]=z;(B[z]||(B[z]=[])).push(q)}}}
const A=new Float32Array(n);let mx=0;for(let p=0;p<n;p++)if(a.data[p*4+3]){const u=p%cw,v=p/cw|0;A[p]=D[p]*(1+.07*Math.sin(u*.11+v*.17)+.05*Math.sin(u*.05-v*.23));mx=Math.max(mx,A[p])}
for(let p=0;p<n;p++){const k=p*4,al=a.data[k+3];a.data[k]=al?Math.round(A[p]/mx*255):0;a.data[k+1]=al;a.data[k+2]=0;a.data[k+3]=255}
x.putImageData(a,0,0);return JSON.stringify({u:c.toDataURL('image/png'),oy:oy/ch})})()`;
const wait=ms=>new Promise(r=>setTimeout(r,ms)),dir=fs.mkdtempSync(path.join(os.tmpdir(),'intro-'));
const chrome=['C:/Program Files/Google/Chrome/Application/chrome.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(f=>fs.existsSync(f));
const ps=spawn(chrome,['--headless=new','--remote-debugging-port=29877','--user-data-dir='+dir,'about:blank']);
let t;for(let i=0;i<40&&!t;i++){await wait(250);try{t=(await(await fetch('http://localhost:29877/json')).json()).find(x=>x.type=='page')}catch{}}
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
// --og: 카톡 미리보기 app/og.png (800×420, 로고는 가운데 400px 안 — 카톡이 정사각형으로 잘라도 보이게). 바꾸면 index.html og:image 의 ?v= 올릴 것
if(process.argv.includes('--og')){
 const dark=process.argv.includes('--dark'),out=process.argv.find(a=>a.endsWith('.png'))||path.join(path.dirname(fileURLToPath(import.meta.url)),'..','app','og.png');
 const w=350,k=w/(341+GAP*2),y0=189,drop=fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)),'..','app','favicon.svg'),'utf8');
 const html=`<body style="margin:0;background:${dark?'#000':'#fff'}"><img src="data:image/svg+xml,${encodeURIComponent(drop)}" style="position:absolute;left:${400-29}px;top:${y0-76}px;width:58px;height:58px"><svg style="position:absolute;left:0;top:0" width="800" height="420"><g transform="translate(${400-w/2} ${y0}) scale(${k})">${word(1,dark?'#fff':'#111',0)}</g></svg>`;
 let id=0;const cdp=(method,params={})=>new Promise(r=>{const i=++id;ws.addEventListener('message',function h(m){const d=JSON.parse(m.data);if(d.id==i){ws.removeEventListener('message',h);r(d.result)}});ws.send(JSON.stringify({id:i,method,params}))});
 await cdp('Emulation.setDeviceMetricsOverride',{width:800,height:420,deviceScaleFactor:1,mobile:false});
 await cdp('Runtime.evaluate',{expression:`document.open();document.write(${JSON.stringify(html)});document.close();Promise.all([...document.images].map(i=>i.decode()))`,awaitPromise:true});
 const shot=await cdp('Page.captureScreenshot',{format:'png'});fs.writeFileSync(out,Buffer.from(shot.data,'base64'));
 ws.close();ps.kill();console.log(out);process.exit()}
const res=await new Promise(r=>{ws.onmessage=m=>r(JSON.parse(m.data).result);ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:page,awaitPromise:true,returnByValue:true}}))});
ws.close();ps.kill();
if(!res.result?.value){console.error(JSON.stringify(res));process.exit(1)}
const {u,oy}=JSON.parse(res.result.value),f=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','app','index.html');
const old=fs.readFileSync(f,'utf8'),re=/\/\*INTRO_MAP\*\/[\s\S]*?\/\*END\*\//;if(!re.test(old)){console.error('index.html 에 INTRO_MAP 자리가 없음');process.exit(1)}
fs.writeFileSync(f,old.replace(re,()=>`/*INTRO_MAP*/{ w: ${W}, h: ${H}, oy: ${oy.toFixed(3)}, src: "${u}" }/*END*/`));
console.log(`${W}x${H} · 화면 폭 ${W/4}px · ${(u.length/1024).toFixed(1)}KB`);process.exit();
