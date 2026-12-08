#!/usr/bin/env python3
"""يحوّل ملف CSV إلى حزمة وِرد (wird-pack-v1) تستوردها من الإعدادات ← الحزم والأنواع المخصصة.

الأعمدة: collection,text,counter[,id]   (الرأس مطلوب؛ counter اختياري ويساوي 1 افتراضيًا)
الاستخدام: python3 make_pack.py اسم_الحزمة input.csv > pack.json
لإضافة قالب مهمة لكل مجموعة: --template [--days 0,1,2,3,4,5,6]   (0 = الأحد)
"""
import argparse, csv, json, sys

ap = argparse.ArgumentParser()
ap.add_argument('name'); ap.add_argument('csv_file')
ap.add_argument('--template', action='store_true', help='أنشئ قالب مهمة لكل مجموعة')
ap.add_argument('--days', help='أيام الأسبوع مفصولة بفواصل؛ الافتراضي يوميًا')
a = ap.parse_args()

collections, n = {}, 0
with open(a.csv_file, encoding='utf-8-sig', newline='') as f:
    for row in csv.DictReader(f):
        n += 1
        c = (row.get('collection') or '').strip(); text = (row.get('text') or '').strip()
        if not c or not text:
            sys.exit(f'السطر {n + 1}: يلزم collection و text')
        collections.setdefault(c, []).append({'id': (row.get('id') or '').strip() or f'{len(collections)}.{len(collections.setdefault(c, [])) + 1}',
                                              'text': text, 'counter': int(row.get('counter') or 1)})
schedule = {'kind': 'weekdays', 'days': [int(x) for x in a.days.split(',')]} if a.days else {'kind': 'daily'}
pack = {'format': 'wird-pack-v1', 'name': a.name, 'collections': collections,
        'templates': [{'name': c, 'collection': c, 'schedule': schedule} for c in collections] if a.template else []}
json.dump(pack, sys.stdout, ensure_ascii=False, indent=1)
