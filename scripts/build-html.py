"""Exporta la interfaz como un HTML portátil, sin credenciales."""
from pathlib import Path
import argparse
import base64
import re
import json

parser = argparse.ArgumentParser()
parser.add_argument('--output', required=True)
parser.add_argument('--embed-video', action='store_true')
parser.add_argument('--media-ref', default='main')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1] / 'public'
html = (root / 'index.html').read_text()
if args.embed_video:
    match = re.search(r'(<script id="sample-data" type="application/json">)(.*?)(</script>)', html, re.S)
    items = json.loads(match.group(2))
    for item in items:
        for asset in item.get('assets', []):
            if asset.get('kind') == 'image' and asset.get('thumbnail') == asset.get('url'):
                asset.pop('thumbnail')
    html = html[:match.start(2)] + json.dumps(items, ensure_ascii=False, separators=(',', ':')) + html[match.end(2):]


def data_uri(path, mime):
    return 'data:' + mime + ';base64,' + base64.b64encode(path.read_bytes()).decode()

css = (root / 'assets/estilos.css').read_text()
css = css.replace('fonts/Montserrat.ttf', data_uri(root / 'assets/fonts/Montserrat.ttf', 'font/ttf'))
html = html.replace('<link rel="stylesheet" href="assets/estilos.css">', '<style>' + css + '</style>')
for name in ['schedule.js', 'download.js', 'app.js']:
    code = (root / 'assets' / name).read_text().replace('</script', '<\\/script')
    html = html.replace('<script src="assets/' + name + '" defer></script>', '<script>' + code + '</script>')
for name in ['logo-cacedent.jpg', 'reel-04-portada.jpg']:
    html = html.replace('assets/' + name, data_uri(root / 'assets' / name, 'image/jpeg'))
for image in (root / 'assets/carruseles').glob('*.png'):
    relative = str(image.relative_to(root))
    html = html.replace(relative, data_uri(image, 'image/png') if args.embed_video else 'https://raw.githubusercontent.com/solarblue616-bit/cacedemt/' + args.media_ref + '/public/' + relative)
video = 'videos/cacedent-reel-04-venta-v2.mp4'
source = data_uri(root / video, 'video/mp4') if args.embed_video else 'https://raw.githubusercontent.com/solarblue616-bit/cacedemt/' + args.media_ref + '/public/' + video
html = html.replace(video, source)
assert not re.search(r'<script[^>]+src=', html)
output = Path(args.output)
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(html)
print(str(output), output.stat().st_size, 'bytes')
