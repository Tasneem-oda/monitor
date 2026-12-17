/**
 * nudges.js — v62: 🤖 التذكير اليومي التلقائي (جوه تبويب 📣 الإشعارات)
 *   كل يوم، الساعة 1 الضهر لـ 9 بليل بتوقيت كل مدرس، workflow «owner-nudges» في n8n بيبعت تذكير واحد بالكتير لكل مدرس:
 *     1) عمل حساب وفعّل الإشعارات وعدّى يوم ولسه مضافش طالب
 *     2) ضاف أول طالب من يوم ولسه محددش ميعاد ولا سجّل حصة
 *     3) حدد ميعاد من يوم ولسه ماسجّلش ولا حصة جوه البرنامج
 *     4) أسبوعيًا: نشط على البرنامج آخر 7 أيام ومش في أي مرحلة من اللي فوق ولسه ماانضمش لجروب الواتساب
 *   الضغط على التذكير بيفتح الخطوة نفسها على طول (إضافة طالب / إضافة ميعاد للطالب / تسجيل حصته / الجروب في واتساب).
 *   كل يوم بصيغة مختلفة (14 صيغة لكل نوع)، وبيقف لوحده أول ما المدرس يعمل الخطوة أو بعد 14 تذكير.
 * الملف ده بيعرض الأرقام والأسماء والصيغ اللي اتبعتت بس، مابيبعتش حاجة.
 */
(() => {
'use strict';
const D = window.TMD;
if (!D) { console.error('nudges.js لازم يتحمّل بعد index.html'); return; }
const { $, esc, nf, ago, call, errBox } = D;
const CFG = window.TM_DASH_CONFIG || {};
const EP = CFG.NUDGES_ENDPOINT || String(CFG.ENDPOINT || '').replace(/owner-dashboard$/, 'owner-nudges');

const KINDS = {
    no_student: { icon: '👤', label: 'فعّلوا الإشعارات ولسه ماضافوش طالب', short: 'أول طالب' },
    no_schedule: { icon: '🗓️', label: 'ضافوا أول طالب ولسه ماحددوش ميعاد ولا سجّلوا حصة', short: 'أول ميعاد' },
    no_lesson: { icon: '▶️', label: 'حددوا ميعاد ولسه ماسجّلوش ولا حصة جوه البرنامج', short: 'أول حصة' },
    community: { icon: '🤝', label: 'نشطين ولسه ماانضموش لجروب الواتساب (تذكير أسبوعي)', short: 'الجروب' }
};

const st = document.createElement('style');
st.textContent = `
.ng-k{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin:10px 0 4px}
.ng-k .card{padding:12px 14px}
.ng-k .num{font-size:26px}
.ng-list{margin-top:10px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
.ng-list>summary{cursor:pointer;padding:10px 14px;font-weight:700;font-size:14px;list-style:none;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.ng-list>summary::-webkit-details-marker{display:none}
.ng-list>summary::after{content:'▾';margin-inline-start:auto;color:var(--ink3)}
.ng-list[open]>summary::after{content:'▴'}
.ng-list .bd{padding:0 14px 12px}
.ng-rows{max-height:320px;overflow:auto;border-top:1px solid var(--soft)}
.ng-row{display:flex;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--soft);font-size:13.5px}
.ng-row{flex-wrap:wrap}.ng-row b{flex:1 1 180px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ng-row .st{max-width:160px;overflow:hidden;text-overflow:ellipsis}
.ng-row small{color:var(--ink2);white-space:nowrap}
.ng-msg{padding:8px 0;border-bottom:1px solid var(--soft);font-size:13.5px}
.ng-msg:last-child{border-bottom:0}
.ng-msg b{display:block}.ng-msg span{color:var(--ink2);display:block;line-height:1.7}
.ng-msg small{color:var(--ink3)}
@media (max-width:600px){.ng-k{grid-template-columns:repeat(2,minmax(0,1fr))}.ng-k .num{font-size:22px}.ng-row{row-gap:2px}.ng-row b{flex-basis:100%}.ng-row small.su{display:none}.ng-h th,.ng-h td{padding:7px 4px;font-size:12px;white-space:normal}}`;
document.head.appendChild(st);

let cache = null;          // آخر رد من السيرفر (بيتصفّر لما الأدمن يخرج)
let loading = null;
const pct = (a, b) => (Number(b) ? `${nf(Math.round((Number(a) || 0) * 100 / Number(b)))}٪` : '—');
// '13:00' ← «1 الضهر» بأرقام عربي زي باقي اللوحة
const hour = (t) => { const [h, m] = String(t || '').split(':').map(Number); const d = new Date(2000, 0, 1, h || 0, m || 0); return d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: m ? '2-digit' : undefined }); };
const day = (d) => new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('ar-EG', { weekday: 'short', day: 'numeric', month: 'short' });

function kpi(label, value, hint, cls = '') {
    return `<div class="card kpi ${cls}"><div class="lbl">${label}</div><div class="num">${nf(value)}</div>${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
}

function listBlock(kind, rows) {
    const k = KINDS[kind];
    const body = rows.length
        ? `<div class="ng-rows">${rows.map((t) => `<div class="ng-row"><b>${esc(t.name || 'مدرس')}</b>
                ${kind !== 'no_student' && t.student ? `<small class="st" title="الطالب اللي التذكير بيفتحه">👤 ${esc(String(t.student).slice(0, 24))}</small>` : ''}
                ${kind !== 'no_student' ? `<small title="${t.push ? 'بيوصله على الموبايل' : 'بيشوفه في الجرس لما يفتح البرنامج'}">${t.push ? '📱' : '🔔 بس'}</small>` : ''}
                <small class="su">سجّل ${esc(ago(t.su))}</small><small>${nf(t.n || 0)} تذكير</small></div>`).join('')}</div>`
        : '<div class="empty" style="padding:12px">مفيش حد دلوقتي 🎉</div>';
    return `<details class="ng-list" data-kind="${kind}"><summary>${k.icon} ${esc(k.label)} <span class="tag info">${nf(rows.length)}</span></summary>
        <div class="bd">${body}
        ${rows.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn sm" data-ng-compose="${kind}">📣 رسالة يدوية ليهم (غير التلقائية)</button></div>` : ''}</div></details>`;
}

function html(r) {
    const n = r.now || {}; const c = r.conversion || {}; const rules = r.rules || {};
    const L = r.lists || {}; const H = r.history || []; const M = r.messages || [];
    return `<div class="card"><div class="section-title" style="margin-top:0"><h2>🤖 التذكير اليومي التلقائي</h2><p>بيتبعت لوحده كل يوم · اتحدّث ${esc(ago(r.generated_at))}</p></div>
        <div class="note" style="margin:0 0 6px">كل يوم من ${esc(hour(rules.from || '13:00'))} لـ ${esc(hour(rules.to || '21:00'))} بتوقيت كل مدرس: تذكير واحد بالكتير في اليوم (في الجرس + على الموبايل بأيقونة وصورة ملوّنة للي مفعّلين الإشعارات)، و<b>كل يوم بصيغة مختلفة</b>، والضغط عليه بيفتح الخطوة المطلوبة على طول. بيقف لوحده أول ما المدرس يعمل الخطوة، أو بعد ${nf(rules.cap || 14)} تذكير عشان مانزعجوش.<br>🤝 واللي نشط على البرنامج آخر 7 أيام ومش محتاج تذكير خطوة ولسه ماانضمش لجروب الواتساب، بيوصله تذكير <b>مرة في الأسبوع</b> بالانضمام (${nf(rules.cap_week || 8)} بالكتير)، والضغط عليه بيفتح الجروب في واتساب. «انضم» = داس على لينك الجروب أو قال إنه فيه بالفعل.</div>
        <div class="ng-k">
            ${kpi('👤 فعّلوا الإشعارات ومفيش طالب', n.no_student_push, `بعد يوم من التسجيل · من ${nf(n.no_student_all)} مالهمش طلاب خالص`, n.no_student_push ? 'attn' : '')}
            ${kpi('🗓️ ضافوا طالب ومفيش ميعاد ولا حصة', n.no_schedule, `${nf(n.no_schedule_push)} منهم الإشعار بيوصلهم على الموبايل`, n.no_schedule ? 'attn' : '')}
            ${kpi('▶️ عندهم ميعاد ومفيش ولا حصة', n.no_lesson, `${nf(n.no_lesson_push)} منهم الإشعار بيوصلهم على الموبايل`, n.no_lesson ? 'attn' : '')}
            ${kpi('🤝 نشطين ومش في الجروب', n.community, `${nf(n.community_push)} على الموبايل · ${nf(n.joined)} انضموا · ${nf(n.active7)} نشطين الأسبوع ده`, n.community ? 'attn' : '')}
            ${kpi('📨 اتبعت النهارده', n.sent_today, 'بتوقيت مصر')}
            ${kpi('✋ خلصوا التذكيرات', n.capped, `${nf(rules.cap || 14)} للخطوة · ${nf(rules.cap_week || 8)} للجروب · مش هيوصلهم تاني`)}
            ${kpi('✅ ضافوا طالب بعد التذكير', c.a_done, `من ${nf(c.a_teachers)} وصلهم (${pct(c.a_done, c.a_teachers)})`)}
            ${kpi('✅ حددوا ميعاد أو سجّلوا حصة بعده', c.b_done, `من ${nf(c.b_teachers)} وصلهم (${pct(c.b_done, c.b_teachers)})`)}
            ${kpi('✅ سجّلوا أول حصة بعد التذكير', c.c_done, `من ${nf(c.c_teachers)} وصلهم (${pct(c.c_done, c.c_teachers)})`)}
            ${kpi('✅ انضموا للجروب بعد التذكير', c.d_done, `من ${nf(c.d_teachers)} وصلهم (${pct(c.d_done, c.d_teachers)})`)}
        </div>
        ${listBlock('no_student', L.no_student || [])}
        ${listBlock('no_schedule', L.no_schedule || [])}
        ${listBlock('no_lesson', L.no_lesson || [])}
        ${listBlock('community', L.community || [])}
        <div class="section-title"><h2 style="font-size:16px">📅 آخر ${nf(14)} يوم</h2><p>اتبعت / فتحوه من الجرس</p></div>
        ${H.length ? `<div class="table-wrap"><table class="ng-h"><thead><tr><th>اليوم</th><th>${KINDS.no_student.icon} ${KINDS.no_student.short}</th><th>${KINDS.no_schedule.icon} ${KINDS.no_schedule.short}</th><th>${KINDS.no_lesson.icon} ${KINDS.no_lesson.short}</th><th>${KINDS.community.icon} ${KINDS.community.short}</th></tr></thead><tbody>
            ${H.map((h) => `<tr><td>${esc(day(h.d))}</td><td class="num">${nf(h.a_sent || 0)} / ${nf(h.a_read || 0)}</td><td class="num">${nf(h.b_sent || 0)} / ${nf(h.b_read || 0)}</td><td class="num">${nf(h.c_sent || 0)} / ${nf(h.c_read || 0)}</td><td class="num">${nf(h.d_sent || 0)} / ${nf(h.d_read || 0)}</td></tr>`).join('')}
            </tbody></table></div>` : '<div class="empty" style="padding:12px">لسه مااتبعتش تذكيرات.</div>'}
        <details class="ng-list"><summary>💬 الصيغ اللي اتبعتت <span class="tag mute">${nf(M.length)}</span></summary><div class="bd">
            ${M.length ? M.map((m) => `<div class="ng-msg"><b>${esc(m.title)}</b><span>${esc(m.body)}</span><small>${(KINDS[m.kind] || {}).icon || ''} اتبعتت لـ ${nf(m.sent)} · آخر مرة ${esc(ago(m.last_at))}</small></div>`).join('') : '<div class="empty" style="padding:12px">هتظهر هنا أول ما التذكيرات تبدأ.</div>'}
        </div></details>
    </div>`;
}

function bind(box, r) {
    box.onclick = (e) => {
        const b = e.target.closest('[data-ng-compose]'); if (!b) return;
        const kind = b.dataset.ngCompose;
        const ids = ((r.lists || {})[kind] || []).map((t) => String(t.id)).filter(Boolean);
        if (!ids.length || !window.TMAdmin || !window.TMAdmin.composeFor) return;
        window.TMAdmin.composeFor(ids, KINDS[kind].label);
    };
}

async function render(box) {
    if (!box) return;
    if (!cache) {
        box.innerHTML = '<div class="card"><div class="loading">جاري تحميل التذكير اليومي…</div></div>';
        try { cache = await (loading || (loading = call('nudges', {}, EP))); }
        catch (e) {
            if (!box.isConnected) return;
            box.innerHTML = e.message === 'AUTH' ? '' : errBox(/404/.test(e.message) ? 'workflow «owner-nudges» مش متفعّل في n8n.' : e.message);
            return;
        } finally { loading = null; }
    }
    if (!box.isConnected) return;   // التبويب اتقفل أو اترسم تاني وإحنا مستنيين
    box.innerHTML = html(cache);
    bind(box, cache);
}

window.TMNudges = { render, reset() { cache = null; } };
})();
