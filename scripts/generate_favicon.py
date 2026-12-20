"""Generate the app icon: a white circle with a black ring.

Writes public/favicon.svg, public/favicon-32.png and
public/apple-touch-icon.png (black background, as touch icons
must be opaque). Run: python3 scripts/generate_favicon.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

PUBLIC = Path(__file__).resolve().parent.parent / "public"
SIZE = 512
CENTER = SIZE // 2
OUTER_R = 248  # black ring
INNER_R = 214  # white circle


def ring_image(background=None):
    img = Image.new("RGBA", (SIZE, SIZE), background or (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.ellipse(
        [CENTER - OUTER_R, CENTER - OUTER_R, CENTER + OUTER_R, CENTER + OUTER_R],
        fill=(0, 0, 0, 255),
    )
    draw.ellipse(
        [CENTER - INNER_R, CENTER - INNER_R, CENTER + INNER_R, CENTER + INNER_R],
        fill=(255, 255, 255, 255),
    )
    return img


def main():
    PUBLIC.mkdir(exist_ok=True)
    base = ring_image()
    base.resize((32, 32), Image.LANCZOS).save(PUBLIC / "favicon-32.png")
    touch = ring_image(background=(0, 0, 0, 255)).resize((180, 180), Image.LANCZOS)
    touch.convert("RGB").save(PUBLIC / "apple-touch-icon.png")
    (PUBLIC / "favicon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
        '<circle cx="256" cy="256" r="248" fill="#000"/>'
        '<circle cx="256" cy="256" r="214" fill="#fff"/>'
        "</svg>\n",
        encoding="utf-8",
    )
    print("wrote favicon.svg, favicon-32.png, apple-touch-icon.png")


if __name__ == "__main__":
    main()
