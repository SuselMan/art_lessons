"""Refresh the editor's offline search index. No font files or user data."""
import json
from pathlib import Path
from urllib.request import urlopen

with urlopen("https://fonts.google.com/metadata/fonts", timeout=30) as response:
    families = json.load(response)["familyMetadataList"]
catalog = {item["family"]: ["cyrillic" in item["subsets"], min(
    (int(n) for n in item["fonts"] if n.isdecimal()), key=lambda n: abs(n - 400), default=400
)] for item in sorted(families, key=lambda item: item["popularity"])}
if len(catalog) < 1000:
    raise ValueError("Incomplete Google Fonts index")
target = Path(__file__).resolve().parents[1] / "apps/web/src/pages/Room/panels/googleFonts.json"
entries = [json.dumps({name: info}, ensure_ascii=False)[1:-1] for name, info in catalog.items()]
target.write_text("{\n  " + ",\n  ".join(entries) + "\n}\n", encoding="utf-8")
