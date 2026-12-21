/**
 * ops.js — Monitor Patch v1: 🛠️ تبويب «التشغيل» (حاجات بتحصل في البرنامج ومكانتش باينة في اللوحة)
 *   - أعطال السيرفر (جدول n8n_errors اللي TM Error Handler بيكتب فيه)
 *   - آخر نشاط مسجّل للتذكيرات المجدولة
 *   - رفض بوابة الباقات (مدرسين وصلوا لحد الباقة)
 *   - استهلاك الذكاء الاصطناعي النهارده
 *   - الكتب المتعطلة في المعالجة
 *   - طابور حذف الحسابات (قبل المسح النهائي)
 *   - حصص ماتبعتتش من الموبايل (Outbox) + روابط وأجهزة الطلاب
 * الأرقام من workflow «owner-ops» (قراءة بس، دالة owner_ops_api). الملف ده بيعرض بس، مابيغيّرش حاجة.
 */
(() => {
'use strict';
const D = window.TMD;
if (!D) { console.error('ops.js لازم يتحمّل بعد index.html'); return; }
const { $, esc, nf, ago, call, errBox } = D;
const waLink = D.waLink || ((phone, text) => `https://wa.me/${String(phone || '').replace(/\D/g, '').replace(/^0/, '20')}?text=${encodeURIComponent(text)}`);
const CFG = window.TM_DASH_CONFIG || {};
const EP = CFG.OPS_ENDPOINT || String(CFG.ENDPOINT || '').replace(/owner-dashboard$/, 'owner-ops');

const st = document.createElement('style');
st.textContent = `
.op-k{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:10px 0}
.op-k .card{padding:12px 14px}.op-k .num{font-size:24px}
.op-bad{color:var(--bad,#b42318);font-weight:700}.op-warn{color:var(--warn,#b54708);font-weight:700}.op-ok{color:var(--good);font-weight:700}
.op-msg{font-size:12.5px;color:var(--ink2);direction:ltr;text-align:left;word-break:break-word}
.op-t td.num,.op-t th.num{text-align:center}
@media (max-width:600px){.op-k{grid-template-columns:repeat(2,minmax(0,1fr))}.op-t th,.op-t td{padding:7px 5px;font-size:12px}}`;
document.head.appendChild(st);

let cache = null; let cacheDays = null; let loading = null;
const when = (t) => t ? new Date(t).toLocaleString('ar-EG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
const part = (o, title) => (o && o.error ? `<div class="card"><h3>${esc(title)}</h3><p class="sub">القسم ده مش متاح: ${esc(o.error)}</p></div>` : null);
const table = (head, rows) => rows.length ? `<div class="table-wrap"><table class="m-cards op-t"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '<div class="empty">مفيش حاجة هنا 🎉</div>';

// التذكيرات المجدولة: بعد كام ساعة من غير نشاط نعتبرها محتاجة نظرة
const JOBS = {
    'send-lesson-reminders': { name: 'تذكير المدرس قبل الحصة (كل 5 دقايق)', stale: 24 },
    'send-student-reminders': { name: 'تذكير الطالب قبل الحصة (كل 5 دقايق)', stale: 48 },
    'send-teacher-alerts': { name: 'الحصة خلصت + باقة الطالب خلصت', stale: 48 },
    notifications: { name: 'كل إشعارات الجرس', stale: 24 }
};
const DENIED = { PLAN_LIMIT_STUDENTS: 'وصل لحد 10 طلاب (البداية)', PLAN_PRO_ONLY: 'ميزة للاحترافية بس', SUBSCRIPTION_EXPIRED: 'الاشتراك خلص', PLAN_LIMIT_AI: 'خلص حد الذكاء الاصطناعي (البداية)', AI_DAILY_LIMIT: 'خلص حد الذكاء الاصطناعي اليومي' };

function html(d) {
    const out = [];
    const e = d.errors || {};
    const k = d.ai || {};
    const books = d.books || {};
    const del = Array.isArray(d.deletions) ? d.deletions : [];
    out.push(`<div class="note">كل اللي هنا بيحصل في البرنامج لوحده (السيرفر والتذكيرات والحذف). قراءة بس: مفيش زرار هنا بيغيّر حاجة. آخر ${nf(d.days)} يوم.</div>`);
    out.push(`<div class="op-k">
        <div class="card"><div class="sub">أعطال حقيقية في السيرفر</div><div class="num ${Number(e.real) ? 'op-bad' : 'op-ok'}">${nf(e.real || 0)}</div></div>
        <div class="card"><div class="sub">طلبات ذكاء اصطناعي النهارده</div><div class="num">${nf(k.chat_today || 0)}</div><div class="sub">${nf(k.chat_teachers_today || 0)} مدرس</div></div>
        <div class="card"><div class="sub">كتب متعطلة</div><div class="num ${(books.stuck || []).length ? 'op-warn' : 'op-ok'}">${nf((books.stuck || []).length)}</div></div>
        <div class="card"><div class="sub">حسابات هتتمسح</div><div class="num ${del.length ? 'op-warn' : ''}">${nf(del.length)}</div></div>
    </div>`);

    // G1: أعطال السيرفر
    out.push(part(e, 'أعطال السيرفر') || `<div class="card"><h3>⚙️ أعطال السيرفر (n8n)</h3><p class="sub">الخطأ المتكرر بيتسجّل مرة كل 10 دقايق، فـ«مرات» = العدد الحقيقي. «auth» = جلسة منتهية (مش عطل).</p>
        ${table(['الـ workflow', 'النوع', 'مرات', 'آخر مرة', 'آخر رسالة'], (e.by_workflow || []).map((w) => `<tr><td data-l="الـ workflow">${esc(w.workflow || '—')}<div class="sub">${esc(w.last_node || '')}</div></td><td data-l="النوع">${esc(w.level || '')}</td><td data-l="مرات" class="num"><b>${nf(w.times)}</b></td><td data-l="آخر مرة">${esc(ago(w.last_at))}</td><td data-l="آخر رسالة" class="op-msg">${esc(w.last_message || '')}</td></tr>`))}</div>`);

    // G2: التذكيرات المجدولة
    const jobs = d.jobs || {};
    out.push(part(jobs, 'التذكيرات المجدولة') || `<div class="card"><h3>⏱️ التذكيرات المجدولة</h3><p class="sub">آخر حاجة اتسجلت من كل واحدة في قاعدة البيانات. لو فاتت مدة طويلة من غير أي نشاط يبقى ممكن تكون واقفة (أو مفيش حد يستاهل تذكير).</p>
        ${table(['التذكير', 'آخر نشاط', 'آخر 24 ساعة', 'الحالة'], Object.keys(JOBS).map((key) => {
            const j = jobs[key] || {};
            const h = j.last_at ? (Date.now() - new Date(j.last_at)) / 3600000 : null;
            const state = j.last_at == null ? '<span class="sub">مفيش تاريخ مسجّل</span>' : h > JOBS[key].stale ? '<span class="op-warn">محتاجة نظرة</span>' : '<span class="op-ok">شغالة</span>';
            return `<tr><td data-l="التذكير">${esc(JOBS[key].name)}</td><td data-l="آخر نشاط">${esc(when(j.last_at))}</td><td data-l="آخر 24 ساعة" class="num">${nf(j.last_24h || 0)}</td><td data-l="الحالة">${state}</td></tr>`;
        }))}</div>`);

    // G3: رفض الباقات
    const pd = d.plan_denials || {};
    out.push(part(pd, 'حدود الباقات') || `<div class="card"><h3>🚧 مدرسين وصلوا لحد الباقة</h3><p class="sub">دول أقرب ناس للترقية. (بيظهر بعد تحديث plan-gate اللي بيسجّل الرفض)</p>
        ${table(['السبب', 'مرات', 'مدرسين'], (pd.by_code || []).map((r) => `<tr><td data-l="السبب">${esc(DENIED[r.code] || r.code || '—')}</td><td data-l="مرات" class="num">${nf(r.times)}</td><td data-l="مدرسين" class="num"><b>${nf(r.teachers)}</b></td></tr>`))}
        ${(pd.top_teachers || []).length ? `<p class="sub" style="margin-top:10px">أكتر المدرسين: ${(pd.top_teachers || []).map((t) => `${esc(t.name || 'مدرس')} (${nf(t.times)})`).join('، ')}</p>` : ''}</div>`);

    // G10 (Monitor Patch v2): إشعارات الموبايل — ليه التذكيرات التلقائية مش بتوصل
    const pu = d.push || {};
    const PST = { default: 'لسه ماوافقش على الإذن', subscribed: 'مفعّل', blocked: 'قافل الإشعارات من المتصفح', denied: 'قافل الإشعارات من المتصفح', unsupported: 'متصفح مابيدعمش الإشعارات', 'not-subscribed': 'الجهاز مش متسجل', unlinked: 'الجهاز مش مربوط بحسابه', 'sw-broken': 'التطبيق محتاج يتفتح من جديد' };
    out.push(part(pu, 'إشعارات الموبايل') || `<div class="card"><h3>📱 إشعارات الموبايل (التذكيرات التلقائية)</h3>
        <p class="sub">التذكيرات بتتبعت كل يوم وبتظهر في الجرس جوه البرنامج للكل. لكن إشعار الموبايل بيوصل بس للي وافق على الإذن على جهازه. ده من آخر 30 يوم (${nf(pu.active30 || 0)} مدرس فتح البرنامج).</p>
        <div class="op-k">
            <div class="card"><div class="sub">بيوصلهم فعلًا</div><div class="num op-ok">${nf(pu.delivered || 0)}</div></div>
            <div class="card"><div class="sub">عمرهم ما وافقوا على الإذن</div><div class="num op-bad">${nf(pu.never_allowed || 0)}</div></div>
            <div class="card"><div class="sub">قافلينها من المتصفح</div><div class="num op-warn">${nf(pu.blocked || 0)}</div></div>
            <div class="card"><div class="sub">متصفح مابيدعمش</div><div class="num">${nf(pu.unsupported || 0)}</div></div>
            <div class="card"><div class="sub">الجهاز مفعّل بس مش مربوط</div><div class="num op-warn">${nf(pu.broken_link || 0)}</div></div>
        </div>
        <p class="sub">مدرسين سجّلوا حصص آخر 14 يوم والإشعارات مش واصلالهم (ممكن تبعتيلهم في الجروب: «افتح البرنامج ← الجرس 🔔 ← فعّل التنبيهات»):</p>
        ${table(['المدرس', 'الحالة', 'الجهاز', 'واتساب'], (pu.need_help || []).map((t) => `<tr><td data-l="المدرس">${esc(t.name || '—')}</td><td data-l="الحالة">${esc(PST[t.status] || t.status || '')}</td><td data-l="الجهاز" dir="ltr">${esc(t.platform || '—')}</td><td data-l="واتساب">${(() => { const u = t.phone && waLink(t.phone, 'أهلًا 🌷 عشان تذكيرات الحصص توصلك على الموبايل: افتح البرنامج ← دوس على الجرس 🔔 ← «فعّل التنبيهات» ← وافق على الإذن.'); return u ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(u)}">واتساب</a>` : '—'; })()}</td></tr>`))}</div>`);

    // G4: الذكاء الاصطناعي
    out.push(part(k, 'الذكاء الاصطناعي') || `<div class="card"><h3>🤖 استهلاك الذكاء الاصطناعي</h3><p class="sub">النهارده: ${nf(k.chat_today || 0)} طلب شات · ${nf(k.gate_ai_today || 0)} طلب عن طريق بوابة الباقات · ${nf(k.ocr_pages_today || 0)} صفحة OCR</p>
        ${table(['المدرس', 'طلبات النهارده'], (k.top_today || []).map((t) => `<tr><td data-l="المدرس">${esc(t.name || t.teacher_id)}</td><td data-l="طلبات النهارده" class="num"><b>${nf(t.requests)}</b></td></tr>`))}</div>`);

    // G5: الكتب
    out.push(part(books, 'الكتب') || `<div class="card"><h3>📚 كتب متعطلة في المعالجة</h3><p class="sub">فشلت، أو بقالها أكتر من 15 دقيقة في المعالجة من غير تقدم.</p>
        ${table(['الكتاب', 'المدرس', 'الحالة', 'آخر تحديث', 'الخطأ'], (books.stuck || []).map((b) => `<tr><td data-l="الكتاب">${esc(b.title || '—')}</td><td data-l="المدرس">${esc(b.name || '')}</td><td data-l="الحالة">${esc(b.status || '')} ${b.progress != null ? `(${nf(b.progress)})` : ''}</td><td data-l="آخر تحديث">${esc(ago(b.updated_at))}</td><td data-l="الخطأ" class="op-msg">${esc(b.error || '')}</td></tr>`))}</div>`);

    // G6: حذف الحسابات
    out.push(part(d.deletions, 'حذف الحسابات') || `<div class="card"><h3>🗑️ حسابات طالبة الحذف</h3><p class="sub">بتتمسح نهائي لوحدها (purge-deleted-accounts كل يوم 3:30 الفجر) لما الميعاد ييجي. لو حد طلب يرجع، المدرس يقدر يلغي الطلب من الإعدادات قبل الميعاد.</p>
        ${table(['المدرس', 'الإيميل', 'هيتمسح', 'فاضل'], del.map((x) => `<tr><td data-l="المدرس">${esc(x.name || '—')}</td><td data-l="الإيميل" dir="ltr">${esc(x.email || '')}</td><td data-l="هيتمسح">${esc(when(x.scheduled_for))}</td><td data-l="فاضل" class="num ${Number(x.hours_left) < 48 ? 'op-warn' : ''}">${nf(Math.max(0, Number(x.hours_left) || 0))} س</td></tr>`))}</div>`);

    // G8 + G9
    const ob = Array.isArray(d.outbox) ? d.outbox : [];
    const ln = d.links || {};
    out.push(`<div class="card"><h3>📶 حصص ماتبعتتش من الموبايل (من غير نت)</h3><p class="sub">«اتشالت» = المدرس شاف رسالة إنها ماتحفظتش ولازم يسجّلها تاني. (بيظهر بعد تحديث البرنامج v121)</p>
        ${d.outbox && d.outbox.error ? `<p class="sub">${esc(d.outbox.error)}</p>` : table(['الحالة', 'الطلب', 'مرات', 'مدرسين'], ob.map((r) => `<tr><td data-l="الحالة">${r.event === 'outbox_dropped' ? '<span class="op-bad">اتشالت</span>' : 'اتعادت'}</td><td data-l="الطلب">${esc(r.endpoint || '')}</td><td data-l="مرات" class="num">${nf(r.times)}</td><td data-l="مدرسين" class="num">${nf(r.teachers)}</td></tr>`))}</div>`);
    out.push(part(ln, 'روابط الطلاب') || `<div class="card"><h3>🔗 روابط الطلاب</h3><div class="op-k">
        <div class="card"><div class="sub">روابط شغالة</div><div class="num">${nf(ln.links_active || 0)}</div><div class="sub">${nf(ln.teachers_with_links || 0)} مدرس</div></div>
        <div class="card"><div class="sub">روابط اتوقفت</div><div class="num">${nf(ln.links_revoked || 0)}</div></div>
        <div class="card"><div class="sub">أجهزة طلاب</div><div class="num">${nf(ln.devices || 0)}</div><div class="sub">${nf(ln.devices_push_on || 0)} مفعّل الإشعارات</div></div></div></div>`);
    return out.join('');
}

async function show(force = false) {
    const box = $('#p-ops');
    if (!box) return;
    const days = Math.min(30, Number(($('#range') || {}).value) || 7);
    if (force || cacheDays !== days) cache = null;
    if (!cache) {
        box.innerHTML = '<div class="card"><div class="loading">جاري التحميل…</div></div>';
        try { cache = await (loading || (loading = call('all', { days }, EP))); cacheDays = days; }
        catch (e) {
            if (!box.isConnected) return;
            box.innerHTML = e.message === 'AUTH' ? '' : errBox(/404/.test(e.message) ? 'workflow «owner-ops» مش متفعّل في n8n.' : e.message);
            return;
        } finally { loading = null; }
    }
    box.innerHTML = html(cache || {});
}

window.TMOps = { show, reset() { cache = null; cacheDays = null; } };
})();
