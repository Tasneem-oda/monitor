/**
 * payreq.js — v63 (+v64: تحويلات المحفظة اللي ماطابقتش، +v65: طلب من غير صورة): طلبات الدفع من جوه البرنامج (فودافون كاش / إنستاباي + صورة التحويل)
 * بيظهر أول تبويب "الاشتراكات"، و«وصل — فعّلي» بيفعّل الاشتراك بنفس billing_activate.
 * بيكلّم workflow "payment-request" ← دالة payment_request_api (DB_payment_requests.sql)
 */
(() => {
'use strict';
const D = window.TMD;
if (!D) { console.error('payreq.js لازم يتحمّل بعد index.html'); return; }
const { $, $$, esc, nf, call, toast, waLink, sb } = D;
const CFG = window.TM_DASH_CONFIG || {};
const PLANS = CFG.PLANS || {};
const METHOD = { vodafone_cash: 'فودافون كاش', instapay: 'إنستاباي' };
const REASONS = ['مالقيتش التحويل ده في المحفظة', 'المبلغ اللي وصل أقل من سعر الباقة', 'صورة التحويل مش واضحة'];
const planName = (p) => (PLANS[p] && PLANS[p].name) || p || '—';
const money = (v) => `${nf(Math.round(Number(v) * 100) / 100)} ج`;
const TZ = 'Africa/Cairo';
const dt = (t) => t ? new Date(t).toLocaleString('ar-EG', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); if (m < 60) return `من ${nf(m)} دقيقة`; const h = Math.round(m / 60); if (h < 24) return `من ${nf(h)} ساعة`; return `من ${nf(Math.round(h / 24))} يوم`; };

const P = { pending: null, recent: null, unmatched: null, wallet: null, lastSms: null, linkSel: {}, loading: null, err: null, open: {}, busy: {}, urls: {}, seen: null, done: {} };
const api = (action, extra) => call('payreq', { action, ...(extra || {}) }, CFG.PAYREQ_ENDPOINT);

async function load() {
    if (P.loading) return P.loading;
    P.loading = api('admin_list').then((r) => {
        const before = P.pending ? new Set(P.pending.map((x) => x.id)) : null;
        P.pending = r.pending || []; P.recent = r.recent || []; P.unmatched = r.unmatched || []; P.wallet = r.wallet_recent || []; P.lastSms = r.last_sms_at || null; P.err = null;
        badge();
        if (before) { const fresh = P.pending.filter((x) => !before.has(x.id)); if (fresh.length) toast(`💳 طلب دفع جديد من ${fresh[0].teacher ? fresh[0].teacher.name : 'مدرس'}`); }
    }).catch((e) => { P.err = e; throw e; }).finally(() => { P.loading = null; });
    return P.loading;
}
function badge() {
    const el = $('#cnt-payreq'); if (!el || !P.pending) return;
    const n = P.pending.length + (P.unmatched ? P.unmatched.length : 0); el.hidden = !n; el.textContent = nf(n);
    const base = document.title.replace(/^\(\d+\)\s*/, '');
    document.title = n ? `(${n}) ${base}` : base;
}
async function proofUrl(path) {
    if (P.urls[path] && P.urls[path].until > Date.now()) return P.urls[path].url;
    const { data, error } = await sb.storage.from('payment-proofs').createSignedUrl(path, 900);
    if (error || !data) throw error || new Error('no url');
    P.urls[path] = { url: data.signedUrl, until: Date.now() + 14 * 60 * 1000 };
    return data.signedUrl;
}

// ============================================================ الرسم
function card(r) {
    const t = r.teacher || {}; const st = r.sub || {};
    const f = P.open[r.id] || (P.open[r.id] = { amount: String(r.price), mode: null, reason: '', err: '' });
    const flags = [];
    if (Number(r.sender_other_teachers)) flags.push(`⚠️ الرقم ده اتبعت منه طلب لـ ${nf(r.sender_other_teachers)} مدرس تاني`);
    if (Number(r.rejected_before)) flags.push(`⚠️ اترفض له ${nf(r.rejected_before)} طلب قبل كده`);
    if (st.status === 'active' && st.paid_until && new Date(st.paid_until) > new Date()) flags.push(`ℹ️ مشترك أصلًا لحد ${new Date(st.paid_until).toLocaleDateString('ar-EG', { timeZone: TZ, day: 'numeric', month: 'long' })} (التفعيل هيتضاف بعدها)`);
    const busy = !!P.busy[r.id];
    return `<div class="pr-card" data-id="${esc(r.id)}">
        ${r.proof_path ? `<div class="pr-img" data-img="${esc(r.proof_path)}"><span class="loading" style="padding:0">الصورة…</span></div>`
            : '<div class="pr-img pr-noimg"><span>📵 من غير صورة<br><small>اتأكدي من المحفظة بالرقم/الاسم والمبلغ</small></span></div>'}
        <div class="pr-body">
            <div class="pr-top"><b>${esc(t.name || 'مدرس')}</b><span class="pr-ago">${ago(r.created_at)}</span></div>
            <div class="bl-meta"><span dir="ltr">${esc(t.email || '')}</span>${t.phone ? ` · <span dir="ltr">${esc(t.phone)}</span>` : ''}</div>
            <div class="pr-amt">${money(r.price)} <small>${esc(planName(r.plan))} · ${r.period === 'annual' ? 'سنوي' : 'شهري'}</small></div>
            <div class="pr-kv"><span>${esc(METHOD[r.method] || r.method)} من</span><b dir="ltr">${esc(r.sender)}</b><button class="linkbtn" type="button" data-cp="${esc(r.sender)}">نسخ</button></div>
            ${r.reference ? `<div class="pr-kv"><span>رقم العملية</span><b dir="ltr">${esc(r.reference)}</b><button class="linkbtn" type="button" data-cp="${esc(r.reference)}">نسخ</button></div>` : '<div class="pr-kv"><span>رقم العملية</span><span class="mute">ماكتبوش</span></div>'}
            ${flags.map((x) => `<div class="bl-warn">${esc(x)}</div>`).join('')}
            <div class="pr-check">قبل ما تفعّلي: افتحي ${esc(METHOD[r.method] || 'المحفظة')} واتأكدي إن فيه تحويل <b>${money(r.price)}</b> من <b dir="ltr">${esc(r.sender)}</b>.</div>
            ${f.err ? `<div class="err" style="margin:8px 0 0">${esc(f.err)}</div>` : ''}
            ${f.mode === 'reject' ? `<div class="pr-rej"><div class="bl-lbl" style="margin-top:8px">ليه مش واصل؟ (المدرس هيشوف السبب)</div>
                <div class="seg">${REASONS.map((x) => `<button type="button" data-reason="${esc(x)}" class="${f.reason === x ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>
                <input class="inp" data-reason-in type="text" maxlength="300" placeholder="أو اكتبي سبب تاني" value="${REASONS.includes(f.reason) ? '' : esc(f.reason)}" style="width:100%;margin-top:8px">
                <div class="bl-row" style="margin-top:10px"><button class="btn sm" type="button" data-cancel ${busy ? 'disabled' : ''}>رجوع</button>
                <button class="btn sm pr-no" type="button" data-reject-go ${busy ? 'disabled' : ''}>${busy ? 'جاري…' : 'ارفضي الطلب'}</button></div></div>`
            : `<div class="bl-row pr-acts">
                <label class="bl-inl">المبلغ اللي وصل <input class="inp" data-amount type="text" inputmode="decimal" value="${esc(f.amount)}" style="width:90px"></label>
                <button class="btn solid pr-yes" type="button" data-approve ${busy ? 'disabled' : ''}>${busy ? 'جاري التفعيل…' : '✓ وصل — فعّلي'}</button>
                <button class="btn pr-no-o" type="button" data-reject ${busy ? 'disabled' : ''}>✕ مش واصل</button></div>`}
        </div></div>`;
}
function doneRow(r) {
    const t = r.teacher || {};
    const res = P.done[r.id];
    const wa = res && r.status === 'approved' ? waLink(t.phone, `أهلًا يا ${String(t.name || '').split(' ')[0]} 🌷 وصلنا تحويلك واشتراكك في Teachers Manager اتفعّل ✅\nالباقة: ${planName(r.plan)}${res.paid_until ? `\nلحد: ${new Date(res.paid_until).toLocaleDateString('ar-EG', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' })}` : ''}\nشكرًا لثقتك 🙏`) : null;
    const tag = { approved: ['اتفعّل', 'good'], rejected: ['اترفض', 'bad'], cancelled: ['المدرس لغاه', 'mute'] }[r.status] || [r.status, 'mute'];
    return `<tr><td>${dt(r.reviewed_at || r.created_at)}</td><td><b>${esc(t.name || '')}</b></td><td>${esc(planName(r.plan))}</td><td class="num">${money(r.price)}</td>
        <td>${esc(METHOD[r.method] || '')} <span dir="ltr" class="mute">${esc(r.sender)}</span></td>
        <td><span class="tag ${tag[1]}">${tag[0]}</span>${r.reject_reason ? ` <small class="mute">${esc(r.reject_reason)}</small>` : ''}${wa ? ` <a class="btn sm wa" href="${wa}" target="_blank" rel="noopener">تأكيد على واتساب</a>` : ''}</td>
        <td>${r.proof_path ? `<button class="linkbtn" type="button" data-view="${esc(r.proof_path)}">الصورة</button>` : '<span class="mute">من غير صورة</span>'}</td></tr>`;
}

function render(box) {
    if (!box) return;
    if (!CFG.PAYREQ_ENDPOINT) { box.hidden = true; return; }
    box.hidden = false;
    if (!P.pending) {
        box.innerHTML = P.err ? `<h3>💳 طلبات الدفع</h3><div class="err" style="margin:0">⚠️ ${esc(P.err.message)}</div><p class="sub" style="margin-top:8px">لو أول مرة: شغّلي <b>DB_payment_requests.sql</b> وفعّلي workflow <b>payment-request</b> في n8n.</p>` : '<div class="loading">طلبات الدفع…</div>';
        return;
    }
    box.innerHTML = `<div class="bl-head"><h3 style="margin:0">💳 طلبات الدفع ${P.pending.length ? `<span class="tag bad">${nf(P.pending.length)} مستني</span>` : ''}</h3>
            <button class="btn sm" type="button" data-reload>↻ تحديث</button></div>
        ${P.pending.length ? `<div class="pr-list">${P.pending.map(card).join('')}</div>` : '<p class="sub" style="margin:10px 0 0">مفيش طلبات مستنية دلوقتي ✓ أول ما مدرس يبعت تحويل هيظهر هنا وفي الجرس.</p>'}
        ${walletBlock()}
        ${P.recent && P.recent.length ? `<details class="bl-more" ${Object.keys(P.done).length ? 'open' : ''}><summary>آخر الطلبات اللي اتراجعت (${nf(P.recent.length)})</summary>
            <div class="table-wrap" style="margin-top:8px"><table><thead><tr><th>الوقت</th><th>المدرس</th><th>الباقة</th><th>المبلغ</th><th>من</th><th>الحالة</th><th></th></tr></thead>
            <tbody>${P.recent.map(doneRow).join('')}</tbody></table></div></details>` : ''}`;
    bind(box);
}
function bind(box) {
    const rl = $('[data-reload]', box); if (rl) rl.addEventListener('click', () => refresh(box, true));
    $$('[data-link-sel]', box).forEach((sel) => sel.addEventListener('change', () => { P.linkSel[sel.dataset.linkSel] = sel.value; }));
    $$('[data-link]', box).forEach((b) => b.addEventListener('click', () => linkMsg(box, b.dataset.link)));
    $$('[data-ignore]', box).forEach((b) => b.addEventListener('click', () => ignoreMsg(box, b.dataset.ignore)));
    $$('[data-cp]', box).forEach((b) => b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(b.dataset.cp); toast('اتنسخ ✓'); } catch (e) { toast(b.dataset.cp); } }));
    $$('[data-view]', box).forEach((b) => b.addEventListener('click', async () => { try { window.open(await proofUrl(b.dataset.view), '_blank', 'noopener'); } catch (e) { toast('الصورة مش متاحة'); } }));
    $$('[data-img]', box).forEach(async (el) => {
        try {
            const url = await proofUrl(el.dataset.img);
            el.innerHTML = `<a href="${esc(url)}" target="_blank" rel="noopener" title="افتحي الصورة كاملة"><img src="${esc(url)}" alt="صورة التحويل" loading="lazy"></a>`;
        } catch (e) { el.innerHTML = '<span class="mute">الصورة مش متاحة</span>'; }
    });
    $$('.pr-card', box).forEach((c) => {
        const id = c.dataset.id; const f = P.open[id];
        const am = $('[data-amount]', c); if (am) am.addEventListener('input', () => { f.amount = am.value; });
        const ap = $('[data-approve]', c); if (ap) ap.addEventListener('click', () => approve(box, id));
        const rj = $('[data-reject]', c); if (rj) rj.addEventListener('click', () => { f.mode = 'reject'; f.err = ''; render(box); });
        const cn = $('[data-cancel]', c); if (cn) cn.addEventListener('click', () => { f.mode = null; render(box); });
        $$('[data-reason]', c).forEach((b) => b.addEventListener('click', () => { f.reason = b.dataset.reason; render(box); }));
        const ri = $('[data-reason-in]', c); if (ri) ri.addEventListener('input', () => { f.reason = ri.value; $$('[data-reason]', c).forEach((b) => b.classList.remove('on')); });
        const rg = $('[data-reject-go]', c); if (rg) rg.addEventListener('click', () => reject(box, id));
    });
}

// ============================================================ تحويلات المحفظة (v64)
const srcName = (m) => (m.source === 'vodafone_cash' ? 'فودافون كاش' : 'إنستاباي');
const fromTxt = (m) => esc(m.source === 'vodafone_cash' ? (m.sender_phone || '') : (m.sender_name || ''));
function walletBlock() {
    const um = P.unmatched || []; const pend = P.pending || [];
    const health = P.lastSms ? `آخر رسالة محفظة وصلت ${ago(P.lastSms)}` : 'لسه مفيش رسايل محفظة وصلت من الموبايل';
    const reqOpt = (m) => {
        const cands = (m.candidates || []).map(String);
        const sorted = pend.slice().sort((a, b) => (cands.includes(b.id) - cands.includes(a.id)) || (Math.abs(Number(a.price) - Number(m.amount)) - Math.abs(Number(b.price) - Number(m.amount))));
        const sel = P.linkSel[m.id] || (cands.length === 1 ? cands[0] : '');
        return `<select class="inp" data-link-sel="${esc(m.id)}" style="flex:1 1 220px"><option value="">اختاري طلب الدفع بتاعه…</option>${sorted.map((r) => `<option value="${esc(r.id)}" ${r.id === sel ? 'selected' : ''}>${cands.includes(r.id) ? '⭐ ' : ''}${esc((r.teacher && r.teacher.name) || '')} · ${money(r.price)} · ${esc(METHOD[r.method] || '')} ${esc(r.sender)}</option>`).join('')}</select>`;
    };
    return `<div class="pr-wallet"><div class="bl-head" style="margin:16px 0 6px"><h3 style="margin:0">💸 تحويلات مش مطابقة ${um.length ? `<span class="tag bad">${nf(um.length)}</span>` : ''}</h3><span class="pr-ago">📱 ${esc(health)}</span></div>
        <p class="sub" style="margin:0 0 8px">فلوس وصلت المحفظة ومالقيناش طلب دفع مطابق ليها. <b>مابتتحسبش في إيرادات الاشتراكات</b> غير لو ربطتيها بطلب.</p>
        ${um.length ? `<div class="pr-list">${um.map((m) => `<div class="pr-um" data-mid="${esc(m.id)}">
            <div class="pr-top"><b>${money(m.amount)} <small>${srcName(m)}</small></b><span class="pr-ago">${dt(m.received_at)}</span></div>
            <div class="pr-kv"><span>من</span><b dir="ltr">${fromTxt(m)}</b>${m.reference ? `<span>· رقم العملية</span><b dir="ltr">${esc(m.reference)}</b>` : ''}</div>
            ${m.note ? `<div class="bl-warn">${esc(m.note)}</div>` : ''}
            ${pend.length ? `<div class="bl-row" style="margin-top:8px">${reqOpt(m)}<button class="btn sm solid" type="button" data-link="${esc(m.id)}" ${P.busy[m.id] ? 'disabled' : ''}>اربطي وفعّلي</button></div>` : '<p class="sub" style="margin:6px 0 0">مفيش طلبات مستنية تتربط بيه دلوقتي.</p>'}
            <div class="bl-row" style="margin-top:6px"><button class="linkbtn" type="button" data-ignore="${esc(m.id)}">مش فلوس اشتراك (شيليه من هنا)</button></div>
        </div>`).join('')}</div>` : '<p class="sub" style="margin:0">مفيش ✓</p>'}
        ${(P.wallet || []).length ? `<details class="bl-more"><summary>آخر رسايل المحفظة (${nf(P.wallet.length)})</summary><div class="table-wrap" style="margin-top:8px"><table><thead><tr><th>الوقت</th><th>المبلغ</th><th>من</th><th>الحالة</th></tr></thead><tbody>
            ${P.wallet.map((m) => `<tr><td>${dt(m.received_at)}</td><td class="num">${money(m.amount)}</td><td>${srcName(m)} <span dir="ltr" class="mute">${fromTxt(m)}</span></td>
            <td>${m.status === 'matched' ? `<span class="tag good">اتطابق</span> ${esc(m.teacher || '')}` : `<span class="tag mute">اتشال</span> <small class="mute">${esc(m.note || '')}</small>`}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
    </div>`;
}
async function linkMsg(box, mid) {
    const m = (P.unmatched || []).find((x) => x.id === mid); const rid = P.linkSel[mid] || ((m && (m.candidates || []).length === 1) ? String(m.candidates[0]) : '');
    if (!m || P.busy[mid]) return;
    if (!rid) { toast('اختاري طلب الدفع الأول'); return; }
    const r = (P.pending || []).find((x) => x.id === rid);
    if (r && (Number(m.amount) < Number(r.price) || r.method !== m.source) && !window.confirm(`${Number(m.amount) < Number(r.price) ? `المبلغ (${money(m.amount)}) أقل من سعر الباقة (${money(r.price)}). ` : ''}${r.method !== m.source ? 'وطريقة الدفع مختلفة. ' : ''}تفعّلي برضه؟`)) return;
    P.busy[mid] = true; render(box);
    try { await api('admin_link', { id: rid, message_id: mid }); toast('اتربط واتفعّل ✓'); if (window.TMBilling) window.TMBilling.reset(); await load().catch(() => {}); }
    catch (e) { if (e.message !== 'AUTH') toast(e.message); }
    P.busy[mid] = false; render(box);
}
async function ignoreMsg(box, mid) {
    const reason = window.prompt('التحويل ده هيتشال من القايمة ومش هيتحسب في الاشتراكات. ملاحظة (اختياري):', '');
    if (reason === null) return;
    try { await api('admin_ignore', { message_id: mid, reason }); toast('اتشال ✓'); await load().catch(() => {}); }
    catch (e) { if (e.message !== 'AUTH') toast(e.message); }
    render(box);
}

// ============================================================ العمليات
const digits = (s) => String(s || '').replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632).replace(/[^\d.]/g, '');
async function approve(box, id) {
    const r = (P.pending || []).find((x) => x.id === id); const f = P.open[id]; if (!r || P.busy[id]) return;
    const amount = digits(f.amount);
    if (!(Number(amount) > 0)) { f.err = 'اكتبي المبلغ اللي وصل فعلًا.'; render(box); return; }
    if (Number(amount) < Number(r.price) && !window.confirm(`المبلغ اللي كتبتيه (${money(amount)}) أقل من سعر الباقة (${money(r.price)}). تفعّلي برضه؟`)) return;
    P.busy[id] = true; f.err = ''; render(box);
    try {
        const res = await api('admin_approve', { id, amount });
        P.done[id] = res;
        toast('اتفعّل ✓ والمدرس وصله إشعار');
        if (window.TMBilling) window.TMBilling.reset();
        await load().catch(() => {});
        delete P.open[id];
    } catch (e) { if (e.message === 'AUTH') return; f.err = e.message; }
    P.busy[id] = false; render(box);
    if (window.TMBilling && D.onPayreqChanged) D.onPayreqChanged();
}
async function reject(box, id) {
    const f = P.open[id]; if (!f || P.busy[id]) return;
    const reason = String(f.reason || '').trim();
    if (!reason) { f.err = 'اختاري السبب أو اكتبيه (المدرس هيشوفه).'; render(box); return; }
    P.busy[id] = true; f.err = ''; render(box);
    try {
        const res = await api('admin_reject', { id, reason });
        P.done[id] = res; toast('اترفض والمدرس وصله السبب');
        await load().catch(() => {});
        delete P.open[id];
    } catch (e) { if (e.message === 'AUTH') return; f.err = e.message; }
    P.busy[id] = false; render(box);
}
async function refresh(box, force) {
    if (force) { P.pending = null; render(box); }
    try { await load(); } catch (e) { if (e.message === 'AUTH') return; }
    render(box);
}

// تحديث كل دقيقة والصفحة مفتوحة (العدد على التبويب + إشعار لو فيه طلب جديد)
setInterval(() => {
    if (!CFG.PAYREQ_ENDPOINT || document.visibilityState !== 'visible') return;
    const app = $('#view-app'); if (!app || app.hidden) return;
    // مانعيدش الرسم وهي بتكتب سبب أو مبلغ
    const box = $('#bl-payreq'); const typing = box && box.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    load().then(() => { if (box && !typing && !Object.values(P.busy).some(Boolean)) render(box); }).catch(() => { /* تجاهل */ });
}, 60 * 1000);

window.TMPayReq = {
    mount(box) { render(box); refresh(box); },
    badge() { if (CFG.PAYREQ_ENDPOINT) load().catch(() => { /* تجاهل */ }); }
};

// ============================================================ التنسيق
const css = document.createElement('style');
css.textContent = `
#bl-payreq { margin-bottom: 14px; }
.pr-list { display: grid; gap: 12px; margin-top: 12px; }
.pr-card { display: grid; grid-template-columns: 170px minmax(0, 1fr); gap: 14px; border: 1px solid var(--line); border-radius: 14px; padding: 12px; background: var(--card); }
@media (max-width: 640px) { .pr-card { grid-template-columns: 1fr; } }
.pr-img { min-height: 140px; border-radius: 10px; background: var(--soft); display: flex; align-items: center; justify-content: center; overflow: hidden; }
.pr-noimg { text-align: center; color: var(--ink3); padding: 10px; line-height: 1.6; }
.pr-img img { width: 100%; max-height: 260px; object-fit: contain; display: block; cursor: zoom-in; }
.pr-top { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
.pr-top b { font-size: 16px; }
.pr-ago { color: var(--ink3); font-size: 12px; white-space: nowrap; }
.pr-amt { font-size: 22px; font-weight: 800; color: var(--primary); margin: 8px 0 4px; }
.pr-amt small { font-size: 13px; font-weight: 600; color: var(--ink2); }
.pr-kv { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 14px; margin: 3px 0; }
.pr-kv span { color: var(--ink2); }
.pr-check { margin-top: 10px; background: var(--gold-soft); border: 1px solid #EBD5A6; border-radius: 10px; padding: 8px 12px; font-size: 13.5px; line-height: 1.7; }
.pr-acts { margin-top: 10px; }
.pr-yes { padding: 10px 18px; font-size: 15px; }
.pr-no-o { color: var(--bad); }
.pr-no { background: var(--bad); color: #fff; border-color: var(--bad); }
.mute { color: var(--ink3); }
.pr-um { border: 1px dashed #E2B8B0; background: #FFF8F6; border-radius: 12px; padding: 10px 12px; }
.pr-wallet { border-top: 1px solid var(--line); margin-top: 14px; }
`;
document.head.appendChild(css);
})();
