# تقرير التغييرات — نسخة التطوير (dev)

## الخادم (server.js)
- طبقة API جديدة: المنشورات (إنشاء/قراءة/حذف)، الإعجاب، الحفظ، التعليقات، الإشعارات (قراءة/تعليم كمقروء/حذف)، النقاط والمستويات، المتصدرين (أسبوعي/شهري/كل الوقت)، الفعاليات (إنشاء/قراءة/تسجيل)، البحث الشامل.
- نظام المجتمعات: طلب انضمام + موافقة صاحب المجتمع + إشعارات القبول، وعمود privacy لكل مجتمع.
- فلتر محتوى (Moderation) للمنشورات والتعليقات مع سجل في moderation_log.
- إصلاحات سابقة محفوظة: رفع الصور (CSP blob)، استعادة الجلسات بعد إعادة التشغيل (session_tokens + self-heal)، منع زحلقة الشاشة على الموبايل، إصلاح الرجوع والاسكرول (سكرول الصفحة على body).
- مسارات إدارة إضافية: /api/admin/social، /api/admin/post-delete، /api/admin/event-create.

## قاعدة البيانات (db.js)
- جداول جديدة: posts, post_likes, post_comments, post_saves, notifications, points_log, badges, user_badges, events, event_members, invites, help_tickets, moderation_log, community_requests, session_tokens.
- أعمدة جديدة: profiles.cover, profiles.verified, communities.cover, communities.privacy, communities.owner, community_messages.sticker, community_messages.deleted_for_all.
- فهارس على posts/created_at، post_comments/post_id، notifications(sid,created_at)، points_log/sid، moderation_log(sid,created_at).
- شارات أساسية مبدئية: عضو جديد (0)، نشط (100)، خبير (500)، أسطورة (2000).
- طبقة احتياطية في الذاكرة لكل الوظائف الجديدة لو قاعدة البيانات وقعت.

## الواجهة
- theme-v2.css: هوية جديدة كاملة (أسود مخضر + أخضر زمردي #2ED47A + كروت وحدود خضراء + أزرار متدرجة).
- إطار جديد: توب بار + سايدبار شمال (10 عناصر) + عمود يمين (معلومات سريعة/متصدرين/مجتمعات رائجة/حالة الاتصال) + شريط سفلي للموبايل.
- شاشات جديدة: المنشورات (فيد)، المجتمعات، البروفايل، الإشعارات، المتصدرين، الفعاليات، البحث.
- الرئيسية: هيرو جديد + 4 أرقام حقيقية + شبكة تصنيفات.
- ستيكرات مصرية (12 SVG محلي) + إيموجي كبيرة + مسح رسايل (عندي/عند الجميع).
