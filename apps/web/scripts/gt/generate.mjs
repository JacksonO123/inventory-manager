#!/usr/bin/env node
/**
 * Offline GT translation-file generator.
 *
 * The General Translation (GT) platform is not reachable from this repo (no
 * API credentials), so the `public/_gt/[locale].json` dictionaries are produced
 * locally. Keys are computed with the *real* GT runtime (`prepareT` +
 * `hashMessage`) so they match exactly what the client/server runtime looks up.
 *
 *   - STRING messages (gt('text'))
 *       gt()/useGT()/getGT() look up with $format 'ICU' (createLookupOptions),
 *       so key = hashMessage(text, { $format: 'ICU' })
 *       value = the translated string
 *
 *   - JSX  <T> messages
 *       The exact <T>…</T> JSX is compiled with the real Babel JSX transform
 *       (same one Next.js uses) to obtain the real `sourceJsxChildren`, then
 *       key = hashMessage(sourceJsxChildren, targetOptions).
 *       value = the translated value: a plain string for text-only <T>, or an
 *       array that mirrors `sourceJsxChildren` (translated text leaves plus
 *       `{"i":N,"k":"_gt_value_N","v":"v"}` variable placeholders, and
 *       `{"t":"<tag>","i":N,"c":…}` wrappers for nested elements). The runtime
 *       renderer walks the target and re-injects the live variable values.
 *
 * Locale tables live in ./locales/<locale>.mjs (one per locale, `en` = source).
 * Each exports `{ source: translation }`. The generator validates that every
 * locale covers every source, then writes public/_gt/<locale>.json for all of
 * them. `en` is the default locale and always renders the source text.
 *
 * Run from anywhere via:  node apps/web/scripts/gt/generate.mjs
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import React from 'react';

import en from './locales/en.mjs';
import zh from './locales/zh.mjs';
import hi from './locales/hi.mjs';
import es from './locales/es.mjs';
import fr from './locales/fr.mjs';
import bn from './locales/bn.mjs';
import pt from './locales/pt.mjs';
import ru from './locales/ru.mjs';
import id from './locales/id.mjs';
import de from './locales/de.mjs';
import ja from './locales/ja.mjs';
import tr from './locales/tr.mjs';
import vi from './locales/vi.mjs';
import ko from './locales/ko.mjs';
import it from './locales/it.mjs';
import th from './locales/th.mjs';
import pl from './locales/pl.mjs';
import nl from './locales/nl.mjs';
import uk from './locales/uk.mjs';
import ro from './locales/ro.mjs';

const req = createRequire(fileURLToPath(await import.meta.resolve('gt-next')));
const { initializeI18nConfig, hashMessage } = req('gt-i18n/internal');

const DEFAULT_LOCALE = 'en';
const LOCALES = [
  'en',
  'zh',
  'hi',
  'es',
  'fr',
  'bn',
  'pt',
  'ru',
  'id',
  'de',
  'ja',
  'tr',
  'vi',
  'ko',
  'it',
  'th',
  'pl',
  'nl',
  'uk',
  'ro',
];
initializeI18nConfig({ defaultLocale: DEFAULT_LOCALE, locales: LOCALES });

// Per-locale string tables. `en` is the source of truth (key = source text).
const STR = { en, zh, hi, es, fr, bn, pt, ru, id, de, ja, tr, vi, ko, it, th, pl, nl, uk, ro };

// ---------------------------------------------------------------------------
// JSX compilation helpers: compile exact <T>…</T> JSX to obtain the real
// `sourceJsxChildren` (and therefore the correct lookup key).
// ---------------------------------------------------------------------------
const pnpmRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../node_modules/.pnpm');
const findPkg = (pkgPath) =>
  execSync(`find "${pnpmRoot}" -path "*/node_modules/${pkgPath}/package.json" | head -1`, {
    cwd: process.cwd(),
  })
    .toString()
    .trim()
    .replace(/package\.json$/, '');

const RC = execSync(
  `find "${pnpmRoot}" -path "*@generaltranslation+react-core@11.4.24*/node_modules/@generaltranslation/react-core/dist" | head -1`,
  { cwd: process.cwd() },
).toString()
  .trim();

const { prepareT } = req(RC + '/utils/translation/prepareT.shared.mjs');
const { renderPreparedT } = req(RC + '/utils/rendering/renderPipeline.mjs');
const { transformSync } = req(findPkg('@babel/core') + '/lib/index.js');
const jsxPlugin = findPkg('@babel/plugin-transform-react-jsx') + '/lib/index.js';

// Faithful stand-in for gt-next's <Var> (real one: `function({children}){return children}`,
// `_gtt = 'variable-variable'`).
const Var = (props) => null;
Var._gtt = 'variable-variable';
Var.displayName = 'Var';

/**
 * Compile an exact `<T>…</T>` snippet (classic runtime) and return the real
 * `sourceJsxChildren` that the GT runtime computes for it. `bindings` supplies
 * values for free identifiers (children, memberName, member, adminType, …).
 */
function sourceJsxChildren(jsxSnippet, bindings = {}) {
  const code = transformSync(
    `const __result = (${jsxSnippet});`,
    { plugins: [[jsxPlugin, { runtime: 'classic' }]] },
  ).code;
  const names = ['React', 'T', 'Var', 'gt', ...Object.keys(bindings)];
  const fn = new Function(...names, code + '\nreturn __result;');
  const el = fn(React, Symbol('T'), Var, (s) => s, ...Object.values(bindings));
  const p = prepareT({ sourceChildren: el.props.children, params: {}, locale: DEFAULT_LOCALE });
  return p.sourceJsxChildren;
}

// gt()/useGT()/getGT() all look up with $format 'ICU' (createLookupOptions).
const strKey = (text) => hashMessage(text, { $format: 'ICU' });
// Verified: the hash is locale-independent and equals
// hashMessage(sourceJsxChildren, targetOptions) from prepareT.
const jsxKey = (source) => hashMessage(source, { $format: 'JSX' });

// ---------------------------------------------------------------------------
// Completeness validation: every locale must translate every source string.
// ---------------------------------------------------------------------------
const SOURCES = Object.keys(en);
for (const [loc, table] of Object.entries(STR)) {
  const missing = SOURCES.filter((s) => !(s in table));
  const extra = Object.keys(table).filter((s) => !(s in en));
  if (missing.length) throw new Error(`[${loc}] missing ${missing.length} source(s): ${missing.join(' | ')}`);
  if (extra.length) throw new Error(`[${loc}] has ${extra.length} unknown source(s): ${extra.join(' | ')}`);
  const empty = Object.entries(table).filter(([, v]) => typeof v !== 'string' || v.trim() === '');
  if (empty.length) throw new Error(`[${loc}] has ${empty.length} empty translation(s)`);
}

// ---------------------------------------------------------------------------
// JSX <T> messages.
//
// `jsx` is the EXACT <T>…</T> source (copied from the component) so the real
// Babel JSX transform yields the same `sourceJsxChildren` the runtime computes.
// `targets` mirrors that structure: translated text leaves plus the same
// variable placeholders / element wrappers. Text-only <T> use a plain string.
// ---------------------------------------------------------------------------
const v1 = { i: 1, k: '_gt_value_1', v: 'v' };
const v2 = { i: 2, k: '_gt_value_2', v: 'v' };
const span = (c) => ({ t: 'span', i: 1, c });

// Each entry: { id, jsx (exact <T> source), bindings, targets: {locale: value} }.
// Text-only <T> use plain-string targets; the variable ones mirror
// sourceJsxChildren with v1/v2 placeholders and span() wrappers.
const JSX_MESSAGES = [
  {
    id: 'try-again',
    jsx: `<T>Try again</T>`,
    targets: {
      en: 'Try again',
      zh: '重试',
      hi: 'पुनः प्रयास करें',
      es: 'Reintentar',
      fr: 'Réessayer',
      bn: 'আবার চেষ্টা করুন',
      pt: 'Tentar novamente',
      ru: 'Повторить',
      id: 'Coba lagi',
      de: 'Erneut versuchen',
      ja: '再試行',
      tr: 'Tekrar dene',
      vi: 'Thử lại',
      ko: '다시 시도',
      it: 'Riprova',
      th: 'ลองอีกครั้ง',
      pl: 'Spróbuj ponownie',
      nl: 'Opnieuw proberen',
      uk: 'Спробувати ще раз',
      ro: 'Încearcă din nou',
    },
  },
  {
    id: 'dashboard',
    jsx: `<T>Dashboard</T>`,
    targets: {
      en: 'Dashboard',
      zh: '仪表盘',
      hi: 'डैशबोर्ड',
      es: 'Panel',
      fr: 'Tableau de bord',
      bn: 'ড্যাশবোর্ড',
      pt: 'Painel',
      ru: 'Панель',
      id: 'Dasbor',
      de: 'Dashboard',
      ja: 'ダッシュボード',
      tr: 'Panel',
      vi: 'Bảng điều khiển',
      ko: '대시보드',
      it: 'Pannello di controllo',
      th: 'แดชบอร์ด',
      pl: 'Pulpit',
      nl: 'Dashboard',
      uk: 'Панель',
      ro: 'Tablou de bord',
    },
  },
  {
    id: 'inventory-manager',
    jsx: `<T>Inventory Manager</T>`,
    targets: {
      en: 'Inventory Manager',
      zh: '库存管理',
      hi: 'इन्वेंटरी मैनेजर',
      es: 'Gestor de inventario',
      fr: 'Gestionnaire d’inventaire',
      bn: 'ইনভেন্টরি ম্যানেজার',
      pt: 'Gerenciador de inventário',
      ru: 'Менеджер инвентаря',
      id: 'Manajer Inventaris',
      de: 'Inventar-Manager',
      ja: '在庫マネージャー',
      tr: 'Envanter Yöneticisi',
      vi: 'Quản lý kho',
      ko: '재고 관리자',
      it: 'Gestore inventario',
      th: 'ผู้จัดการคลังสินค้า',
      pl: 'Menedżer inwentarza',
      nl: 'Inventarisbeheerder',
      uk: 'Менеджер інвентарю',
      ro: 'Manager de inventar',
    },
  },
  {
    id: 'super-admin',
    jsx: `<T>Super Admin</T>`,
    targets: {
      en: 'Super Admin',
      zh: '超级管理员',
      hi: 'सुपर एडमिन',
      es: 'Super Admin',
      fr: 'Super Admin',
      bn: 'সুপার অ্যাডমিন',
      pt: 'Super Admin',
      ru: 'Супер-админ',
      id: 'Super Admin',
      de: 'Super-Admin',
      ja: 'スーパー管理者',
      tr: 'Süper Yönetici',
      vi: 'Quản trị viên cao cấp',
      ko: '슈퍼 관리자',
      it: 'Super Admin',
      th: 'ซูเปอร์แอดมิน',
      pl: 'Super Admin',
      nl: 'Super Admin',
      uk: 'Супер-адмін',
      ro: 'Super Admin',
    },
  },
  {
    id: 'admin',
    jsx: `<T>Admin</T>`,
    targets: {
      en: 'Admin',
      zh: '管理员',
      hi: 'एडमिन',
      es: 'Admin',
      fr: 'Admin',
      bn: 'অ্যাডমিন',
      pt: 'Admin',
      ru: 'Админ',
      id: 'Admin',
      de: 'Admin',
      ja: '管理者',
      tr: 'Yönetici',
      vi: 'Quản trị viên',
      ko: '관리자',
      it: 'Admin',
      th: 'แอดมิน',
      pl: 'Admin',
      nl: 'Admin',
      uk: 'Адмін',
      ro: 'Admin',
    },
  },
  {
    id: 'manage-admins',
    jsx: `<T>Manage Admins</T>`,
    targets: {
      en: 'Manage Admins',
      zh: '管理管理员',
      hi: 'एडमिन प्रबंधित करें',
      es: 'Gestionar admins',
      fr: 'Gérer les admins',
      bn: 'অ্যাডমিন পরিচালনা করুন',
      pt: 'Gerenciar admins',
      ru: 'Управление админами',
      id: 'Kelola Admin',
      de: 'Admins verwalten',
      ja: '管理者を管理',
      tr: 'Yöneticileri Yönet',
      vi: 'Quản lý quản trị viên',
      ko: '관리자 관리',
      it: 'Gestisci admin',
      th: 'จัดการแอดมิน',
      pl: 'Zarządzaj adminami',
      nl: 'Admins beheren',
      uk: 'Керувати адмінами',
      ro: 'Gestionează adminii',
    },
  },
  {
    id: 'back-link',
    // <T>\n  Back to <Var>{children}</Var>\n</T>
    jsx: `<T>
  Back to <Var>{children}</Var>
</T>`,
    bindings: { children: 'X' },
    targets: {
      en: ['Back to ', v1],
      zh: ['返回 ', v1],
      hi: ['वापस ', v1],
      es: ['Volver a ', v1],
      fr: ['Retour à ', v1],
      bn: ['ফিরে যান ', v1],
      pt: ['Voltar para ', v1],
      ru: ['Назад к ', v1],
      id: ['Kembali ke ', v1],
      de: ['Zurück zu ', v1],
      ja: ['に戻る：', v1],
      tr: ['Geri dön ', v1],
      vi: ['Quay lại ', v1],
      ko: ['다시 ', v1],
      it: ['Torna a ', v1],
      th: ['กลับไปยัง ', v1],
      pl: ['Wróć do ', v1],
      nl: ['Terug naar ', v1],
      uk: ['Назад до ', v1],
      ro: ['Înapoi la ', v1],
    },
  },
  {
    id: 'remove-member',
    // <T>\n  This will remove <Var>{member.email}</Var> from the organization.\n</T>
    jsx: `<T>
  This will remove <Var>{member.email}</Var> from the organization.
</T>`,
    bindings: { member: { email: 'a@b.com' } },
    targets: {
      en: ['This will remove ', v1, ' from the organization.'],
      zh: ['这将把 ', v1, ' 从组织中移除。'],
      hi: ['यह ', v1, ' को संगठन से हटा देगा।'],
      es: ['Esto eliminará ', v1, ' de la organización.'],
      fr: ['Cela supprimera ', v1, ' de l’organisation.'],
      bn: ['এটি ', v1, ' কে সংগঠন থেকে সরিয়ে ফেলবে।'],
      pt: ['Isso removerá ', v1, ' da organização.'],
      ru: ['Это удалит ', v1, ' из организации.'],
      id: ['Ini akan menghapus ', v1, ' dari organisasi.'],
      de: ['Dadurch wird ', v1, ' aus der Organisation entfernt.'],
      ja: ['', v1, ' を組織から削除します。'],
      tr: ['Bu, ', v1, ' üyeyi organizasyondan kaldırır.'],
      vi: ['Điều này sẽ xóa ', v1, ' khỏi tổ chức.'],
      ko: ['이 작업을 통해 ', v1, '를 조직에서 제거합니다.'],
      it: ['Questo rimuoverà ', v1, ' dall’organizzazione.'],
      th: ['สิ่งนี้จะลบ ', v1, ' ออกจากองค์กร'],
      pl: ['To usunie ', v1, ' z organizacji.'],
      nl: ['Dit verwijdert ', v1, ' uit de organisatie.'],
      uk: ['Це видалить ', v1, ' з організації.'],
      ro: ['Acest lucru va elimina ', v1, ' din organizație.'],
    },
  },
  {
    id: 'enter-email-org',
    // <T>\n  Enter email of new{' '}\n  <span className="text-primary font-bold">\n    Org <Var>{memberName}</Var>\n  </span>\n</T>
    jsx: `<T>
  Enter email of new{' '}
  <span className="text-primary font-bold">
    Org <Var>{memberName}</Var>
  </span>
</T>`,
    bindings: { memberName: 'alice' },
    targets: {
      en: ['Enter email of new', ' ', span(['Org ', v2])],
      zh: ['输入新', ' ', span(['组织 ', v2])],
      hi: ['नए के ईमेल दर्ज करें', ' ', span(['संगठन ', v2])],
      es: ['Introduce el correo del nuevo', ' ', span(['miembro de la organización ', v2])],
      fr: ['Saisis l’e-mail du nouveau', ' ', span(['membre de l’organisation ', v2])],
      bn: ['নতুন', ' ', span(['সংগঠন ', v2, ' এর ইমেইল দিন'])],
      pt: ['Digite o e-mail do novo', ' ', span(['membro da organização ', v2])],
      ru: ['Введите e-mail нового', ' ', span(['участника организации ', v2])],
      id: ['Masukkan email anggota organisasi', ' ', span(['baru ', v2])],
      de: ['E-Mail des neuen', ' ', span(['Organisationsmitglieds ', v2])],
      ja: ['新しい', ' ', span(['組織メンバー ', v2, ' のメールアドレスを入力'])],
      tr: ['Yeni', ' ', span(['organizasyon üyesi ', v2, ' e-postasını girin'])],
      vi: ['Nhập email của thành viên', ' ', span(['tổ chức mới ', v2])],
      ko: ['새로운', ' ', span(['조직 멤버 ', v2, '의 이메일을 입력하세요'])],
      it: ['Inserisci l’e-mail del nuovo', ' ', span(['membro dell’organizzazione ', v2])],
      th: ['กรอกอีเมลของ', ' ', span(['สมาชิกองค์กรใหม่ ', v2])],
      pl: ['Wprowadź e-mail nowego', ' ', span(['członka organizacji ', v2])],
      nl: ['Voer het e-mailadres van de nieuwe', ' ', span(['organisatielid ', v2])],
      uk: ['Введіть e-mail нового', ' ', span(['учасника організації ', v2])],
      ro: ['Introdu adresa de e-mail a noului', ' ', span(['membru al organizației ', v2])],
    },
  },
  {
    id: 'enter-email-admin',
    // <T>\n  Enter email of new{' '}\n  <span className="text-primary font-bold">\n    <Var>{…}</Var>\n  </span>\n</T>
    jsx: `<T>
  Enter email of new{' '}
  <span className="text-primary font-bold">
    <Var>{adminType === 'super' ? gt('super admin') : gt('admin')}</Var>
  </span>
</T>`,
    bindings: { adminType: 'super' },
    targets: {
      en: ['Enter email of new', ' ', span(v2)],
      zh: ['输入新', ' ', span(v2)],
      hi: ['नए', ' ', span(v2), ' का ईमेल दर्ज करें'],
      es: ['Introduce el correo del nuevo', ' ', span(v2)],
      fr: ['Saisis l’e-mail du nouveau', ' ', span(v2)],
      bn: ['নতুন', ' ', span(v2), ' এর ইমেইল দিন'],
      pt: ['Digite o e-mail do novo', ' ', span(v2)],
      ru: ['Введите e-mail нового', ' ', span(v2)],
      id: ['Masukkan email ', ' ', span(v2), ' baru'],
      de: ['E-Mail des neuen', ' ', span(v2)],
      ja: ['新しい', ' ', span(v2), ' のメールアドレスを入力'],
      tr: ['Yeni', ' ', span(v2), ' e-postasını girin'],
      vi: ['Nhập email của ', ' ', span(v2), ' mới'],
      ko: ['새로운', ' ', span(v2), '의 이메일을 입력하세요'],
      it: ['Inserisci l’e-mail del nuovo', ' ', span(v2)],
      th: ['กรอกอีเมลของ', ' ', span(v2), ' ใหม่'],
      pl: ['Wprowadź e-mail nowego', ' ', span(v2)],
      nl: ['Voer het e-mailadres van de nieuwe', ' ', span(v2)],
      uk: ['Введіть e-mail нового', ' ', span(v2)],
      ro: ['Introdu adresa de e-mail a noului', ' ', span(v2)],
    },
  },
];

// ---------------------------------------------------------------------------
// Build the dictionaries and write them out.
// ---------------------------------------------------------------------------
const dicts = Object.fromEntries(LOCALES.map((l) => [l, {}]));

for (const source of SOURCES) {
  const key = strKey(source);
  for (const loc of LOCALES) dicts[loc][key] = STR[loc][source];
}

for (const { id, jsx, bindings, targets } of JSX_MESSAGES) {
  const source = sourceJsxChildren(jsx, bindings);
  const key = jsxKey(source);
  for (const loc of LOCALES) dicts[loc][key] = targets[loc];
  console.log(`JSX  ${id.padEnd(20)} key=${key}  source=${JSON.stringify(source)}`);
}

const outDir = path.resolve(fileURLToPath(import.meta.url), '../../../public/_gt');
for (const loc of LOCALES) {
  writeFileSync(path.join(outDir, `${loc}.json`), JSON.stringify(dicts[loc], null, 2) + '\n');
  console.log(`Wrote ${loc}.json (${Object.keys(dicts[loc]).length} entries)`);
}
console.log(`\nTotal distinct messages: ${Object.keys(dicts.en).length}`);
