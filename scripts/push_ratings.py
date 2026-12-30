"""네이버 별점(data/ratings.json, build_data.py 가 만듦)을 Supabase ratings 표에 올린다. 앱에서는 로그인한 나만 읽음.

- 비밀 키: 환경 변수 SUPABASE_URL·SUPABASE_SECRET(GitHub Actions) 또는 data/supabase.json(PC). 없으면 건너뜀. 값은 출력하지 않는다.
- 표가 없으면 supabase/ratings.sql 을 먼저 실행. 실패해도 동기화는 계속된다(별점은 예전 것 그대로).

실행: python -I -X utf8 scripts/push_ratings.py
"""
import json
import os
import pathlib
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent


def main():
    url, key = os.environ.get("SUPABASE_URL", ""), os.environ.get("SUPABASE_SECRET", "")
    cfg = ROOT / "data" / "supabase.json"
    if not (url and key) and cfg.exists():
        c = json.loads(cfg.read_text(encoding="utf-8"))
        url, key = c.get("url", ""), c.get("secret", "")
    src = ROOT / "data" / "ratings.json"
    if not (url and key.startswith("sb_secret_")) or not src.exists():
        return print("별점: Supabase 설정이나 자료가 없어 건너뜀")
    rows = [{"place_id": k, "rating": v} for k, v in json.loads(src.read_text(encoding="utf-8")).items()]
    if not rows:
        return print("별점: 0곳이라 건너뜀 (있던 것은 그대로)")

    def call(method, path, body=None):
        # sb_secret_ 키는 apikey 헤더로만 (Authorization 에 넣으면 401)
        req = urllib.request.Request(f"{url.rstrip('/')}/rest/v1/{path}", method=method, data=json.dumps(body).encode() if body is not None else None,
                                     headers={"apikey": key, "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"})
        with urllib.request.urlopen(req, timeout=20) as r:
            r.read()

    try:
        call("POST", "ratings?on_conflict=place_id", rows)
        ids = ",".join('"' + r["place_id"].replace('"', "") + '"' for r in rows)
        call("DELETE", "ratings?place_id=not.in.(" + urllib.request.quote(ids, safe=",") + ")")   # 저장을 지운 가게
        print(f"별점: {len(rows)}곳 올림")
    except urllib.error.HTTPError as e:
        print(f"별점: 올리기 실패 {e.code}" + (" → supabase/ratings.sql 을 먼저 실행" if e.code == 404 else ""))
    except Exception as e:  # noqa: BLE001
        print(f"별점: 올리기 실패 {type(e).__name__}")


if __name__ == "__main__":
    main()
