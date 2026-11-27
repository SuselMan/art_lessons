#!/usr/bin/env python3
"""Create bounded, verifiable draft parts from the immutable #872 snapshot."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LIMIT = 32000
index = json.loads((ROOT / 'items.json').read_text(encoding='utf-8'))
out = ROOT / 'parts'
out.mkdir(exist_ok=True)
parts = []
current = []
current_size = 0
for item in index['items']:
    content = f"<!-- {item['id']} {item['sha256']} -->\n{item['text']}\n"
    size = len(content.encode('utf-8'))
    if size > LIMIT:
        raise ValueError('Item exceeds part limit: ' + item['id'])
    if current and current_size + size > LIMIT:
        parts.append(current)
        current, current_size = [], 0
    current.append((item, content))
    current_size += size
if current:
    parts.append(current)

manifest = []
for number, group in enumerate(parts, 1):
    name = f'part-{number:02d}.md'
    body = f"# Черновик чек-листа #872 — часть {number}/{len(parts)}\n\n"
    previous_section = None
    for item, content in group:
        if item['section'] != previous_section:
            body += f"\n### {item['section']}\n\n"
            previous_section = item['section']
        body += content + '\n'
    body = body.rstrip() + '\n'
    (out / name).write_text(body, encoding='utf-8')
    manifest.append({'file': name, 'first': group[0][0]['id'], 'last': group[-1][0]['id'],
                     'count': len(group), 'bytes': len(body.encode('utf-8')),
                     'sha256': hashlib.sha256(body.encode('utf-8')).hexdigest()})
(out / 'manifest.json').write_text(json.dumps({'source_body_sha256': index['body_sha256'], 'parts': manifest}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('parts:', len(parts), 'items:', sum(x['count'] for x in manifest), 'max bytes:', max(x['bytes'] for x in manifest))
