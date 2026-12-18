/**
 * reminders.js — v65: 🤖 تبويب «التذكيرات التلقائية» (كل التذكيرات اللي بتتبعت لوحدها في مكان واحد)
 *   بيجمع تذكيرين:
 *     - owner-nudges (src=nudge_…): أول طالب / أول ميعاد / أول حصة / جروب الواتساب
 *     - step-nudges  (src=step_…) : حصة حقيقية بعد التجريبية / تاني يوم حصص / أول تقرير لولي الأمر / الاشتراك
 *   لكل تذكير: اتبعت لمين، على الموبايل ولا في الجرس بس، اتقرا، فتحوا البرنامج بعده، وعملوا إيه بعده.
 *   الأرقام من workflow «owner-reminders» في n8n (قراءة بس). الملف ده بيعرض بس، مابيبعتش حاجة.
 */
(() => {
'use strict';
const D = window.TMD;
if (!D) { console.error('reminders.js لازم يتحمّل بعد index.html'); return; }
const { $, esc, nf, ago, call, errBox, src } = D;
const CFG = window.TM_DASH_CONFIG || {};
const EP = CFG.REMINDERS_ENDPOINT || String(CFG.ENDPOINT || '').replace(/owner-dashboard$/, 'owner-reminders');

// كل نوع تذكير: اسمه، بيتبعت لمين، والخطوة اللي بنعدّها «استجاب»
const KINDS = {
    nudge_no_student: { sys: 'owner-nudges', icon: '👤', name: 'أول طالب', who: 'فعّلوا الإشعارات وعدّى يوم ولسه ماضافوش طالب', goal: 'ضاف طالب' },
    nudge_no_schedule: { sys: 'owner-nudges', icon: '🗓️', name: 'أول ميعاد', who: 'ضافوا أول طالب ولسه ماحددوش ميعاد ولا سجّلوا حصة', goal: 'حدد ميعاد أو سجّل حصة' },
    nudge_no_lesson: { sys: 'owner-nudges', icon: '▶️', name: 'أول حصة', who: 'حددوا ميعاد ولسه ماسجّلوش ولا حصة', goal: 'سجّل حصة' },
    nudge_community: { sys: 'owner-nudges', icon: '🤝', name: 'جروب الواتساب', who: 'نشطين آخر 7 أيام ولسه ماانضموش للجروب (مرة في الأسبوع)', goal: 'داس على لينك الجروب' },
    step_trial: { sys: 'step-nudges', icon: '🧪', name: 'حصة حقيقية', who: 'كل حصصهم اتسجلت في أول ساعة من التسجيل (تجريبية)', goal: 'سجّل حصة جديدة' },
    step_second: { sys: 'step-nudges', icon: '🔁', name: 'تاني يوم حصص', who: 'سجّلوا حصص في يوم واحد بس وعدّى يومين', goal: 'سجّل حصة جديدة' },
    step_report: { sys: 'step-nudges', icon: '📨', name: 'أول تقرير', who: 'بيسجّلوا حصص ولسه مابعتوش ولا تقرير لولي الأمر', goal: 'بعت تقرير' },
    step_pay: { sys: 'step-nudges', icon: '💳', name: 'الاشتراك', who: 'سجّلوا حصص في 4 أيام أو أكتر وآخر حصة من أقل من أسبوعين ولسه مادفعوش', goal: 'دفع' }
};
const ORDER = Object.keys(KINDS);
const SYS = {
    'owner-nudges': 'كل ساعة (دقيقة 20)، من 1 الضهر لـ 9 بليل بتوقيت كل مدرس: تذكير واحد في اليوم بالكتير، 14 بالكتير لكل خطوة و8 للجروب. بيقف لوحده أول ما المدرس يعمل الخطوة.',
    'step-nudges': 'كل ساعة (دقيقة 50)، من 1 الضهر لـ 9 بليل بتوقيت كل مدرس: 4 بالكتير لكل نوع (3 للاشتراك)، و42 ساعة على الأقل بين تذكيرين من نفس النوع، ومش في نفس يوم أي تذكير تاني. بيقف لوحده أول ما المدرس يعدّي الخطوة.'
};
const kindOf = (s) => KINDS[s] || { sys: '', icon: '🔔', name: s || 'تذكير', who: '', goal: 'الخطوة' };

const st = document.createElement('style');
st.textContent = `
.rm-k{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin:10px 0 4px}
.rm-k .card{padding:12px 14px}.rm-k .num{font-size:26px}
.rm-d{margin-top:10px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
.rm-d>summary{cursor:pointer;padding:10px 14px;font-weight:700;font-size:14px;list-style:none;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.rm-d>summary::-webkit-details-marker{display:none}
.rm-d>summary::after{content:'▾';margin-inline-start:auto;color:var(--ink3)}
.rm-d[open]>summary::after{content:'▴'}
.rm-d .bd{padding:0 14px 12px}
.rm-d .who{color:var(--ink2);font-size:13px;margin:0 0 8px;line-height:1.7}
.rm-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.rm-msg{padding:8px 0;border-bottom:1px solid var(--soft);font-size:13.5px}
.rm-msg:last-child{border-bottom:0}
.rm-msg b{display:block}.rm-msg span{color:var(--ink2);display:block;line-height:1.7}
.rm-msg small{color:var(--ink3)}
.rm-t td.num,.rm-t th.num{text-align:center}
.rm-ok{color:var(--good);font-weight:700}.rm-no{color:var(--ink3)}
@media (max-width:600px){.rm-k{grid-template-columns:repeat(2,minmax(0,1fr))}.rm-k .num{font-size:22px}.rm-t th,.rm-t td{padding:7px 5px;font-size:12px}}`;
document.head.appendChild(st);

let cache = null; let cacheDays = null; let loading = null;
const pct = (a, b) => (Number(b) ? `${nf(Math.round((Number(a) || 0) * 100 / Number(b)))}٪` : '—');
const day = (d) => new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('ar-EG', { weekday: 'short', day: 'numeric', month: 'short' });
const when = (t) => t ? new Date(t).toLocaleString('ar-EG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
const hrs = (a, b) => { if (!a || !b) return ''; const h = (new Date(b) - new Date(a)) / 3600000; return h < 1 ? `بعد ${nf(Math.max(1, Math.round(h * 60)))} د` : `بعد ${nf(Math.round(h))} س`; };
const kpi = (label, value, hint, cls = '') => `<div class="card kpi ${cls}"><div class="lbl">${label}</div><div class="num">${typeof value === 'string' ? value : nf(value)}</div>${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;

function kindBlock(k) {
    const m = kindOf(k.src);
    const acts = [
        ['👤 ضاف طالب', k.a_student], ['🗓️ حدد ميعاد', k.a_sched], ['▶️ سجّل حصة', k.a_lesson], ['📨 بعت تقرير', k.a_report],
        ['💳 فتح صفحة الاشتراك', k.a_subpage], ['✅ دفع', k.a_paid], ['🤝 داس على الجروب', k.a_group]
    ].filter(([, v]) => Number(v) > 0);
    return `<details class="rm-d"><summary>${m.icon} ${esc(m.name)} <span class="tag mute">${esc(m.sys)}</span>
            <span class="tag info">${nf(k.sent)} اتبعت</span><span class="tag ${Number(k.done) ? 'good' : 'mute'}">${nf(k.done)} عملوا الخطوة (${pct(k.done, k.sent)})</span></summary>
        <div class="bd"><p class="who">بيتبعت لـ: ${esc(m.who)}.<br>«عمل الخطوة» = ${esc(m.goal)} خلال ${k.src === 'step_pay' ? '7 أيام' : '72 ساعة'} بعد التذكير.</p>
        <div class="rm-k">
            ${kpi('📨 اتبعت', k.sent, `لـ ${nf(k.teachers)} مدرس · النهارده ${nf(k.today)}`)}
            ${kpi('📱 على الموبايل', k.push, `🔔 في الجرس بس: ${nf(k.bell_only)}`)}
            ${kpi('👁️ اتقرا في الجرس', k.read, pct(k.read, k.sent))}
            ${kpi('🚪 فتحوا البرنامج بعده', k.opened, `خلال 24 ساعة (${pct(k.opened, k.sent)}) · ${nf(k.opened3h)} في أول 3 ساعات${k.open_h != null ? ` · متوسط ${nf(k.open_h)} س` : ''}`)}
            ${kpi('📱 فتحوا من اللي وصلهم موبايل', k.push_opened, pct(k.push_opened, k.push))}
            ${kpi('🔔 فتحوا من اللي في الجرس بس', k.bell_opened, pct(k.bell_opened, k.bell_only))}
            ${kpi('✅ عملوا الخطوة', k.done, `${nf(k.done_teachers)} مدرس · ${pct(k.done, k.sent)}`, Number(k.done) ? '' : 'attn')}
        </div>
        <div class="sub" style="margin:10px 0 0">عملوا إيه كمان بعده (خلال 72 ساعة):</div>
        <div class="rm-acts">${acts.length ? acts.map(([l, v]) => `<span class="tag info">${l}: ${nf(v)}</span>`).join('') : '<span class="tag mute">لسه ولا حاجة</span>'}</div>
        <p class="sub" style="margin:8px 0 0">أول تذكير ${esc(when(k.first_at))} · آخر تذكير ${esc(ago(k.last_at))}</p></div></details>`;
}

function html(r) {
    const T = r.totals || {}; const K = r.kinds || []; const Dl = r.daily || []; const M = r.messages || []; const R = r.recent || [];
    const byKind = Object.fromEntries(K.map((k) => [k.src, k]));
    const kinds = [...ORDER.filter((s) => byKind[s]), ...K.map((k) => k.src).filter((s) => !KINDS[s])];
    const days = [...new Set(Dl.map((x) => String(x.d).slice(0, 10)))];
    const cell = (d, s) => { const x = Dl.find((y) => String(y.d).slice(0, 10) === d && y.src === s); return x ? `${nf(x.sent)} / ${nf(x.opened)} / ${nf(x.done)}` : '<span class="rm-no">—</span>'; };
    const waiting = ORDER.filter((s) => !byKind[s]).map((s) => `${KINDS[s].icon} ${KINDS[s].name}`);
    return `<div class="card"><div class="section-title" style="margin-top:0"><h2>🤖 التذكيرات التلقائية</h2><p>آخر ${nf(r.days)} يوم · اتحدّث ${esc(ago(r.generated_at))}</p></div>
        <div class="note" style="margin:0 0 6px">كل التذكيرات اللي بتتبعت لوحدها للمدرسين في مكان واحد.<br>
            <b>owner-nudges</b>: ${esc(SYS['owner-nudges'])}<br><b>step-nudges</b>: ${esc(SYS['step-nudges'])}<br>
            <small>📱 «على الموبايل» = الإشعارات شغالة عند المدرس دلوقتي، والباقي بيشوفوه في الجرس بس لما يفتحوا البرنامج. «فتحوا» = فتحوا البرنامج خلال 24 ساعة بعد التذكير (مش لازم من التذكير نفسه). «اتقرا» بيتعلّم لما يدوس عليه من الجرس.</small></div>
        <div class="rm-k">
            ${kpi('📨 اتبعت', T.sent, `لـ ${nf(T.teachers)} مدرس · النهارده ${nf(T.today)}`)}
            ${kpi('📱 على الموبايل', T.push, `${pct(T.push, T.sent)} · الباقي في الجرس بس`)}
            ${kpi('👁️ اتقرا في الجرس', T.read, pct(T.read, T.sent))}
            ${kpi('🚪 فتحوا البرنامج بعده', T.opened, `خلال 24 ساعة · ${pct(T.opened, T.sent)}`)}
            ${kpi('✅ عملوا الخطوة المطلوبة', T.done, `${nf(T.done_teachers)} مدرس · ${pct(T.done, T.sent)}`, Number(T.sent) && !Number(T.done) ? 'attn' : '')}
        </div>
        ${kinds.length ? `<div class="table-wrap" style="margin-top:10px"><table class="rm-t"><thead><tr><th>التذكير</th><th class="num">اتبعت</th><th class="num">📱 / 🔔</th><th class="num">اتقرا</th><th class="num">فتحوا</th><th class="num">عملوا الخطوة</th><th>آخر مرة</th></tr></thead><tbody>
            ${kinds.map((s) => { const k = byKind[s]; const m = kindOf(s); return `<tr><td>${m.icon} ${esc(m.name)}</td><td class="num">${nf(k.sent)}</td><td class="num">${nf(k.push)} / ${nf(k.bell_only)}</td><td class="num">${nf(k.read)}</td><td class="num">${nf(k.opened)} <small>(${pct(k.opened, k.sent)})</small></td><td class="num">${nf(k.done)} <small>(${pct(k.done, k.sent)})</small></td><td>${esc(ago(k.last_at))}</td></tr>`; }).join('')}
            </tbody></table></div>` : '<div class="empty">لسه مااتبعتش تذكيرات تلقائية في الفترة دي.</div>'}
        ${waiting.length ? `<p class="sub" style="margin:8px 0 0">لسه مااتبعتش في الفترة دي: ${waiting.map(esc).join(' · ')}</p>` : ''}
    </div>
    ${kinds.length ? `<div class="section-title"><h2 style="font-size:16px">📋 كل تذكير بالتفصيل</h2><p>دوسي على أي تذكير تشوفي أرقامه</p></div>${kinds.map((s) => kindBlock(byKind[s])).join('')}` : ''}
    ${days.length ? `<div class="section-title"><h2 style="font-size:16px">📅 يوم بيوم</h2><p>اتبعت / فتحوا البرنامج / عملوا الخطوة</p></div>
        <div class="table-wrap"><table class="rm-t"><thead><tr><th>اليوم</th>${kinds.map((s) => `<th class="num">${kindOf(s).icon} ${esc(kindOf(s).name)}</th>`).join('')}</tr></thead><tbody>
        ${days.map((d) => `<tr><td>${esc(day(d))}</td>${kinds.map((s) => `<td class="num">${cell(d, s)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
    <details class="rm-d"><summary>💬 الرسايل اللي اتبعتت <span class="tag mute">${nf(M.length)}</span></summary><div class="bd">
        ${M.length ? M.map((m) => `<div class="rm-msg"><b>${esc(m.title)}</b><span>${esc(m.body)}</span><small>${kindOf(m.src).icon} ${esc(kindOf(m.src).name)} · اتبعتت ${nf(m.sent)} · اتقرت ${nf(m.read)} · فتحوا بعدها ${nf(m.opened)} · عملوا الخطوة ${nf(m.done)} · آخر مرة ${esc(ago(m.last_at))}</small></div>`).join('') : '<div class="empty" style="padding:12px">هتظهر هنا أول ما التذكيرات تبدأ.</div>'}
    </div></details>
    <details class="rm-d"><summary>🧾 آخر التذكيرات واحد واحد <span class="tag mute">${nf(R.length)}</span></summary><div class="bd">
        ${R.length ? `<div class="table-wrap" style="max-height:420px"><table class="rm-t"><thead><tr><th>إمتى</th><th>المدرس</th><th>التذكير</th><th class="num">وصل</th><th class="num">اتقرا</th><th class="num">فتح البرنامج</th><th class="num">عمل الخطوة</th></tr></thead><tbody>
        ${R.map((x) => `<tr><td>${esc(when(x.at))}</td><td>${esc(String(x.name || 'مدرس').slice(0, 28))}</td><td title="${esc(x.title)}">${kindOf(x.src).icon} ${esc(kindOf(x.src).name)}</td>
            <td class="num">${x.push ? '📱' : '🔔'}</td><td class="num">${x.read ? '<span class="rm-ok">✓</span>' : '<span class="rm-no">—</span>'}</td>
            <td class="num">${x.opened_at ? `<span class="rm-ok">✓</span> <small>${esc(hrs(x.at, x.opened_at))}</small>` : '<span class="rm-no">—</span>'}</td>
            <td class="num">${x.done_at ? `<span class="rm-ok">✓</span> <small>${esc(hrs(x.at, x.done_at))}</small>` : '<span class="rm-no">—</span>'}</td></tr>`).join('')}
        </tbody></table></div>` : '<div class="empty" style="padding:12px">مفيش.</div>'}
    </div></details>
    ${src ? src('workflow <code>owner-reminders</code>: من notifications (اللي لينكها فيه src=nudge_ أو src=step_) و app_events و students و schedules و lessons و group_sessions و subscription_payments (قراءة بس)') : ''}`;
}

async function show(force = false) {
    const box = $('#p-reminders');
    if (!box) return;
    const days = Math.min(30, Number(($('#range') || {}).value) || 14);
    if (force || cacheDays !== days) cache = null;
    if (!cache) {
        box.innerHTML = '<div class="card"><div class="loading">جاري تحميل التذكيرات…</div></div>';
        try { cache = await (loading || (loading = call('reminders', { days }, EP))); cacheDays = days; }
        catch (e) {
            if (!box.isConnected) return;
            box.innerHTML = e.message === 'AUTH' ? '' : errBox(/404/.test(e.message) ? 'workflow «owner-reminders» مش متفعّل في n8n.' : e.message);
            return;
        } finally { loading = null; }
    }
    box.innerHTML = html(cache);
}

window.TMReminders = { show, reset() { cache = null; cacheDays = null; } };
})();
