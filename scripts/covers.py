# Every folder's cover, hosted here (public/covers) at the size it is shown, never read from another site (learned:D-PX-1).
# Run with python3 -I scripts/covers.py <download dir> [<folder title>=<picture> ...]. Needs ffmpeg and the network.
# Stop Motion's picture was made for it (8 Dec): TMDB's still of Coraline p5ixxu4V6VYBvr26xBKsaPrElu6.jpg (w1280), drawn by headless
# Chrome at 993x557 as the Genres art is: the still covering it, corners rounded 35px on black, a soft dark corner bottom left, and
# "Stop Motion" in white, 500 104px Helvetica Neue, 72px in, its baseline 80px up; then given here as Stop Motion=<that png>.
# For each folder of src/collections.json (and its twin in worker/collections.json), from its art at full size (the worker's `cover`,
# else a picture given here by title, as Stop Motion's composed one): a JPEG for the site at the row's house size (`image`), and one
# twice that for the apps (the worker's `cover`, sent with the hub's own address: worker/native.ts). Transparent corners on black.
# Named by their content, so a name is never given other art and the site can tell browsers to keep them for good (public/_headers).
# A folder already pictured from here keeps its picture (`image`: the Homes people saved know it by it); one pictured from another site
# gets a new one, the old address kept in `was` so a saved Home still finds it. Nothing else in either file changes.
import hashlib, json, os, subprocess, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOUSE = {'movies-by-service': (420, 242)}  # the services' art is a little taller; the rest 420x235
QUALITY = '4'  # ffmpeg's JPEG scale, 2 best; 4 keeps a cover about 20-60 KB at 420 wide


def slug(text):
    return ''.join(c if c.isalnum() else '-' for c in text.lower()).strip('-').replace('--', '-')


def fetched(url, into):
    path = os.path.join(into, hashlib.sha256(url.encode()).hexdigest()[:16])
    if not os.path.exists(path):
        request = urllib.request.Request(url, headers={'user-agent': 'covers'})
        with urllib.request.urlopen(request, timeout=60) as answer, open(path, 'wb') as out:
            out.write(answer.read())
    return path


def jpeg(source, width, height):
    # Cover the frame, centred; anything transparent shows black.
    graph = f'[0:v]scale={width}:{height}:force_original_aspect_ratio=increase:flags=lanczos,crop={width}:{height}[art];color=black:s={width}x{height}[back];[back][art]overlay=format=auto,format=yuvj420p'
    return subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', source, '-filter_complex', graph, '-frames:v', '1', '-q:v', QUALITY, '-f', 'mjpeg', '-'], check=True, capture_output=True).stdout


def kept(name, data):
    named = f'/covers/{name}-{hashlib.sha256(data).hexdigest()[:8]}.jpg'
    with open(os.path.join(ROOT, 'public') + named, 'wb') as out:
        out.write(data)
    return named


def main():
    into, given = sys.argv[1], dict(arg.split('=', 1) for arg in sys.argv[2:])
    os.makedirs(into, exist_ok=True)
    paths = [os.path.join(ROOT, 'src/collections.json'), os.path.join(ROOT, 'worker/collections.json')]
    site, worker = (json.load(open(path)) for path in paths)
    for row, made in zip(site, worker):
        width, height = HOUSE.get(row['row'], (420, 235))
        for folder, twin in zip(row['folders'], made['folders']):
            assert folder['title'] == twin['title'] and folder['image'] == twin['image'], folder['title']
            source = given.get(folder['title']) or fetched(twin['cover'], into)
            name = slug(folder['title'])
            if not folder['image'].startswith('/'):
                image = kept(name, jpeg(source, width, height))
                folder['was'] = [*folder.get('was', []), folder['image']]
                folder['image'] = twin['image'] = image
            twin['cover'] = kept(f'{name}-2x', jpeg(source, width * 2, height * 2))
    for path, data in zip(paths, (site, worker)):
        ends = open(path).read().endswith('\n')
        with open(path, 'w') as out:
            out.write(json.dumps(data, ensure_ascii=False) + ('\n' if ends else ''))


main()
