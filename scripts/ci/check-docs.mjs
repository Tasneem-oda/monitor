#!/usr/bin/env node
// فحص «عقد النظام الحي» — فرع المونيتور (مستقل عن فرع البرنامج).
//   node scripts/ci/check-docs.mjs [--base <ref>]     (الافتراضي origin/test)
// ❌ بيوقف: endpoint في config.js مش في ARCHITECTURE.md · ملفات التوثيق ناقصة
// ⚠️ بينبّه: ملف حرج اتغيّر من غير تحديث التوثيق · جدول العقد المشترك مختلف عن فرع البرنامج
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, appendFileSync } from 'node:fs';
import vm from 'node:vm';

const OTHER = 'https://raw.githubusercontent.com/Tasneem-oda/teachers_manager/test/ARCHITECTURE.md';
const CRITICAL = ['config.js', 'index.html', 'billing.js', 'payreq.js', 'admin.js', 'academies.js', 'nudges.js', 'reminders.js', '_config.yml'];
const DOCS = (f) => f === 'ARCHITECTURE.md' || f.startsWith('docs/ADR/') || f === 'ops/MONITOR_CONTRACT.md';

const i = process.argv.indexOf('--base');
const base = i > 0 ? process.argv[i + 1] : (process.env.DOCS_BASE || 'origin/test');
const errors = []; const warns = []; const oks = [];
const gh = !!process.env.GITHUB_ACTIONS;
const err = (t, m) => { errors.push(`${t}: ${m}`); if (gh) console.log(`::error title=${t}::${m}`); };
const warn = (t, m) => { warns.push(`${t}: ${m}`); if (gh) console.log(`::warning title=${t}::${m}`); };
const read = (f) => readFileSync(f, 'utf8');

for (const f of ['ARCHITECTURE.md', 'AGENTS.md', 'CLAUDE.md', 'docs/ADR/001-baseline.md', '.github/pull_request_template.md']) if (!existsSync(f)) err('توثيق ناقص', `${f} مش موجود`);
if (existsSync('CLAUDE.md') && !read('CLAUDE.md').includes('@AGENTS.md')) err('CLAUDE.md', 'لازم يستورد @AGENTS.md');
const arch = existsSync('ARCHITECTURE.md') ? read('ARCHITECTURE.md') : '';
const block = (t) => { const m = String(t).match(/<!-- CONTRACT:BEGIN[\s\S]*?<!-- CONTRACT:END -->/); return m ? m[0].trim() : null; };
if (!block(arch)) err('العقد المشترك', 'ARCHITECTURE.md مافيهوش علامات CONTRACT:BEGIN / CONTRACT:END');

// 1) كل endpoint في config.js لازم يكون مكتوب في ARCHITECTURE.md
const sb = { window: {} };
try { vm.runInNewContext(read('config.js'), sb, { timeout: 1000 }); } catch (e) { err('config.js', e.message); }
const cfg = sb.window.TM_DASH_CONFIG || {};
const used = Object.entries(cfg).filter(([k]) => /ENDPOINT$/.test(k)).map(([, v]) => { try { return new URL(v).pathname.replace(/^\/webhook/, ''); } catch { return String(v); } });
const documented = new Set([...arch.matchAll(/`(\/[a-z][a-z0-9_-]+)`/g)].map((m) => m[1]));
const missing = used.filter((e) => !documented.has(e));
missing.length ? err('endpoint مش موثّق', `${missing.join(' ')} ← ضيفهم في ARCHITECTURE.md §4`) : oks.push(`كل الـ ${used.length} endpoint اللي في config.js موثّقين`);

// 2) الملفات المعدّلة
let changed = []; let mb = '';
try { mb = execFileSync('git', ['merge-base', base, 'HEAD']).toString().trim(); changed = execFileSync('git', ['diff', '--name-only', mb]).toString().split('\n').filter(Boolean); }
catch { warn('base', `مش قادر أقارن بـ ${base} — الفحوصات المعتمدة على الفرق اتخطّت`); }
const crit = changed.filter((f) => CRITICAL.includes(f));
if (crit.length && !changed.some(DOCS)) warn('ملف حرج اتغيّر', `${crit.join(', ')} ← راجع ARCHITECTURE.md (§3/§4) و docs/ADR وحدّثهم لو العقد أو القرار اتغيّر`);
if (changed.length) oks.push(`${changed.length} ملف معدّل بالنسبة لـ ${base}`);

// 3) العقد المشترك لازم يطابق فرع البرنامج
const mine = block(arch);
if (mine) {
    try {
        const r = await fetch(OTHER, { signal: AbortSignal.timeout(10000) });
        if (r.status === 200) {
            const theirs = block(await r.text());
            if (!theirs) warn('العقد المشترك', 'فرع البرنامج لسه مافيهوش جدول العقد');
            else if (theirs !== mine) warn('العقد المشترك مختلف', 'الجدول هنا مش زي اللي في ARCHITECTURE.md بتاع البرنامج (test) ← حدّث الاتنين في نفس الوقت');
            else oks.push('العقد المشترك مطابق لفرع البرنامج');
        } else warn('العقد المشترك', `مش قادر أقرا نسخة البرنامج (${r.status})`);
    } catch (e) { warn('العقد المشترك', `مش قادر أقرا نسخة البرنامج (${e.name}) — اتخطّى`); }
    if (mb && changed.includes('ARCHITECTURE.md')) {
        try { const old = block(execFileSync('git', ['show', `${mb}:ARCHITECTURE.md`], { stdio: ['ignore', 'pipe', 'ignore'] }).toString()); if (old && old !== mine) warn('العقد المشترك اتغيّر', 'افتكر تعمل نفس التعديل في فرع البرنامج'); } catch { /* ملف جديد */ }
    }
}

const out = [...oks.map((x) => '✅ ' + x), ...warns.map((x) => '⚠️ ' + x), ...errors.map((x) => '❌ ' + x)].join('\n');
console.log(out);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### فحص التوثيق\n${out.split('\n').map((l) => '- ' + l).join('\n')}\n`);
process.exit(errors.length ? 1 : 0);
