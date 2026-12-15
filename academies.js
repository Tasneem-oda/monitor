/**
 * academies.js — v58: تبويب «الأكاديميات» في لوحة المتابعة
 * تفعيل الأكاديمية (عدد المدرسين + المدة) — لما الأكاديمية تتفعّل كل مدرسينها حسابهم بيتفعّل معاها.
 * بيكلّم workflow "academy" (action admin_list / admin_set) — الصلاحية بتتأكد في القاعدة (tm_is_admin).
 */
(() => {
'use strict';
const D = window.TMD;
if (!D) return;
const { $, esc, nf, call, toast, errBox, waLink } = D;
const CFG = window.TM_DASH_CONFIG || {};
const EP = CFG.ACADEMY_ENDPOINT || 'https://vmi3639126.contaboserver.net/webhook/academy';
const ST = { pending: ['في انتظار التفعيل', 'info'], active: ['مفعّلة', 'good'], closed: ['مقفولة', 'mute'] };
const A = { list: null };
const dLong = (t) => t ? new Date(t).toLocaleDateString('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long', year: 'numeric' }) : '—';
const api = (action, extra) => call(action, { action, ...(extra || {}) }, EP);
const panel = () => $('#p-academies');

async function load() {
    const d = await api('admin_list');
    A.list = d.academies || [];
    const n = A.list.filter((a) => a.status === 'pending').length;
    const el = $('#cnt-acad'); if (el) { el.hidden = !n; el.textContent = nf(n); }
}
function addMonths(base, m) {
    const d = new Date(Math.max(Date.now(), base ? new Date(base).getTime() : 0));
    d.setMonth(d.getMonth() + m);
    return d.toISOString();
}
function render() {
    const root = panel(); if (!root) return;
    if (!A.list) { root.innerHTML = '<div class="loading">جاري التحميل…</div>'; return; }
    if (!A.list.length) { root.innerHTML = '<div class="card"><p>لسه مفيش أكاديميات. أي مدرس يقدر يعمل أكاديمية من الإعدادات ← الأكاديميات، وهتظهر هنا تفعّليها.</p></div>'; return; }
    root.innerHTML = `<div class="ac-list">${A.list.map((a) => {
        const st = ST[a.status] || [a.status, 'mute'];
        const exp = a.paid_until && new Date(a.paid_until) < new Date();
        const o = a.owner || {};
        return `<div class="card ac-card" data-id="${esc(a.id)}">
            <div class="ac-head"><b>${esc(a.name)}</b><span class="tag ${exp ? "bad" : st[1]}">${exp ? 'خلصت' : st[0]}</span></div>
            <p class="muted">صاحبها: ${esc(o.name || '—')}${o.phone ? ` · <a href="${esc(waLink ? waLink(o.phone) : 'https://wa.me/' + String(o.phone).replace(/\D/g, ''))}" target="_blank" rel="noopener" dir="ltr">${esc(o.phone)}</a>` : ''}${o.email ? ` · <span dir="ltr">${esc(o.email)}</span>` : ''}</p>
            <p>${nf(a.teachers)} مدرس${a.seats ? ` من ${nf(a.seats)}` : ''} · ${nf(a.members)} عضو · ${nf(a.students)} طالب · ${a.paid_until ? `لحد ${esc(dLong(a.paid_until))}` : 'مش متفعّلة'}</p>
            <div class="ac-form">
                <label>عدد المدرسين<input type="number" min="1" max="1000" step="1" data-seats value="${esc(a.seats || Math.max(a.teachers, 1))}"></label>
                <label>المدة<select data-months><option value="1">شهر</option><option value="6">6 شهور</option><option value="12">سنة</option><option value="0">بتاريخ معيّن</option></select></label>
                <label data-datewrap hidden>لحد<input type="date" data-date></label>
                <button type="button" class="btn solid" data-activate>${a.status === 'active' && !exp ? 'تمديد / تعديل' : 'تفعيل'}</button>
                ${a.status !== 'closed' ? '<button type="button" class="btn" data-close>قفل</button>' : ''}
            </div>
            <small class="muted">التمديد بيبدأ من آخر تاريخ تفعيل لو لسه مخلصش. كل مدرسين الأكاديمية حسابهم بيتفعّل لنفس التاريخ.</small>
        </div>`;
    }).join('')}</div>`;
    root.querySelectorAll('.ac-card').forEach((card) => {
        const a = A.list.find((x) => x.id === card.dataset.id);
        const sel = card.querySelector('[data-months]');
        sel.onchange = () => { card.querySelector('[data-datewrap]').hidden = sel.value !== '0'; };
        card.querySelector('[data-activate]').onclick = async (e) => {
            const seats = Number(card.querySelector('[data-seats]').value);
            if (!(seats >= 1)) return toast('اكتبي عدد المدرسين', 'bad');
            const m = Number(sel.value);
            let until;
            if (m) until = addMonths(a.status === 'active' ? a.paid_until : null, m);
            else {
                const v = card.querySelector('[data-date]').value;
                if (!v) return toast('اختاري التاريخ', 'bad');
                until = new Date(v + 'T23:59:00+02:00').toISOString();
            }
            if (!confirm(`تفعيل «${a.name}» لـ ${seats} مدرس لحد ${dLong(until)}؟`)) return;
            e.target.disabled = true;
            try { await api('admin_set', { academy_id: a.id, status: 'active', paid_until: until, seats }); toast('اتفعّلت ✅'); await load(); render(); }
            catch (x) { if (x.message !== 'AUTH') toast(x.message, 'bad'); }
            finally { e.target.disabled = false; }
        };
        const cl = card.querySelector('[data-close]');
        if (cl) cl.onclick = async () => {
            if (!confirm(`قفل «${a.name}»؟ المدرسين مش هيقدروا ينضموا ليها، والاشتراك مش هيتجدد.`)) return;
            try { await api('admin_set', { academy_id: a.id, status: 'closed' }); toast('اتقفلت'); await load(); render(); }
            catch (x) { if (x.message !== 'AUTH') toast(x.message, 'bad'); }
        };
    });
}
async function show() {
    if (!A.list) { render(); try { await load(); } catch (e) { if (e.message !== 'AUTH') panel().innerHTML = errBox(e.message); return; } }
    render();
}
window.TMAcademies = { show, reset: () => { A.list = null; } };
})();
