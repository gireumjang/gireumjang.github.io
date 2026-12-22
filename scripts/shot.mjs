// 화면 확인용: node scripts/shot.mjs <url> <out.png> <폭> <높이> [JS]
// JS 결과는 JSON으로 출력. 시작 화면을 기다리려고 6초 쉼. Windows 크롬 경로 기준.
import { spawn } from "child_process"; import fs from "fs"; import os from "os";
// 프로필은 매번 새로 (서비스 워커가 옛 페이지를 내줌). KEEP=1 이면 이어 씀 (다시 방문 시험용)
const prof = `${os.tmpdir()}/hanjeom-shot`; if (!process.env.KEEP) fs.rmSync(prof, { recursive: true, force: true });
const [url, out, w, h, js] = process.argv.slice(2);
const CH = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const ch = spawn(CH, ["--headless=new", "--remote-debugging-port=9333", `--user-data-dir=${prof}`, `--window-size=${w},${h}`, "about:blank"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1500);
const t = (await (await fetch("http://127.0.0.1:9333/json")).json()).find((x) => x.type === "page");
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = {};
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pend[m.id]) { pend[m.id](m.result); delete pend[m.id]; } };
const send = (method, params = {}) => new Promise((r) => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: 2, mobile: +w < 720 });
if (process.env.PRE) { await send("Page.enable"); await send("Page.addScriptToEvaluateOnNewDocument", { source: process.env.PRE }); }   // PRE=JS: 페이지 코드보다 먼저 (예: localStorage 채우기)
await send("Page.navigate", { url }); await sleep(+process.env.WAIT || 6000);   // WAIT=ms 로 바꿀 수 있음
if (js) { const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true }); console.log(JSON.stringify(r.result.value ?? r.exceptionDetails ?? r.result)); await sleep(1200); }
const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(out, Buffer.from(s.data, "base64"));
ch.kill(); process.exit(0);
