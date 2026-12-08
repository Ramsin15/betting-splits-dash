#!/usr/bin/env python3
"""Render favicon.svg to PNG/ICO sizes. Requires cairosvg + Pillow."""
from __future__ import annotations
import io
from pathlib import Path
from cairosvg import svg2png
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SVG = (ROOT / "favicon.svg").read_bytes()
SHOTS = Path("/workspace/betting-splits-dash-shots")
DARK = (7, 10, 18, 255)
LIGHT = (244, 246, 251, 255)

def render_mark(size: int) -> Image.Image:
    buf = io.BytesIO()
    svg2png(bytestring=SVG, write_to=buf, output_width=size, output_height=size)
    buf.seek(0)
    return Image.open(buf).convert("RGBA")

def flatten(im: Image.Image, bg: tuple[int, int, int]) -> Image.Image:
    out = Image.new("RGB", im.size, bg)
    out.paste(im, mask=im.split()[-1])
    return out

def apple_touch(size: int = 180, pad: int = 24) -> Image.Image:
    mark = render_mark(size - pad * 2)
    canvas = Image.new("RGBA", (size, size), DARK)
    # Soft two-tone glow (green + violet), matching the ring
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    inset = pad - 6
    rad = int((size - pad * 2) * 10 / 32) + 6
    gdraw.rounded_rectangle((inset, inset, size - inset, size - inset), radius=rad, fill=(46, 229, 157, 55))
    gdraw.ellipse((pad - 10, size * 0.45, size * 0.55, size - pad + 12), fill=(155, 123, 255, 50))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=9))
    canvas = Image.alpha_composite(canvas, glow)
    canvas.paste(mark, (pad, pad), mark)
    return flatten(canvas, DARK[:3])

def preview() -> Image.Image:
    sizes = [16, 32, 180, 512]
    icons = {16: render_mark(16), 32: render_mark(32), 180: apple_touch(180), 512: render_mark(512)}
    gap, margin, label_h, row_gap = 36, 48, 36, 64
    col_w = [max(s, 64) for s in sizes]
    width = margin * 2 + sum(col_w) + gap * (len(sizes) - 1)
    row_h = label_h + 512
    height = margin * 2 + row_h * 2 + row_gap + 28
    img = Image.new("RGB", (width, height), (18, 20, 28))
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 16)
        font_sm = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 13)
        font_h = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 18)
    except OSError:
        font = font_sm = font_h = ImageFont.load_default()

    def row(y, bg, title):
        draw.rounded_rectangle((margin - 20, y - 16, width - margin + 20, y + row_h + 16), 16, fill=bg)
        color = (230, 233, 240) if bg[0] < 80 else (30, 34, 46)
        draw.text((margin, y - 8), title, fill=color, font=font_h)
        x = margin
        for s, cw in zip(sizes, col_w):
            icon = icons[s]
            # 180 apple icon already has a dark fill; on the light row that's intentional
            ox = x + (cw - s) // 2
            oy = y + label_h + (512 - s)
            if icon.mode == "RGBA":
                img.paste(icon, (ox, oy), icon)
            else:
                img.paste(icon, (ox, oy))
            caption = f"{s}×{s}" + ("  apple-touch" if s == 180 else "")
            tw = draw.textlength(caption, font=font_sm)
            draw.text((x + (cw - tw) / 2, oy - 22), caption, fill=color, font=font_sm)
            x += cw + gap

    draw.text((margin, 18), "Splits favicon v2 preview", fill=(238, 241, 248), font=font_h)
    row(margin + 28, DARK[:3], "Dark  (#070a12)")
    row(margin + 28 + row_h + row_gap, LIGHT[:3], "Light  (#f4f6fb)")
    return img

def main():
    (ROOT / "favicon-16.png").write_bytes(b"")  # placeholder to create file
    render_mark(16).save(ROOT / "favicon-16.png")
    render_mark(32).save(ROOT / "favicon-32.png")
    render_mark(512).save(ROOT / "favicon.png")
    apple_touch().save(ROOT / "apple-touch-icon.png")
    # ICO with 16 and 32 (and 48 from a fresh render)
    import struct
    def write_ico(path, images):
        parts = []
        for im in images:
            buf = io.BytesIO(); im.save(buf, format="PNG"); parts.append((im.size[0], im.size[1], buf.getvalue()))
        count, offset = len(parts), 6 + 16 * len(parts)
        out = struct.pack("<HHH", 0, 1, count)
        blobs = []
        for w, h, data in parts:
            out += struct.pack("<BBBBHHII", 0 if w >= 256 else w, 0 if h >= 256 else h, 0, 0, 1, 32, len(data), offset)
            blobs.append(data); offset += len(data)
        Path(path).write_bytes(out + b"".join(blobs))
    write_ico(ROOT / "favicon.ico", [render_mark(16), render_mark(32), render_mark(48)])
    SHOTS.mkdir(parents=True, exist_ok=True)
    render_mark(512).save(SHOTS / "favicon2-512.png")
    preview().save(SHOTS / "favicon2-preview.png")
    for p in ["favicon.svg", "favicon-16.png", "favicon-32.png", "favicon.png", "apple-touch-icon.png", "favicon.ico"]:
        f = ROOT / p
        print(f"{p:24} {f.stat().st_size:7d}  {Image.open(f).size if f.suffix != '.svg' else 'svg'}  {Image.open(f).mode if f.suffix != '.svg' else ''}")
    print("shots:", SHOTS / "favicon2-512.png", SHOTS / "favicon2-preview.png")

if __name__ == "__main__":
    main()
