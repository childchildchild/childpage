"""Migrate local site images to WebP; originals are backed up outside Git.

Uses the already installed Pillow WebP encoder. Without --apply, only reports.
Never connects to a server or reads credentials. Stop local preview before --apply.
"""
import argparse
import io
import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageOps, features

ROOT = Path(__file__).resolve().parent
FORMATS = {'.png', '.jpg', '.jpeg'}
COMPATIBILITY_ICONS = {'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'}
TEXT_SUFFIXES = {'.html', '.css', '.js', '.mjs', '.json', '.webmanifest', '.svg'}


def encoded_image(source):
    with Image.open(source) as image:
        if getattr(image, 'n_frames', 1) != 1:
            return None
        normalized = ImageOps.exif_transpose(image)
        normalized = normalized.convert('RGBA' if 'A' in normalized.getbands() or 'transparency' in image.info else 'RGB')
        output = io.BytesIO()
        options = dict(format='WEBP', method=6)
        if source.suffix.lower() == '.png':
            options.update(lossless=True, exact=True)
        else:
            options.update(quality=85)
        if image.info.get('icc_profile'):
            options['icc_profile'] = image.info['icc_profile']
        normalized.save(output, **options)
        result = output.getvalue()
        with Image.open(io.BytesIO(result)) as check:
            check.load()
            if check.size != normalized.size:
                raise ValueError(f'Image dimensions changed: {source}')
            if source.suffix.lower() == '.png' and check.convert('RGBA').tobytes() != normalized.convert('RGBA').tobytes():
                raise ValueError(f'Lossless image verification failed: {source}')
        return result


def replace_paths(text, mapping):
    for old, new in sorted(mapping.items(), key=lambda pair: len(pair[0]), reverse=True):
        # Do not rewrite an already migrated name such as photo.jpg.webp again.
        text = re.sub(re.escape(old) + r'(?=$|[^A-Za-z0-9._/-])', lambda match: new, text)
    return text


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--report', default='.qa/image-optimization.json')
    args = parser.parse_args()
    if not features.check('webp'):
        raise RuntimeError('The installed Pillow has no WebP encoder.')
    dist = ROOT / 'dist'
    map_file = ROOT / 'content/optimized-images.json'
    optimized = json.loads(map_file.read_text(encoding='utf-8'))
    static_mapping, migrations, skipped = {}, [], []
    destinations = set()

    def candidate(source, destination, old, new, reuse=False):
        if destination in destinations and not reuse:
            raise RuntimeError(f'Duplicate conversion destination: {destination}')
        if reuse:
            with Image.open(destination) as check:
                check.load()
                if check.format != 'WEBP':
                    raise ValueError(f'Invalid pre-existing WebP: {destination}')
            data = None
            size = destination.stat().st_size
        else:
            data = encoded_image(source)
            if data is None:
                skipped.append({'file': str(source.relative_to(ROOT)), 'reason': 'animated or multi-frame'})
                return False
            size = len(data)
            if destination.exists() and destination.read_bytes() != data:
                raise RuntimeError(f'Refusing to overwrite a different image: {destination}')
        before = source.stat().st_size
        if size >= before:
            skipped.append({'file': str(source.relative_to(ROOT)), 'reason': 'WebP is not smaller'})
            return False
        destinations.add(destination)
        migrations.append({'source': source, 'destination': destination, 'old': old, 'new': new,
                           'before': before, 'after': size, 'reuse': reuse, 'data': data})
        return True

    for source in sorted((dist / 'assets').rglob('*')):
        if not source.is_file() or source.suffix.lower() not in FORMATS:
            continue
        if source.name in COMPATIBILITY_ICONS:
            skipped.append({'file': str(source.relative_to(ROOT)), 'reason': 'PWA / Apple / social compatibility icon'})
            continue
        old = source.relative_to(dist).as_posix()
        existing = optimized.get(old)
        if existing and (dist / existing).is_file() and (dist / existing).stat().st_size < source.stat().st_size:
            new = existing
            accepted = candidate(source, dist / new, old, new, reuse=True)
        else:
            name = source.relative_to(dist / 'assets').as_posix().replace('/', '--')
            new = 'assets/optimized/' + name + '.webp'
            accepted = candidate(source, dist / new, old, new)
        if accepted:
            static_mapping[old] = new

    data_roots = [ROOT / 'local-data', ROOT / 'local-data/runtime/data']
    data_mappings = {}
    for directory in data_roots:
        if not (directory / 'content.json').is_file():
            continue
        references = set()
        for name in ['content.json', 'revisions.json']:
            file = directory / name
            if file.is_file():
                references.update(re.findall(r'assets/uploads/([A-Za-z0-9._-]+)', file.read_text(encoding='utf-8')))
        mapping = {}
        for name in sorted(references):
            source = directory / 'assets/uploads' / name
            if not source.is_file() or source.suffix.lower() not in FORMATS:
                continue
            old = 'assets/uploads/' + name
            new = static_mapping.get(old, old + '.webp')
            shared = old in static_mapping
            if candidate(source, dist / new if shared else directory / new, old, new, reuse=shared):
                mapping[old] = new
        data_mappings[directory] = mapping

    # Rewrite actual site references, preserving the legacy lookup keys for old data.
    updates = {}
    for source in sorted(dist.rglob('*')):
        if not source.is_file() or source.suffix.lower() not in TEXT_SUFFIXES:
            continue
        if source.is_relative_to(dist / 'read') or source.is_relative_to(dist / 'watch'):
            continue  # These are rebuilt from migrated content, not source templates.
        text = source.read_text(encoding='utf-8')
        updated = replace_paths(text, static_mapping)
        if updated != text:
            updates[source] = updated
    for source in [ROOT / 'content/content.json', ROOT / 'local-preview.mjs']:
        text = source.read_text(encoding='utf-8')
        updated = replace_paths(text, static_mapping)
        if updated != text:
            updates[source] = updated
    for directory, mapping in data_mappings.items():
        # A local data file takes priority over a repository image alias.
        combined = {**static_mapping, **mapping}
        for name in ['content.json', 'revisions.json', 'activity.jsonl']:
            source = directory / name
            if source.is_file():
                text = source.read_text(encoding='utf-8')
                updated = replace_paths(text, combined)
                if updated != text:
                    updates[source] = updated
    new_optimized = {**optimized, **static_mapping}
    if new_optimized != optimized:
        updates[map_file] = json.dumps(new_optimized, ensure_ascii=False, indent=2) + '\n'

    report = {
        'applied': args.apply,
        'static': {'count': sum(m['source'].is_relative_to(dist) for m in migrations),
                   'before': sum(m['before'] for m in migrations if m['source'].is_relative_to(dist)),
                   'after': sum(m['after'] for m in migrations if m['source'].is_relative_to(dist))},
        'files': [{k: str(v.relative_to(ROOT)) if isinstance(v, Path) else v for k, v in m.items() if k != 'data'} for m in migrations],
        'skipped': skipped,
        'updatedFiles': [str(path.relative_to(ROOT)) for path in updates],
    }
    if args.apply:
        stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
        backup = ROOT / 'local-data/image-backups' / stamp
        for file in set(updates) | {m['source'] for m in migrations}:
            target = backup / file.relative_to(ROOT)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(file, target)
        # All encodes are validated before the first source reference changes.
        for migration in migrations:
            if migration['data'] is not None:
                destination = migration['destination']
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(migration['data'])
        for path, text in updates.items():
            path.write_text(text, encoding='utf-8')
        for migration in migrations:
            source = migration['source']
            if not source.resolve().is_relative_to(ROOT) or source.is_symlink():
                raise RuntimeError('Refusing to remove an image outside the project.')
            source.unlink()
        report['backup'] = str(backup.relative_to(ROOT))
    report_path = ROOT / args.report
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({key: report[key] for key in ['applied', 'static', 'updatedFiles']}, ensure_ascii=True))
    print('Report:', str(report_path.relative_to(ROOT)))


if __name__ == '__main__':
    main()
