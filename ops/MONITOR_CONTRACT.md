# عقد المونيتور (جزء المونيتور من عقد التكامل)

> العقد الكامل في مستودع البرنامج: `ops/INTEGRATION_CONTRACT.md`. الملف ده جزء المونيتور بس، ومستقل عنه.

## اللي المونيتور مسموحله يكلّمه (وبس)
| المفتاح في config.js | الـ endpoint | الحماية | آخر تحقق من غير تسجيل |
|---|---|---|---|
| ENDPOINT | owner-dashboard | JWT + tm_is_admin | 401 ✅ |
| BILLING_ENDPOINT | owner-billing | JWT + tm_is_admin | 401 ✅ |
| ADMIN_ENDPOINT | owner-admin | JWT + tm_is_admin | 401 ✅ |
| METRICS_ENDPOINT | owner-metrics | JWT + tm_is_admin | 401 ✅ |
| ACADEMY_ENDPOINT | academy | JWT (+ أدمن للأقسام الإدارية) | 401 ✅ |
| NUDGES_ENDPOINT | owner-nudges | JWT + tm_is_admin | 401 ✅ |
| REMINDERS_ENDPOINT | owner-reminders | JWT + tm_is_admin | 401 ✅ |
| OPS_ENDPOINT | owner-ops (قراءة بس) | JWT + tm_is_admin | 401 ✅ |
| PAYREQ_ENDPOINT | payment-request | JWT (+ أدمن للمراجعة) | 401 ✅ |

(تاريخ التحقق: 2026-12-21)

## القواعد اللي الـ CI بيفرضها (`scripts/ci/check-monitor.mjs`)
1. كل `*_ENDPOINT` لازم يكون https على `vmi3639126.contaboserver.net` ومساره `owner-*` أو `academy` أو `payment-request`.
2. مفتاح Supabase لازم دوره `anon`.
3. ممنوع أي ملف من البرنامج (`js/`، `sw.js`، صفحات المدرس…) أو endpoint من endpoints المدرس أو import من كود البرنامج.
4. تصدير CSV لازم يفضل محمي من حقن الصيغ.
5. `scripts/` و `ops/` مايتنشروش على GitHub Pages (`_config.yml`).

## اللي المونيتور بيعرضه من الأحداث الحرجة
تبويب 🛠️ التشغيل ← `owner-ops`: الأعطال، الـ jobs، رفض الباقات، إشعارات الموبايل، AI، الكتب، الحذف، الـ Outbox، الروابط
+ (بعد تشغيل SQL 06 في قاعدة البيانات) `health` آخر فحص لـ TM Health Watch و `audit` سجل الأحداث الحرجة.
