"""Generate PNG/ICO brand assets from the Transform2Shape isometric cube geometry using Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

PUBLIC_DIR = Path(__file__).resolve().parents[1] / "frontend" / "public"

PAPER = (243, 240, 232, 255)
GRAPHITE = (31, 34, 36, 255)
ORANGE = (228, 87, 46, 255)
INK = (28, 27, 25, 255)
BORDER = (207, 201, 188, 255)
MUTED = (78, 75, 68, 255)


def render_cube_icon(size: int) -> Image.Image:
    # Draw at 4x and downsample with LANCZOS for crisp anti-aliased strokes at small sizes.
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    def pt(x: float, y: float) -> tuple[float, float]:
        return (x / 64.0 * s, y / 64.0 * s)

    top = [pt(32, 6), pt(54, 19), pt(32, 32), pt(10, 19)]
    left = [pt(10, 19), pt(32, 32), pt(32, 58), pt(10, 45)]
    right = [pt(32, 32), pt(54, 19), pt(54, 45), pt(32, 58)]

    draw.polygon(top, fill=PAPER)
    draw.polygon(left, fill=GRAPHITE)
    draw.polygon(right, fill=ORANGE)

    stroke_w = max(2, round((3.2 if size <= 32 else 2.5) / 64.0 * s))
    for poly in (top, left, right):
        draw.line([*poly, poly[0]], fill=INK, width=stroke_w, joint="curve")

    return img.resize((size, size), Image.Resampling.LANCZOS)


def render_og_image() -> Image.Image:
    width, height = 1200, 630
    img = Image.new("RGBA", (width, height), PAPER)
    draw = ImageDraw.Draw(img)

    # Subtle blueprint dot grid
    for y in range(24, height, 28):
        for x in range(24, width, 28):
            draw.ellipse([x - 1, y - 1, x + 1, y + 1], fill=BORDER)

    # Left branding block
    logo = render_cube_icon(148)
    img.alpha_composite(logo, (88, 120))

    try:
        font_title = ImageFont.truetype("arialbd.ttf", 58)
        font_sub = ImageFont.truetype("arial.ttf", 30)
        font_mono = ImageFont.truetype("consola.ttf", 22)
    except OSError:
        font_title = ImageFont.load_default()
        font_sub = ImageFont.load_default()
        font_mono = ImageFont.load_default()

    draw.text((88, 300), "Transform2Shape", fill=INK, font=font_title)
    draw.text((88, 382), "Turn a photo into a printable 3D model.", fill=MUTED, font=font_sub)
    draw.text((88, 452), "PHOTO COACH  ->  TRIPOSR  ->  MESH DOCTOR  ->  GLB / OBJ / STL", fill=ORANGE, font=font_mono)

    # Right dark stage preview card
    stage_box = [770, 86, 1112, 544]
    draw.rectangle(stage_box, fill=GRAPHITE, outline=INK, width=2)
    sample_preview = Path(__file__).resolve().parents[1] / "samples" / "out" / "chair" / "cleaned_input.png"
    if sample_preview.exists():
        with Image.open(sample_preview) as chair:
            chair_rgba = chair.convert("RGBA")
            chair_rgba.thumbnail((300, 300), Image.Resampling.LANCZOS)
            cx = 770 + (342 - chair_rgba.width) // 2
            cy = 86 + (458 - chair_rgba.height) // 2
            img.alpha_composite(chair_rgba, (cx, cy))

    return img.convert("RGB")


def main() -> None:
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    icon_16 = render_cube_icon(16)
    icon_32 = render_cube_icon(32)
    icon_32.save(PUBLIC_DIR / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32)])
    render_cube_icon(180).save(PUBLIC_DIR / "apple-touch-icon.png", format="PNG")
    render_cube_icon(192).save(PUBLIC_DIR / "icon-192.png", format="PNG")
    render_cube_icon(512).save(PUBLIC_DIR / "icon-512.png", format="PNG")
    render_og_image().save(PUBLIC_DIR / "og-image.png", format="PNG")
    print("Generated brand assets in", PUBLIC_DIR)


if __name__ == "__main__":
    main()
