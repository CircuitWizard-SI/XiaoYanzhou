"""Build the offline WenKai web font from LXGWWenKai-Medium.ttf (fonttools[woff])."""
from pathlib import Path
import sys
from fontTools import subset

web = Path(__file__).resolve().parents[1] / "web"
source = "".join(path.read_text(encoding="utf8") for path in web.rglob("*")
                 if path.suffix in {".js", ".html", ".css"} and "vendor" not in path.parts)
# Keep common characters in addition to the bundled study corpus for personal notes.
chars = {c for c in source if ord(c) >= 0x3000}
for hi in range(0xb0, 0xd8):
    for lo in range(0xa1, 0xff):
        chars.update(bytes([hi,lo]).decode("gb2312", errors="ignore"))
subset.main([sys.argv[1], "--text=" + "".join(sorted(chars)), "--flavor=woff2",
             "--output-file=" + str(web / "vendor/wenkai/medium.woff2")])
