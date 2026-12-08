# حزم وِرد (أنواع المهام المخصصة)

الحزمة ملف JSON تضيف إلى التطبيق **مجموعات أذكار/أوراد بعدّاد** و**قوالب مهام جاهزة** تعتمد عليها.
لا تُنفَّذ أي شيفرة من الملف؛ هو بيانات فقط، فيبقى التطبيق آمنًا ومحليًا.

```json
{
  "format": "wird-pack-v1",
  "name": "اسم الحزمة",
  "description": "اختياري",
  "collections": { "اسم المجموعة": [ { "id": "فريد", "text": "نص الذكر", "counter": 3 } ] },
  "templates": [ { "name": "اسم القالب", "collection": "اسم المجموعة",
                   "schedule": { "kind": "daily" }, "category": "اختياري" } ]
}
```

* `counter`: عدد مرات الذكر (عدد صحيح ≥ 1).
* `schedule.kind`: `daily` | `weekdays` (`days`: 0–6، 0 = الأحد) | `monthdays` (`days`، و`calendar`: `gregorian`/`hijri`) |
  `interval` (`every`) | `yearly` (`month`,`day`,`calendar`) | `once` (`date`: YYYY-MM-DD) | `none`.
* يُقبل أيضًا ملف مجموعات مجرد (بدون `format`) بنفس شكل ملف الأذكار المضمّن.

## طرق الإضافة
1. **ملف:** الإعدادات ← الحزم والأنواع المخصصة ← «من ملف JSON».
2. **رابط:** «من رابط» (HTTPS، ويلزم أن يسمح الخادم بـ CORS). يُجلب مرة واحدة ويُحفظ محليًا.
3. **بايثون:** `python3 scripts/make_pack.py "اسم" input.csv --template > pack.json` ثم استوردها.
