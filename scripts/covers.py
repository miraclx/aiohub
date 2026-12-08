# Folder pictures, hosted here (public/art/<source>) at the size they are shown, never read from another site (learned:D-PX-1).
# Run with python3 -I scripts/covers.py <download dir> <folder title>=<source>:<picture> [...]. Needs ffmpeg, and the network for a URL.
# <source>: the folder of public/art the art is filed in, by where it came from (fusion-starter-kit, kometa, aiohub for what is made
# here); its CREDITS.md says what the source is and what its terms say, and is written by hand before a new source's first picture.
# <picture>: the art at full size, a URL or a file.
# Stop Motion's picture was made for it (8 Dec): TMDB's still of Coraline p5ixxu4V6VYBvr26xBKsaPrElu6.jpg (w1280), drawn by headless
# Chrome at 993x557 as the Genres art is: the still covering it, corners rounded 35px on black, a soft dark corner bottom left, and
# "Stop Motion" in white, 500 104px Helvetica Neue, 72px in, its baseline 80px up; then given here as Stop Motion=aiohub:<that png>.
# For each folder of that title in src/collections.json (and its twin in worker/collections.json): a JPEG for the site at the row's
# house size (`image`), and one twice that for the apps (`cover`, sent with the hub's own address: worker/native.ts). Transparent
# corners on black. Named by their content, so a name is never given other art and the site tells browsers to keep them for good
# (public/_headers). The folder's old picture is kept in `was` (the Homes people saved know the folder by it); an old file no folder
# uses any more goes, its address answering with the new one (public/_redirects); the new files are listed in their source's
# CREDITS.md with where they came from. Nothing else in either file changes. (A setup carries the apps' copy: bump SETUPS_VERSION.)
# The Kids' Channels and Animation Studios posters (src/data.ts, POSTERS) are made by hand the same way, 400x600.
import hashlib, json, os, re, subprocess, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, 'public')
HOUSE = {'movies-by-service': (420, 242)}  # the services' art is a little taller; the rest 420x235
QUALITY = '4'  # ffmpeg's JPEG scale, 2 best; 4 keeps a cover about 20-60 KB at 420 wide


def slug(text):
    return ''.join(c if c.isalnum() else '-' for c in text.lower()).strip('-').replace('--', '-')


def fetched(picture, into):
    if not re.match(r'https?://', picture):
        return picture
    path = os.path.join(into, hashlib.sha256(picture.encode()).hexdigest()[:16])
    if not os.path.exists(path):
        request = urllib.request.Request(picture, headers={'user-agent': 'covers'})
        with urllib.request.urlopen(request, timeout=60) as answer, open(path, 'wb') as out:
            out.write(answer.read())
    return path


def jpeg(source, width, height):
    # Cover the frame, centred; anything transparent shows black.
    graph = f'[0:v]scale={width}:{height}:force_original_aspect_ratio=increase:flags=lanczos,crop={width}:{height}[art];color=black:s={width}x{height}[back];[back][art]overlay=format=auto,format=yuvj420p'
    return subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', source, '-filter_complex', graph, '-frames:v', '1', '-q:v', QUALITY, '-f', 'mjpeg', '-'], check=True, capture_output=True).stdout


def kept(source, name, data):
    named = f'/art/{source}/{name}-{hashlib.sha256(data).hexdigest()[:8]}.jpg'
    with open(PUBLIC + named, 'wb') as out:
        out.write(data)
    return named


def credit(named, folder, use, picture):
    # A line a file in its source's table (| File | Folder | For | From |); a file two folders share names both.
    path = os.path.join(PUBLIC + os.path.dirname(named), 'CREDITS.md')
    lines, name = open(path).read().splitlines(), os.path.basename(named)
    origin = f'[{picture.rsplit("/", 1)[-1]}]({picture})' if re.match(r'https?://', picture) else f'made here ({os.path.basename(picture)})'
    at = next((n for n, line in enumerate(lines) if line.startswith(f'| {name} |')), None)
    if at is None:
        lines.append(f'| {name} | {folder} | {use} | {origin} |')
    elif folder not in lines[at]:
        cells = lines[at].split(' | ')
        cells[1] = f'{cells[1]}, {folder}'
        lines[at] = ' | '.join(cells)
    open(path, 'w').write('\n'.join(lines) + '\n')


def gone(old, new):
    # A file no folder uses any more goes, and its address (and any that answered with it) answers with the new one.
    os.remove(PUBLIC + old)
    path = os.path.join(PUBLIC + os.path.dirname(old), 'CREDITS.md')
    lines = open(path).read().splitlines()
    open(path, 'w').write('\n'.join(line for line in lines if not line.startswith(f'| {os.path.basename(old)} |')) + '\n')
    path = os.path.join(PUBLIC, '_redirects')
    lines = [re.sub(rf' {re.escape(old)} 301$', f' {new} 301', line) for line in open(path).read().splitlines()]
    open(path, 'w').write('\n'.join([*lines, f'{old} {new} 301']) + '\n')


def main():
    into, given = sys.argv[1], dict(arg.split('=', 1) for arg in sys.argv[2:])
    os.makedirs(into, exist_ok=True)
    paths = [os.path.join(ROOT, 'src/collections.json'), os.path.join(ROOT, 'worker/collections.json')]
    site, worker = (json.load(open(path)) for path in paths)
    before, moved = set(), {}
    for row, made in zip(site, worker):
        width, height = HOUSE.get(row['row'], (420, 235))
        for folder, twin in zip(row['folders'], made['folders']):
            assert folder['title'] == twin['title'] and folder['image'] == twin['image'], folder['title']
            if folder['title'] not in given:
                continue
            source, picture = given[folder['title']].split(':', 1)
            assert os.path.exists(os.path.join(PUBLIC, 'art', source, 'CREDITS.md')), f'{source}: write its CREDITS.md first'
            art, name, named = fetched(picture, into), slug(folder['title']), f"{row['title']}: {folder['title']}"
            image, cover = kept(source, name, jpeg(art, width, height)), kept(source, f'{name}-2x', jpeg(art, width * 2, height * 2))
            credit(image, named, 'site', picture)
            credit(cover, named, 'apps', picture)
            moved[folder['image']], moved[twin['cover']] = image, cover
            before |= {folder['image'], twin['cover']}
            if image != folder['image']:
                folder['was'] = [*folder.get('was', []), folder['image']]
                folder['image'] = twin['image'] = image
            twin['cover'] = cover
    for path, data in zip(paths, (site, worker)):
        ends = open(path).read().endswith('\n')
        with open(path, 'w') as out:
            out.write(json.dumps(data, ensure_ascii=False) + ('\n' if ends else ''))
    used = {one for row in worker for folder in row['folders'] for one in (folder['image'], folder['cover'])}
    for old in sorted(before - used):
        gone(old, moved[old])


main()
