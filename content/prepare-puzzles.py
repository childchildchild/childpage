"""Create public puzzle images; keep the source PNGs untouched."""
from pathlib import Path
from PIL import Image, ImageOps
import json

root = Path(__file__).resolve().parent.parent
source = root / 'puzzles'
target = root / 'dist/assets/games/puzzles-data/travel'
target.mkdir(parents=True, exist_ok=True)
files = sorted(source.glob('*.png'), key=lambda path: int(path.name.split('.')[0]))
if len(files) != 16 or [int(path.name.split('.')[0]) for path in files] != list(range(1, 17)):
    raise SystemExit('Expected 16 numbered PNGs, from 1 to 16.')
rows = []
for number, path in enumerate(files, 1):
    with Image.open(path) as original:
        image = ImageOps.exif_transpose(original).convert('RGB')
        image.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
        image.save(target / f'{number:02}.webp', 'WEBP', quality=80, method=6)
        preview = image.copy()
        preview.thumbnail((400, 400), Image.Resampling.LANCZOS)
        preview.save(target / f'{number:02}-preview.webp', 'WEBP', quality=80, method=6)
        rows.append({'id': f'picture-{number:02}', 'order': number,
                     'file': f'puzzles-data/travel/{number:02}.webp',
                     'preview': f'puzzles-data/travel/{number:02}-preview.webp',
                     'caption': '[Здесь будет подпись к картинке]', 'title': ''})
data_file = target.parent / 'themes.json'
# Recompressing must never overwrite captions edited by the site owner.
if not data_file.exists():
    data_file.write_text(json.dumps({'themes': [{
        'id': 'travel', 'title': 'Друзья-звери едут на отдых из Питера в Дубай',
        'description': '', 'cover': rows[0]['preview'], 'pictures': rows
    }]}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(f'Originals: {sum(path.stat().st_size for path in files):,} bytes; '
      f'WebP and previews: {sum(path.stat().st_size for path in target.glob("*.webp")):,} bytes.')
