/**
 * search.js — v46: بحث موحّد في كل اللوحة (الاسم / الإيميل / الموبايل) بترتيب صح
 *
 * المشكلة القديمة: الإيميل اللي فيه أرقام (زي mona2112@gmail.com) كان بيتقارن كمان بأرقام الموبايلات،
 * فيطلع مدرسين تانيين موبايلهم فيه نفس الأرقام، والنتايج كانت بتتقص على أول 8 من غير ترتيب
 * فساعات المدرس المطلوب نفسه مايظهرش.
 *
 * دلوقتي:
 *  - فيه @ أو شكله إيميل ← بنقارن بالإيميل بس (المطابق بالظبط الأول)
 *  - أرقام بس (٣ أرقام أو أكتر) ← بنقارن بالموبايل بس (01… / 201… / +201… كلهم واحد)
 *  - كلام ← كل كلمة لازم تكون في الاسم أو الإيميل (من غير أرقام الموبايل)
 *  - النتايج مترتبة: المطابق بالظبط ← اللي بيبدأ بالكلام ← اللي فيه الكلام
 */
(() => {
'use strict';
const AR_DIGITS = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632).replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 1776);
const norm = (s) => AR_DIGITS(s).toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ').trim();
const digits = (s) => AR_DIGITS(s).replace(/\D/g, '');
/** الموبايل بصيغة واحدة: 01xxxxxxxxx (لو مصري) وإلا الأرقام زي ما هي */
function phoneKey(s) {
    let d = digits(s);
    if (d.startsWith('00')) d = d.slice(2);
    if (/^20(1\d{9})$/.test(d)) d = '0' + d.slice(2);
    else if (/^1[0125]\d{8}$/.test(d)) d = '0' + d;
    return d;
}
function kind(q) {
    const raw = AR_DIGITS(q).trim();
    if (!raw) return 'none';
    if (raw.includes('@')) return 'email';
    const d = raw.replace(/[\s+\-().]/g, '');
    if (/^\d{3,}$/.test(d)) return 'phone';
    if (/^[a-z0-9._%+-]+$/i.test(raw) && /[a-z]/i.test(raw) && /[._\d]/.test(raw)) return 'emailish';   // جزء من إيميل: mona.ali أو mona2112
    return 'text';
}
/**
 * درجة تطابق المدرس مع البحث (0 = مش مطابق)
 * @param {{name?:string,email?:string,phone?:string}} t
 */
function score(t, q) {
    const k = kind(q);
    if (k === 'none') return 1;
    const name = norm(t.name), email = norm(t.email);
    if (k === 'email' || k === 'emailish') {
        const nq = norm(q).replace(/\s+/g, '');
        if (!email) return 0;
        if (email === nq) return 1000;
        if (k === 'email' && email.split('@')[0] === nq.split('@')[0] && !nq.split('@')[1]) return 900;   // mona@ ← mona@gmail.com
        if (email.startsWith(nq)) return 700;
        if (email.split('@')[0] === nq) return 950;
        if (email.includes(nq)) return 400;
        return k === 'emailish' && name.includes(nq) ? 300 : 0;
    }
    if (k === 'phone') {
        const pq = phoneKey(q), p = phoneKey(t.phone);
        if (!p) return 0;
        if (p === pq) return 1000;
        if (pq.length >= 6 && (p.endsWith(pq) || p.endsWith(pq.replace(/^0/, '')))) return 800;
        if (p.startsWith(pq)) return 600;
        if (p.includes(pq.replace(/^0/, ''))) return 400;
        return 0;
    }
    const nq = norm(q);
    const words = nq.split(' ').filter(Boolean);
    if (!words.every((w) => name.includes(w) || email.includes(w))) return 0;
    if (name === nq) return 1000;
    if (name.startsWith(nq)) return 800;
    if (name.includes(nq)) return 650;
    const nameWords = name.split(' ');
    if (words.every((w) => nameWords.some((x) => x.startsWith(w)))) return 550;
    if (words.every((w) => name.includes(w))) return 450;
    return 250;   // جزء في الإيميل
}
/** فلترة وترتيب: أحسن تطابق الأول، ولو فيه مطابقة بالظبط تفضل في الأول دايمًا */
function filter(list, q, limit) {
    const k = kind(q);
    if (k === 'none') return limit ? (list || []).slice(0, limit) : (list || []).slice();
    const scored = [];
    (list || []).forEach((t, i) => { const s = score(t, q); if (s > 0) scored.push([s, i, t]); });
    scored.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const out = scored.map((x) => x[2]);
    return limit ? out.slice(0, limit) : out;
}
const matches = (t, q) => score(t, q) > 0;
window.TMSearch = { score, filter, matches, kind, norm, phoneKey };
})();
