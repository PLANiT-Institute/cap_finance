"""Cut Pretendard down to the characters this page uses.

    python build_font.py PretendardVariable.woff2   write assets/fonts/PathwaySansKR.woff2
    python build_font.py --check                    fail if the page uses a character the font lacks

Needs fonttools and brotli. The licence reserves the name Pretendard for unmodified copies, so the
cut-down version carries another name.
"""
import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
OUT = HERE / "assets" / "fonts" / "PathwaySansKR.woff2"
PAGES = ["index.html", "assets/app.js", "assets/charts.js", "assets/data.js"]


def used():
    chars = {ch for page in PAGES for ch in (HERE / page).read_text(encoding="utf-8")}
    return {ord(ch) for ch in chars if ord(ch) >= 0x20} | set(range(0x20, 0x7F)) | {0xA0}


def main():
    if sys.argv[1:] == ["--check"]:
        missing = used() - set(TTFont(OUT).getBestCmap())
        print("missing: " + " ".join(map(chr, sorted(missing))) if missing else "the font covers the page")
        return 1 if missing else 0
    font = TTFont(sys.argv[1])
    options = Options(flavor="woff2", layout_features=["kern", "tnum", "ccmp", "locl", "mark", "mkmk", "liga", "calt"], name_IDs=["*"], notdef_outline=True)
    cut = Subsetter(options)
    cut.populate(unicodes=used())
    cut.subset(font)
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6, 16, 25):
            record.string = "PathwaySansKR" if record.nameID in (3, 6, 25) else "Pathway Sans KR"
    font.flavor = "woff2"
    font.save(OUT)
    print(f"{OUT.name}: {OUT.stat().st_size} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
