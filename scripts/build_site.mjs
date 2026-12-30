// 공개용 완성본 만들기: app/ → dist/ (설명을 지우고 압축. 원본은 app/ 만 고친다)
//   node scripts/build_site.mjs [나올 폴더]
// - 압축은 esbuild(버전 고정, npx 로 받음). 소스맵은 만들지 않음. 속성 이름·window.* 이름은 안 바뀜(지역 변수 이름만 짧아짐)
// - index.html 의 ?v= 와 파일 경로는 그대로라 폰 캐시가 예전처럼 움직임. 자료 파일과 vendor/ 는 그대로 복사
import { cpSync, rmSync, readFileSync, writeFileSync, readdirSync, copyFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ESBUILD = "esbuild@0.28.2";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), ".."), APP = join(ROOT, "app"), OUT = resolve(process.argv[2] || join(ROOT, "dist"));
const DATA = new Set(["places.js", "types.js", "geo.js"]);   // 스크립트가 만든 자료: 이미 한 줄이고 설명도 없음
const NOTICE = "(c) 2026 기름장. All rights reserved. 허락 없이 복사·수정·재배포할 수 없습니다.";

if (OUT === ROOT || OUT === APP || ROOT.startsWith(OUT)) throw new Error("나올 폴더가 원본과 겹침: " + OUT);
if (existsSync(OUT) && readdirSync(OUT).length && !existsSync(join(OUT, "index.html"))) throw new Error("완성본 폴더가 아닌 것 같아 지우지 않음: " + OUT);

// JS 는 사파리 15 도 읽는 문법까지만 씀
function minify(code, loader) {
  const args = ["--yes", ESBUILD, `--loader=${loader}`, "--minify", "--charset=utf8", "--legal-comments=none", "--log-level=warning", ...(loader === "js" ? ["--target=es2021"] : [])];
  return new Promise((ok, no) => {
    const p = spawn("npx " + args.join(" "), { shell: true, cwd: ROOT, env: { ...process.env, npm_config_update_notifier: "false" }, stdio: ["pipe", "pipe", "pipe"] });
    const out = [], err = [];
    p.stdout.on("data", (d) => out.push(d)); p.stderr.on("data", (d) => err.push(d));
    p.on("error", no);
    p.on("close", (c) => {
      const e = Buffer.concat(err).toString("utf8").trim(), o = Buffer.concat(out).toString("utf8").trim();
      if (c || !o) return no(new Error(`압축 실패(${loader}): ${e}`));
      if (e) console.warn(e);
      ok(o);
    });
    p.stdin.end(code);
  });
}

async function page(html) {
  // <style>·<script>(안에 코드가 있는 것)를 떼어 압축하고, 나머지 HTML 은 주석과 줄 앞 공백만 지움
  const parts = html.split(/(<style>[\s\S]*?<\/style>|<script>[\s\S]*?<\/script>)/);
  const done = await Promise.all(parts.map(async (s, i) => {
    if (!(i % 2)) return s.replace(/<!--[\s\S]*?-->/g, "").replace(/\n\s+/g, "\n");
    const tag = s.startsWith("<style>") ? "style" : "script";
    return `<${tag}>${await minify(s.slice(tag.length + 2, -(tag.length + 3)), tag === "style" ? "css" : "js")}</${tag}>`;
  }));
  return done.join("").replace(/^<!doctype html>\s*/i, () => `<!doctype html>\n<!-- ${NOTICE} -->\n`);
}

await minify("start()", "js");   // 처음이면 여기서 한 번만 내려받음
rmSync(OUT, { recursive: true, force: true });
cpSync(APP, OUT, { recursive: true, filter: (s) => !/[\\/](\.DS_Store|Thumbs\.db)$/.test(s) });
copyFileSync(join(ROOT, "LICENSE"), join(OUT, "LICENSE"));
const js = readdirSync(APP).filter((f) => f.endsWith(".js") && !DATA.has(f));
await Promise.all([
  ...js.map(async (f) => writeFileSync(join(OUT, f), `/* ${NOTICE} */\n${await minify(readFileSync(join(APP, f), "utf8"), "js")}\n`)),
  page(readFileSync(join(APP, "index.html"), "utf8")).then((h) => writeFileSync(join(OUT, "index.html"), h)),
]);

// 점검: 설명이 남았거나 소스맵이 섞이면 실패 (저작권 줄만 예외)
const bad = [];
for (const f of [...js, "index.html"]) {
  const t = readFileSync(join(OUT, f), "utf8").replace(`/* ${NOTICE} */`, "").replace(`<!-- ${NOTICE} -->`, "");
  for (const m of t.matchAll(/(?<![\w"])\/\*[^*]{0,200}[가-힣]|<!--|^\s*\/\/.*$|sourceMappingURL/gm)) bad.push(`${f}: ${m[0].slice(0, 80)}`);
}
if (bad.length) { console.error("설명이 남음:\n" + bad.join("\n")); process.exit(1); }
const kb = (d, f) => Math.round(readFileSync(join(d, f)).length / 1024);
for (const f of ["index.html", ...js]) console.log(`${f}  ${kb(APP, f)}KB → ${kb(OUT, f)}KB`);
