/**
 * admin.js — v33: تبويبين جداد في لوحة المتابعة
 *   📣 الإشعارات: ابعتي إشعار لكل المدرسين (أو جزء منهم) يظهر نافذة في التطبيق + الجرس + إشعار الموبايل بلون مميز
 *   📚 مراجعة الكتب: الكتب اللي المدرسين عايزين ينشروها للعامة (توافقي أو ترفضي)
 *   + الرسايل التلقائية (رحلة المدرس): ظهرت لكام مدرس واتعمل بيها إيه
 * بيكلّم workflow "owner-admin" ← دالة owner_admin_api (DB_v33.sql)
 */
(() => {
'use strict';
const D = window.TMD;
if (!D) { console.error('admin.js لازم يتحمّل بعد index.html'); return; }
const { $, $$, esc, nf, ago, call, toast, errBox } = D;
const CFG = window.TM_DASH_CONFIG || {};
const EP = CFG.ADMIN_ENDPOINT || String(CFG.ENDPOINT || '').replace(/owner-dashboard$/, 'owner-admin');
const APP = (CFG.APP_URL || 'https://teachers-manager.online').replace(/\/$/, '');
const api = (action, extra = {}) => call('admin', { action, ...extra }, EP);

const COLORS = { violet: ['#5B3F7A', '#8C6FA3', 'بنفسجي'], green: ['#1F6B4F', '#3E9A73', 'أخضر'], red: ['#A12A2A', '#D9534F', 'أحمر'], orange: ['#B5651D', '#E08E3C', 'برتقالي'], blue: ['#1F5AA6', '#4C8BD9', 'أزرق'], gold: ['#8C6A12', '#D4A62A', 'دهبي'], pink: ['#B23A67', '#E77A9B', 'وردي'], teal: ['#0F6E6A', '#2FA79F', 'تركواز'] };
const EMOJIS = ['📣', '🎉', '🎮', '📚', '🆕', '⭐', '🎁', '⚠️', '💡', '🌙', '🕌', '❤️', '🔥', '✅'];
const SEGMENTS = [
    ['all', 'كل المدرسين'], ['active', 'اللي فتحوا البرنامج آخر 7 أيام'], ['inactive', 'اللي مافتحوش من أسبوع'], ['new', 'اللي سجّلوا آخر 7 أيام'],
    ['trial', 'في الفترة المجانية'], ['paid', 'المشتركين'], ['no_students', 'لسه ماضافوش طلاب'], ['no_schedules', 'عندهم طلاب من غير مواعيد'],
    ['no_lessons', 'لسه ماسجّلوش حصة'], ['has_lessons', 'سجّلوا حصص'], ['quran', 'مدرسين القرآن'], ['arabic', 'مدرسين اللغة العربية'], ['teachers', 'مدرسين بالاسم']
];
const MEDIA = { image: ['🖼️', 'صورة'], youtube: ['▶️', 'فيديو يوتيوب'], video: ['🎬', 'فيديو (ملف)'], link: ['🔗', 'لينك'], file: ['📎', 'ملف (PDF…)'], whatsapp: ['💬', 'واتساب'] };
const QUICK_BTN = [['', 'من غير زرار'], ['games.html', '🎮 صفحة ألعاب الحصة'], ['books.html', '📚 المكتبة'], ['books.html?tab=public', '🌍 المكتبة العامة'], ['subscription.html', '⭐ الاشتراك'], ['settings.html', '⚙️ الإعدادات'], ['custom', '🔗 رابط تاني']];
const CATS = { quran: '📖 القرآن الكريم', tajweed: '🎙️ التجويد', noorania: '🔤 تأسيس وقراءة', arabic: '✍️ اللغة العربية', tafsir: '💡 تفسير ومعاني', islamic: '🕌 تربية إسلامية', kids: '🧸 أطفال وقصص', worksheets: '📝 أوراق عمل وامتحانات', other: '📚 أخرى' };
const NUDGE_NAMES = { community: '🤝 انضم لمجموعة المدرسين', first_student: '👤 ضيف أول طالب', first_schedule: '🗓️ حدد المواعيد', first_lesson: '▶️ سجّل أول حصة', try_games: '🎮 جرّب الألعاب', try_books: '📚 افتح كتابك في الحصة' };

// ------------------------------------------------------------------ CSS
const st = document.createElement('style');
st.textContent = `
.nt-grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:14px;align-items:start}
.nt-f{display:flex;flex-direction:column;gap:5px;margin-bottom:12px}.nt-f>label{font-weight:700;font-size:13.5px}
.nt-f input[type=text],.nt-f input[type=url],.nt-f textarea,.nt-f select{border:1px solid var(--line);border-radius:10px;padding:9px 11px;background:#fff;width:100%}
.nt-f textarea{min-height:110px;resize:vertical;line-height:1.8}
.nt-sw{display:flex;gap:6px;flex-wrap:wrap}.nt-sw button{width:36px;height:36px;border-radius:10px;border:2px solid transparent;cursor:pointer;font-size:18px;background:var(--soft)}
.nt-sw button.on{border-color:var(--ink);box-shadow:0 0 0 2px #fff inset}
.nt-media{display:flex;flex-direction:column;gap:6px}.nt-mrow{display:grid;grid-template-columns:auto 1fr 1fr auto;gap:6px;align-items:center;background:var(--soft);padding:6px;border-radius:10px}
.nt-mrow input{border:1px solid var(--line);border-radius:8px;padding:6px 8px;background:#fff;min-width:0}
.nt-mrow .ic{font-size:18px;padding:0 4px}.nt-x{border:0;background:transparent;cursor:pointer;font-size:16px;color:var(--ink3)}
.nt-add{display:flex;gap:6px;flex-wrap:wrap}
.nt-ch{display:flex;flex-direction:column;gap:6px}.nt-ch label{display:flex;gap:8px;align-items:center;font-size:14px;cursor:pointer}
.nt-count{font-size:13px;color:var(--ink2);margin-top:2px}
.nt-pv{position:sticky;top:76px;display:flex;flex-direction:column;gap:14px}
.nt-phone{background:#1d1b20;border-radius:22px;padding:14px 12px;color:#fff}
.nt-push{background:#2b2930;border-radius:16px;overflow:hidden}
.nt-push .h{display:flex;gap:10px;padding:10px 12px;align-items:flex-start}
.nt-push .h img{width:40px;height:40px;border-radius:50%}
.nt-push .h b{display:block;font-size:14px}.nt-push .h span{font-size:12.5px;opacity:.85;display:block;line-height:1.6}
.nt-push .h small{font-size:11px;opacity:.6}
.nt-push>img{width:100%;display:block;aspect-ratio:2/1;object-fit:cover}
.nt-app{border-radius:18px;overflow:hidden;box-shadow:var(--shadow);background:#fff;border:1px solid var(--line)}
.nt-app .hd{padding:14px 16px;color:#fff}.nt-app .hd .em{font-size:28px;display:block}.nt-app .hd b{font-size:17px;line-height:1.6}
.nt-app .bd{padding:12px 16px 16px}.nt-app .bd p{white-space:pre-wrap;margin:0 0 10px;line-height:1.8;font-size:14px}
.nt-app .bd .m{display:flex;flex-direction:column;gap:6px;margin-bottom:10px}.nt-app .bd .m img{width:100%;border-radius:10px}
.nt-app .bd .m .lk{background:var(--soft);border-radius:10px;padding:8px 10px;font-size:13px}
.nt-app .bd .cta{display:block;text-align:center;color:#fff;border-radius:10px;padding:10px;font-weight:700}
.nt-hist .it{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-bottom:1px solid var(--line)}
.nt-hist .it:last-child{border-bottom:0}.nt-hist .em{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;font-size:20px;color:#fff;flex-shrink:0}
.nt-hist .t{flex:1;min-width:0}.nt-hist .t b{display:block}.nt-hist .t small{color:var(--ink2);font-size:12.5px}
.nt-stats{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.nt-hist .ac{display:flex;gap:4px;flex-wrap:wrap}
.bk-it{display:grid;grid-template-columns:1fr auto;gap:10px;padding:14px 0;border-bottom:1px solid var(--line)}
.bk-it:last-child{border-bottom:0}.bk-it b{font-size:15.5px}.bk-it .meta{color:var(--ink2);font-size:12.5px;margin-top:3px}
.bk-it textarea,.bk-it input,.bk-it select{border:1px solid var(--line);border-radius:8px;padding:6px 8px;width:100%;background:#fff;margin-top:6px}
.bk-it .ac{display:flex;flex-direction:column;gap:6px;min-width:150px}
.tp-list{max-height:220px;overflow:auto;border:1px solid var(--line);border-radius:10px;margin-top:6px}
.tp-list label{display:flex;gap:8px;padding:6px 10px;border-bottom:1px solid var(--soft);font-size:13.5px;cursor:pointer}
.jr-bars .r{display:grid;grid-template-columns:200px 1fr 60px;gap:10px;align-items:center;padding:5px 0;font-size:13.5px}
.jr-bars .b{height:10px;border-radius:999px;background:var(--soft);overflow:hidden}.jr-bars .b i{display:block;height:100%;background:var(--primary)}
@media (max-width:900px){.nt-grid{grid-template-columns:1fr}.nt-pv{position:static}.nt-mrow{grid-template-columns:auto 1fr auto}.nt-mrow input.lb{display:none}.bk-it{grid-template-columns:1fr}.jr-bars .r{grid-template-columns:130px 1fr 44px}}`;
document.head.appendChild(st);

// ============================================================ 📣 الإشعارات
const blank = () => ({ id: null, title: '', body: '', emoji: '📣', color: 'violet', media: [], button_label: '', button_url: '', image_url: '', audience: { segment: 'all', teacher_ids: [] }, include_future: true, show_in_app: true, add_to_bell: true, send_push: true, ends: '7' });
let draft = blank();
let hist = null;
let teachers = null;
let countTimer = null;

function previewHtml() {
    const [c1, c2] = COLORS[draft.color] || COLORS.violet;
    const img = draft.image_url || `${APP}/assets/notify/${draft.color}-banner.png`;
    const media = draft.media.filter((m) => m.url).map((m) => m.type === 'image' ? `<img src="${esc(m.url)}" alt="">`
        : m.type === 'youtube' ? `<div class="lk">▶️ فيديو يوتيوب ${esc(m.label || '')}</div>` : `<div class="lk">${MEDIA[m.type][0]} ${esc(m.label || m.url)}</div>`).join('');
    return `
        <div class="card"><div class="section-title" style="margin:0 0 8px">📱 على الموبايل (برّه التطبيق)</div>
            <div class="nt-phone"><div class="nt-push">
                <div class="h"><img src="${APP}/assets/notify/${draft.color}-icon.png" alt=""><div><small>Teachers Manager · دلوقتي</small><b>${esc((draft.emoji ? draft.emoji + ' ' : '') + (draft.title || 'عنوان الإشعار'))}</b><span>${esc((draft.body || '').replace(/\s+/g, ' ').slice(0, 120) || 'نص الإشعار')}</span></div></div>
                ${draft.send_push ? `<img src="${esc(img)}" alt="">` : ''}
            </div></div>
            <p class="note" style="margin:8px 0 0">${draft.send_push ? 'الأيقونة والصورة الكبيرة بلون الإشعار عشان يبان وسط باقي الإشعارات (أندرويد وويندوز). الآيفون بيعرض الأيقونة العادية.' : 'إشعار الموبايل مقفول للرسالة دي.'}</p></div>
        <div class="card"><div class="section-title" style="margin:0 0 8px">🪟 جوه التطبيق (أول ما يفتحه)</div>
            <div class="nt-app"><div class="hd" style="background:linear-gradient(135deg,${c1},${c2})">${draft.emoji ? `<span class="em">${esc(draft.emoji)}</span>` : ''}<b>${esc(draft.title || 'عنوان الإشعار')}</b></div>
            <div class="bd">${draft.body ? `<p>${esc(draft.body)}</p>` : ''}${media ? `<div class="m">${media}</div>` : ''}
            ${draft.button_url ? `<span class="cta" style="background:linear-gradient(135deg,${c1},${c2})">${esc(draft.button_label || 'افتح')}</span>` : ''}</div></div></div>`;
}

function composerHtml() {
    const d = draft;
    const seg = d.audience.segment;
    return `
    <div class="nt-grid">
        <div class="card">
            <div class="section-title" style="margin-top:0">✍️ إشعار جديد${d.id ? ' <span class="tag info">مسودة</span>' : ''}</div>
            ${d._from && seg === 'teachers' ? `<div class="note" id="nt-from" style="margin:0 0 12px">📋 هيروح لقايمة <b>«${esc(d._from)}»</b> (${nf(d.audience.teacher_ids.length)} مدرس) بس — جوه التطبيق${d.send_push ? ' وعلى الموبايل' : ''}. تقدري تشيلي أي حد من القايمة تحت.</div>` : ''}
            <div class="nt-f"><label>الأيقونة</label><div class="nt-sw" data-sw="emoji">${EMOJIS.map((e) => `<button type="button" data-v="${e}" class="${d.emoji === e ? 'on' : ''}">${e}</button>`).join('')}<button type="button" data-v="" class="${!d.emoji ? 'on' : ''}" title="من غير">∅</button></div></div>
            <div class="nt-f"><label for="nt-title">العنوان *</label><input type="text" id="nt-title" maxlength="140" value="${esc(d.title)}" placeholder="مثلًا: جديد! ألعاب للطلاب جوه الحصة 🎮"></div>
            <div class="nt-f"><label for="nt-body">الرسالة</label><textarea id="nt-body" maxlength="4000" placeholder="اكتبي التفاصيل… أي لينك هيبقى قابل للضغط">${esc(d.body)}</textarea></div>
            <div class="nt-f"><label>لون الإشعار (عشان يبان وسط الإشعارات)</label><div class="nt-sw" data-sw="color">${Object.entries(COLORS).map(([k, c]) => `<button type="button" data-v="${k}" class="${d.color === k ? 'on' : ''}" style="background:linear-gradient(135deg,${c[0]},${c[1]})" title="${c[2]}"></button>`).join('')}</div></div>
            <div class="nt-f"><label>وسائط (صور، فيديو، لينكات، ملفات)</label>
                <div class="nt-media" id="nt-media">${d.media.map((m, i) => `<div class="nt-mrow" data-mi="${i}"><span class="ic">${MEDIA[m.type][0]}</span><input type="url" data-mf="url" value="${esc(m.url)}" placeholder="${m.type === 'youtube' ? 'لينك اليوتيوب' : 'الرابط'}"><input class="lb" type="text" data-mf="label" value="${esc(m.label || '')}" placeholder="اسم يظهر (اختياري)"><button type="button" class="nt-x" data-mdel aria-label="مسح">✕</button></div>`).join('')}</div>
                <div class="nt-add">${Object.entries(MEDIA).map(([k, [ic, n]]) => `<button type="button" class="btn sm" data-madd="${k}">${ic} ${n}</button>`).join('')}</div>
                <input type="file" id="nt-file" hidden></div>
            <div class="nt-f"><label for="nt-btn">زرار في الآخر</label>
                <select id="nt-btn">${QUICK_BTN.map(([v, l]) => `<option value="${v}" ${(v === d.button_url || (v === 'custom' && d.button_url && !QUICK_BTN.some((q) => q[0] === d.button_url))) ? 'selected' : ''}>${l}</option>`).join('')}</select>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px" ${d.button_url ? '' : 'hidden'} id="nt-btnrow"><input type="text" id="nt-btnlabel" maxlength="60" value="${esc(d.button_label)}" placeholder="كلام الزرار (مثلًا: جرّب دلوقتي)"><input type="url" id="nt-btnurl" value="${esc(d.button_url)}" placeholder="https://…" ${QUICK_BTN.some((q) => q[0] === d.button_url && q[0] !== 'custom') ? 'readonly' : ''}></div></div>
            <div class="nt-f"><label for="nt-seg">مين يوصله؟</label>
                <select id="nt-seg">${SEGMENTS.map(([v, l]) => `<option value="${v}" ${seg === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
                <div id="nt-tp" ${seg === 'teachers' ? '' : 'hidden'}><input type="text" id="nt-tpq" placeholder="دوّري بالاسم أو الموبايل…" style="margin-top:6px;border:1px solid var(--line);border-radius:8px;padding:6px 8px;width:100%"><div class="tp-list" id="nt-tpl"></div></div>
                <div class="nt-count" id="nt-count">…</div></div>
            <div class="nt-f"><label>يظهر فين؟</label><div class="nt-ch">
                <label><input type="checkbox" id="nt-app" ${d.show_in_app ? 'checked' : ''}> 🪟 نافذة أول ما المدرس يفتح التطبيق (+ شريط في الرئيسية)</label>
                <label><input type="checkbox" id="nt-bell" ${d.add_to_bell ? 'checked' : ''}> 🔔 جرس الإشعارات جوه التطبيق</label>
                <label><input type="checkbox" id="nt-push" ${d.send_push ? 'checked' : ''}> 📱 إشعار على الموبايل (برّه التطبيق)</label>
                <label><input type="checkbox" id="nt-future" ${d.include_future ? 'checked' : ''}> 🆕 اللي هيسجّل بعد كده يشوفه برضه (لـ"كل المدرسين" بس، لمدة 30 يوم)</label></div></div>
            <div class="nt-f" ${d.send_push ? '' : 'hidden'} id="nt-imgf"><label>صورة كبيرة في إشعار الموبايل <small style="font-weight:500;color:var(--ink2)">(اختياري — لو فاضية هتظهر صورة بلون الإشعار)</small></label>
                <div style="display:flex;gap:6px"><input type="url" id="nt-img" value="${esc(d.image_url)}" placeholder="https://… (مقاس 2:1)"><button type="button" class="btn sm" id="nt-imgup">⬆️ ارفعي</button></div></div>
            <div class="nt-f"><label for="nt-ends">يختفي من التطبيق بعد</label><select id="nt-ends">${[['3', '3 أيام'], ['7', 'أسبوع'], ['14', 'أسبوعين'], ['30', 'شهر'], ['', 'مايختفيش']].map(([v, l]) => `<option value="${v}" ${d.ends === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
                <button type="button" class="btn solid" id="nt-send">🚀 ابعتي دلوقتي</button>
                <button type="button" class="btn" id="nt-save">💾 احفظي مسودة</button>
                <button type="button" class="btn" id="nt-new">جديد</button>
            </div>
        </div>
        <div class="nt-pv" id="nt-pv">${previewHtml()}</div>
    </div>`;
}

function histHtml() {
    if (!hist) return '<div class="loading">جاري التحميل…</div>';
    if (!hist.length) return '<div class="empty">لسه مابعتيش إشعارات.</div>';
    return hist.map((a) => {
        const [c1, c2] = COLORS[a.color] || COLORS.violet;
        const tag = a.status === 'sent' ? '<span class="tag good">اتبعت</span>' : a.status === 'stopped' ? '<span class="tag mute">اتوقف</span>' : '<span class="tag info">مسودة</span>';
        const pr = a.push_result || null;
        const seenPct = a.reached ? Math.round((a.seen / a.reached) * 100) : 0;
        return `<div class="it" data-aid="${a.id}"><span class="em" style="background:linear-gradient(135deg,${c1},${c2})">${esc(a.emoji || '📣')}</span>
            <div class="t"><b>${esc(a.title)}</b><small>${tag} ${a.sent_at ? `اتبعت ${esc(ago(a.sent_at))}` : `اتعملت ${esc(ago(a.created_at))}`} · ${esc((SEGMENTS.find((s) => s[0] === (a.audience && a.audience.segment)) || [, 'كل المدرسين'])[1])}</small>
            ${a.status !== 'draft' ? `<div class="nt-stats"><span class="pill" title="اتحط في البرنامج عندهم (بيشوفوه لما يفتحوا)">👥 اتحط عند ${nf(a.reached)}</span><span class="pill">👀 شافوه ${nf(a.seen)} (${seenPct}%)</span><span class="pill">👆 ضغطوا ${nf(a.clicked)}</span>
                ${a.send_push ? `<span class="pill">📱 ${pr ? (pr.failed_batches ? `<span style="color:var(--bad)">فيه مشكلة: ${esc((pr.errors || [])[0] || '')}</span>` : `اتبعت لأجهزة اللي مفعّلين التنبيهات${pr.not_subscribed ? ` · ${nf(pr.not_subscribed)} عمرهم ما فعّلوها على أي جهاز` : ''}`) : '…'}</span>` : ''}</div>` : ''}</div>
            <div class="ac">${a.status === 'draft' ? '<button type="button" class="btn sm" data-ha="edit">✎ كمّلي</button>' : '<button type="button" class="btn sm" data-ha="copy">📄 نسخة</button>'}
                ${a.status === 'sent' ? '<button type="button" class="btn sm" data-ha="stop">⏹ وقّفيه</button>' : ''}<button type="button" class="btn sm" data-ha="del">🗑</button></div></div>`;
    }).join('');
}

async function journeyHtml() {
    try {
        const j = await api('journey_stats');
        const f = j.funnel || {};
        const steps = [['signed_up', 'سجّلوا'], ['opened', 'فتحوا التطبيق (بعد التحديث)'], ['students', 'ضافوا طالب'], ['schedules', 'حددوا مواعيد'], ['lessons', 'سجّلوا حصة'], ['returned_2', 'رجعوا تاني (زيارتين+)'], ['returned_5', 'بيستخدموه بانتظام (5 زيارات+)'], ['books', 'رفعوا كتاب'], ['games', 'عملوا لعبة']];
        const max = Math.max(1, Number(f.signed_up) || 1);
        const nudges = j.nudges || {};
        return `<div class="card"><div class="section-title" style="margin-top:0">🧭 رحلة المدرسين</div>
            <div class="jr-bars">${steps.map(([k, l]) => `<div class="r"><span>${l}</span><div class="b"><i style="width:${Math.round(((Number(f[k]) || 0) / max) * 100)}%"></i></div><b>${nf(f[k])}</b></div>`).join('')}</div>
            <div class="section-title">🤖 الرسايل التلقائية (بتظهر لوحدها حسب اللي المدرس عمله)</div>
            <div class="table-wrap"><table><thead><tr><th>الرسالة</th><th>ظهرت لـ</th><th>ضغطوا</th><th>قالوا "عندي بالفعل"</th></tr></thead><tbody>
            ${Object.entries(NUDGE_NAMES).map(([k, n]) => { const s = nudges[k] || {}; return `<tr><td>${n}</td><td>${nf(s.shown || 0)}</td><td>${nf(s.done || 0)}</td><td>${nf(s.never || 0)}</td></tr>`; }).join('')}
            </tbody></table></div>
            <p class="note">رسالة "انضم لمجموعة المدرسين" بتظهر تاني زيارة بعد أول حصة يسجّلها المدرس. كل رسالة بتظهر 3 مرات بالكتير، ولو داس "بعدين" بتستنى 3 أيام. لينك المجموعة في <code>js/config.js</code> (COMMUNITY_URL) في ريبو التطبيق.</p></div>`;
    } catch (e) { return e.message === 'AUTH' ? '' : `<div class="card">${errBox(e.message)}</div>`; }
}

function readForm() {
    draft.title = $('#nt-title').value;
    draft.body = $('#nt-body').value;
    draft.button_label = $('#nt-btnlabel').value;
    draft.button_url = $('#nt-btnurl').value.trim();
    draft.image_url = $('#nt-img') ? $('#nt-img').value.trim() : '';
    draft.show_in_app = $('#nt-app').checked; draft.add_to_bell = $('#nt-bell').checked; draft.send_push = $('#nt-push').checked;
    draft.include_future = $('#nt-future').checked;
    draft.ends = $('#nt-ends').value;
    $$('#nt-media [data-mi]').forEach((r) => { const m = draft.media[Number(r.dataset.mi)]; if (m) { m.url = r.querySelector('[data-mf="url"]').value.trim(); m.label = r.querySelector('[data-mf="label"]').value.trim(); } });
}
const refreshPreview = () => { readForm(); $('#nt-pv').innerHTML = previewHtml(); };
function payload() {
    readForm();
    const ends = draft.ends ? new Date(Date.now() + Number(draft.ends) * 864e5).toISOString() : '';
    return { id: draft.id || undefined, title: draft.title.trim(), body: draft.body, emoji: draft.emoji, color: draft.color, media: draft.media.filter((m) => m.url),
        button_label: draft.button_url ? (draft.button_label || 'افتح') : '', button_url: draft.button_url, image_url: draft.image_url, audience: draft.audience,
        include_future: draft.include_future, show_in_app: draft.show_in_app, add_to_bell: draft.add_to_bell, send_push: draft.send_push, ends_at: ends };
}

async function updateCount() {
    clearTimeout(countTimer);
    countTimer = setTimeout(async () => {
        const el = $('#nt-count'); if (!el) return;
        if (draft.audience.segment === 'teachers' && !draft.audience.teacher_ids.length) { el.textContent = 'اختاري المدرسين من القايمة'; return; }
        el.textContent = 'بنحسب…';
        try { const r = await api('ann_count', { audience: draft.audience }); el.innerHTML = `هيوصل لـ <b>${nf(r.count)}</b> مدرس`; draft._count = r.count; }
        catch (e) { el.textContent = e.message === 'AUTH' ? '' : e.message; }
    }, 300);
}

async function renderTeacherPicker() {
    const box = $('#nt-tpl'); if (!box) return;
    if (!teachers) {
        box.innerHTML = '<div class="loading" style="padding:8px">…</div>';
        try { teachers = (await call('teachers')).teachers || []; } catch (e) { box.innerHTML = errBox(e.message); return; }
    }
    const q = String(($('#nt-tpq') || {}).value || '').trim().toLowerCase();
    const sel = new Set(draft.audience.teacher_ids);
    const list = teachers.filter((t) => !q || `${t.name || ''} ${t.phone || ''} ${t.email || ''}`.toLowerCase().includes(q))
        .sort((a, b) => Number(sel.has(b.id || b.teacher_id)) - Number(sel.has(a.id || a.teacher_id)))
        .slice(0, Math.max(200, sel.size + 50));
    box.innerHTML = list.map((t) => `<label><input type="checkbox" value="${esc(t.id || t.teacher_id)}" ${sel.has(t.id || t.teacher_id) ? 'checked' : ''}> ${esc(t.name || 'مدرس')} <small style="color:var(--ink3)">${esc(t.phone || t.email || '')}</small></label>`).join('') || '<div class="empty" style="padding:8px">مفيش</div>';
}

async function upload(file, folder) {
    const sb = D.sb;
    if (!sb) throw new Error('الرفع مش متاح');
    const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5);
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from('app-media').upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
    if (error) throw new Error(/row-level|policy|security/i.test(error.message) ? 'الحساب ده مش متسجل أدمن في التخزين. اتأكدي إن DB_v33.sql اتشغّل.' : error.message);
    return sb.storage.from('app-media').getPublicUrl(path).data.publicUrl;
}

function bindComposer() {
    const P = $('#p-notify');
    P.querySelectorAll('[data-sw]').forEach((g) => g.addEventListener('click', (e) => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        g.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        draft[g.dataset.sw] = b.dataset.v; refreshPreview();
    }));
    ['#nt-title', '#nt-body', '#nt-btnlabel', '#nt-btnurl', '#nt-img'].forEach((s) => { const el = $(s); if (el) el.addEventListener('input', refreshPreview); });
    $('#nt-media').addEventListener('input', refreshPreview);
    $('#nt-media').addEventListener('click', (e) => { const d = e.target.closest('[data-mdel]'); if (!d) return; readForm(); draft.media.splice(Number(d.closest('[data-mi]').dataset.mi), 1); renderNotify(); });
    let pendingType = null;
    P.querySelectorAll('[data-madd]').forEach((b) => b.addEventListener('click', () => {
        readForm();
        const type = b.dataset.madd;
        if (draft.media.length >= 12) { toast('12 وسيط بالكتير'); return; }
        if (type === 'image' || type === 'file' || type === 'video') {
            pendingType = type;
            const f = $('#nt-file'); f.accept = type === 'image' ? 'image/*' : type === 'video' ? 'video/mp4,video/webm' : '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,image/*';
            if (confirm(`ترفعي ${MEDIA[type][1]} من جهازك؟\n(لو عندك لينك جاهز دوسي "إلغاء" والصقيه)`)) { f.value = ''; f.click(); return; }
        }
        draft.media.push({ type, url: type === 'whatsapp' ? (CFG.COMMUNITY_URL || '') : '', label: type === 'whatsapp' ? 'مجموعة المدرسين' : '' });
        renderNotify();
    }));
    $('#nt-file').addEventListener('change', async (e) => {
        const f = e.target.files[0]; if (!f || !pendingType) return;
        if (f.size > 25 * 1048576) { toast('الملف أكبر من 25 ميجا'); return; }
        toast('جاري الرفع…');
        try { const url = await upload(f, 'ann'); readForm(); draft.media.push({ type: pendingType, url, label: pendingType === 'file' ? f.name.slice(0, 60) : '' }); renderNotify(); toast('اترفع ✓'); }
        catch (er) { toast(er.message); }
    });
    $('#nt-btn').addEventListener('change', (e) => {
        readForm();
        const v = e.target.value;
        draft.button_url = v === 'custom' ? '' : v;
        if (v && v !== 'custom' && !draft.button_label) draft.button_label = { 'games.html': 'جرّب الألعاب', 'books.html': 'افتح المكتبة', 'books.html?tab=public': 'شوف المكتبة العامة', 'subscription.html': 'اشترك دلوقتي', 'settings.html': 'افتح الإعدادات' }[v] || 'افتح';
        renderNotify();
        if (v === 'custom') { $('#nt-btnrow').hidden = false; $('#nt-btnurl').readOnly = false; $('#nt-btnurl').focus(); }
    });
    $('#nt-seg').addEventListener('change', (e) => { draft.audience.segment = e.target.value; if (e.target.value !== 'teachers') { draft._from = ''; const f = $('#nt-from'); if (f) f.remove(); } $('#nt-tp').hidden = e.target.value !== 'teachers'; if (e.target.value === 'teachers') renderTeacherPicker(); updateCount(); });
    if ($('#nt-tpq')) $('#nt-tpq').addEventListener('input', renderTeacherPicker);
    if ($('#nt-tpl')) $('#nt-tpl').addEventListener('change', (e) => {
        const c = e.target.closest('input[type=checkbox]'); if (!c) return;
        const s = new Set(draft.audience.teacher_ids); if (c.checked) s.add(c.value); else s.delete(c.value);
        draft.audience.teacher_ids = [...s]; updateCount();
    });
    $('#nt-push').addEventListener('change', () => { $('#nt-imgf').hidden = !$('#nt-push').checked; refreshPreview(); });
    ['#nt-app', '#nt-bell', '#nt-future'].forEach((s) => $(s).addEventListener('change', refreshPreview));
    $('#nt-imgup').addEventListener('click', () => {
        const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
        f.onchange = async () => { const file = f.files[0]; if (!file) return; toast('جاري الرفع…'); try { $('#nt-img').value = await upload(file, 'push'); refreshPreview(); toast('اترفعت ✓'); } catch (er) { toast(er.message); } };
        f.click();
    });
    $('#nt-new').addEventListener('click', () => { draft = blank(); renderNotify(); });
    $('#nt-save').addEventListener('click', async (e) => {
        const p = payload(); if (!p.title) { toast('اكتبي العنوان'); $('#nt-title').focus(); return; }
        e.currentTarget.disabled = true;
        try { const r = await api('ann_save', p); draft.id = r.id; toast('اتحفظت المسودة ✓'); hist = null; loadHist(); }
        catch (er) { if (er.message !== 'AUTH') toast(er.message); } finally { e.currentTarget.disabled = false; }
    });
    $('#nt-send').addEventListener('click', async (e) => {
        const p = payload(); if (!p.title) { toast('اكتبي العنوان'); $('#nt-title').focus(); return; }
        if (!p.show_in_app && !p.add_to_bell && !p.send_push) { toast('اختاري مكان واحد على الأقل يظهر فيه'); return; }
        if (p.audience.segment === 'teachers' && !p.audience.teacher_ids.length) { toast('اختاري المدرسين'); return; }
        const n = draft._count != null ? nf(draft._count) : (p.audience.segment === 'teachers' ? nf(p.audience.teacher_ids.length) : 'كل');
        if (!confirm(`هتبعتي "${p.title}" لـ ${n} مدرس.\n${p.send_push ? '📱 هيوصلهم إشعار على الموبايل كمان.\n' : ''}مايتلغيش بعد الإرسال (ممكن توقّفيه من التطبيق بس). نبعت؟`)) return;
        const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'جاري الإرسال…';
        try {
            const r = await api('ann_send', p);
            const pr = r.push_result;
            toast(`اتبعت لـ ${nf(r.target_count)} مدرس ✓${pr ? (pr.failed_batches ? ' — بس إشعار الموبايل فيه مشكلة' : '') : ''}`);
            draft = blank(); hist = null; renderNotify();
        } catch (er) { if (er.message !== 'AUTH') toast(er.message); btn.disabled = false; btn.textContent = '🚀 ابعتي دلوقتي'; }
    });
}

async function loadHist() {
    const box = $('#nt-hist'); if (!box) return;
    if (!hist) { try { hist = (await api('ann_list')).items || []; } catch (e) { if (e.message !== 'AUTH') box.innerHTML = errBox(e.message); return; } }
    box.innerHTML = histHtml();
}

function renderNotify() {
    const P = $('#p-notify');
    P.innerHTML = `${composerHtml()}
        <div class="card nt-hist" style="margin-top:14px"><div class="section-title" style="margin-top:0">🕘 اللي اتبعت قبل كده</div><div id="nt-hist">${histHtml()}</div></div>
        <div id="nt-auto" style="margin-top:14px"></div>
        <div id="nt-journey" style="margin-top:14px"></div>`;
    bindComposer();
    updateCount();
    if (draft.audience.segment === 'teachers') renderTeacherPicker();
    loadHist();
    journeyHtml().then((h) => { const j = $('#nt-journey'); if (j) j.innerHTML = h; });
    if (window.TMNudges) window.TMNudges.render($('#nt-auto'));   // v60: التذكير اليومي التلقائي (nudges.js)
    $('#nt-hist').addEventListener('click', async (e) => {
        const b = e.target.closest('[data-ha]'); if (!b) return;
        const a = (hist || []).find((x) => x.id === b.closest('[data-aid]').dataset.aid); if (!a) return;
        const act = b.dataset.ha;
        if (act === 'edit' || act === 'copy') {
            draft = { ...blank(), ...a, id: act === 'edit' ? a.id : null, media: (a.media || []).map((m) => ({ ...m })), audience: { segment: 'all', teacher_ids: [], ...(a.audience || {}) }, emoji: a.emoji || '', ends: '7' };
            renderNotify(); window.scrollTo({ top: 0, behavior: 'smooth' }); return;
        }
        if (act === 'stop' && !confirm('توقّفي الإشعار؟ هيختفي من التطبيق (اللي وصل على الموبايل بيفضل).')) return;
        if (act === 'del' && !confirm('تمسحي الإشعار ده نهائي؟')) return;
        try { await api(act === 'stop' ? 'ann_stop' : 'ann_delete', { id: a.id }); hist = null; loadHist(); toast('تم ✓'); } catch (er) { if (er.message !== 'AUTH') toast(er.message); }
    });
}

// ============================================================ 📚 مراجعة الكتب العامة
let books = null;
let bFilter = 'pending';
function renderBooks() {
    const P = $('#p-books');
    const counts = { pending: 0, approved: 0, rejected: 0 };
    (books || []).forEach((b) => { counts[b.status] = (counts[b.status] || 0) + 1; });
    const list = (books || []).filter((b) => b.status === bFilter);
    const cnt = $('#cnt-books'); if (cnt) { cnt.hidden = !counts.pending; cnt.textContent = counts.pending; }
    P.innerHTML = `<div class="card">
        <div class="filters" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${[['pending', '⏳ مستنية مراجعة'], ['approved', '✅ منشورة'], ['rejected', '❌ اترفضت']].map(([k, l]) => `<button type="button" class="btn sm ${bFilter === k ? 'solid' : ''}" data-bf="${k}">${l} (${counts[k] || 0})</button>`).join('')}</div>
        <p class="note" style="margin:0 0 6px">افتحي الملف واتأكدي إنه مناسب ومفيهوش حقوق نشر. لما توافقي بيظهر لكل المدرسين في "المكتبة العامة"، والمدرس اللي رفعه بيوصله إشعار بالقرار.</p>
        ${books == null ? '<div class="loading">جاري التحميل…</div>' : !list.length ? `<div class="empty">${bFilter === 'pending' ? 'مفيش كتب مستنية مراجعة 👌' : 'مفيش'}</div>` : list.map((b) => `
            <div class="bk-it" data-bid="${b.id}">
                <div>
                    <b>${esc(b.title)}</b>
                    <div class="meta">${esc(b.teacher_name || 'مدرس')} ${b.teacher_phone ? `· <a href="https://wa.me/${esc(String(b.teacher_phone).replace(/\D/g, '').replace(/^0/, '20'))}" target="_blank" rel="noopener">${esc(b.teacher_phone)}</a>` : ''} · ${esc(String(b.file_type || '').toUpperCase())}${b.page_count ? ` · ${nf(b.page_count)} صفحة` : ''} · ${esc(ago(b.created_at))}${b.downloads ? ` · ⬇ ${nf(b.downloads)}` : ''}${b.show_name ? '' : ' · (من غير اسم المدرس)'}</div>
                    <input type="text" data-bf-title value="${esc(b.title)}" maxlength="200" aria-label="الاسم">
                    <select data-bf-cat aria-label="التصنيف">${Object.entries(CATS).map(([k, l]) => `<option value="${k}" ${b.category === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
                    <textarea data-bf-desc rows="2" maxlength="600" placeholder="وصف (اختياري)">${esc(b.description || '')}</textarea>
                    ${b.review_note ? `<div class="meta">ملاحظتك: ${esc(b.review_note)}</div>` : ''}
                </div>
                <div class="ac">
                    <button type="button" class="btn" data-ba="open">👁 افتحي الملف</button>
                    ${b.status !== 'approved' ? '<button type="button" class="btn solid" data-ba="approve">✅ وافقي وانشري</button>' : '<button type="button" class="btn" data-ba="save">💾 احفظي التعديل</button>'}
                    ${b.status === 'pending' ? '<button type="button" class="btn" data-ba="reject">❌ ارفضي</button>' : ''}
                    ${b.status === 'approved' ? '<button type="button" class="btn" data-ba="remove">🗑 شيليه من العامة</button>' : ''}
                </div>
            </div>`).join('')}</div>`;
    P.querySelectorAll('[data-bf]').forEach((b) => b.addEventListener('click', () => { bFilter = b.dataset.bf; renderBooks(); }));
    P.querySelectorAll('[data-ba]').forEach((btn) => btn.addEventListener('click', async () => {
        const row = btn.closest('[data-bid]');
        const b = books.find((x) => x.id === row.dataset.bid); if (!b) return;
        const act = btn.dataset.ba;
        if (act === 'open') {
            try {
                const { data, error } = await D.sb.storage.from('teacher-books').createSignedUrl(b.storage_path, 900);
                if (error) throw error;
                window.open(data.signedUrl, '_blank', 'noopener');
            } catch (e) { toast('مقدرناش نفتح الملف: ' + (e.message || '') + ' (اتأكدي إن DB_v33.sql اتشغّل)'); }
            return;
        }
        let note = '';
        if (act === 'reject') { note = prompt('سبب الرفض (هيوصل للمدرس):', 'الكتاب عليه حقوق نشر') ; if (note === null) return; }
        if (act === 'remove' && !confirm('تشيلي الكتاب من المكتبة العامة؟ المدرسين اللي ضافوه هيفضل عندهم.')) return;
        btn.disabled = true;
        try {
            await api('book_decide', { id: b.id, decision: act === 'save' ? 'approve' : act, note,
                title: row.querySelector('[data-bf-title]').value, category: row.querySelector('[data-bf-cat]').value, description: row.querySelector('[data-bf-desc]').value });
            toast(act === 'approve' ? 'اتنشر ✓ والمدرس وصله إشعار' : 'تم ✓');
            books = null; loadBooks();
        } catch (e) { btn.disabled = false; if (e.message !== 'AUTH') toast(e.message); }
    }));
}
async function loadBooks() {
    renderBooks();
    try { books = (await api('books_review')).items || []; } catch (e) { if (e.message !== 'AUTH') $('#p-books').innerHTML = errBox(e.message); return; }
    renderBooks();
}

// ============================================================ 🎮 مراجعة ألعاب المدرسين (v34)
const GAME_TPL = { quiz: 'اختيار من متعدد', truefalse: 'صح ولا غلط', match: 'وصّل', order: 'رتّب', sort: 'صنّف', memory: 'بطاقات الذاكرة', fill: 'أكمل الفراغ', flash: 'بطاقات التسميع', letters: 'كوّن الكلمة', wheel: 'العجلة' };
const GAME_CATS = { quran: 'قرآن', tajweed: 'تجويد', arabic: 'لغة عربية', foundation: 'تأسيس وحروف', islamic: 'تربية إسلامية', other: 'أخرى' };
// ملخص محتوى اللعبة كنص (عشان تراجعيها من غير ما تفتحيها)
function gameSummary(g) {
    const c = g.content || {};
    const L = [];
    const cut = (x) => esc(String(x == null ? '' : x).slice(0, 140));
    (c.questions || []).slice(0, 8).forEach((q) => L.push(`❓ ${cut(q.q)} ← ${cut((q.options || [])[q.answer] || '')}`));
    (c.items || []).slice(0, 10).forEach((it) => L.push(typeof it === 'string' ? cut(it) : `${cut(it.q || it.front || it.text || '')}${it.a != null ? ` ← ${it.a ? 'صح' : 'غلط'}` : ''}${it.back ? ` ← ${cut(it.back)}` : ''}`));
    (c.pairs || []).slice(0, 10).forEach((p) => L.push(`${cut(p[0])} ↔ ${cut(p[1])}`));
    (c.groups || []).slice(0, 6).forEach((gr) => L.push(`📂 ${cut(gr.name)}: ${cut((gr.items || []).join('، '))}`));
    (c.rounds || []).slice(0, 6).forEach((r) => L.push(`${r.prompt ? cut(r.prompt) + ': ' : ''}${cut(Array.isArray(r) ? r.join(' ') : (r.items || []).join(' '))}`));
    (c.cards || []).slice(0, 10).forEach((cd) => L.push(`${cut(cd[0])} ← ${cut(cd[1])}`));
    (c.words || []).slice(0, 12).forEach((w) => L.push(cut(w)));
    if (c.text) L.push(cut(c.text));
    return L.length ? L.map((x) => `<li>${x}</li>`).join('') : '<li>مفيش ملخص — افتحي اللعبة وجرّبيها</li>';
}
let gamesRev = null;
let gFilter = 'pending';
function renderGames() {
    const P = $('#p-games');
    const counts = { pending: 0, approved: 0, rejected: 0 };
    (gamesRev || []).forEach((g) => { counts[g.status] = (counts[g.status] || 0) + 1; });
    const list = (gamesRev || []).filter((g) => g.status === gFilter);
    const cnt = $('#cnt-games'); if (cnt) { cnt.hidden = !counts.pending; cnt.textContent = counts.pending; }
    P.innerHTML = `<div class="card">
        <div class="filters" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${[['pending', '⏳ مستنية مراجعة'], ['approved', '✅ منشورة'], ['rejected', '❌ اترفضت']].map(([k, l]) => `<button type="button" class="btn sm ${gFilter === k ? 'solid' : ''}" data-gf="${k}">${l} (${counts[k] || 0})</button>`).join('')}</div>
        <p class="note" style="margin:0 0 6px">جرّبي اللعبة واتأكدي إن المحتوى صح (الآيات والإجابات). لما توافقي بتظهر لكل المدرسين في "ألعاب المدرسين"، والمدرس بيوصله إشعار بالقرار.</p>
        ${gamesRev == null ? '<div class="loading">جاري التحميل…</div>' : !list.length ? `<div class="empty">${gFilter === 'pending' ? 'مفيش ألعاب مستنية مراجعة 👌' : 'مفيش'}</div>` : list.map((g) => `
            <div class="bk-it" data-gid="${g.id}">
                <div>
                    <b>${esc(g.title)}</b>
                    <div class="meta">${esc(GAME_TPL[g.template] || g.template)} · ${esc(g.teacher_name || 'مدرس')} ${g.teacher_phone ? `· <a href="https://wa.me/${esc(String(g.teacher_phone).replace(/\D/g, '').replace(/^0/, '20'))}" target="_blank" rel="noopener">${esc(g.teacher_phone)}</a>` : ''} · ${esc(ago(g.created_at))}${g.uses ? ` · اتحفظت ${nf(g.uses)}` : ''}${g.plays ? ` · اتلعبت ${nf(g.plays)}` : ''}${g.show_name ? '' : ' · (من غير اسم المدرس)'}</div>
                    <ul class="gm-sum" style="margin:6px 0;padding-inline-start:18px;font-size:.85rem;line-height:1.8;max-height:180px;overflow:auto">${gameSummary(g)}</ul>
                    <input type="text" data-gf-title value="${esc(g.title)}" maxlength="120" aria-label="الاسم">
                    <select data-gf-cat aria-label="التصنيف">${Object.entries(GAME_CATS).map(([k, l]) => `<option value="${k}" ${g.category === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
                    <textarea data-gf-desc rows="2" maxlength="600" placeholder="وصف (اختياري)">${esc(g.description || '')}</textarea>
                    ${g.review_note ? `<div class="meta">ملاحظتك: ${esc(g.review_note)}</div>` : ''}
                </div>
                <div class="ac">
                    <button type="button" class="btn solid" data-gplay>▶ جرّبي اللعبة هنا</button>
                    ${g.status !== 'approved' ? '<button type="button" class="btn solid" data-ga="approve">✅ وافقي وانشري</button>' : '<button type="button" class="btn" data-ga="save">💾 احفظي التعديل</button>'}
                    ${g.status === 'pending' ? '<button type="button" class="btn" data-ga="reject">❌ ارفضي</button>' : ''}
                    ${g.status === 'approved' ? '<button type="button" class="btn" data-ga="remove">🗑 شيليها من ألعاب المدرسين</button>' : ''}
                </div>
            </div>`).join('')}</div>`;
    P.querySelectorAll('[data-gf]').forEach((b) => b.addEventListener('click', () => { gFilter = b.dataset.gf; renderGames(); }));
    // v35: اللعبة بتشتغل جوه المونيتور نفسه (نسخة من محرّك الألعاب في games/) — مش محتاجة لينك البرنامج
    P.querySelectorAll('[data-gplay]').forEach((btn) => btn.addEventListener('click', async () => {
        const g = gamesRev.find((x) => x.id === btn.closest('[data-gid]').dataset.gid); if (!g) return;
        btn.disabled = true;
        try {
            const m = await import('./games/engine.js');
            m.openGame({ title: g.title, template: g.template, subject: g.subject, content: g.content || {} }, {});
        } catch (e) { toast('اللعبة مافتحتش: ' + (e.message || e)); } finally { btn.disabled = false; }
    }));
    P.querySelectorAll('[data-ga]').forEach((btn) => btn.addEventListener('click', async () => {
        const row = btn.closest('[data-gid]');
        const g = gamesRev.find((x) => x.id === row.dataset.gid); if (!g) return;
        const act = btn.dataset.ga;
        let note = '';
        if (act === 'reject') { note = prompt('سبب الرفض (هيوصل للمدرس):', 'فيه أخطاء في الإجابات'); if (note === null) return; }
        if (act === 'remove' && !confirm('تشيلي اللعبة من ألعاب المدرسين؟ اللي حفظوها هتفضل عندهم.')) return;
        btn.disabled = true;
        try {
            await api('game_decide', { id: g.id, decision: act === 'save' ? 'approve' : act, note,
                title: row.querySelector('[data-gf-title]').value, category: row.querySelector('[data-gf-cat]').value, description: row.querySelector('[data-gf-desc]').value });
            toast(act === 'approve' ? 'اتنشرت ✓ والمدرس وصله إشعار' : 'تم ✓');
            gamesRev = null; loadGames();
        } catch (e) { btn.disabled = false; if (e.message !== 'AUTH') toast(e.message); }
    }));
}
async function loadGames() {
    renderGames();
    try { gamesRev = (await api('games_review')).items || []; } catch (e) { if (e.message !== 'AUTH') $('#p-games').innerHTML = errBox(/DB_ERROR|قاعدة/.test(e.message) ? 'مراجعة الألعاب محتاجة DB_v34_games.sql يتشغّل في Supabase.' : e.message); return; }
    renderGames();
}


// ============================================================ v35: الشروحات (فيديوهات يوتيوب بتظهر في أماكنها في البرنامج)
const VPLACES = [
    ['general', 'عام / أول مرة'], ['dashboard', 'الرئيسية'], ['students', 'الطلاب'], ['student', 'ملف الطالب'], ['schedule', 'جدولي والمواعيد'],
    ['lesson', 'الحصة'], ['lesson:homework', 'الحصة — الواجب والتقييم'], ['lesson:board', 'الحصة — السبورة وأدوات الشرح'], ['group-lesson', 'حصة المجموعة'],
    ['groups', 'المجموعات'], ['billing', 'الدفع والحسابات'], ['books', 'المكتبة'], ['books:upload', 'المكتبة — رفع كتاب'], ['mushaf', 'المصحف'],
    ['games', 'ألعاب الحصة'], ['games:create', 'الألعاب — عمل لعبة'], ['settings', 'الإعدادات'], ['subscription', 'الاشتراك'], ['income', 'الدخل']];
const vLabel = (k) => (VPLACES.find((x) => x[0] === k) || [k, k])[1];
// v45: الشرح للموبايل ولا للكمبيوتر (المدرس بيشوف شروحات جهازه بس في أماكنها)
const VDEV = [['all', '📱💻 الاتنين'], ['mobile', '📱 الموبايل بس'], ['desktop', '💻 الكمبيوتر/اللابتوب بس']];
const vDev = (d) => (d === 'mobile' ? '📱 موبايل' : d === 'desktop' ? '💻 كمبيوتر' : '📱💻 الاتنين');
let vFilter = 'all-list';
function ytId(url) {
    const v = String(url || '').trim();
    if (/^[\w-]{11}$/.test(v)) return v;
    const m = v.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/);
    return m ? m[1] : '';
}
let videos = null;
let vEdit = null;   // الفيديو اللي بيتعدّل (أو {} لفيديو جديد)
function videoForm(v) {
    const places = new Set(v.places || []);
    const id = ytId(v.url || v.youtube_id);
    return `<div class="card vd-form">
        <h3 style="margin-top:0">${v.id ? 'تعديل الشرح' : 'شرح جديد'}</h3>
        <label class="vd-l">لينك الفيديو على يوتيوب</label>
        <input type="url" dir="ltr" data-vf="url" value="${esc(v.url || (v.youtube_id ? `https://youtu.be/${v.youtube_id}` : ''))}" placeholder="https://youtu.be/...">
        <div class="vd-prev" data-vprev>${id ? `<img src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt="">` : '<span>الصورة هتظهر هنا لما تحطي اللينك</span>'}</div>
        <label class="vd-l">العنوان</label>
        <input type="text" data-vf="title" maxlength="140" value="${esc(v.title || '')}" placeholder="مثلًا: إزاي تسجّل حصة في دقيقة">
        <label class="vd-l">وصف قصير <small>(اختياري)</small></label>
        <textarea data-vf="description" rows="2" maxlength="400">${esc(v.description || '')}</textarea>
        <label class="vd-l">الشرح ده للموبايل ولا للكمبيوتر؟ <small>(المدرس بيشوف شروحات جهازه بس، و"الاتنين" بيظهر للكل)</small></label>
        <div class="vd-devs" role="radiogroup">${VDEV.map(([k, l]) => `<label class="vd-pl ${(v.device || 'all') === k ? 'on' : ''}"><input type="radio" name="vd-dev" value="${k}" ${(v.device || 'all') === k ? 'checked' : ''}> ${l}</label>`).join('')}</div>
        <label class="vd-l">يظهر فين في البرنامج؟ <small>(اختاري مكان أو أكتر — أول مكان هو الأساسي)</small></label>
        <div class="vd-places">${VPLACES.map(([k, l]) => `<label class="vd-pl ${places.has(k) ? 'on' : ''}"><input type="checkbox" value="${k}" ${places.has(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
        <div class="vd-row">
            <label>المدة <input type="text" data-vf="duration" maxlength="10" value="${esc(v.duration || '')}" placeholder="2:30"></label>
            <label>الترتيب <input type="number" data-vf="sort" value="${Number(v.sort) || 0}" style="width:80px"></label>
            <label class="vd-chk"><input type="checkbox" data-vf="active" ${v.active === false ? '' : 'checked'}> ظاهر للمدرسين</label>
        </div>
        <div class="vd-row">
            <button type="button" class="btn solid" data-vsave>💾 احفظي</button>
            <button type="button" class="btn" data-vcancel>إلغاء</button>
            ${v.id ? '<button type="button" class="btn" data-vdel style="color:var(--bad);margin-inline-start:auto">🗑 امسحي</button>' : ''}
        </div>
    </div>`;
}
function renderVideos() {
    const P = $('#p-videos');
    if (!document.getElementById('vd-css')) {
        const st = document.createElement('style'); st.id = 'vd-css';
        st.textContent = `.vd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.vd-card{border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--card);display:flex;flex-direction:column}
.vd-card img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block;background:#222}
.vd-card .bd{padding:10px;display:flex;flex-direction:column;gap:4px;flex:1}.vd-card b{font-size:14.5px}.vd-card .meta{font-size:12px;color:var(--ink2)}
.vd-card .ac{display:flex;gap:6px;padding:0 10px 10px;flex-wrap:wrap}
.vd-card.off{opacity:.55}
.vd-form{margin-bottom:14px;display:flex;flex-direction:column;gap:6px}.vd-form input[type=text],.vd-form input[type=url],.vd-form textarea{border:1px solid var(--line);border-radius:10px;padding:8px 10px;width:100%;background:#fff}
.vd-l{font-weight:600;font-size:13.5px;margin-top:6px}.vd-l small{font-weight:400;color:var(--ink2)}
.vd-prev{border:1px dashed var(--line);border-radius:12px;min-height:80px;display:flex;align-items:center;justify-content:center;color:var(--ink3);font-size:13px;overflow:hidden;max-width:320px}.vd-prev img{width:100%;display:block}
.vd-places{display:flex;flex-wrap:wrap;gap:6px}.vd-pl{display:inline-flex;gap:5px;align-items:center;border:1px solid var(--line);border-radius:999px;padding:4px 10px;font-size:12.5px;cursor:pointer;background:#fff}.vd-pl.on{border-color:var(--primary);background:#F1EDF6;color:var(--primary);font-weight:600}
.vd-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px}.vd-row input[type=text],.vd-row input[type=number]{border:1px solid var(--line);border-radius:8px;padding:5px 8px;width:90px}
.vd-chk{display:inline-flex;gap:6px;align-items:center}
.vd-devs{display:flex;flex-wrap:wrap;gap:6px}.vd-devs input{accent-color:var(--primary)}
.vd-dev{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700;border-radius:999px;padding:1px 8px;background:#F1EDF6;color:var(--primary);align-self:flex-start}
.vd-dev.mobile{background:#E8F4FD;color:#1565C0}.vd-dev.desktop{background:#FFF3E0;color:#A35200}
.vd-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}.vd-tabs button{border:1px solid var(--line);background:#fff;border-radius:999px;padding:5px 12px;font:inherit;font-size:12.5px;cursor:pointer}.vd-tabs button.on{background:var(--primary);color:#fff;border-color:var(--primary)}`;
        document.head.appendChild(st);
    }
    const all = videos || [];
    const devOf = (v) => v.device || 'all';
    const list = vFilter === 'all-list' ? all : all.filter((v) => devOf(v) === vFilter || (vFilter !== 'all' && devOf(v) === 'all'));
    const cnt = (d) => all.filter((v) => devOf(v) === d || (d !== 'all' && devOf(v) === 'all')).length;
    P.innerHTML = `${vEdit ? videoForm(vEdit) : ''}
        <div class="card">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
                <h3 style="margin:0">🎬 الشروحات (${all.length})</h3>
                ${vEdit ? '' : '<button type="button" class="btn solid" data-vnew style="margin-inline-start:auto">+ شرح جديد</button>'}
            </div>
            <p class="note" style="margin:0 0 10px">ارفعي الفيديو على يوتيوب (عام أو "غير مدرج")، وحطي اللينك هنا واختاري جهازه ومكانه. المدرس بيشوف زرار صغير "▶ شرح" في الصفحة دي (شروحات الموبايل على الموبايل، وشروحات الكمبيوتر على الكمبيوتر)، وكل الشروحات في صفحة "الشروحات".</p>
            ${all.length ? `<div class="vd-tabs" role="tablist">${[['all-list', `الكل (${all.length})`], ['mobile', `📱 اللي بيظهر على الموبايل (${cnt('mobile')})`], ['desktop', `💻 اللي بيظهر على الكمبيوتر (${cnt('desktop')})`]].map(([k, l]) => `<button type="button" data-vtab="${k}" class="${vFilter === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
            ${videos == null ? '<div class="loading">جاري التحميل…</div>' : !list.length ? '<div class="empty">لسه مفيش شروحات. ابدئي بشرح "أول مرة في البرنامج".</div>' : `<div class="vd-grid">${list.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0)).map((v) => { const id = ytId(v.url || v.youtube_id); return `<div class="vd-card ${v.active === false ? 'off' : ''}" data-vid="${esc(v.id)}">
                <img src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt="" loading="lazy">
                <div class="bd"><span class="vd-dev ${esc(v.device || 'all')}">${vDev(v.device)}</span><b>${esc(v.title)}</b><div class="meta">${esc((v.places || []).map(vLabel).join(' · ') || 'من غير مكان')}</div>
                    <div class="meta">${v.active === false ? '🙈 مخفي · ' : ''}${v.views ? `👁 ${nf(v.views)} مشاهدة` : 'لسه محدش اتفرج'}${v.duration ? ` · ${esc(v.duration)}` : ''}</div></div>
                <div class="ac"><button type="button" class="btn sm" data-vedit>✏️ تعديل</button><a class="btn sm" href="https://youtu.be/${id}" target="_blank" rel="noopener">▶ يوتيوب</a></div></div>`; }).join('')}</div>`}
        </div>`;
    P.querySelectorAll('[data-vtab]').forEach((b) => b.addEventListener('click', () => { vFilter = b.dataset.vtab; renderVideos(); }));
    const nb = P.querySelector('[data-vnew]'); if (nb) nb.addEventListener('click', () => { vEdit = { places: [], active: true, device: 'all' }; renderVideos(); P.scrollIntoView({ behavior: 'smooth' }); });
    P.querySelectorAll('[data-vedit]').forEach((b) => b.addEventListener('click', () => { vEdit = { ...(videos.find((x) => x.id === b.closest('[data-vid]').dataset.vid) || {}) }; renderVideos(); window.scrollTo({ top: P.offsetTop - 60, behavior: 'smooth' }); }));
    const form = P.querySelector('.vd-form');
    if (!form) return;
    const val = (k) => form.querySelector(`[data-vf="${k}"]`);
    val('url').addEventListener('input', () => { const id = ytId(val('url').value); form.querySelector('[data-vprev]').innerHTML = id ? `<img src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt="">` : '<span>اللينك ده مش لينك يوتيوب</span>'; });
    form.querySelectorAll('.vd-places .vd-pl input').forEach((c) => c.addEventListener('change', () => c.closest('.vd-pl').classList.toggle('on', c.checked)));
    form.querySelectorAll('.vd-devs input').forEach((c) => c.addEventListener('change', () => form.querySelectorAll('.vd-devs .vd-pl').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked))));
    form.querySelector('[data-vcancel]').addEventListener('click', () => { vEdit = null; renderVideos(); });
    form.querySelector('[data-vsave]').addEventListener('click', async (e) => {
        const id = ytId(val('url').value);
        const title = val('title').value.trim();
        const places = [...form.querySelectorAll('.vd-places .vd-pl input:checked')].map((c) => c.value);
        const device = (form.querySelector('.vd-devs input:checked') || {}).value || 'all';
        if (!id) { toast('حطي لينك يوتيوب صح'); val('url').focus(); return; }
        if (!title) { toast('اكتبي عنوان للشرح'); val('title').focus(); return; }
        if (!places.length) { toast('اختاري مكان واحد على الأقل'); return; }
        const btn = e.currentTarget; btn.disabled = true;
        try {
            await api('video_save', { id: vEdit.id || undefined, youtube_id: id, url: val('url').value.trim(), title, description: val('description').value.trim(), places, duration: val('duration').value.trim(), sort: Number(val('sort').value) || 0, active: val('active').checked, device });
            toast('اتحفظ ✓ هيظهر للمدرسين خلال ساعات (أو فورًا لو فتحوا صفحة الشروحات)');
            vEdit = null; videos = null; loadVideos();
        } catch (err) { btn.disabled = false; if (err.message !== 'AUTH') toast(err.message); }
    });
    const del = form.querySelector('[data-vdel]');
    if (del) del.addEventListener('click', async () => {
        if (!confirm('تمسحي الشرح ده؟')) return;
        try { await api('video_delete', { id: vEdit.id }); toast('اتمسح ✓'); vEdit = null; videos = null; loadVideos(); } catch (err) { if (err.message !== 'AUTH') toast(err.message); }
    });
}
async function loadVideos() {
    renderVideos();
    try { videos = (await api('videos_list')).items || []; } catch (e) {
        if (e.message !== 'AUTH') $('#p-videos').innerHTML = errBox(/UNKNOWN|DB_ERROR|قاعدة|غير معروف/.test(e.message) ? 'الشروحات محتاجة DB_v35.sql يتشغّل في Supabase + تحديث owner-admin في n8n.' : e.message);
        return;
    }
    renderVideos();
}

const NUDGE_STATE = { done: 'ضغط ✓', never: 'قال عنده بالفعل' };
async function journeyCard(id) {
    try {
        const j = await api('teacher_journey', { teacher_id: id });
        const jr = j.journey || {};
        const shown = jr.shown || {};
        const dt = (t) => (t ? new Date(t).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) : '—');
        const step = (ok, label, when) => `<div style="display:flex;gap:8px;align-items:center;padding:3px 0"><span>${ok ? '✅' : '⬜'}</span><span style="flex:1">${label}</span><small style="color:var(--ink2)">${ok ? esc(when || '') : ''}</small></div>`;
        return `<div class="card"><h3>🧭 رحلته في البرنامج</h3>
            ${step(true, 'سجّل', dt(j.signup_at))}
            ${step(Number(j.students) > 0, `ضاف طلاب (${nf(j.students)})`, dt(j.first_student))}
            ${step(Number(j.schedules) > 0, `حدد مواعيد (${nf(j.schedules)})`, '')}
            ${step(Number(j.lessons) > 0, `سجّل حصص (${nf(j.lessons)})`, `أول حصة ${dt(j.first_lesson)}`)}
            ${step(Number(j.books) > 0, `رفع كتب (${nf(j.books)})`, '')}
            ${step(Number(j.games) > 0, `عمل ألعاب (${nf(j.games)})`, '')}
            <p class="sub" style="margin:8px 0 4px">${jr.visits ? `فتح البرنامج ${nf(jr.visits)} مرة · آخر مرة ${esc(ago(jr.last_visit_at))}` : 'لسه مافتحش البرنامج بعد التحديث'} · شاف ${nf(j.announcements)} من إشعاراتك</p>
            ${Object.keys(shown).length ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${Object.entries(shown).map(([k, v]) => `<span class="pill">${esc(NUDGE_NAMES[k] || k)} · ${nf(v.n || 0)} مرة${v.done ? ` · ${NUDGE_STATE[v.done] || ''}` : ''}</span>`).join('')}</div>` : ''}</div>`;
    } catch (e) { return ''; }
}

window.TMAdmin = {
    journeyCard,
    showNotify() { renderNotify(); },
    // v55: إشعار جوه التطبيق لقايمة أسماء من «الهدف» أو «النظرة العامة» (بدل نسخ الأرقام)
    composeFor(ids, label) {
        const uniq = [...new Set((ids || []).map(String).filter(Boolean))];
        if (!uniq.length) return;
        draft = blank();
        draft.audience = { segment: 'teachers', teacher_ids: uniq };
        draft.include_future = false;
        draft._from = String(label || '').slice(0, 120);
        if (D.switchTab) D.switchTab('notify'); else renderNotify();
        setTimeout(() => { try { $('#nt-title').focus(); $('#p-notify').scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { /* تجاهل */ } }, 150);
    },
    showBooks() { loadBooks(); },
    showGames() { loadGames(); },
    showVideos() { loadVideos(); },
    reset() { hist = null; books = null; teachers = null; gamesRev = null; videos = null; vEdit = null; },
    // رقم الكتب المستنية على التبويب (بيتنادى بعد الدخول)
    async badge() {
        try { const r = await api('books_review', { status: 'pending' }); const c = $('#cnt-books'); if (c) { const n = (r.items || []).length; c.hidden = !n; c.textContent = n; } } catch (e) { /* تجاهل */ }
        try { const r = await api('games_review', { status: 'pending' }); const c = $('#cnt-games'); if (c) { const n = (r.items || []).length; c.hidden = !n; c.textContent = n; } } catch (e) { /* تجاهل */ }
    }
};
})();
