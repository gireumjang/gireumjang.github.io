// 배포 설정. 로컬(localhost)에서는 dev_server.py 의 /api/transit 을 자동으로 씀.
// transitProxy: Supabase 함수(transit)를 배포하면 "https://<프로젝트>.supabase.co/functions/v1/transit"
// supabaseKey 는 브라우저에 공개해도 되는 publishable 키 (테이블은 RLS로 본인만 접근). secret 키는 절대 여기 넣지 않는다.
window.HANJEOM_CONFIG = {
  transitProxy: "https://oenmrkgudxjdenegjibj.supabase.co/functions/v1/transit",
  supabaseUrl: "https://oenmrkgudxjdenegjibj.supabase.co",
  supabaseKey: "sb_publishable_TxguZHI5VLZiYhpTIhD2ng_dQNlGiWB",
  // 카카오 톡캘린더: REST API 키는 공개돼도 되는 값. Client Secret 은 Supabase 함수(kcal) secret 에만
  kakaoRestKey: "62174f34595bc724a1edca7d1e04b80a",
  // 카카오맵 로드뷰(사진 없는 가게 상세 첫 장): JavaScript 키, 공개돼도 되는 값. 카카오 콘솔에 등록한 도메인(gireumjang.github.io)에서만 작동
  kakaoJsKey: "3de774884c29d474bad5f29885fea87d",
  kcalProxy: "https://oenmrkgudxjdenegjibj.supabase.co/functions/v1/kcal",
};
