# scripts/test_stamp.py — stamp()가 시·도마다 checked 를 맞게 적는지 (python -I -X utf8 scripts/test_stamp.py)
import json, sys, tempfile, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import verify_oldshops as v
d = pathlib.Path(tempfile.mkdtemp())
(d / "a.json").write_text(json.dumps({"rows": [["x"] * 9 + ["123"], ["y"] * 9 + ["456"]]}), encoding="utf-8")
(d / "b.json").write_text(json.dumps({"rows": [["x"] * 9 + ["123"], ["y"] * 9]}), encoding="utf-8")
(d / "index.json").write_text(json.dumps({"files": {"a": {}, "b": {}}}), encoding="utf-8")
v.OLD = d; v.stamp()
o = json.loads((d / "index.json").read_text(encoding="utf-8"))["files"]
assert o["a"]["checked"] is True, o
assert o["b"]["checked"] is False, o
print("ok")
