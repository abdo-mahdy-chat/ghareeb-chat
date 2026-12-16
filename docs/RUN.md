# التشغيل والنشر والرجوع

## التشغيل محليًا
```bash
git clone git@github.com:abdo-mahdy-chat/ghareeb-chat.git
cd ghareeb-chat
git checkout dev          # نسخة التطوير
npm install
# اختياري: قاعدة بيانات
export DATABASE_URL="postgresql://user:pass@host:5432/postgres"
export ADMIN_PASSWORD="كلمة-سر-الإدارة"
export PORT=3000
node server.js
# افتح http://localhost:3000
```
من غير DATABASE_URL الموقع بيشتغل بالذاكرة (مناسب للتجربة، والبيانات بتضيع مع إعادة التشغيل).

## متغيرات البيئة
- `DATABASE_URL` أو (`PGHOST`/`PGUSER`/`PGPASSWORD`) — قاعدة Postgres (Supabase).
- `ADMIN_PASSWORD` — كلمة سر /admin ومسارات /api/admin.
- `PORT` — البورت (Render بيحدده تلقائيًا).
- `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` — إشعارات الويب Push (اختياري).
- `TOOL_IPS` — عناوين IP مستبعدة من إنشاء الجلسات (افتراضي 9.236.83.254).
- `OPENAI_API_KEY` — (اختياري) بيفعّل موديل مراقبة المحتوى. لو مش موجود، الفلتر المحلي لوحده بيشتغل.
- `OPENAI_MODERATION_MODEL` — افتراضي `omni-moderation-latest`.
- `OPENAI_MODERATION_TIMEOUT_MS` — افتراضي 1500ms، وبعدها الرسالة بتعدي (fail open).

## النشر على Render (بعد موافقة عبده فقط)
1. اعمل Merge لفرع dev على main (أو Deploy من فرع dev مؤقتًا).
2. Render → الخدمة `srv-dcgoeass728c73dm22a0` → Manual Deploy → Deploy latest commit.
3. راقب اللوج لحد `[db] ready` و`listening`.
4. تأكد من: `/api/health` = 200، `/` بيفتح، `/app.js?v=` بيتغير، `/privacy` فيها السطور الجديدة.

## الرجوع (Rollback)
- **أسرع طريقة**: Render → Deploys → اختار آخر Deploy شغال (commit قبل التغيير) → **Redeploy**.
- **بالجيت**: `git revert <commit>` ثم push على main، أو `git reset --hard <commit-قديم>` وpush بقوة (force) لو مفيش تغييرات تانية.
- **نسخة احتياطية موجودة**: tag `backup-pre-redesign-2026-12-15` على آخر نسخة مستقرة قبل التحويل.
- قاعدة البيانات: كل الجداول الجديدة إضافية (create table if not exists) — الرجوع للكود القديم مش بيأثر عليها، وممكن تسيبها زي ما هي.
