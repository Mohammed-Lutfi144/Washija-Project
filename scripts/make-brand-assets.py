"""
توليد أصول الهوية من logo.png (كتابة بيضاء على #FFC6DA) دون تعديل الشكل.

التشغيل:  python scripts/make-brand-assets.py

قناع الشفافية يُستخرج من القناة الخضراء: الخلفية الوردية G=197 والكتابة البيضاء G≈251،
فتُحوَّل كل قيمة بينهما (حواف مُنعّمة) إلى شفافية جزئية، وتبقى الحواف كما هي تمامًا.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "logo.png"
OUT = ROOT / "public" / "brand"
APP = ROOT / "app"

PINK = (0xFF, 0xC6, 0xDA)
ROSE = (0xC2, 0x38, 0x6F)
BG_G, FG_G = 197, 251  # القناة الخضراء: خلفية / كتابة


def alpha_mask(img: Image.Image) -> Image.Image:
    g = img.convert("RGB").getchannel("G")
    return g.point(lambda v: max(0, min(255, round((v - BG_G) * 255 / (FG_G - BG_G)))))


def solid(color, mask: Image.Image) -> Image.Image:
    layer = Image.new("RGBA", mask.size, color + (255,))
    layer.putalpha(mask)
    return layer


def padded_bbox(mask: Image.Image, pad_ratio: float):
    x0, y0, x1, y1 = mask.point(lambda v: 255 if v > 8 else 0).getbbox()
    pad = round(max(x1 - x0, y1 - y0) * pad_ratio)
    w, h = mask.size
    return max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad)


def icon_square(mask: Image.Image, size: int) -> Image.Image:
    from PIL import ImageDraw
    x0, y0, x1, y1 = padded_bbox(mask, 0.0)
    mark = solid((255, 255, 255), mask).crop((x0, y0, x1, y1))
    inner = round(size * 0.84)
    scale = inner / max(mark.size)
    mark = mark.resize((max(1, round(mark.width * scale)), max(1, round(mark.height * scale))), Image.LANCZOS)
    big = size * 4  # رسم الحواف المستديرة بدقة أعلى ثم التصغير
    bg = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    ImageDraw.Draw(bg).rounded_rectangle((0, 0, big - 1, big - 1), radius=round(big * 0.22), fill=ROSE + (255,))
    bg = bg.resize((size, size), Image.LANCZOS)
    bg.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    return bg


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    src = Image.open(SRC).convert("RGB")
    mask = alpha_mask(src)
    box = padded_bbox(mask, 0.04)

    # 1) الأصلية كما هي، ونسخة مقصوصة حول الكتابة للهيدر الوردي
    src.save(OUT / "logo.png", optimize=True)
    src.save(OUT / "logo-on-pink.png", optimize=True)
    src.crop(box).save(OUT / "logo-on-pink-wordmark.png", optimize=True)

    # 2) وردية شفافة (للشريط الأبيض) وبيضاء شفافة (فوق primary)
    solid(ROSE, mask).crop(box).save(OUT / "logo-rose.png", optimize=True)
    solid((255, 255, 255), mask).crop(box).save(OUT / "logo-white.png", optimize=True)

    # 3) أيقونات: الشعار الأبيض على مربع primary (#C2386F) بزوايا مستديرة.
    #    الأبيض على الوردي الفاتح (~1.5:1) يختفي بحجم التبويب، وعلى primary يُقرأ (~5.6:1).
    for size, out in ((512, APP / "icon.png"), (180, APP / "apple-icon.png")):
        icon_square(mask, size).save(out, optimize=True)
    icon_square(mask, 48).save(APP / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])

    for p in sorted(OUT.iterdir()):
        im = Image.open(p)
        print(f"{p.relative_to(ROOT)}  {im.size}  {im.mode}")
    print("app/icon.png 512, app/apple-icon.png 180, app/favicon.ico 16/32/48")


if __name__ == "__main__":
    main()
