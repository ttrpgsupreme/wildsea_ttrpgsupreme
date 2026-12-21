"""Build the Foundry package from an allowlist. Run with Python 3.10+."""
from pathlib import Path
import json
import shutil
import zipfile

ROOT = Path(__file__).resolve().parent
DIST = ROOT / 'dist'
ALLOWED = {
    'system': {'.js', '.mjs'},
    'styles': {'.css', '.less', '.ttf', '.txt'},
    'templates': {'.hbs'},
    'lang': {'.json'},
    'assets': {'.webp', '.png'},
}


def build():
    manifest = json.loads((ROOT / 'system.json').read_text(encoding='utf8'))
    if manifest.get('packs') or manifest.get('packFolders'):
        raise ValueError('Public builds cannot include compendiums.')
    name = f"wildsea-{manifest['version']}.zip"
    if not manifest['download'].endswith('/' + name):
        raise ValueError('The download URL must match the release version.')
    paths = [ROOT / f for f in ('system.json', 'template.json', 'wildsea.js')]
    for directory, extensions in ALLOWED.items():
        for path in sorted((ROOT / directory).rglob('*')):
            if path.is_dir():
                continue
            if path.is_symlink() or path.suffix not in extensions:
                raise ValueError(f'Unexpected release file: {path}')
            paths.append(path)
    DIST.mkdir(exist_ok=True)
    with zipfile.ZipFile(DIST / name, 'w', zipfile.ZIP_DEFLATED) as archive:
        for path in paths:
            archive.write(path, path.relative_to(ROOT).as_posix())
    shutil.copyfile(ROOT / 'system.json', DIST / 'system.json')
    print(f'Built {name} with {len(paths)} files. Review artwork and text before publishing.')


if __name__ == '__main__':
    build()
