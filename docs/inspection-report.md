# GHAREEB CHAT — تقرير فحص الوضع الحالي مقابل مواصفات التحويل

تاريخ الفحص: 2026-12-16 · الفرع: dev · الموقع الحالي: https://ghareeb-chat.onrender.com

## ١. الوضع الحالي للكود
- الخادم: Node.js + Express 4 + WebSocket (ws) في ملف واحد `server.js` (1720 سطر).
- الواجهة: HTML/CSS/JS خام بدون فريموورك — `public/index.html` (342)، `public/app.js` (1763)، `public/style.css` (543)، `public/theme-v2.css` (135، الهوية الجديدة).
- قاعدة البيانات: PostgreSQL على Supabase عبر `pg` في `db.js` (396 سطر)، مع طبقة احتياطية بالذاكرة لو الاتصال فشل.
- النشر: Render (Docker)، نشر تلقائي من فرع main.
- صفحات: الرئيسية، الغرفة، المحادثة المحفوظة، `/how`، `/privacy`، `/admin` (لوحة إدارة بسيطة بكلمة سر).

### الجداول الموجودة (18)
visitors, matches, chat_messages, reports, bans, communities, community_members, community_messages, community_deletes, blocks, media, dm_reads, dm_hidden, voice_hosts, settings, push_subs, profiles, session_tokens.

### الـEndpoints الموجودة (36)
جلسة/ملف/إحصاءات: /api/session, /api/profile, /api/stats, /api/health
غرف ومجتمعات: /api/communities, /api/communities/join, /api/communities/create
محادثات: /api/chats, /api/chats/:partner/messages, /send, /read
ميديا: /api/upload, /media/:id
سلامة: /api/block, /api/report
إدارة: /api/admin/{login,logout,state,visitors,queue,kick,ban,unban,delete-message,delete-community-message,push/*}
صفحات: /how, /privacy, /admin, /manifest.json

### أحداث WebSocket (27)
join, skip, msg, typing, cancel, block, report, communityMsg, deleteCommunityMsg, joinCommunity, leaveCommunity, createPrivate, joinPrivate, voiceJoin/Leave/Mute/MuteOther/MuteAll/Kick/Close/Request/Approve/Reject/Signal, setGender, ping.

### الميزات الشغالة حاليًا (يجب الحفاظ عليها)
- دردشة عشوائية 1:1 فورية + طابور تلقائي + نبض اتصال.
- غرف مجتمع (4 غرف أساسية + غرف يعملها المستخدم) برسايل نص/صورة/صوت/ستيكر/إيموجي كبير/رد باقتباس/مسح عندي أو عند الجميع.
- غرف صوتية WebRTC مع تحكم المضيف (كتم، طرد، كتم الكل، رفع يد، إغلاق).
- محادثات محفوظة (قايمة، غير مقروء، إرسال والطرف أوفلاين).
- بروفايل بسيط (اسم، إيموجي، بايو، اهتمامات، خصوصية).
- حظر وإبلاغ، لوحة إدارة (زوار، طابور، طرد، حظر، حذف رسايل، إشعارات Push).
- رفع صور/صوت مع تصغير تلقائي، وحفظ الميديا في قاعدة البيانات.
- الوضع الليلي/النهاري، PWA (manifest + service worker)، RTL كامل.

## ٢. الفجوة مقابل المواصفات (٢٤ بند)

| البند | الحالة | المطلوب |
|---|---|---|
| ١ الصور كمرجع تصميم | جزئي | الإطار والهوية اتعملوا؛ باقي الشاشات (فيد/بروفايل/فعاليات/متصدرين) |
| ٢ الحفاظ على المشروع | ✅ | الداتابيز والغرف والشات والميديا هتفضل زي ما هي |
| ٣ الهوية البصرية | جزئي | ألوان وخطوط وأزرار خلصوا؛ الشعار G وSVG icons ناقصين |
| ٤ Web App / PWA | جزئي | manifest + sw موجودين؛ install prompt وأيقونات maskable ناقصة |
| ٥ الصفحة الرئيسية | جزئي | هيرو + تصنيفات + كروت مجتمعات بصور + أرقام حقيقية: ناقصة |
| ٦ الملف الشخصي | جزئي | كوفر/تابات/إحصائيات/متابعة: ناقصة |
| ٧ المنشورات | ❌ | جدول posts + إعجاب/تعليق/مشاركة/حفظ + فيد |
| ٨ المجتمعات | جزئي | صور أغلفة، توثيق، انضمام بموافقة، أدوار |
| ٩ الغرف | ✅ | نص/صورة/صوت/ستيكر/صوتية/رد/مسح — شغالة |
| ١٠ الإشعارات | ❌ | جدول notifications + مركز إشعارات + عدّاد + Web Push |
| ١١ المتصدرين | ❌ | نقاط + مستويات + شارات + ترتيب أسبوعي/شهري |
| ١٢ الفعاليات | ❌ | جدول events + تسجيل + صفحة تفاصيل + إدارة |
| ١٣ البحث والاكتشاف | ❌ | /api/search + صفحة اكتشاف |
| ١٤ نظام النقاط والشارات | ❌ | نقاط نشاط حقيقي + مستويات + شارات |
| ١٥ الدعوات | جزئي | كود دعوة موجود؛ صفحات/مكافآت/إحصائيات ناقصة |
| ١٦ مركز المساعدة | جزئي | /how موجود؛ أسئلة شائعة/تذاكر ناقصة |
| ١٧ AI Moderation | ❌ | فلتر كلمات + كشف إساءة + مراجعة |
| ١٨ لوحة الإدارة | جزئي | موجودة بسيطة؛ محتاجة منشورات/فعاليات/إشراف/تقارير |
| ١٩ قاعدة البيانات | جزئي | 18 جدول موجود؛ ناقص: posts, comments, likes, saves, notifications, points, badges, events, event_members, invites, help_tickets, moderation_log |
| ٢٠ الأمان | جزئي | Helmet يدوي (CSP)، حد طلبات، جلسات في الداتابيز؛ ناقص: CSRF، تدقيق أوسع، Rate limit لكل مسار |
| ٢١ الاختبار | جزئي | اختبارات محلية بـPuppeteer؛ ناقص: مجموعة اختبارات لكل مسار + تقرير |
| ٢٢ التسليم | ❌ | ZIP + تقارير + تعليمات تشغيل ونشر ورجوع |
| ٢٣ الأداء | جزئي | لا فهارس مخصصة؛ محتاج indexes + lazy loading + ضغط |
| ٢٤ خطة العمل | ✅ | الفرع dev + مراحل، مفيش نشر قبل الموافقة |

## ٣. خطة التنفيذ على فرع dev (بدون نشر)
1. قاعدة البيانات: جداول جديدة + فهارس (posts, comments, likes, saves, notifications, points_log, badges, user_badges, events, event_members, invites, help_tickets, moderation_log).
2. الـAPI: posts/comments/likes/saves، notifications، leaderboard، events، search، points، invites، help.
3. الواجهة: هوية كاملة (شعار G + أيقونات SVG) → الرئيسية (هيرو/تصنيفات/مجتمعات) → المجتمعات → الفيد → البروفايل → المتصدرين → الفعاليات → الإشعارات → البحث.
4. الموبايل: دراور + شريط سفلي + كل الشاشات على 360/390.
5. AI Moderation + تقوية الأمان + الفهارس.
6. الاختبار الكامل + تقارير + ZIP + تعليمات النشر والرجوع.
