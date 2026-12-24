# O‘quv markaz ilovasi

O‘quvchi test yechadi, o‘qituvchi test tuzadi, ota-ona farzandining o‘sishini ko‘radi, rahbar markazni boshqaradi.

- `index.html`, `js/`, `css/`, `libs/`, `rasm/`: ilova (GitHub Pages’da turadi)
- `baza/`: Supabase bazasi uchun SQL, tartib bilan: 01, 02, 03
- `js/config.js`: loyiha manzili va **ochiq** kalit

## Yangi markaz ochish
Supabase → SQL Editor:

```sql
select app.create_center('Markaz nomi', 'Rahbar ismi');
```

Chiqqan kodni rahbarga bering. U bir marta ishlaydi va 14 kun amal qiladi.

## Hech qachon bu yerga yozilmaydi
Baza paroli, `secret` yoki `service_role` kaliti, o‘quvchilar ma’lumoti.
