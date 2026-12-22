# ARCHITECTURE — فرع المونيتور (`monitor`)

> المرجع الحي للوحة الإدارة. أي تعديل جوهري (endpoint، صلاحية، تبويب بيكتب بيانات، استضافة) لازم يحدّث الملف ده في نفس الـ PR — `scripts/ci/check-docs.mjs` بيتأكد.
> العقد بالتفصيل: [`ops/MONITOR_CONTRACT.md`](ops/MONITOR_CONTRACT.md) · القرارات: [`docs/ADR/001-baseline.md`](docs/ADR/001-baseline.md) · القواعد: [`AGENTS.md`](AGENTS.md)

## 1) دور الفرع وحدوده
| بيعمل | ممنوع يعمل |
|---|---|
| لوحة الأدمن: المؤشرات، الاشتراكات، طلبات الدفع، الأكاديميات، الإشعارات والتذكيرات، التشغيل والأعطال | أي ملف أو كود أو endpoint من البرنامج (`js/`، `get-*`، `create-*`، `plan-gate`…) |
| بيقرا أحداث البرنامج من `owner-ops` (قراءة بس) | يكلّم قاعدة البيانات مباشرة (غير تسجيل الدخول) |
| تصدير CSV للأدمن | مفتاح غير `anon`، أو يتأرشف في جوجل (`noindex` إجباري) |

## 2) البيئة والنشر
| البند | القيمة |
|---|---|
| الرابط | https://tasneem-oda.github.io/monitor/ |
| الاستضافة | GitHub Pages من `main` (`_config.yml` بيستبعد scripts/ops/docs) |
| الدخول | Supabase Auth (`signInWithPassword`) ثم كل endpoint بيتحقق من JWT + `app_admins` |
| المراقبة | `monitor-smoke.yml` (بعد النشر + كل 6 ساعات) · TM Health Watch في n8n (`monitor_up`) |

## 3) الملفات الحرجة
| الملف | الدور | بيكتب بيانات؟ |
|---|---|---|
| `config.js` | كل الـ endpoints + Supabase URL + مفتاح anon (`window.TM_DASH_CONFIG`) | — |
| `index.html` | الهيكل، الدخول، النظرة العامة، `window.TMD` (`call`، `esc`، `nf`، `ago`)، تصدير CSV المحمي | — |
| `billing.js` | تبويب الاشتراكات: تفعيل/تجديد/إلغاء | ✅ `owner-billing` |
| `payreq.js` | طلبات الدفع والإيصالات وتحويلات المحفظة اللي ماطابقتش | ✅ `payment-request` |
| `admin.js` | الإشعارات العامة وإدارة الحسابات | ✅ `owner-admin` |
| `academies.js` | الأكاديميات | ✅ `academy` |
| `nudges.js` · `reminders.js` | التذكير اليومي والتذكيرات التلقائية | ✅ `owner-nudges` · `owner-reminders` |
| `ops.js` | 🛠️ التشغيل: أعطال، jobs، باقات، إشعارات موبايل، صحة النظام، سجل الأحداث، طلبات الحذف وأسبابها | ❌ قراءة بس (`owner-ops`) |
| `search.js` · `games/*` | بحث موحّد · ألعاب/أيقونات العرض | ❌ |

## 4) الـ endpoints (من `config.js`)
> `check-docs` بيوقف الدمج لو endpoint في `config.js` مش مكتوب هنا.

| المفتاح | endpoint | الصلاحية |
|---|---|---|
| `ENDPOINT` | `/owner-dashboard` | JWT + `tm_is_admin` |
| `BILLING_ENDPOINT` | `/owner-billing` | JWT + `tm_is_admin` |
| `ADMIN_ENDPOINT` | `/owner-admin` | JWT + `tm_is_admin` |
| `METRICS_ENDPOINT` | `/owner-metrics` | JWT + `tm_is_admin` |
| `ACADEMY_ENDPOINT` | `/academy` | JWT (+ أدمن للإدارة) |
| `NUDGES_ENDPOINT` | `/owner-nudges` | JWT + `tm_is_admin` |
| `REMINDERS_ENDPOINT` | `/owner-reminders` | JWT + `tm_is_admin` |
| `OPS_ENDPOINT` | `/owner-ops` | JWT + `tm_is_admin` · قراءة بس |
| `PAYREQ_ENDPOINT` | `/payment-request` | JWT (+ أدمن للمراجعة) |

<!-- CONTRACT:BEGIN — الجدول ده لازم يفضل متطابق حرفيًا في ARCHITECTURE.md في الفرعين (check-docs بينبّه لو اختلف) -->
## عقد التكامل المشترك (البرنامج ↔ n8n ↔ المونيتور)

| البند | البرنامج بيوفّر | المونيتور بيستهلك | الصلاحية (RBAC) | السجل (Audit) |
|---|---|---|---|---|
| بيانات التشغيل | `app_events` (plan_denied، plan_ai_use، outbox_dropped، outbox_retry، page views) عن طريق `/track-events` | `owner-ops` ← أقسام plan_denials، ai، outbox | الكتابة: JWT المدرس · القراءة: `tm_is_admin` | `app_events` |
| حالة الإشعارات | `teacher_settings.push_*` (من `js/push-health.js`) | `owner-ops` ← push | نفس فوق | — |
| الاشتراكات والدفع | `/payment-request` (طلب + إيصال في Storage `payment-proofs`) · `/check-subscription` | `owner-billing`، `payment-request` (مراجعة)، `owner-admin` | المدرس: طلباته بس · المراجعة: `tm_is_admin` | `payment_requests.reviewed_by` · `subscription_payments` (created_by، cancelled_by، prev_*) · `audit_log` |
| قفل الاشتراك | واجهة: `js/sidebar.js` + `LOCK_ALLOWED` في `js/api.js` · قاعدة: trigger `trg_tm_sub_lock` | `owner-ops` ← health.locked_now | `tm_sub_locked(uid)` = نفس منطق plan-gate | `audit_log` (subscriptions) |
| الأكاديميات | `/academy` (أرقام الطلاب في `academy_student_private`) | `ACADEMY_ENDPOINT` = `academy` | JWT + دور الأكاديمية / أدمن | `academy_log` |
| حذف الحسابات | `/delete-account` ← `account_deletions` (السبب، التفاصيل، الأعداد) + `profiles.deletion_scheduled_for` · المسح النهائي: purge-deleted-accounts كل يوم 3:30 الفجر | `owner-ops` ← deletion_requests (قراءة بس) | المدرس: حسابه بس · القراءة: `tm_is_admin` | `account_deletions` (بيفضل من غير بيانات شخصية بعد المسح) · `audit_log` |
| الأعطال والصحة | — | `owner-ops` ← errors، jobs، health، audit | `tm_is_admin` | `n8n_errors` · `ops_health` (TM Health Watch كل 15 د) |
| الأدمن | — | كل `owner-*` | جدول `app_admins` + `tm_is_admin()` داخل دوال `owner_*` | `audit_log` (app_admins) |

**قواعد العقد:** (1) مفيش استدعاء مباشر بين الفرعين: كل حاجة عبر n8n `/webhook/*` أو دوال قاعدة البيانات. (2) الـ uid دايمًا من JWT اللي n8n اتحقق منه، أبدًا من الـ body. (3) أي تغيير في اسم/طريقة/شكل رد endpoint في الجدول ده = PR في الفرعين + تحديث الجدول في الاتنين + `ops/INTEGRATION_CONTRACT.md`. (4) `owner-ops` قراءة بس.
<!-- CONTRACT:END -->
