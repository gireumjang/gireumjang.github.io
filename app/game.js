// ---------- 술자리 게임(밸런스 게임) + 가게 상세 '안주 뽑기' ----------
// 폰 하나를 테이블에 두고 카드만 넘김(고르는 건 말로). 서버 저장 없음.
// index.html 메인 스크립트와는 window.Game 으로만 이어짐
(() => {
const CATS = [
  { key: "food", emoji: "🍜", name: "음식" },
  { key: "money", emoji: "💸", name: "돈·일" },
  { key: "love", emoji: "❤️", name: "연애" },
  { key: "power", emoji: "🦸", name: "초능력·상상" },
  { key: "awk", emoji: "😳", name: "곤란한 상황" },
  { key: "spicy", emoji: "🔥", name: "매운맛" },
];
const Q = {
  food: [
    ["평생 라면 끊기", "평생 치킨 끊기"],
    ["평생 국물 없이", "평생 밥 없이"],
    ["평생 소주만", "평생 맥주만"],
    ["평생 짜장면만", "평생 짬뽕만"],
    ["탕수육 평생 찍먹", "탕수육 평생 부먹"],
    ["민트초코 치킨", "파인애플 삼겹살"],
    ["1년 내내 매일 삼겹살", "1년 내내 매일 회"],
    ["맛있는데 불친절한 집", "친절한데 그저 그런 집"],
    ["웨이팅 2시간 인생 맛집", "바로 들어가는 무난한 집"],
    ["안주 없이 술만", "술 없이 안주만"],
    ["해장은 평생 국밥", "해장은 평생 라면"],
    ["평생 매운 거 못 먹기", "평생 단 거 못 먹기"],
    ["회 못 먹는 제주도 여행", "고기 못 먹는 제주도 여행"],
    ["평생 배달만", "평생 직접 해 먹기"],
    ["오마카세 1번", "국밥 30그릇"],
    ["식은 피자", "식은 치킨"],
    ["평생 커피 끊기", "평생 술 끊기"],
    ["냉면은 평생 물냉", "냉면은 평생 비냉"],
    ["순대 평생 소금만", "순대 평생 막장만"],
    ["1차는 무조건 고기", "1차는 무조건 회"],
    ["내가 데려간 집이 망함", "친구가 데려간 집이 인생 맛집"],
    ["평생 혼밥", "평생 부장님이 메뉴 고름"],
    ["아침 진수성찬, 저녁 굶기", "아침 굶고, 저녁 진수성찬"],
    ["라면 평생 꼬들면", "라면 평생 퍼진 면"],
    ["고기 남이 구워 줌 (가끔 태움)", "고기 평생 내가 다 굽기"],
    ["볶음밥 없는 곱창", "라면 사리 없는 부대찌개"],
    ["미지근한 소주", "미지근한 맥주"],
    ["뷔페에서 접시 하나만", "코스요리에서 디저트 빼기"],
    ["평생 김치 없이", "평생 고추장 없이"],
    ["붕어빵 머리부터", "붕어빵 꼬리부터"],
  ],
  money: [
    ["월 300 칼퇴", "월 600 매일 야근"],
    ["로또 1등 혼자", "로또 2등 친구 5명이랑 같이"],
    ["지금 1억 받기", "10년 뒤 10억 받기"],
    ["좋아하는 일로 월 200", "싫어하는 일로 월 800"],
    ["주 4일 근무, 월급 그대로", "주 5일 근무, 월급 1.5배"],
    ["평생 재택근무", "평생 출근 (회사가 바로 옆집)"],
    ["착한데 일 못하는 동료", "일 잘하는데 싸가지 없는 동료"],
    ["연봉 2배 + 최악의 상사", "연봉 그대로 + 천사 상사"],
    ["휴가 1년에 2달", "보너스 1년에 2천만 원"],
    ["50살에 내 집 마련", "평생 월세 + 매년 해외여행"],
    ["회식 매주 1번", "주말 출근 한 달에 1번"],
    ["내 가게 사장님 (망할 확률 50%)", "평생 직장인"],
    ["내 월급 공개", "내 통장 잔고 공개"],
    ["퇴사하고 세계여행 1년", "버티고 승진"],
    ["돈 안 갚는 친구 손절", "그냥 잊고 친구로 지내기"],
    ["지금 100만 원", "1년 동안 매달 10만 원"],
    ["부장님 결혼식 축사", "회사 송년회 장기자랑"],
    ["출근 1시간 걸리는 고연봉", "걸어서 5분 저연봉"],
    ["평생 점심값 무료", "평생 교통비 무료"],
    ["주식 대박 났다가 다 잃기", "주식 아예 안 하기"],
    ["친구가 코인으로 10억 벌기", "내가 코인으로 1억 벌기"],
    ["돈 많은 백수 친구", "돈 없는 바쁜 친구"],
    ["점심시간 2시간", "퇴근 1시간 빨리"],
    ["일 잘한다는 소리", "착하다는 소리"],
    ["평생 한 회사", "2년마다 이직"],
    ["내 이름 건 작은 회사 사장", "대기업 임원"],
    ["공짜 해외여행 (상사와 둘이)", "내 돈 내고 국내여행 혼자"],
    ["성과급 1천만 원", "한 직급 승진"],
    ["월급날 바로 다 써 버리는 나", "월급 다 모으는데 재미없는 나"],
    ["복권 당첨 숨기기", "복권 당첨 다 말하기"],
  ],
  love: [
    ["애인의 친구가 이성", "애인의 전 애인이 친구"],
    ["연락 자주", "만남 자주"],
    ["애인이 친구 애인 깻잎 떼 주기 OK", "절대 안 됨"],
    ["애인 휴대폰 마음대로 보기", "내 휴대폰 마음대로 보여 주기"],
    ["외모 취향 100%, 대화 안 통함", "외모 취향 아님, 대화 100%"],
    ["나를 더 좋아하는 사람", "내가 더 좋아하는 사람"],
    ["첫 데이트 더치페이", "첫 데이트 한 사람이 다 냄"],
    ["장거리 연애 3년", "같은 팀 사내 연애"],
    ["애인이 내 생일 까먹기", "애인이 우리 기념일 까먹기"],
    ["길에서 전 애인 마주치기", "전 애인 결혼 소식 듣기"],
    ["말로만 다정한 애인", "행동만 다정한 애인"],
    ["연애 1번 하고 결혼", "연애 10번 하고 결혼"],
    ["애인이 이성 친구와 단둘이 술", "애인이 이성 친구와 단둘이 영화"],
    ["싸우면 바로 풀기", "하루 자고 풀기"],
    ["데이트 계획 다 짜는 쪽", "따라가기만 하는 쪽"],
    ["애인 부모님과 여행", "애인 친구들과 여행"],
    ["요리 못하는 애인", "청소 못하는 애인"],
    ["질투 엄청 많은 애인", "질투 하나도 없는 애인"],
    ["커플템 전부 맞추기", "커플템 하나도 없기"],
    ["매일 1시간 통화", "일주일에 1번 만나기만"],
    ["친구가 좋아하는 사람이 나에게 고백", "내가 좋아하는 사람이 친구에게 고백"],
    ["카톡 답장 5분 안에", "카톡은 느린데 전화는 바로"],
    ["취하면 우는 애인", "취하면 아무한테나 전화하는 애인"],
    ["결혼하면 통장 따로", "결혼하면 통장 합치기"],
    ["취미 완전 같은 애인", "취미 완전 다른 애인"],
    ["모두 앞에서 프러포즈", "둘만 조용히 프러포즈"],
    ["연애 SNS 공개", "연애 SNS 비공개"],
    ["애인 연애사 다 알기", "애인 연애사 하나도 모르기"],
    ["썸만 1년", "사귀고 한 달 만에 이별"],
    ["애인이 내 친구들과 너무 친함", "애인이 내 친구들을 불편해함"],
  ],
  power: [
    ["순간이동", "투명인간"],
    ["과거로 한 번 가기", "미래 한 번 보기"],
    ["하늘 날기", "물속에서 숨쉬기"],
    ["잠 안 자도 멀쩡", "아무리 먹어도 살 안 찜"],
    ["모든 언어 하기", "모든 악기 연주하기"],
    ["10년 젊어지기", "10억 받기"],
    ["하루 1분 시간 멈추기", "하루 1분 되감기"],
    ["나 혼자 늙지 않기", "친구들과 같이 늙기"],
    ["술 마셔도 안 취함", "술 마셔도 숙취 없음"],
    ["원하는 꿈 꾸기", "꿈 없이 매일 꿀잠"],
    ["과거의 나에게 문자 한 통", "미래의 나에게서 문자 한 통"],
    ["무인도에 휴대폰 (통신 없음)", "무인도에 칼 하나"],
    ["좀비 사태 때 대형마트에 갇힘", "좀비 사태 때 군부대에 갇힘"],
    ["유명인 (사생활 없음)", "아무도 모르는 부자"],
    ["고양이로 하루", "강아지로 하루"],
    ["1년 동안 말 못 하기", "1년 동안 휴대폰 못 쓰기"],
    ["조선시대로 타임슬립", "100년 뒤로 타임슬립"],
    ["키 10cm 더", "평생 머리숱 보장"],
    ["기억력 무한", "체력 무한"],
    ["가위바위보 평생 무패", "신호등 평생 초록불"],
    ["모기에 평생 안 물림", "감기 평생 안 걸림"],
    ["우주여행 1주", "심해 탐험 1주"],
    ["동물이랑 대화하기", "사람 속마음 읽기"],
    ["투명 망토", "어디로든 문"],
    ["내 분신 1명", "하루가 30시간"],
    ["지금 기억 그대로 다시 태어나기", "다 잊고 새로 태어나기"],
    ["3초 뒤 미래 보기", "3초 전으로 되돌리기"],
    ["맛보면 레시피를 다 앎", "한 번 들으면 노래를 다 부름"],
    ["내 인생에 배경음악 깔림", "내 인생에 자막 깔림"],
    ["한 번 본 건 절대 안 잊음", "잊고 싶은 건 바로 잊음"],
  ],
  awk: [
    ["부장님과 노래방 2시간", "전 애인과 엘리베이터 30분"],
    ["내 검색 기록 공개", "내 사진첩 공개"],
    ["뒷담을 그 사람에게 잘못 보냄", "뒷담을 가족 단톡에 잘못 보냄"],
    ["결혼식 축가 중 음 이탈", "결혼식 축사 중 말 까먹기"],
    ["소개팅 내내 이에 고춧가루", "소개팅 내내 바지 지퍼 열림"],
    ["화장실에 휴지 없음", "화장실 물이 안 내려감"],
    ["조용한 회의실에서 꼬르륵 1분", "조용한 회의실에서 딸꾹질 10분"],
    ["대표님에게 실수로 '응'", "거래처에 실수로 '사랑해요'"],
    ["영상통화가 멈춘 줄 알고 딴짓", "음소거인 줄 알고 혼잣말"],
    ["취해서 전 애인에게 전화", "취해서 팀장님에게 전화"],
    ["흑역사 영상이 남음 (아무도 기억 못 함)", "영상은 없는데 다들 기억함"],
    ["애인 부모님 이름 틀리게 부르기", "애인 부모님 앞에서 젓가락 3번 떨어뜨리기"],
    ["데이트 중 카드 한도 초과", "회식 때 계산하다 카드 한도 초과"],
    ["몰래 연애하다 들킴", "몰래 퇴사 준비하다 들킴"],
    ["노래방 점수 0점이 화면에 크게", "노래 끝나고 정적 10초"],
    ["단체사진에 나만 눈 감음", "단체사진에 나만 이상한 표정"],
    ["택시에 휴대폰 두고 내림", "택시에 지갑 두고 내림"],
    ["집들이 선물 다른 친구와 겹침", "집들이에 빈손"],
    ["모르는 사람에게 아는 척함", "아는 사람 이름이 기억 안 남"],
    ["소개팅 상대가 팀장님 자녀", "소개팅 상대가 전 애인 사촌"],
    ["잘못 들어간 곳이 임원 회의", "잘못 들어간 곳이 남의 집들이"],
    ["임원 보고 중 하품", "소개팅 중 하품"],
    ["버스에서 졸다 옆 사람 어깨에 침", "버스에서 졸다 종점까지"],
    ["시험 끝나고 이름 안 쓴 게 생각남", "시험 끝나고 답 밀려 쓴 게 생각남"],
    ["카톡 프사에 실수로 셀카 30장", "상태메시지 오타로 한 달"],
    ["부모님이 내 연애 SNS 발견", "회사 사람이 내 부계정 발견"],
    ["망한 머리로 한 달", "망한 머리로 친구 결혼식 사진"],
    ["마트에서 넘어져 계란 다 깨기", "엘리베이터 문에 가방 끼기"],
    ["도서관에서 벨소리 최대", "영화관에서 벨소리 최대"],
    ["단톡방에서 나만 읽씹당함", "단톡방에서 내 말에 다 'ㅋ' 하나"],
  ],
  spicy: [
    ["이 자리 한 명과 1년 같이 살기", "혼자 무인도 1주"],
    ["내 흑역사 하나 지금 공개", "다음 잔 원샷"],
    ["친구 애인이 나에게 고백", "내 애인이 친구에게 고백"],
    ["최근 사진 5장 공개", "최근 검색어 5개 공개"],
    ["친구 비밀 알고 모른 척", "친구에게 말하고 어색해지기"],
    ["친한 친구 애인의 바람 목격: 말한다", "말하지 않는다"],
    ["전 애인과 다시 사귀기", "전 애인과 친구로 지내기"],
    ["이 중 제일 먼저 결혼할 사람 지목", "다음 잔 원샷"],
    ["지금 부모님께 사랑한다고 전화", "지금 내 마지막 연애 이야기"],
    ["내 연봉 공개", "내 몸무게 공개"],
    ["마지막 이별 이유 공개", "첫사랑 이름 공개"],
    ["이 중 술버릇 제일 나쁜 사람 지목", "내 술버릇 내가 고백"],
    ["카톡방 하나 랜덤 공개", "인스타 DM 공개"],
    ["애인의 진짜 속마음 다 듣기", "모르고 평생 행복하기"],
    ["내 뒷담을 그 사람이 다 들음", "내 뒷담을 내가 다 들음"],
    ["이 자리 누군가에게 서운했던 것 말하기", "고마웠던 것 3개 말하기"],
    ["내 첫인상 솔직하게 듣기", "지금 내 인상 솔직하게 듣기"],
    ["빌려준 돈 잊은 친구", "내가 빌린 걸 잊고 있었다는 걸 알게 됨"],
    ["오늘 계산 혼자 다 하기", "오늘 마지막 차까지 남기"],
    ["애인 폰에서 수상한 카톡 발견: 물어본다", "모른 척한다"],
    ["잠수 이별 당하기", "문자 이별 당하기"],
    ["내 생일을 아무도 기억 못 함", "깜짝파티인데 내 꼴이 엉망"],
    ["애인이 내 친구들에게 내 흑역사 듣기", "내 친구들이 애인에게 내 흑역사 듣기"],
    ["술자리에서 고백받기", "술자리에서 차이기"],
    ["이 중 한 명과 1년 연락 끊기", "모두에게 내 일기장 공개"],
    ["결혼식 하객 10명", "결혼식 하객 300명 (반은 모르는 사람)"],
    ["제일 질투했던 친구 이름 말하기", "제일 부러웠던 순간 말하기"],
    ["10년 전 내 사진 공개", "10년 전 내 싸이월드 글 공개"],
    ["이 중 연락 제일 늦는 사람 지목", "이 중 약속 제일 늦는 사람 지목"],
    ["다시 태어나도 지금 친구들", "다시 태어나면 완전 새 친구들"],
  ],
};

// ---------- 안주 뽑기용: 술·음료 거르기 ----------
const DRINK = /(맥주|생맥|비루|소주|하이볼|사케|와인|막걸리|동동주|위스키|칵테일|카시스|모히또|샹그리아|아이스티|식혜|수정과|보드카|데킬라|진토닉|고량주|이과두|청하|백세주|복분자|매화수|사이다|콜라|음료|에이드|주스|쥬스|커피|아메리카노|라떼|스무디|소다|토닉|탄산|생수|우롱|사와|츄하이|좋은데이|처음처럼|참이슬|일품진로|한라산|화요|논알콜|무알콜|beer|wine|soju|highball|sake|draft|IPA|에일|라거|필스너|\d+ml|\d+(\.\d+)?L\b|병\)|잔\)|1잔|한잔)/i;
// 맥주·소주 상표는 그 단어만 따로 있을 때만 ('테라스'·'카스테라'·'진로식당' 같은 이름은 음식)
const BRAND = /(^|[\s,/(])(테라|카스|켈리|클라우드|진로|하이트|오비|크러시|필라이트)($|[\s,/)])/;
const isDrink = (name) => { const n = String(name).replace(/\s*[+＋]\s*음료.*/, ""); return DRINK.test(n) || BRAND.test(n); };
function foodMenus(p) {
  const seen = new Set(), out = [];
  (p.menus || []).forEach((m) => { const n = (m.name || "").trim(); if (n && !seen.has(n) && !isDrink(n)) { seen.add(n); out.push(m); } });
  return out;
}

// ---------- 덱: 켜진 카테고리에서 아직 안 본 질문을 섞음. 다 봤으면 그 카테고리 기록을 비움 ----------
function shuffle(a, rnd = Math.random) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function makeDeck(cats, seen, rnd) {
  let ids = cats.flatMap((c) => (Q[c] || []).map((_, i) => `${c}:${i}`));
  let left = ids.filter((id) => !seen.has(id));
  if (!left.length) { ids.forEach((id) => seen.delete(id)); left = ids; }
  return shuffle(left, rnd);
}

if (typeof module !== "undefined" && module.exports) { module.exports = { Q, CATS, isDrink, foodMenus, makeDeck }; return; }

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ls = { get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let tt = 0;
function toast(msg) { const t = $("#toast"); if (!t) return; t.textContent = msg; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2600); }

let cats = ls.get("game:cats", CATS.filter((c) => c.key !== "spicy").map((c) => c.key)).filter((k) => Q[k]);
if (!cats.length) cats = ["food"];
const seen = new Set(ls.get("game:seen", []));
let deck = [], hist = [], pos = -1;   // hist: 지금까지 본 카드, pos: 지금 보는 위치 ('이전'으로 돌아갈 수 있게)
const saveSeen = () => ls.set("game:seen", [...seen]);

function nextCard() {
  if (pos < hist.length - 1) { pos++; return; }
  deck = deck.filter((id) => cats.includes(id.split(":")[0]) && !seen.has(id));
  if (!deck.length) deck = makeDeck(cats, seen);
  const id = deck.shift(); seen.add(id); saveSeen();
  hist.push(id); pos = hist.length - 1;
}
function cardHTML(id) {
  const [c, i] = id.split(":"), cat = CATS.find((x) => x.key === c), [a, b] = Q[c][+i];
  return `<div class="gcat">${cat.emoji} ${esc(cat.name)}</div><div class="ga"><span>A</span><b>${esc(a)}</b></div><div class="gvs">VS</div><div class="gb"><span>B</span><b>${esc(b)}</b></div>`;
}
function render() {
  $("#gBody").innerHTML = `
    <div class="vbar dbar"><button class="back" id="gClose">‹ 지도로</button></div>
    <div class="vtitle">🎲 술자리 게임</div>
    <div class="vsub">하나 고르고, 왜 골랐는지 말하기</div>
    <div class="gcats">${CATS.map((c) => `<button class="chip ${cats.includes(c.key) ? "on" : ""}" data-gcat="${c.key}">${c.emoji} ${esc(c.name)}</button>`).join("")}</div>
    <div class="gcard" id="gCard" role="button" aria-label="다음 질문">${cardHTML(hist[pos])}</div>
    <div class="gnav"><button class="vbtn plain" id="gPrev" ${pos > 0 ? "" : "disabled"}>‹ 이전</button><button class="vbtn" id="gNext">다음 ›</button></div>
    <div class="vnote" style="text-align:center">카드를 누르거나 옆으로 밀어도 넘어가요</div>`;
}
function go(dir) {
  if (dir < 0 && pos <= 0) return;
  const card = $("#gCard");
  const swap = () => {
    if (dir > 0) nextCard(); else pos--;
    card.innerHTML = cardHTML(hist[pos]);
    $("#gPrev").disabled = pos <= 0;
    card.style.transition = ""; card.style.transform = ""; card.style.opacity = "";
    if (!calm()) { card.classList.remove("in"); void card.offsetWidth; card.classList.add("in"); }
  };
  if (calm()) return swap();
  card.style.transition = "transform .18s ease-in, opacity .18s";   // 끌던 자리에서 이어서 날아감
  card.style.transform = `translateX(${dir > 0 ? -70 : 70}%) rotate(${dir > 0 ? -6 : 6}deg)`; card.style.opacity = "0";
  setTimeout(swap, 180);
}

const page = () => $("#gamePage");
const on = () => page().classList.contains("on");
function show() { if (pos < 0) nextCard(); render(); page().classList.add("on"); page().scrollTop = 0; }
function hide() { page().classList.remove("on"); }
function open() { if (!(history.state && history.state.game)) history.pushState({ game: 1 }, ""); show(); }
function close() { if (history.state && history.state.game) history.back(); else hide(); }

page().addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (t && t.id === "gClose") return close();
  if (t && t.id === "gNext") return go(1);
  if (t && t.id === "gPrev") return go(-1);
  if (t && t.dataset.gcat) {
    const k = t.dataset.gcat, has = cats.includes(k);
    if (has && cats.length === 1) return toast("하나는 켜 둬야 해요");
    cats = has ? cats.filter((x) => x !== k) : [...cats, k];
    ls.set("game:cats", cats); t.classList.toggle("on", !has);
    if (!has && k === "spicy" && !ls.get("game:spicyOk", false)) { ls.set("game:spicyOk", true); toast("🔥 매운맛은 친한 사이에서만!"); }
    deck = [];   // 다음 카드부터 새 카테고리로
    return;
  }
});
// 카드: 누르면 다음, 왼쪽으로 밀면 다음·오른쪽으로 밀면 이전
let drag = null;
page().addEventListener("pointerdown", (e) => {
  const card = e.target.closest("#gCard"); if (!card || (e.pointerType === "mouse" && e.button !== 0)) return;
  drag = { card, x: e.clientX, y: e.clientY, dx: 0, moved: false };
});
addEventListener("pointermove", (e) => {
  if (!drag) return;
  drag.dx = e.clientX - drag.x;
  if (!drag.moved && Math.abs(drag.dx) > 8 && Math.abs(drag.dx) > Math.abs(e.clientY - drag.y)) drag.moved = true;
  if (drag.moved && !calm()) { drag.card.style.transform = `translateX(${drag.dx}px) rotate(${drag.dx / 30}deg)`; }
});
addEventListener("pointerup", () => {
  if (!drag) return;
  const { card, dx, moved } = drag; drag = null;
  if (!moved) return go(1);
  if (dx < -60) return go(1);
  if (dx > 60 && pos > 0) return go(-1);
  card.style.transition = "transform .3s cubic-bezier(.32,.72,0,1)"; card.style.transform = "";
  setTimeout(() => (card.style.transition = ""), 300);
});
addEventListener("pointercancel", () => { if (drag) { drag.card.style.transform = ""; drag = null; } });

// ---------- 가게 상세 '안주 뽑기': 그 가게 메뉴(술·음료 뺀 것) 중 하나를 슬롯처럼 ----------
function pickHTML(p) {
  if (foodMenus(p).length < 3) return "";
  return `<div class="mpick" data-mpick="${esc(p.id)}"><div class="mpres" aria-live="polite"></div><button class="vbtn plain mpbtn">🎲 안주 뽑기</button></div>`;
}
const lastPick = {};
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".mpbtn"); if (!btn) return;
  const box = btn.closest("[data-mpick]"), p = (window.PLACES || []).find((x) => String(x.id) === box.dataset.mpick);
  if (!p || box.dataset.spin) return;
  const menus = foodMenus(p); if (menus.length < 2) return;
  let k; do { k = Math.floor(Math.random() * menus.length); } while (menus.length > 1 && menus[k].name === lastPick[p.id]);
  lastPick[p.id] = menus[k].name;
  const res = box.querySelector(".mpres");
  const show = (m, done) => { res.innerHTML = `<b>${esc(m.name)}</b>${m.price ? `<small>${esc(m.price)}</small>` : ""}`; res.classList.toggle("done", !!done); };
  const finish = () => { delete box.dataset.spin; show(menus[k], true); btn.textContent = "🎲 다시 뽑기"; };
  box.classList.add("on");
  if (calm()) return finish();
  box.dataset.spin = 1;
  let i = Math.floor(Math.random() * menus.length), d = 50, total = 0;
  const tick = () => {
    i = (i + 1) % menus.length; show(menus[i]); total += d; d *= 1.13;
    if (total < 1500) setTimeout(tick, d); else setTimeout(finish, d);
  };
  tick();
});

window.Game = { open, show, hide, close, on, pickHTML };
// 게임 화면에서 새로 고침됐으면 그대로 게임 화면
if (history.state && history.state.game) show();
})();
