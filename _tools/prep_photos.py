from PIL import Image, ImageEnhance
from pathlib import Path
src = Path(r"D:\Projects\лазертаг\фото лето")
out = Path(r"D:\Projects\лазертаг\adrenalin-site\draft\assets\img")
out.mkdir(parents=True, exist_ok=True)
mapping = {
    "7dd42dff-99b1-49c1-b427-65bd32c3e1fc.jpg": "hero-shields",
    "b257d235-c7f7-4e41-b45f-1abf6b24e359.jpg": "hero-field",
    "077a58b6-99a1-406b-a471-7ab20881525f.jpg": "hero-trench",
    "5a0172e9-fd00-45b0-919e-d2a2b7f627ee.jpg": "hero-tower",
}
for fn, name in mapping.items():
    im = Image.open(src / fn).convert("RGB")
    # gentle enhancement: a touch of contrast and saturation
    im = ImageEnhance.Contrast(im).enhance(1.04)
    im = ImageEnhance.Color(im).enhance(1.03)
    im.save(out / f"{name}.webp", "WEBP", quality=78, method=6)
    print(name, im.size, (out / f"{name}.webp").stat().st_size // 1024, "KB")

