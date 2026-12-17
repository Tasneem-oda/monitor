/**
 * academies.js — v59: تبويب «🏫 الأكاديميات» — تحكم كامل
 *  - ملخص: مفعّلة / في انتظار التفعيل / قربت تخلص / خلصت / زيادة عن عدد المدرسين المتفق عليه / دخل الشهر
 *  - فلترة وبحث
 *  - لكل أكاديمية: تسجيل دفعة (بتفعّل أو تجدّد وتحدد عدد المدرسين) — أيام مجانية — تعديل التاريخ والعدد والسعر والاسم
 *    — قفل/إعادة فتح — الأعضاء (تغيير الدور، إخراج، نقل الملكية) — الدعوات — سجل الدفعات (إلغاء دفعة) — سجل كل اللي حصل
 *    — تنبيه لصاحب الأكاديمية
 * كل ده بيكلّم workflow "academy" (أوامر admin_*) والصلاحية بتتأكد في القاعدة (tm_is_admin).
 */
(() => {
'use strict';
const D = window.TMD;
if (!D) return;
const { $, esc, nf, call, toast, errBox, waLink } = D;
const CFG = window.TM_DASH_CONFIG || {};
const EP = CFG.ACADEMY_ENDPOINT || 'https://vmi3639126.contaboserver.net/webhook/academy';
const DAY = 86400000;
const A = { list: null, rev: { month: 0, all: 0 }, filter: 'all', q: '' };
const ROLE = { owner: 'صاحبها', supervisor: 'مشرف', viewer: 'مشرف متابعة', teacher: 'مدرس' };
const METHODS = ['فودافون كاش', 'إنستاباي', 'تحويل بنكي', 'كاش', 'أخرى'];
const LOG = {
    created: 'اتعملت', joined: 'عضو انضم', member_left: 'عضو خرج', invite: 'دعوة جديدة', settings: 'الإعدادات اتغيّرت', member_update: 'تعديل عضو',
    student_create: 'طالب جديد', student_assign: 'نقل طالب', student_share: 'نسبة مدرس لطالب', billing_set: 'حساب طالب', payment: 'دفعة طالب', payment_void: 'إلغاء دفعة طالب',
    payout: 'دفع لمدرس', payout_void: 'إلغاء دفع لمدرس', teacher_received: 'مدرس سجّل إنه استلم', teacher_claim: 'مدرس طالب بمبلغ',
    admin_set: '🛠 الإدارة عدّلت', admin_pay: '🛠 الإدارة سجّلت دفعة اشتراك', admin_pay_void: '🛠 الإدارة ألغت دفعة', admin_member_role: '🛠 الإدارة غيّرت دور عضو',
    admin_transfer_owner: '🛠 الإدارة نقلت الملكية', admin_invites_revoke: '🛠 الإدارة ألغت الدعوات', admin_notify: '🛠 الإدارة بعتت تنبيه'
};
const api = (action, extra) => call(action, { action, ...(extra || {}) }, EP);
const panel = () => $('#p-academies');
const money = (n) => `${nf(Math.round(Number(n || 0)))} ج`;
const dLong = (t) => t ? new Date(t).toLocaleDateString('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long', year: 'numeric' }) : '—';
const dShort = (t) => t ? new Date(t).toLocaleDateString('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short' }) : '—';
const daysLeft = (t) => t ? Math.ceil((new Date(t).getTime() - Date.now()) / DAY) : null;
const errMsg = (e) => (e && e.message && e.message !== 'AUTH' ? e.message : '');
const waOwner = (o, text) => o && o.phone ? (waLink ? waLink(o.phone, text) : `https://wa.me/${String(o.phone).replace(/\D/g, '').replace(/^0/, '20')}?text=${encodeURIComponent(text || '')}`) : '';

/** حالة الأكاديمية (للتصنيف والألوان) */
function stateOf(a) {
    const dl = daysLeft(a.paid_until);
    const over = a.seats != null && Number(a.teachers) > Number(a.seats);
    let st;
    if (a.status === 'closed') st = ['closed', 'مقفولة', 'mute'];
    else if (a.status === 'pending' || !a.paid_until) st = ['pending', 'في انتظار التفعيل', 'info'];
    else if (dl <= 0) st = ['expired', 'خلصت', 'bad'];
    else if (dl <= 7) st = ['soon', `باقي ${nf(dl)} يوم`, 'warn'];
    else st = ['active', 'مفعّلة', 'good'];
    return { key: st[0], label: st[1], cls: st[2], dl, over };
}

async function load() {
    const d = await api('admin_list');
    A.list = d.academies || [];
    A.rev = { month: d.revenue_month || 0, all: d.revenue_all || 0 };
    const n = A.list.filter((a) => { const s = stateOf(a); return s.key === 'pending' || s.over || s.key === 'soon' || s.key === 'expired'; }).length;
    const el = $('#cnt-acad'); if (el) { el.hidden = !n; el.textContent = nf(n); }
}

function render() {
    const root = panel(); if (!root) return;
    if (!A.list) { root.innerHTML = '<div class="loading">جاري التحميل…</div>'; return; }
    const S = A.list.map((a) => ({ a, s: stateOf(a) }));
    const cnt = (k) => S.filter((x) => (k === 'over' ? x.s.over : x.s.key === k)).length;
    const tiles = [
        { k: 'all', lbl: 'كل الأكاديميات', num: A.list.length, hint: `${nf(S.reduce((t, x) => t + Number(x.a.teachers || 0), 0))} مدرس · ${nf(S.reduce((t, x) => t + Number(x.a.students || 0), 0))} طالب` },
        { k: 'active', lbl: 'مفعّلة', num: cnt('active') + cnt('soon') },
        { k: 'pending', lbl: 'في انتظار التفعيل', num: cnt('pending'), cls: cnt('pending') ? 'attn' : '' },
        { k: 'soon', lbl: 'قربت تخلص (٧ أيام)', num: cnt('soon'), cls: cnt('soon') ? 'attn' : '' },
        { k: 'expired', lbl: 'خلصت', num: cnt('expired'), cls: cnt('expired') ? 'alert' : '' },
        { k: 'over', lbl: 'مدرسين أكتر من المتفق', num: cnt('over'), cls: cnt('over') ? 'alert' : '' },
        { k: null, lbl: 'دخل الأكاديميات الشهر ده', num: money(A.rev.month), hint: `من الأول: ${money(A.rev.all)}` }
    ];
    const q = A.q.trim().toLowerCase();
    const rows = S.filter((x) => {
        if (A.filter === 'over' ? !x.s.over : (A.filter !== 'all' && (A.filter === 'active' ? !['active', 'soon'].includes(x.s.key) : x.s.key !== A.filter))) return false;
        if (!q) return true;
        const o = x.a.owner || {};
        return [x.a.name, o.name, o.phone, o.email].some((v) => String(v || '').toLowerCase().includes(q));
    });
    root.innerHTML = `
        <div class="grid g-kpi">${tiles.map((t) => `<div class="card kpi ${t.cls || ''}" ${t.k ? `data-af="${t.k}" style="cursor:pointer"` : ''}>
            <div class="lbl">${esc(t.lbl)}</div><div class="num">${typeof t.num === 'number' ? nf(t.num) : esc(t.num)}</div>${t.hint ? `<div class="hint">${esc(t.hint)}</div>` : ''}</div>`).join('')}</div>
        <div class="ac-tools">
            <div class="ac-chips">${[['all', 'الكل'], ['pending', 'في انتظار'], ['active', 'مفعّلة'], ['soon', 'قربت تخلص'], ['expired', 'خلصت'], ['over', 'زيادة في العدد'], ['closed', 'مقفولة']]
                .map(([k, t]) => `<button type="button" class="chip ${A.filter === k ? 'active' : ''}" data-af="${k}">${t}<span class="c">${nf(k === 'all' ? A.list.length : k === 'active' ? cnt('active') + cnt('soon') : cnt(k))}</span></button>`).join('')}</div>
            <input type="search" id="ac-q" placeholder="دوّري باسم الأكاديمية أو صاحبها أو رقمه" value="${esc(A.q)}" aria-label="بحث">
        </div>
        ${!A.list.length ? '<div class="card"><p>لسه مفيش أكاديميات. أي مدرس يقدر يعمل أكاديمية من الإعدادات ← الأكاديميات، وهتظهر هنا.</p></div>'
          : !rows.length ? '<div class="empty">مفيش أكاديميات بالفلتر ده</div>'
          : `<div class="ac-list">${rows.map(({ a, s }) => {
            const o = a.owner || {};
            return `<div class="card ac-card" data-id="${esc(a.id)}">
                <div class="ac-head"><b>${esc(a.name)}</b><span class="tag ${s.cls}">${esc(s.label)}</span>${s.over ? `<span class="tag bad">${nf(a.teachers)} مدرس من ${nf(a.seats)}</span>` : ''}</div>
                <p class="muted">صاحبها: ${esc(o.name || '—')}${o.phone ? ` · <span dir="ltr">${esc(o.phone)}</span>` : ''}</p>
                <div class="ac-facts">
                    <span>👩‍🏫 <b>${nf(a.teachers)}</b>${a.seats ? ` من ${nf(a.seats)}` : ''} مدرس</span>
                    <span>🧑‍💼 ${nf(a.supervisors)} مشرف</span>
                    <span>🎓 ${nf(a.students)} طالب</span>
                    <span>📅 ${a.paid_until ? `لحد ${esc(dShort(a.paid_until))}` : 'مش متفعّلة'}</span>
                    <span>💰 ${money(a.paid_total)}</span>
                    ${a.last_active ? `<span>🟢 آخر نشاط ${esc(dShort(a.last_active))}</span>` : '<span class="muted">مفيش نشاط من ٣٠ يوم</span>'}
                </div>
                ${a.admin_note ? `<p class="ac-note">📝 ${esc(a.admin_note)}</p>` : ''}
                <div class="ac-act"><button type="button" class="btn solid sm" data-open>تفاصيل وتحكم</button>
                    ${o.phone ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(waOwner(o, `السلام عليكم ${o.name || ''}، بخصوص أكاديمية «${a.name}» على Teachers Manager`))}">واتساب</a>` : ''}</div>
            </div>`;
        }).join('')}</div>`}`;
    root.querySelectorAll('[data-af]').forEach((b) => { b.onclick = () => { A.filter = b.dataset.af; render(); }; });
    const qi = $('#ac-q');
    qi.oninput = () => { A.q = qi.value; const pos = qi.selectionStart; render(); const n = $('#ac-q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* */ } };
    root.querySelectorAll('.ac-card').forEach((c) => { c.querySelector('[data-open]').onclick = () => openAcademy(c.dataset.id); });
}

/* ===== درج الأكاديمية ===== */
let drawerKey = null;
function mount(title) {
    const root = $('#drawer-root');
    root.innerHTML = `<div class="drawer-bg" data-close></div><aside class="drawer ac-drawer" role="dialog" aria-label="${esc(title)}">
        <div class="drawer-head"><h2>${esc(title)}</h2><button data-close aria-label="إغلاق">✕</button></div>
        <div class="drawer-body" id="ac-body"><div class="loading">جاري التحميل…</div></div></aside>`;
    const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', drawerKey); drawerKey = null; };
    if (drawerKey) document.removeEventListener('keydown', drawerKey);
    drawerKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', drawerKey);
    root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    return $('#ac-body');
}
async function act(btn, fn, okMsg) {
    if (btn) btn.disabled = true;
    try { await fn(); if (okMsg) toast(okMsg); return true; } catch (e) { const m = errMsg(e); if (m) toast(m, 'bad'); return false; } finally { if (btn) btn.disabled = false; }
}
async function refreshAll(id) { await load().catch(() => {}); render(); if (id) openAcademy(id, true); }

async function openAcademy(id, keepScroll = false) {
    const prev = keepScroll && $('.ac-drawer') ? $('.ac-drawer').scrollTop : 0;
    const a0 = (A.list || []).find((x) => x.id === id) || {};
    const body = keepScroll && $('#ac-body') ? $('#ac-body') : mount(a0.name || 'أكاديمية');
    let d;
    try { d = await api('admin_get', { academy_id: id }); } catch (e) { body.innerHTML = errBox(errMsg(e) || 'حصلت مشكلة'); return; }
    const a = d.academy; const o = a.owner || {};
    const members = d.members || [];
    const active = members.filter((m) => m.status === 'active');
    const teachers = active.filter((m) => m.role === 'teacher' || m.role === 'owner').length;
    const s = stateOf({ ...a, teachers });
    const price = Number(a.price_per_teacher) || 0;
    const seatsDefault = Math.max(teachers, Number(a.seats) || 0, 1);
    const fromDate = Math.max(Date.now(), a.paid_until ? new Date(a.paid_until).getTime() : 0);
    const dateInput = (t) => t ? new Date(new Date(t).getTime() + 2 * 3600000).toISOString().slice(0, 10) : '';
    body.innerHTML = `
        <div class="card">
            <div class="ac-head"><b>${esc(a.name)}</b><span class="tag ${s.cls}">${esc(s.label)}</span></div>
            <div class="ac-facts">
                <span>📅 ${a.paid_until ? `متفعّلة لحد <b>${esc(dLong(a.paid_until))}</b>` : 'لسه ماتفعّلتش'}</span>
                <span>👩‍🏫 <b>${nf(teachers)}</b> مدرس${a.seats ? ` من <b>${nf(a.seats)}</b> متفق عليهم` : ''}</span>
                <span>🧑‍💼 ${nf(active.length - teachers)} مشرف</span>
                <span>🎓 ${nf(d.students.total)} طالب (${nf(d.students.active)} نشط${d.students.pool ? ` · ${nf(d.students.pool)} من غير مدرس` : ''})</span>
                <span>💰 اتدفع لحد دلوقتي ${money((d.payments || []).filter((p) => !p.voided_at).reduce((t, p) => t + Number(p.amount), 0))}</span>
                <span>🗓 اتعملت ${esc(dLong(a.created_at))}</span>
            </div>
            <p class="muted">صاحبها: <b>${esc(o.name || '—')}</b>${o.phone ? ` · <span dir="ltr">${esc(o.phone)}</span>` : ''}${o.email ? ` · <span dir="ltr">${esc(o.email)}</span>` : ''}</p>
            <div class="ac-act">${o.phone ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(waOwner(o, `السلام عليكم ${o.name || ''}، بخصوص أكاديمية «${a.name}» على Teachers Manager`))}">واتساب لصاحبها</a>` : ''}
                <button type="button" class="btn sm" data-notify>تنبيه في البرنامج</button></div>
        </div>
        ${s.over ? `<div class="card ac-over">
            <h3>⚠️ عدد المدرسين (${nf(teachers)}) أكتر من المتفق عليه (${nf(a.seats)})</h3>
            <p class="sub">ده حصل لأنك قلّلتي العدد بعد ما انضموا. المدرسين الجداد مش هيقدروا ينضموا لحد ما العدد يزيد أو حد يخرج.</p>
            <div class="ac-act">
                <button type="button" class="btn solid sm" data-seats-fix="${teachers}">زوّدي العدد لـ ${nf(teachers)} من غير دفع</button>
                <button type="button" class="btn sm" data-pay-diff="${teachers}">سجّلي دفعة بالعدد الجديد</button>
                <button type="button" class="btn sm" data-notify-over>نبّهي صاحبها</button>
                ${o.phone ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(waOwner(o, `السلام عليكم ${o.name || ''}، أكاديمية «${a.name}» فيها دلوقتي ${teachers} مدرس والاشتراك متفق عليه لـ ${a.seats}. نزوّد العدد في الاشتراك؟`))}">واتساب</a>` : ''}
            </div></div>` : ''}
        <form class="card ac-pay" id="ac-pay">
            <h3>💳 سجّلي دفعة ${a.status === 'active' && s.dl > 0 ? '(تجديد)' : '(تفعيل)'}</h3>
            <p class="sub">الدفعة بتفعّل الأكاديمية وكل مدرسينها لحد التاريخ الجديد${s.dl > 0 ? ' — والمدة بتتحسب من آخر تاريخ لأنها لسه مخلصتش' : ''}.</p>
            <div class="ac-form">
                <label>المدة<select name="months"><option value="1">شهر</option><option value="3">3 شهور</option><option value="6">6 شهور</option><option value="12">سنة</option><option value="0">أيام بس</option></select></label>
                <label>أيام زيادة<input name="extra_days" type="number" min="0" max="3650" step="1" value="0"></label>
                <label>عدد المدرسين<input name="seats" type="number" min="1" max="1000" step="1" value="${seatsDefault}"></label>
                <label>سعر المدرس في الشهر<input name="price" type="number" min="0" step="any" value="${price || ''}" placeholder="مثلًا 150"></label>
                <label>المبلغ<input name="amount" type="number" min="0" step="any" required></label>
                <label>طريقة الدفع<select name="method">${METHODS.map((m) => `<option>${m}</option>`).join('')}</select></label>
                <label class="ac-wide">ملاحظة<input name="note" maxlength="300" placeholder="رقم العملية أو أي تفاصيل"></label>
            </div>
            <p class="ac-preview" id="ac-prev"></p>
            <div class="ac-act"><button type="submit" class="btn solid">تسجيل الدفعة والتفعيل</button>
                <button type="button" class="btn sm" data-free="7">+٧ أيام مجانًا</button><button type="button" class="btn sm" data-free="30">+شهر مجانًا</button></div>
        </form>
        <form class="card" id="ac-set">
            <h3>⚙️ تعديل مباشر</h3>
            <div class="ac-form">
                <label class="ac-wide">الاسم<input name="name" maxlength="80" value="${esc(a.name)}"></label>
                <label>عدد المدرسين المتفق عليه<input name="seats" type="number" min="1" max="1000" value="${esc(a.seats || '')}"></label>
                <label>متفعّلة لحد<input name="paid_until" type="date" value="${dateInput(a.paid_until)}"></label>
                <label>سعر المدرس في الشهر<input name="price_per_teacher" type="number" min="0" step="any" value="${esc(a.price_per_teacher ?? '')}"></label>
                <label class="ac-wide">ملاحظة ليكي (مش بتظهر لحد)<textarea name="admin_note" rows="2" maxlength="1000">${esc(a.admin_note || '')}</textarea></label>
            </div>
            <div class="ac-act"><button type="submit" class="btn solid sm">حفظ</button>
                ${a.status === 'closed' ? '<button type="button" class="btn sm" data-status="active">إعادة فتح الأكاديمية</button>' : '<button type="button" class="btn sm" data-status="closed">قفل الأكاديمية</button>'}
                ${a.status === 'active' ? '<button type="button" class="btn sm" data-status="pending">رجّعيها «في انتظار التفعيل»</button>' : ''}</div>
            <p class="sub">القفل بيمنع أي حد جديد ينضم. اشتراك المدرسين بيفضل لحد التاريخ اللي فوق — لو عايزة توقفيه دلوقتي غيّري التاريخ لإنهارده.</p>
        </form>
        <div class="card"><h3>👥 الأعضاء (${nf(active.length)})</h3>
            <div class="ac-members">${members.map((m) => `<div class="ac-mem ${m.status !== 'active' ? 'left' : ''}" data-m="${esc(m.id)}">
                <div class="ac-mem-h"><b>${esc(m.name || '—')}</b><span class="tag ${m.role === 'owner' ? 'info' : 'mute'}">${esc(ROLE[m.role] || m.role)}</span>${m.status !== 'active' ? `<span class="tag mute">خرج ${esc(dShort(m.left_at))}</span>` : ''}</div>
                <small class="muted">${m.phone ? `<span dir="ltr">${esc(m.phone)}</span> · ` : ''}${m.role === 'teacher' || m.role === 'owner' ? `${nf(m.students)} طالب · ${nf(m.lessons_month)} حصة الشهر ده · ` : ''}${m.last_active ? `آخر نشاط ${esc(dShort(m.last_active))}` : 'مفيش نشاط قريب'}${m.sub && m.sub.paid_until ? ` · اشتراكه لحد ${esc(dShort(m.sub.paid_until))}` : ''}</small>
                ${m.status === 'active' && m.role !== 'owner' ? `<div class="ac-act">
                    <select data-role aria-label="الدور">${['teacher', 'supervisor', 'viewer'].map((r) => `<option value="${r}" ${m.role === r ? 'selected' : ''}>${ROLE[r]}</option>`).join('')}</select>
                    <button type="button" class="btn sm" data-owner>خليه صاحبها</button>
                    <button type="button" class="btn sm" data-rm>إخراج</button></div>` : ''}
            </div>`).join('')}</div></div>
        <div class="card"><h3>🔗 الدعوات الشغالة (${nf(d.invites.length)})</h3>
            ${d.invites.length ? `<p class="sub">${d.invites.map((i) => `${esc(ROLE[i.role] || i.role)} لحد ${esc(dShort(i.expires_at))}`).join(' · ')}</p><button type="button" class="btn sm" data-revoke>إلغاء كل الدعوات</button>` : '<p class="sub">مفيش دعوات شغالة.</p>'}</div>
        <div class="card"><h3>🧾 دفعات الاشتراك</h3>
            ${d.payments.length ? `<div class="ac-pays">${d.payments.map((p) => `<div class="ac-payrow ${p.voided_at ? 'void' : ''}">
                <b>${money(p.amount)}</b><span>${p.months ? `${nf(p.months)} شهر` : ''}${p.days ? ` + ${nf(p.days)} يوم` : ''} · ${nf(p.seats || 0)} مدرس · ${esc(p.method || '')}</span>
                <small class="muted">${esc(dLong(p.at))} · لحد ${esc(dShort(p.until_after))}${p.note ? ` · ${esc(p.note)}` : ''}${p.voided_at ? ' · ملغية' : ''}</small>
                ${p.voided_at ? '' : `<button type="button" class="btn sm" data-void="${esc(p.id)}">إلغاء</button>`}</div>`).join('')}</div>` : '<p class="sub">لسه مفيش دفعات.</p>'}</div>
        <div class="card"><h3>📜 السجل</h3>
            <div class="ac-log">${(d.log || []).map((l) => `<div><b>${esc(LOG[l.action] || l.action)}</b> <small class="muted">${esc(dShort(l.at))}${l.actor ? ` · ${esc(l.actor)}` : ''}</small></div>`).join('') || '<p class="sub">فاضي.</p>'}</div></div>`;
    if (prev) $('.ac-drawer').scrollTop = prev;

    // الدفعة: المبلغ المقترح = عدد المدرسين × السعر × عدد الشهور
    const f = $('#ac-pay');
    let amountTouched = false;
    const preview = () => {
        const months = Number(f.months.value) || 0; const extra = Number(f.extra_days.value) || 0;
        const until = new Date(fromDate); until.setMonth(until.getMonth() + months); until.setDate(until.getDate() + extra);
        if (!amountTouched) { const pr = Number(f.price.value) || 0; f.amount.value = pr ? Math.round(pr * (Number(f.seats.value) || 0) * Math.max(months, 0)) : ''; }
        $('#ac-prev').innerHTML = months || extra ? `هتتفعّل لحد <b>${esc(dLong(until))}</b> لـ <b>${nf(Number(f.seats.value) || 0)}</b> مدرس${Number(f.seats.value) < teachers ? ` — <span class="bad">أقل من المدرسين الموجودين (${nf(teachers)})</span>` : ''}` : 'اختاري مدة أو أيام.';
    };
    ['months', 'extra_days', 'seats', 'price'].forEach((n) => f[n].addEventListener('input', preview));
    f.amount.addEventListener('input', () => { amountTouched = true; });
    preview();
    f.onsubmit = async (e) => {
        e.preventDefault();
        const months = Number(f.months.value) || 0; const extra = Number(f.extra_days.value) || 0;
        if (!months && !extra) return toast('اختاري مدة', 'bad');
        if (f.amount.value === '') return toast('اكتبي المبلغ', 'bad');
        if (!confirm(`تسجيل ${money(f.amount.value)} لـ«${a.name}» وتفعيلها؟`)) return;
        const btn = f.querySelector('[type=submit]');
        if (await act(btn, async () => {
            if (Number(f.price.value) !== Number(a.price_per_teacher || 0) && f.price.value !== '') await api('admin_set', { academy_id: a.id, price_per_teacher: f.price.value });
            await api('admin_pay', { academy_id: a.id, amount: f.amount.value, months, extra_days: extra, seats: f.seats.value, method: f.method.value, note: f.note.value.trim() });
        }, 'اتسجلت واتفعّلت ✅')) refreshAll(a.id);
    };
    body.querySelectorAll('[data-free]').forEach((b) => { b.onclick = async () => {
        const n = Number(b.dataset.free);
        if (!confirm(`إضافة ${n} يوم مجانًا لـ«${a.name}»؟`)) return;
        if (await act(b, () => api('admin_pay', { academy_id: a.id, amount: 0, months: 0, extra_days: n, method: 'مجاني', note: `+${n} يوم مجانًا` }), 'اتضافت الأيام')) refreshAll(a.id);
    }; });

    const fs = $('#ac-set');
    fs.onsubmit = async (e) => {
        e.preventDefault();
        const p = { academy_id: a.id, name: fs.name.value.trim(), seats: fs.seats.value, price_per_teacher: fs.price_per_teacher.value, admin_note: fs.admin_note.value };
        if (fs.paid_until.value !== dateInput(a.paid_until)) p.paid_until = fs.paid_until.value ? new Date(fs.paid_until.value + 'T23:59:00+02:00').toISOString() : '';
        if (Number(fs.seats.value) < teachers && !confirm(`العدد أقل من المدرسين الموجودين (${teachers}). محدش هيقدر ينضم لحد ما العدد يزيد. تكملي؟`)) return;
        if (await act(fs.querySelector('[type=submit]'), () => api('admin_set', p), 'اتحفظ')) refreshAll(a.id);
    };
    body.querySelectorAll('[data-status]').forEach((b) => { b.onclick = async () => {
        const st = b.dataset.status;
        const msg = st === 'closed' ? `قفل «${a.name}»؟ محدش جديد هيقدر ينضم.` : st === 'pending' ? 'ترجّعيها «في انتظار التفعيل»؟' : `إعادة فتح «${a.name}»؟`;
        if (!confirm(msg)) return;
        if (await act(b, () => api('admin_set', { academy_id: a.id, status: st }), 'اتعمل')) refreshAll(a.id);
    }; });
    const fix = body.querySelector('[data-seats-fix]');
    if (fix) fix.onclick = async () => { if (await act(fix, () => api('admin_set', { academy_id: a.id, seats: Number(fix.dataset.seatsFix) }), 'العدد اتعدّل')) refreshAll(a.id); };
    const diff = body.querySelector('[data-pay-diff]');
    if (diff) diff.onclick = () => { f.seats.value = diff.dataset.payDiff; preview(); f.scrollIntoView({ behavior: 'smooth', block: 'start' }); f.amount.focus(); };
    const notify = async (btn, text) => {
        const t = prompt('الرسالة اللي هتوصل لصاحب الأكاديمية في البرنامج:', text || '');
        if (!t || t.trim().length < 2) return;
        await act(btn, () => api('admin_notify', { academy_id: a.id, body: t.trim().slice(0, 300) }), 'التنبيه اتبعت');
    };
    body.querySelector('[data-notify]').onclick = (e) => notify(e.target, '');
    const no = body.querySelector('[data-notify-over]');
    if (no) no.onclick = (e) => notify(e.target, `أكاديمية «${a.name}» فيها دلوقتي ${teachers} مدرس والاشتراك متفق عليه لـ ${a.seats}. كلّمنا عشان نزوّد العدد في الاشتراك.`);

    body.querySelectorAll('.ac-mem[data-m]').forEach((row) => {
        const m = members.find((x) => x.id === row.dataset.m);
        const sel = row.querySelector('[data-role]');
        if (sel) sel.onchange = async () => {
            if (!confirm(`تغيير دور ${m.name} لـ«${ROLE[sel.value]}»؟`)) { sel.value = m.role; return; }
            if (await act(sel, () => api('admin_member_role', { member_id: m.id, role: sel.value }), 'الدور اتغيّر')) refreshAll(a.id); else sel.value = m.role;
        };
        const ow = row.querySelector('[data-owner]');
        if (ow) ow.onclick = async () => {
            if (!confirm(`${m.name} يبقى صاحب «${a.name}»؟ صاحبها الحالي هيبقى مشرف، وطلاب «من غير مدرس» هيتنقلوا للصاحب الجديد.`)) return;
            if (await act(ow, () => api('admin_transfer_owner', { academy_id: a.id, member_id: m.id }), 'الملكية اتنقلت')) refreshAll(a.id);
        };
        const rm = row.querySelector('[data-rm]');
        if (rm) rm.onclick = async () => {
            let onLeave = 'academy';
            if (m.role === 'teacher' && m.students) {
                const ans = prompt(`${m.name} معاه ${m.students} طالب.\nاكتبي 1: الطلاب يفضلوا مع الأكاديمية\nاكتبي 2: الطلاب يمشوا مع المدرس`, m.on_leave === 'teacher' ? '2' : '1');
                if (ans === null) return;
                onLeave = String(ans).trim() === '2' ? 'teacher' : 'academy';
            } else if (!confirm(`إخراج ${m.name} من «${a.name}»؟ اشتراكه هيرجع زي ما كان قبل ما ينضم.`)) return;
            if (await act(rm, () => api('admin_member_remove', { member_id: m.id, on_leave: onLeave }), 'اتعمل')) refreshAll(a.id);
        };
    });
    const rv = body.querySelector('[data-revoke]');
    if (rv) rv.onclick = async () => { if (confirm('إلغاء كل روابط الدعوة الشغالة؟')) { if (await act(rv, () => api('admin_invites_revoke', { academy_id: a.id }), 'الدعوات اتلغت')) refreshAll(a.id); } };
    body.querySelectorAll('[data-void]').forEach((b) => { b.onclick = async () => {
        if (!confirm('إلغاء الدفعة دي؟ (التاريخ مش هيرجع لوحده — لو محتاجة غيّريه من «تعديل مباشر»)')) return;
        if (await act(b, () => api('admin_pay_void', { id: b.dataset.void }), 'الدفعة اتلغت')) refreshAll(a.id);
    }; });
}

async function show() {
    if (!A.list) { render(); try { await load(); } catch (e) { if (e.message !== 'AUTH') panel().innerHTML = errBox(e.message); return; } }
    render();
}
window.TMAcademies = { show, reset: () => { A.list = null; }, open: openAcademy };
})();
