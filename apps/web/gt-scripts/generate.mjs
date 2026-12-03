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
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import React from "react";

import en from "./locales/en.mjs";
import zh from "./locales/zh.mjs";
import hi from "./locales/hi.mjs";
import es from "./locales/es.mjs";
import fr from "./locales/fr.mjs";
import bn from "./locales/bn.mjs";
import pt from "./locales/pt.mjs";
import ru from "./locales/ru.mjs";
import id from "./locales/id.mjs";
import de from "./locales/de.mjs";
import ja from "./locales/ja.mjs";
import tr from "./locales/tr.mjs";
import vi from "./locales/vi.mjs";
import ko from "./locales/ko.mjs";
import it from "./locales/it.mjs";
import el from "./locales/el.mjs";
import pl from "./locales/pl.mjs";
import nl from "./locales/nl.mjs";
import uk from "./locales/uk.mjs";
import ro from "./locales/ro.mjs";

const req = createRequire(fileURLToPath(await import.meta.resolve("gt-next")));
const { initializeI18nConfig, hashMessage } = req("gt-i18n/internal");

const DEFAULT_LOCALE = "en";
const LOCALES = [
  "en",
  "zh",
  "hi",
  "es",
  "fr",
  "bn",
  "pt",
  "ru",
  "id",
  "de",
  "ja",
  "tr",
  "vi",
  "ko",
  "it",
  "el",
  "pl",
  "nl",
  "uk",
  "ro"
];
initializeI18nConfig({ defaultLocale: DEFAULT_LOCALE, locales: LOCALES });

// Per-locale string tables. `en` is the source of truth (key = source text).
const STR = { en, zh, hi, es, fr, bn, pt, ru, id, de, ja, tr, vi, ko, it, el, pl, nl, uk, ro };

// ---------------------------------------------------------------------------
// JSX compilation helpers: compile exact <T>…</T> JSX to obtain the real
// `sourceJsxChildren` (and therefore the correct lookup key).
// ---------------------------------------------------------------------------
const pnpmRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../node_modules/.pnpm"
);
const findPkg = (pkgPath) =>
  execSync(`find "${pnpmRoot}" -path "*/node_modules/${pkgPath}/package.json" | head -1`, {
    cwd: process.cwd()
  })
    .toString()
    .trim()
    .replace(/package\.json$/, "");

const RC = execSync(
  `find "${pnpmRoot}" -path "*@generaltranslation+react-core@11.4.24*/node_modules/@generaltranslation/react-core/dist" | head -1`,
  { cwd: process.cwd() }
)
  .toString()
  .trim();

const { prepareT } = req(RC + "/utils/translation/prepareT.shared.mjs");
const { renderPreparedT } = req(RC + "/utils/rendering/renderPipeline.mjs");
const { transformSync } = req(findPkg("@babel/core") + "/lib/index.js");
const jsxPlugin = findPkg("@babel/plugin-transform-react-jsx") + "/lib/index.js";

// Faithful stand-in for gt-next's <Var> (real one: `function({children}){return children}`,
// `_gtt = 'variable-variable'`).
const Var = (props) => null;
Var._gtt = "variable-variable";
Var.displayName = "Var";

/**
 * Compile an exact `<T>…</T>` snippet (classic runtime) and return the real
 * `sourceJsxChildren` that the GT runtime computes for it. `bindings` supplies
 * values for free identifiers (children, memberName, member, adminType, …).
 */
function sourceJsxChildren(jsxSnippet, bindings = {}) {
  const code = transformSync(`const __result = (${jsxSnippet});`, {
    plugins: [[jsxPlugin, { runtime: "classic" }]]
  }).code;
  const names = ["React", "T", "Var", "gt", ...Object.keys(bindings)];
  const fn = new Function(...names, code + "\nreturn __result;");
  const el = fn(React, Symbol("T"), Var, (s) => s, ...Object.values(bindings));
  const p = prepareT({ sourceChildren: el.props.children, params: {}, locale: DEFAULT_LOCALE });
  return p.sourceJsxChildren;
}

// gt()/useGT()/getGT() all look up with $format 'ICU' (createLookupOptions).
const strKey = (text) => hashMessage(text, { $format: "ICU" });
// Verified: the hash is locale-independent and equals
// hashMessage(sourceJsxChildren, targetOptions) from prepareT.
const jsxKey = (source) => hashMessage(source, { $format: "JSX" });

// ---------------------------------------------------------------------------
// Completeness validation: every locale must translate every source string.
// ---------------------------------------------------------------------------
const SOURCES = Object.keys(en);
for (const [loc, table] of Object.entries(STR)) {
  const missing = SOURCES.filter((s) => !(s in table));
  const extra = Object.keys(table).filter((s) => !(s in en));
  if (missing.length)
    throw new Error(`[${loc}] missing ${missing.length} source(s): ${missing.join(" | ")}`);
  if (extra.length)
    throw new Error(`[${loc}] has ${extra.length} unknown source(s): ${extra.join(" | ")}`);
  const empty = Object.entries(table).filter(([, v]) => typeof v !== "string" || v.trim() === "");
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
const v1 = { i: 1, k: "_gt_value_1", v: "v" };
const v2 = { i: 2, k: "_gt_value_2", v: "v" };
const span = (c) => ({ t: "span", i: 1, c });

// Each entry: { id, jsx (exact <T> source), bindings, targets: {locale: value} }.
// Text-only <T> use plain-string targets; the variable ones mirror
// sourceJsxChildren with v1/v2 placeholders and span() wrappers.
const JSX_MESSAGES = [
  {
    id: "try-again",
    jsx: `<T>Try again</T>`,
    targets: {
      en: "Try again",
      zh: "重试",
      hi: "पुनः प्रयास करें",
      es: "Reintentar",
      fr: "Réessayer",
      bn: "আবার চেষ্টা করুন",
      pt: "Tentar novamente",
      ru: "Повторить",
      id: "Coba lagi",
      de: "Erneut versuchen",
      ja: "再試行",
      tr: "Tekrar dene",
      vi: "Thử lại",
      ko: "다시 시도",
      it: "Riprova",
      el: "Δοκιμάστε ξανά",
      pl: "Spróbuj ponownie",
      nl: "Opnieuw proberen",
      uk: "Спробувати ще раз",
      ro: "Încearcă din nou"
    }
  },
  {
    id: "dashboard",
    jsx: `<T>Dashboard</T>`,
    targets: {
      en: "Dashboard",
      zh: "仪表盘",
      hi: "डैशबोर्ड",
      es: "Panel",
      fr: "Tableau de bord",
      bn: "ড্যাশবোর্ড",
      pt: "Painel",
      ru: "Панель",
      id: "Dasbor",
      de: "Dashboard",
      ja: "ダッシュボード",
      tr: "Panel",
      vi: "Bảng điều khiển",
      ko: "대시보드",
      it: "Pannello di controllo",
      el: "Πίνακας",
      pl: "Pulpit",
      nl: "Dashboard",
      uk: "Панель",
      ro: "Tablou de bord"
    }
  },
  {
    id: "inventory-manager",
    jsx: `<T>Inventory Manager</T>`,
    targets: {
      en: "Inventory Manager",
      zh: "库存管理",
      hi: "इन्वेंटरी मैनेजर",
      es: "Gestor de inventario",
      fr: "Gestionnaire d’inventaire",
      bn: "ইনভেন্টরি ম্যানেজার",
      pt: "Gerenciador de inventário",
      ru: "Менеджер инвентаря",
      id: "Manajer Inventaris",
      de: "Inventar-Manager",
      ja: "在庫マネージャー",
      tr: "Envanter Yöneticisi",
      vi: "Quản lý kho",
      ko: "재고 관리자",
      it: "Gestore inventario",
      el: "Inventory Manager",
      pl: "Menedżer inwentarza",
      nl: "Inventarisbeheerder",
      uk: "Менеджер інвентарю",
      ro: "Manager de inventar"
    }
  },
  {
    id: "super-admin",
    jsx: `<T>Super Admin</T>`,
    targets: {
      en: "Super Admin",
      zh: "超级管理员",
      hi: "सुपर एडमिन",
      es: "Super Admin",
      fr: "Super Admin",
      bn: "সুপার অ্যাডমিন",
      pt: "Super Admin",
      ru: "Супер-админ",
      id: "Super Admin",
      de: "Super-Admin",
      ja: "スーパー管理者",
      tr: "Süper Yönetici",
      vi: "Quản trị viên cao cấp",
      ko: "슈퍼 관리자",
      it: "Super Admin",
      el: "Σούπερ Διαχειριστής",
      pl: "Super Admin",
      nl: "Super Admin",
      uk: "Супер-адмін",
      ro: "Super Admin"
    }
  },
  {
    id: "admin",
    jsx: `<T>Admin</T>`,
    targets: {
      en: "Admin",
      zh: "管理员",
      hi: "एडमिन",
      es: "Admin",
      fr: "Admin",
      bn: "অ্যাডমিন",
      pt: "Admin",
      ru: "Админ",
      id: "Admin",
      de: "Admin",
      ja: "管理者",
      tr: "Yönetici",
      vi: "Quản trị viên",
      ko: "관리자",
      it: "Admin",
      el: "Διαχειριστής",
      pl: "Admin",
      nl: "Admin",
      uk: "Адмін",
      ro: "Admin"
    }
  },
  {
    id: "manage-admins",
    jsx: `<T>Manage Admins</T>`,
    targets: {
      en: "Manage Admins",
      zh: "管理管理员",
      hi: "एडमिन प्रबंधित करें",
      es: "Gestionar admins",
      fr: "Gérer les admins",
      bn: "অ্যাডমিন পরিচালনা করুন",
      pt: "Gerenciar admins",
      ru: "Управление админами",
      id: "Kelola Admin",
      de: "Admins verwalten",
      ja: "管理者を管理",
      tr: "Yöneticileri Yönet",
      vi: "Quản lý quản trị viên",
      ko: "관리자 관리",
      it: "Gestisci admin",
      el: "Διαχείριση Διαχειριστών",
      pl: "Zarządzaj adminami",
      nl: "Admins beheren",
      uk: "Керувати адмінами",
      ro: "Gestionează adminii"
    }
  },
  {
    id: "back-link",
    jsx: `<T>
  Back to <Var>{children}</Var>
</T>`,
    bindings: { children: "X" },
    targets: {
      en: ["Back to ", v1],
      zh: ["返回 ", v1],
      hi: ["वापस ", v1],
      es: ["Volver a ", v1],
      fr: ["Retour à ", v1],
      bn: ["ফিরে যান ", v1],
      pt: ["Voltar para ", v1],
      ru: ["Назад к ", v1],
      id: ["Kembali ke ", v1],
      de: ["Zurück zu ", v1],
      ja: ["に戻る：", v1],
      tr: ["Geri dön ", v1],
      vi: ["Quay lại ", v1],
      ko: ["다시 ", v1],
      it: ["Torna a ", v1],
      el: ["Επιστροφή στον ", v1],
      pl: ["Wróć do ", v1],
      nl: ["Terug naar ", v1],
      uk: ["Назад до ", v1],
      ro: ["Înapoi la ", v1]
    }
  },
  {
    id: "remove-member",
    jsx: `<T>
  This will remove <Var>{member.email}</Var> from the organization.
</T>`,
    bindings: { member: { email: "a@b.com" } },
    targets: {
      en: ["This will remove ", v1, " from the organization."],
      zh: ["这将把 ", v1, " 从组织中移除。"],
      hi: ["यह ", v1, " को संगठन से हटा देगा।"],
      es: ["Esto eliminará ", v1, " de la organización."],
      fr: ["Cela supprimera ", v1, " de l’organisation."],
      bn: ["এটি ", v1, " কে সংগঠন থেকে সরিয়ে ফেলবে।"],
      pt: ["Isso removerá ", v1, " da organização."],
      ru: ["Это удалит ", v1, " из организации."],
      id: ["Ini akan menghapus ", v1, " dari organisasi."],
      de: ["Dadurch wird ", v1, " aus der Organisation entfernt."],
      ja: ["", v1, " を組織から削除します。"],
      tr: ["Bu, ", v1, " üyeyi organizasyondan kaldırır."],
      vi: ["Điều này sẽ xóa ", v1, " khỏi tổ chức."],
      ko: ["이 작업을 통해 ", v1, "를 조직에서 제거합니다."],
      it: ["Questo rimuoverà ", v1, " dall’organizzazione."],
      el: ["Αυτό θα αφαιρέσει τον ", v1, " από την οργάνωση."],
      pl: ["To usunie ", v1, " z organizacji."],
      nl: ["Dit verwijdert ", v1, " uit de organisatie."],
      uk: ["Це видалить ", v1, " з організації."],
      ro: ["Acest lucru va elimina ", v1, " din organizație."]
    }
  },
  {
    id: "enter-email-org",
    jsx: `<T>
  Enter email of new{' '}
  <span className="text-primary font-bold">
    Org <Var>{memberName}</Var>
  </span>
</T>`,
    bindings: { memberName: "alice" },
    targets: {
      en: ["Enter email of new", " ", span(["Org ", v2])],
      zh: ["输入新", " ", span(["组织 ", v2])],
      hi: ["नए के ईमेल दर्ज करें", " ", span(["संगठन ", v2])],
      es: ["Introduce el correo del nuevo", " ", span(["miembro de la organización ", v2])],
      fr: ["Saisis l’e-mail du nouveau", " ", span(["membre de l’organisation ", v2])],
      bn: ["নতুন", " ", span(["সংগঠন ", v2, " এর ইমেইল দিন"])],
      pt: ["Digite o e-mail do novo", " ", span(["membro da organização ", v2])],
      ru: ["Введите e-mail нового", " ", span(["участника организации ", v2])],
      id: ["Masukkan email anggota organisasi", " ", span(["baru ", v2])],
      de: ["E-Mail des neuen", " ", span(["Organisationsmitglieds ", v2])],
      ja: ["新しい", " ", span(["組織メンバー ", v2, " のメールアドレスを入力"])],
      tr: ["Yeni", " ", span(["organizasyon üyesi ", v2, " e-postasını girin"])],
      vi: ["Nhập email của thành viên", " ", span(["tổ chức mới ", v2])],
      ko: ["새로운", " ", span(["조직 멤버 ", v2, "의 이메일을 입력하세요"])],
      it: ["Inserisci l’e-mail del nuovo", " ", span(["membro dell’organizzazione ", v2])],
      el: ["Εισάγετε το email του νέου", " ", span(["Σύλλογο ", v2])],
      pl: ["Wprowadź e-mail nowego", " ", span(["członka organizacji ", v2])],
      nl: ["Voer het e-mailadres van de nieuwe", " ", span(["organisatielid ", v2])],
      uk: ["Введіть e-mail нового", " ", span(["учасника організації ", v2])],
      ro: ["Introdu adresa de e-mail a noului", " ", span(["membru al organizației ", v2])]
    }
  },
  {
    id: "enter-email-admin",
    jsx: `<T>
  Enter email of new{' '}
  <span className="text-primary font-bold">
    <Var>{adminType === 'super' ? gt('super admin') : gt('admin')}</Var>
  </span>
</T>`,
    bindings: { adminType: "super" },
    targets: {
      en: ["Enter email of new", " ", span(v2)],
      zh: ["输入新", " ", span(v2)],
      hi: ["नए", " ", span(v2), " का ईमेल दर्ज करें"],
      es: ["Introduce el correo del nuevo", " ", span(v2)],
      fr: ["Saisis l’e-mail du nouveau", " ", span(v2)],
      bn: ["নতুন", " ", span(v2), " এর ইমেইল দিন"],
      pt: ["Digite o e-mail do novo", " ", span(v2)],
      ru: ["Введите e-mail нового", " ", span(v2)],
      id: ["Masukkan email ", " ", span(v2), " baru"],
      de: ["E-Mail des neuen", " ", span(v2)],
      ja: ["新しい", " ", span(v2), " のメールアドレスを入力"],
      tr: ["Yeni", " ", span(v2), " e-postasını girin"],
      vi: ["Nhập email của ", " ", span(v2), " mới"],
      ko: ["새로운", " ", span(v2), "의 이메일을 입력하세요"],
      it: ["Inserisci l’e-mail del nuovo", " ", span(v2)],
      el: ["Εισάγετε το email του νέου", " ", span(v2)],
      pl: ["Wprowadź e-mail nowego", " ", span(v2)],
      nl: ["Voer het e-mailadres van de nieuwe", " ", span(v2)],
      uk: ["Введіть e-mail нового", " ", span(v2)],
      ro: ["Introdu adresa de e-mail a noului", " ", span(v2)]
    }
  },
  {
    id: "for-university-clubs-and-residence-halls",
    jsx: `<T>For university clubs and residence halls</T>`,
    targets: {
      en: "For university clubs and residence halls",
      zh: "适用于大学社团和宿舍",
      hi: "यूनिवर्सिटी क्लब और रेसिडेंस हॉल के लिए",
      es: "Para clubes universitarios y residencias",
      fr: "Pour les clubs universitaires et les résidences",
      bn: "বিশ্ববিদ্যালয় ক্লাব ও রেজিডেন্স হলগুলোর জন্য",
      pt: "Para clubes universitários e residências",
      ru: "Для университетских клубов и общежитий",
      id: "Untuk klub universitas dan asrama",
      de: "Für Uni-Vereine und Wohnheime",
      ja: "大学のサークルや寮のために",
      tr: "Üniversite kulüpleri ve yurtlar için",
      vi: "Dành cho các câu lạc bộ và ký túc xá đại học",
      ko: "대학 동아리와 기숙사를 위한",
      it: "Per club universitari e residenze",
      el: "Για πανεπιστημιακούς συλλόγους και εστίες",
      pl: "Dla klubów uniwersyteckich i domów studenckich",
      nl: "Voor universiteitsclubs en studentenhuisvesting",
      uk: "Для університетських клубів та гуртожитків",
      ro: "Pentru cluburile universitare și cămine"
    }
  },
  {
    id: "borrow-what-your-campus-already-owns",
    jsx: `<T>Borrow what your campus already owns.</T>`,
    targets: {
      en: "Borrow what your campus already owns.",
      zh: "借用你校园已有的物品。",
      hi: "जो आपके कैंपस के पास पहले से है, उसे उधार लें।",
      es: "Presta lo que tu campus ya posee.",
      fr: "Empruntez ce que votre campus possède déjà.",
      bn: "আপনার ক্যাম্পাসের যা আছে, সেটিই ধার নিন।",
      pt: "Empreste o que seu campus já possui.",
      ru: "Берите в долг то, что уже есть на вашем кампусе.",
      id: "Pinjam apa yang sudah dimiliki kampus Anda.",
      de: "Leihen Sie sich, was Ihr Campus bereits besitzt.",
      ja: "キャンパスがすでに持っているものを借りよう。",
      tr: "Kampüsünüzün zaten sahip olduğu şeyi ödünç alın.",
      vi: "Mượn những gì khuôn viên trường bạn đã sở hữu.",
      ko: "캠퍼스가 이미 가진 것을 빌려보세요.",
      it: "Prendi in prestito ciò che il tuo campus già possiede.",
      el: "Δανειστείτε αυτά που ήδη διαθέτει το πανεπιστήριό σας.",
      pl: "Wypożyczaj to, co już ma Twój kampus.",
      nl: "Leen wat je campus al bezit.",
      uk: "Позичайте те, що вже є на вашому кампусі.",
      ro: "Împrumută ce deține deja campusul tău."
    }
  },
  {
    id: "inventory-manager-keeps-track-of-every-item-your-c",
    jsx: `<T>Inventory Manager keeps track of every item your clubs and residence halls lend out, who has it, and when it comes back, so borrowing takes a request instead of a group chat.</T>`,
    targets: {
      en: "Inventory Manager keeps track of every item your clubs and residence halls lend out, who has it, and when it comes back, so borrowing takes a request instead of a group chat.",
      zh: "Inventory Manager 会跟踪你的社团和宿舍借出的每一件物品、谁持有它、以及它何时归还，这样借用只需一个请求，而不是一群人的聊天。",
      hi: "Inventory Manager आपके क्लब और रेजिडेंस हॉल द्वारा दिए गए हर आइटम, उसे कौन रखता है, और वह कब वापस आता है, का पता रखता है, इसलिए उधार लेने के लिए एक ग्रुप चैट की बजाय एक अनुरोध चाहिए।",
      es: "Inventory Manager lleva el registro de cada artículo que tus clubes y residencias prestan, quién lo tiene y cuándo vuelve, así que pedir prestado requiere una solicitud en lugar de un chat grupal.",
      fr: "Inventory Manager suit chaque article que vos clubs et résidences prêtent, qui le possède et quand il revient, ainsi emprunter nécessite une demande au lieu d'un chat de groupe.",
      bn: "Inventory Manager আপনার ক্লাব ও রেজিডেন্স হলের ধার দেওয়া প্রতিটি আইটেম, কে তা রাখে এবং কখন তা ফিরে আসে, তা ট্র্যাক করে, তাই ধার নিতে একটি গ্রুপ চ্যাটের বদলে একটি অনুরোধ দরকার।",
      pt: "O Inventory Manager acompanha cada item que seus clubes e residências emprestam, quem o tem e quando ele volta, então pegar emprestado requer uma solicitação em vez de um chat em grupo.",
      ru: "Inventory Manager отслеживает каждый предмет, который ваши организации и общежития отдают в пользование, кто им владеет и когда он вернётся, поэтому для заимствования нужен запрос, а не групповой чат.",
      id: "Inventory Manager melacak setiap item yang dipinjamkan oleh klub dan asrama Anda, siapa yang memilikinya, dan kapan dikembalikan, sehingga meminjam cukup dengan satu permintaan, bukan obrolan grup.",
      de: "Inventory Manager verfolgt jeden Artikel, den deine Vereine und Wohnheime verleihen, wer ihn hat und wann er zurückkommt, damit Ausleihen eine Anfrage statt eines Gruppenchats erfordert.",
      ja: "Inventory Manager は、あなたのクラブや寮が貸し出したすべてのアイテム、誰が持っていて、いつ返却されるかを管理します。そのため、借りるにはグループチャットではなくリクエストが必要です。",
      tr: "Inventory Manager, kulüp ve yurtlarınızın ödünç verdiği her eşyayı, kimin elinde olduğunu ve ne zaman döneceğini takip eder, böylece ödünç almak grup sohbeti yerine bir istek gerektirir.",
      vi: "Inventory Manager theo dõi mọi vật phẩm mà các câu lạc bộ và ký túc xá của bạn cho mượn, ai đang có và khi nào nó được trả lại, nên việc mượn chỉ cần một yêu cầu thay vì một cuộc trò chuyện nhóm.",
      ko: "Inventory Manager는 클럽과 기숙사가 빌려준 모든 아이템, 누가 가지고 있는지, 언제 돌아오는지 추적하므로 빌리기는 그룹 채팅 대신 요청이 필요합니다.",
      it: "Inventory Manager tiene traccia di ogni articolo che i tuoi club e residenze prestano, chi lo ha e quando torna, quindi prendere in prestito richiede una richiesta invece di una chat di gruppo.",
      el: "Το Inventory Manager παρακολουθεί κάθε αντικείμενο που δανείζουν οι σύλλογοι και οι εστίες σας, ποιος το έχει και πότε επιστρέφει, ώστε το δανειζόμενο να απαιτεί αίτημα αντί για group chat.",
      pl: "Inventory Manager śledzi każdy przedmiot, który Twoje kluby i domy studenckie wypożyczają, kto go ma i kiedy wróci, dlatego wypożyczenie wymaga prośby zamiast czatu grupowego.",
      nl: "Inventory Manager houdt bij welke items je clubs en studentenwoningen uitlenen, wie het heeft en wanneer het terugkomt, zodat lenen een verzoek in plaats van een groepschat vereist.",
      uk: "Inventory Manager відстежує кожну річ, яку ваші організації та гуртожитки видають, хто нею користується і коли вона повернеться, тому для позичання потрібен запит, а не груповий чат.",
      ro: "Inventory Manager urmărește fiecare articol pe care cluburile și căminurile tale le împrumută, cine îl are și când se întoarce, astfel încât împrumutul necesită o cerere în loc de o chat de grup."
    }
  },
  {
    id: "see-how-it-works",
    jsx: `<T>See how it works</T>`,
    targets: {
      en: "See how it works",
      zh: "查看工作原理",
      hi: "देखें यह कैसे काम करता है",
      es: "Ver cómo funciona",
      fr: "Voir comment ça marche",
      bn: "কীভাবে কাজ করে তা দেখুন",
      pt: "Ver como funciona",
      ru: "Посмотреть, как это работает",
      id: "Lihat cara kerjanya",
      de: "So funktioniert es ansehen",
      ja: "仕組みを見る",
      tr: "Nasıl çalıştığını gör",
      vi: "Xem cách hoạt động",
      ko: "동작 방식 보기",
      it: "Vedi come funziona",
      el: "Δείτε πώς λειτουργεί",
      pl: "Zobacz, jak to działa",
      nl: "Zie hoe het werkt",
      uk: "Дивіться, як це працює",
      ro: "Vezi cum funcționează"
    }
  },
  {
    id: "items",
    jsx: `<T>Items</T>`,
    targets: {
      en: "Items",
      zh: "物品",
      hi: "आइटम",
      es: "Artículos",
      fr: "Articles",
      bn: "আইটেম",
      pt: "Itens",
      ru: "Предметы",
      id: "Item",
      de: "Artikel",
      ja: "アイテム",
      tr: "Öğeler",
      vi: "Các mục",
      ko: "항목",
      it: "Articoli",
      el: "Αντικείμενα",
      pl: "Elementy",
      nl: "Items",
      uk: "Предмети",
      ro: "Articole"
    }
  },
  {
    id: "4-organizations",
    jsx: `<T>4 organizations</T>`,
    targets: {
      en: "4 organizations",
      zh: "4 个组织",
      hi: "4 संगठन",
      es: "4 organizaciones",
      fr: "4 organisations",
      bn: "৪টি সংগঠন",
      pt: "4 organizações",
      ru: "4 организации",
      id: "4 organisasi",
      de: "4 Organisationen",
      ja: "4つの組織",
      tr: "4 organizasyon",
      vi: "4 tổ chức",
      ko: "4개 조직",
      it: "4 organizzazioni",
      el: "4 οργανώσεις",
      pl: "4 organizacje",
      nl: "4 organisaties",
      uk: "4 організації",
      ro: "4 organizații"
    }
  },
  {
    id: "portable-projector",
    jsx: `<T>Portable projector</T>`,
    targets: {
      en: "Portable projector",
      zh: "便携投影仪",
      hi: "पोर्टेबल प्रोजेक्टर",
      es: "Proyector portátil",
      fr: "Vidéoprojecteur portable",
      bn: "পোর্টেবল প্রজেক্টর",
      pt: "Projetor portátil",
      ru: "Портативный проектор",
      id: "Proyektor portabel",
      de: "Tragbarer Projektor",
      ja: "ポータブルプロジェクター",
      tr: "Taşınabilir projektör",
      vi: "Máy chiếu di động",
      ko: "휴대용 프로젝터",
      it: "Videoproiettore portatile",
      el: "Φορητός προβολέας",
      pl: "Przenośny projektor",
      nl: "Draagbare projector",
      uk: "Портативний проектор",
      ro: "Proiector portabil"
    }
  },
  {
    id: "accepted",
    jsx: `<T>Accepted</T>`,
    targets: {
      en: "Accepted",
      zh: "已接受",
      hi: "स्वीकृत",
      es: "Aceptada",
      fr: "Acceptée",
      bn: "গ্রহণ করা হয়েছে",
      pt: "Aceita",
      ru: "Принято",
      id: "Diterima",
      de: "Angenommen",
      ja: "承認済み",
      tr: "Kabul edildi",
      vi: "Đã chấp nhận",
      ko: "수락됨",
      it: "Accettata",
      el: "Εγκρίθηκε",
      pl: "Zaakceptowano",
      nl: "Geaccepteerd",
      uk: "Прийнято",
      ro: "Acceptat"
    }
  },
  {
    id: "pending",
    jsx: `<T>Pending</T>`,
    targets: {
      en: "Pending",
      zh: "待处理",
      hi: "लंबित",
      es: "Pendiente",
      fr: "En attente",
      bn: "অপেক্ষমাণ",
      pt: "Pendente",
      ru: "Ожидает",
      id: "Menunggu",
      de: "Ausstehend",
      ja: "保留中",
      tr: "Beklemede",
      vi: "Đang chờ",
      ko: "대기 중",
      it: "In sospeso",
      el: "Σε αναμονή",
      pl: "Oczekujące",
      nl: "In afwachting",
      uk: "Очікує",
      ro: "În așteptare"
    }
  },
  {
    id: "ready-to-borrow-something",
    jsx: `<T>Ready to borrow something?</T>`,
    targets: {
      en: "Ready to borrow something?",
      zh: "准备好借点东西了吗？",
      hi: "कुछ उधार लेने के लिए तैयार हैं?",
      es: "¿Listo para prestar algo?",
      fr: "Prêt à emprunter quelque chose ?",
      bn: "কিছু ধার নেওয়ার জন্য প্রস্তুত?",
      pt: "Pronto para emprestar algo?",
      ru: "Готовы что-нибудь взять в долг?",
      id: "Siap meminjam sesuatu?",
      de: "Bereit, etwas auszuleihen?",
      ja: "何か借りる準備はできましたか？",
      tr: "Bir şey ödünç almaya hazır mısınız?",
      vi: "Sẵn sàng mượn gì chưa?",
      ko: "무언가를 빌릴 준비가 되셨나요?",
      it: "Pronto a prendere qualcosa in prestito?",
      el: "Έτοιμοι να δανειστείτε κάτι;",
      pl: "Gotowy, aby wypożyczyć coś?",
      nl: "Klaar om iets te lenen?",
      uk: "Готові щось позичити?",
      ro: "Gata să împrumuți ceva?"
    }
  },
  {
    id: "sign-in-with-your-google-account-to-see-the-items",
    jsx: `<T>Sign in with your Google account to see the items and organizations you have access to.</T>`,
    targets: {
      en: "Sign in with your Google account to see the items and organizations you have access to.",
      zh: "使用 Google 账号登录，查看你可以访问的物品和组织。",
      hi: "जो आइटम और संगठन आप पहुंच सकते हैं, उन्हें देखने के लिए अपने Google खाते से साइन इन करें।",
      es: "Inicia sesión con tu cuenta de Google para ver los artículos y organizaciones a los que tienes acceso.",
      fr: "Connectez-vous avec votre compte Google pour voir les articles et organisations auxquels vous avez accès.",
      bn: "আপনার Google অ্যাকাউন্টে সাইন ইন করুন এবং আপনি যে আইটেম ও সংগঠনে প্রবেশ করতে পারেন তা দেখুন।",
      pt: "Entre com sua conta do Google para ver os itens e organizações aos quais você tem acesso.",
      ru: "Войдите с аккаунтом Google, чтобы увидеть предметы и организации, к которым у вас есть доступ.",
      id: "Masuk dengan akun Google Anda untuk melihat item dan organisasi yang dapat Anda akses.",
      de: "Melde dich mit deinem Google-Konto an, um die Artikel und Organisationen zu sehen, auf die du Zugriff hast.",
      ja: "Google アカウントでサインインすると、アクセスできるアイテムと組織が表示されます。",
      tr: "Erişiminiz olan eşyaları ve organizasyonları görmek için Google hesabınızla giriş yapın.",
      vi: "Đăng nhập bằng tài khoản Google của bạn để xem các vật phẩm và tổ chức mà bạn có quyền truy cập.",
      ko: "Google 계정으로 로그인하면 접근할 수 있는 아이템과 조직을 볼 수 있습니다.",
      it: "Accedi con il tuo account Google per vedere gli articoli e le organizzazioni a cui hai accesso.",
      el: "Συνδεθείτε με τον λογαριασμό Google για να δείτε τα αντικείμενα και τις οργανώσεις στις οποίες έχετε πρόσβαση.",
      pl: "Zaloguj się swoim kontem Google, aby zobaczyć przedmioty i organizacje, do których masz dostęp.",
      nl: "Meld je aan met je Google-account om de items en organisaties te zien waarvoor je toegang hebt.",
      uk: "Увійдіть за допомогою свого акаунта Google, щоб побачити речі та організації, до яких у вас є доступ.",
      ro: "Conectați-vă cu contul Google pentru a vedea articolele și organizațiile la care aveți acces."
    }
  },
  {
    id: "get-started",
    jsx: `<T>Get started</T>`,
    targets: {
      en: "Get started",
      zh: "开始使用",
      hi: "शुरू करें",
      es: "Comenzar",
      fr: "Commencer",
      bn: "শুরু করুন",
      pt: "Começar",
      ru: "Начать",
      id: "Mulai",
      de: "Loslegen",
      ja: "始める",
      tr: "Başlayın",
      vi: "Bắt đầu",
      ko: "시작하기",
      it: "Inizia",
      el: "Ξεκινήστε",
      pl: "Zacznij",
      nl: "Aan de slag",
      uk: "Почати",
      ro: "Începe"
    }
  },
  {
    id: "sign-in-with-google",
    jsx: `<T>Sign in with Google</T>`,
    targets: {
      en: "Sign in with Google",
      zh: "使用 Google 登录",
      hi: "Google से साइन इन करें",
      es: "Iniciar sesión con Google",
      fr: "Se connecter avec Google",
      bn: "Google দিয়ে সাইন ইন করুন",
      pt: "Entrar com o Google",
      ru: "Войти через Google",
      id: "Masuk dengan Google",
      de: "Mit Google anmelden",
      ja: "Google でログイン",
      tr: "Google ile giriş yap",
      vi: "Đăng nhập với Google",
      ko: "Google로 로그인",
      it: "Accedi con Google",
      el: "Σύνδεση με Google",
      pl: "Zaloguj się przez Google",
      nl: "Inloggen met Google",
      uk: "Увійти через Google",
      ro: "Autentifică-te cu Google"
    }
  },
  {
    id: "done",
    jsx: `<T>Done</T>`,
    targets: {
      en: "Done",
      zh: "完成",
      hi: "पूर्ण",
      es: "Listo",
      fr: "Terminé",
      bn: "সম্পন্ন",
      pt: "Concluído",
      ru: "Готово",
      id: "Selesai",
      de: "Fertig",
      ja: "完了",
      tr: "Tamam",
      vi: "Xong",
      ko: "완료",
      it: "Fatto",
      el: "Ολοκλήρωση",
      pl: "Gotowe",
      nl: "Klaar",
      uk: "Готово",
      ro: "Gata"
    }
  },
  {
    id: "edit-orgs",
    jsx: `<T>Edit orgs</T>`,
    targets: {
      en: "Edit orgs",
      zh: "编辑组织",
      hi: "संगठन संपादित करें",
      es: "Editar organizaciones",
      fr: "Modifier les organisations",
      bn: "সংগঠন সম্পাদনা করুন",
      pt: "Editar organizações",
      ru: "Изменить организации",
      id: "Sunting organisasi",
      de: "Organisationen bearbeiten",
      ja: "組織を編集",
      tr: "Organizasyonları düzenle",
      vi: "Chỉnh sửa các tổ chức",
      ko: "조직 편집",
      it: "Modifica organizzazioni",
      el: "Επεξεργασία οργανώσεων",
      pl: "Edytuj organizacje",
      nl: "Organisaties bewerken",
      uk: "Редагувати організації",
      ro: "Editează organizațiile"
    }
  },
  {
    id: "there-was-a-problem-requesting-your-admin-status",
    jsx: `<T>There was a problem requesting your admin status</T>`,
    targets: {
      en: "There was a problem requesting your admin status",
      zh: "请求你的管理员状态时出现问题",
      hi: "आपकी एडमिन स्थिति अनुरोध करने में समस्या हुई",
      es: "Hubo un problema al solicitar tu estado de admin",
      fr: "Un problème est survenu lors de la demande de votre statut admin",
      bn: "আপনার অ্যাডমিন স্ট্যাটাস অনুরোধে সমস্যা হয়েছে",
      pt: "Houve um problema ao solicitar seu status de admin",
      ru: "Возникла проблема при запросе вашего статуса админа",
      id: "Terjadi masalah saat meminta status admin Anda",
      de: "Beim Abrufen Ihres Admin-Status ist ein Problem aufgetreten",
      ja: "管理者ステータスのリクエスト中に問題が発生しました",
      tr: "Admin durumunuzu isteme sırasında bir sorun oluştu",
      vi: "Có vấn đề khi yêu cầu trạng thái quản trị của bạn",
      ko: "관리자 상태를 요청하는 중 문제가 발생했습니다",
      it: "Si è verificato un problema durante la richiesta del tuo stato admin",
      el: "Παρενεβήθη πρόβλημα κατά τον έλεγχο της κατάστασης διαχειριστή",
      pl: "Wystąpił problem z żądaniem Twojego statusu admina",
      nl: "Er was een probleem bij het aanvragen van je beheerdersstatus",
      uk: "Сталася проблема з отриманням вашого статусу адміна",
      ro: "A apărut o problemă la solicitarea statutului tău de admin"
    }
  },
  {
    id: "whoops-looks-like-something-went-wrong",
    jsx: `<T>Whoops, looks like something went wrong.</T>`,
    targets: {
      en: "Whoops, looks like something went wrong.",
      zh: "哎呀，看起来出错了。",
      hi: "ओहो, लगता है कुछ गड़बड़ हो गई।",
      es: "Ups, parece que algo salió mal.",
      fr: "Oups, il semble que quelque chose a mal tourné.",
      bn: "উফস, মনে হচ্ছে কিছু ভুল হয়েছে।",
      pt: "Ops, parece que algo deu errado.",
      ru: "Ой, похоже, что-то пошло не так.",
      id: "Yah, sepertinya ada yang salah.",
      de: "Hoppla, da ist etwas schiefgelaufen.",
      ja: "おっと、何か問題が発生したようです。",
      tr: "Oops, bir şeyler ters gitti.",
      vi: "Ôi, có vẻ như có gì đó sai.",
      ko: "어, 뭔가 문제가 생긴 것 같습니다.",
      it: "Ops, sembra che qualcosa sia andato storto.",
      el: "Ούπς, φαίνεται ότι κάτι πήγε στραβά.",
      pl: "Ups, coś poszło nie tak.",
      nl: "Oeps, er ging iets mis.",
      uk: "Ой, схоже, щось пішло не так.",
      ro: "Ups, se pare că ceva a mers greșit."
    }
  },
  {
    id: "invalid-item-id",
    jsx: `<T>Invalid item id</T>`,
    targets: {
      en: "Invalid item id",
      zh: "无效的物品 ID",
      hi: "अमान्य आइटम id",
      es: "Id de artículo no válido",
      fr: "Id d’article invalide",
      bn: "অবৈধ আইটেম আইডি",
      pt: "Id de item inválido",
      ru: "Недействительный id предмета",
      id: "id item tidak valid",
      de: "Ungültige Artikel-ID",
      ja: "無効なアイテム ID",
      tr: "Geçersiz öğe id",
      vi: "id mục không hợp lệ",
      ko: "잘못된 항목 ID",
      it: "Id articolo non valido",
      el: "Μη έγκυρο id αντικειμένου",
      pl: "Nieprawidłowe id elementu",
      nl: "Ongeldige item-id",
      uk: "Недійсний id предмета",
      ro: "id de articol invalid"
    }
  },
  {
    id: "that-item-could-not-be-found",
    jsx: `<T>That item could not be found</T>`,
    targets: {
      en: "That item could not be found",
      zh: "未找到该物品",
      hi: "वह आइटम नहीं मिल सका",
      es: "Ese artículo no pudo ser encontrado",
      fr: "Cet article n’a pas pu être trouvé",
      bn: "এই আইটেমটি পাওয়া যায়নি",
      pt: "Esse item não pôde ser encontrado",
      ru: "Этот предмет не был найден",
      id: "Item tersebut tidak dapat ditemukan",
      de: "Dieser Artikel konnte nicht gefunden werden",
      ja: "そのアイテムが見つかりませんでした",
      tr: "Bu öğe bulunamadı",
      vi: "Không tìm thấy mục đó",
      ko: "해당 항목을 찾을 수 없습니다",
      it: "Quell’articolo non è stato trovato",
      el: "Δεν ήταν δυνατή η εύρεση αυτού του αντικειμένου",
      pl: "Nie znaleziono tego elementu",
      nl: "Dat item kon niet worden gevonden",
      uk: "Цей предмет не вдалося знайти",
      ro: "Acest articol nu a putut fi găsit"
    }
  },
  {
    id: "calendar",
    jsx: `<T>Calendar</T>`,
    targets: {
      en: "Calendar",
      zh: "日历",
      hi: "कैलेंडर",
      es: "Calendario",
      fr: "Calendrier",
      bn: "ক্যালেন্ডার",
      pt: "Calendário",
      ru: "Календарь",
      id: "Kalender",
      de: "Kalender",
      ja: "カレンダー",
      tr: "Takvim",
      vi: "Lịch",
      ko: "캘린더",
      it: "Calendario",
      el: "Ημερολόγιο",
      pl: "Kalendarz",
      nl: "Agenda",
      uk: "Календар",
      ro: "Calendar"
    }
  },
  {
    id: "reservation-requests",
    jsx: `<T>Reservation Requests</T>`,
    targets: {
      en: "Reservation Requests",
      zh: "预约请求",
      hi: "बुकिंग अनुरोध",
      es: "Solicitudes de reserva",
      fr: "Demandes de réservation",
      bn: "রিজার্ভেশন অনুরোধ",
      pt: "Pedidos de reserva",
      ru: "Запросы на бронирование",
      id: "Permintaan Reservasi",
      de: "Reservierungsanfragen",
      ja: "予約リクエスト",
      tr: "Rezervasyon İstekleri",
      vi: "Yêu cầu đặt chỗ",
      ko: "예약 요청",
      it: "Richieste di prenotazione",
      el: "Αιτήματα Κράτησης",
      pl: "Żądania rezerwacji",
      nl: "Reserveringsaanvragen",
      uk: "Запити на бронювання",
      ro: "Cereri de rezervare"
    }
  },
  {
    id: "create-item",
    jsx: `<T>Create Item</T>`,
    targets: {
      en: "Create Item",
      zh: "创建物品",
      hi: "आइटम बनाएं",
      es: "Crear artículo",
      fr: "Créer un article",
      bn: "আইটেম তৈরি করুন",
      pt: "Criar item",
      ru: "Создать предмет",
      id: "Buat Item",
      de: "Artikel erstellen",
      ja: "アイテムを作成",
      tr: "Öğe oluştur",
      vi: "Tạo mục",
      ko: "항목 생성",
      it: "Crea articolo",
      el: "Δημιουργία Αντικειμένου",
      pl: "Utwórz element",
      nl: "Item maken",
      uk: "Створити предмет",
      ro: "Creează articol"
    }
  },
  {
    id: "no-reservation-requests-yet",
    jsx: `<T>No reservation requests yet</T>`,
    targets: {
      en: "No reservation requests yet",
      zh: "还没有预约请求",
      hi: "अभी कोई बुकिंग अनुरोध नहीं",
      es: "Aún no hay solicitudes de reserva",
      fr: "Aucune demande de réservation pour le moment",
      bn: "এখনও কোনো রিজার্ভেশন অনুরোধ নেই",
      pt: "Nenhum pedido de reserva ainda",
      ru: "Пока нет запросов на бронирование",
      id: "Belum ada permintaan reservasi",
      de: "Noch keine Reservierungsanfragen",
      ja: "まだ予約リクエストはありません",
      tr: "Henüz rezervasyon isteği yok",
      vi: "Chưa có yêu cầu đặt chỗ nào",
      ko: "아직 예약 요청이 없습니다",
      it: "Ancora nessuna richiesta di prenotazione",
      el: "Δεν υπάρχουν ακόμη αιτήματα κράτησης",
      pl: "Jeszcze brak żądań rezerwacji",
      nl: "Nog geen reserveringsaanvragen",
      uk: "Поки немає запитів на бронювання",
      ro: "Nicio cerere de rezervare încă"
    }
  },
  {
    id: "edit",
    jsx: `<T>Edit</T>`,
    targets: {
      en: "Edit",
      zh: "编辑",
      hi: "संपादित करें",
      es: "Editar",
      fr: "Modifier",
      bn: "সম্পাদনা করুন",
      pt: "Editar",
      ru: "Изменить",
      id: "Sunting",
      de: "Bearbeiten",
      ja: "編集",
      tr: "Düzenle",
      vi: "Chỉnh sửa",
      ko: "편집",
      it: "Modifica",
      el: "Επεξεργασία",
      pl: "Edytuj",
      nl: "Bewerken",
      uk: "Редагувати",
      ro: "Editează"
    }
  },
  {
    id: "remove",
    jsx: `<T>Remove</T>`,
    targets: {
      en: "Remove",
      zh: "移除",
      hi: "हटाएं",
      es: "Eliminar",
      fr: "Retirer",
      bn: "সরান",
      pt: "Remover",
      ru: "Удалить",
      id: "Hapus",
      de: "Entfernen",
      ja: "削除",
      tr: "Kaldır",
      vi: "Xóa",
      ko: "제거",
      it: "Rimuovi",
      el: "Αφαίρεση",
      pl: "Usuń",
      nl: "Verwijderen",
      uk: "Видалити",
      ro: "Elimină"
    }
  },
  {
    id: "are-you-sure",
    jsx: `<T>Are you sure?</T>`,
    targets: {
      en: "Are you sure?",
      zh: "确定吗？",
      hi: "क्या आप सुनिश्चित हैं?",
      es: "¿Seguro?",
      fr: "Êtes-vous sûr ?",
      bn: "আপনি কি নিশ্চিত?",
      pt: "Tem certeza?",
      ru: "Вы уверены?",
      id: "Apakah Anda yakin?",
      de: "Sind Sie sicher?",
      ja: "よろしいですか？",
      tr: "Emin misiniz?",
      vi: "Bạn có chắc không?",
      ko: "정말 계속하시겠습니까?",
      it: "Sei sicuro?",
      el: "Είστε σίγουροι;",
      pl: "Czy jesteś pewien?",
      nl: "Weet je het zeker?",
      uk: "Ви впевнені?",
      ro: "Ești sigur?"
    }
  },
  {
    id: "are-you-sure-you-want-to-delete-this-item",
    jsx: `<T>Are you sure you want to delete this item?</T>`,
    targets: {
      en: "Are you sure you want to delete this item?",
      zh: "确定要删除此物品吗？",
      hi: "क्या आप वाकई इस आइटम को हटाना चाहते हैं?",
      es: "¿Seguro que quieres eliminar este artículo?",
      fr: "Voulez-vous vraiment supprimer cet article ?",
      bn: "আপনি কি নিশ্চিত এই আইটেমটি মুছে ফেলতে চান?",
      pt: "Tem certeza de que deseja excluir este item?",
      ru: "Вы уверены, что хотите удалить этот предмет?",
      id: "Yakin ingin menghapus item ini?",
      de: "Möchten Sie diesen Artikel wirklich löschen?",
      ja: "このアイテムを削除してもよろしいですか？",
      tr: "Bu öğeyi silmek istediğinizden emin misiniz?",
      vi: "Bạn có chắc muốn xóa mục này không?",
      ko: "이 항목을 삭제하시겠습니까?",
      it: "Sei sicuro di voler eliminare questo articolo?",
      el: "Είστε σίγουροι ότι θέλετε να διαγράψετε αυτό το αντικείμενο;",
      pl: "Czy na pewno chcesz usunąć ten element?",
      nl: "Weet je zeker dat je dit item wilt verwijderen?",
      uk: "Ви впевнені, що хочете видалити цей предмет?",
      ro: "Ești sigur că vrei să ștergi acest articol?"
    }
  },
  {
    id: "cancel",
    jsx: `<T>Cancel</T>`,
    targets: {
      en: "Cancel",
      zh: "取消",
      hi: "रद्द करें",
      es: "Cancelar",
      fr: "Annuler",
      bn: "বাতিল করুন",
      pt: "Cancelar",
      ru: "Отменить",
      id: "Batal",
      de: "Abbrechen",
      ja: "キャンセル",
      tr: "İptal et",
      vi: "Hủy",
      ko: "취소",
      it: "Annulla",
      el: "Ακύρωση",
      pl: "Anuluj",
      nl: "Annuleren",
      uk: "Скасувати",
      ro: "Anulează"
    }
  },
  {
    id: "delete",
    jsx: `<T>Delete</T>`,
    targets: {
      en: "Delete",
      zh: "删除",
      hi: "हटाएं",
      es: "Eliminar",
      fr: "Supprimer",
      bn: "মুছুন",
      pt: "Excluir",
      ru: "Удалить",
      id: "Hapus",
      de: "Löschen",
      ja: "削除",
      tr: "Sil",
      vi: "Xóa",
      ko: "삭제",
      it: "Elimina",
      el: "Διαγραφή",
      pl: "Usuń",
      nl: "Verwijderen",
      uk: "Видалити",
      ro: "Șterge"
    }
  },
  {
    id: "edit-item",
    jsx: `<T>Edit Item</T>`,
    targets: {
      en: "Edit Item",
      zh: "编辑物品",
      hi: "आइटम संपादित करें",
      es: "Editar artículo",
      fr: "Modifier l’article",
      bn: "আইটেম সম্পাদনা করুন",
      pt: "Editar item",
      ru: "Изменить предмет",
      id: "Sunting Item",
      de: "Artikel bearbeiten",
      ja: "アイテムを編集",
      tr: "Öğeyi düzenle",
      vi: "Chỉnh sửa mục",
      ko: "항목 편집",
      it: "Modifica articolo",
      el: "Επεξεργασία Αντικειμένου",
      pl: "Edytuj element",
      nl: "Item bewerken",
      uk: "Редагувати предмет",
      ro: "Editează articol"
    }
  },
  {
    id: "name",
    jsx: `<T>Name</T>`,
    targets: {
      en: "Name",
      zh: "名称",
      hi: "नाम",
      es: "Nombre",
      fr: "Nom",
      bn: "নাম",
      pt: "Nome",
      ru: "Имя",
      id: "Nama",
      de: "Name",
      ja: "名前",
      tr: "Ad",
      vi: "Tên",
      ko: "이름",
      it: "Nome",
      el: "Όνομα",
      pl: "Nazwa",
      nl: "Naam",
      uk: "Ім’я",
      ro: "Nume"
    }
  },
  {
    id: "description-optional",
    jsx: `<T>Description (optional)</T>`,
    targets: {
      en: "Description (optional)",
      zh: "描述（可选）",
      hi: "विवरण (वैकल्पिक)",
      es: "Descripción (opcional)",
      fr: "Description (facultatif)",
      bn: "বিবরণ (ঐচ্ছিক)",
      pt: "Descrição (opcional)",
      ru: "Описание (необязательно)",
      id: "Deskripsi (opsional)",
      de: "Beschreibung (optional)",
      ja: "説明（任意）",
      tr: "Açıklama (isteğe bağlı)",
      vi: "Mô tả (tùy chọn)",
      ko: "설명 (선택)",
      it: "Descrizione (facoltativa)",
      el: "Περιγραφή (προαιρετικό)",
      pl: "Opis (opcjonalnie)",
      nl: "Beschrijving (optioneel)",
      uk: "Опис (необов’язково)",
      ro: "Descriere (opțional)"
    }
  },
  {
    id: "saving",
    jsx: `<T>Saving...</T>`,
    targets: {
      en: "Saving...",
      zh: "保存中...",
      hi: "सहेजा जा रहा है...",
      es: "Guardando...",
      fr: "Enregistrement...",
      bn: "সংরক্ষণ করা হচ্ছে...",
      pt: "Salvando...",
      ru: "Сохранение...",
      id: "Menyimpan...",
      de: "Wird gespeichert...",
      ja: "保存中...",
      tr: "Kaydediliyor...",
      vi: "Đang lưu...",
      ko: "저장 중...",
      it: "Salvat...",
      el: "Αποθήκευση...",
      pl: "Zapisywanie...",
      nl: "Opslaan...",
      uk: "Збереження...",
      ro: "Se salvează..."
    }
  },
  {
    id: "save",
    jsx: `<T>Save</T>`,
    targets: {
      en: "Save",
      zh: "保存",
      hi: "सहेजें",
      es: "Guardar",
      fr: "Enregistrer",
      bn: "সংরক্ষণ করুন",
      pt: "Salvar",
      ru: "Сохранить",
      id: "Simpan",
      de: "Speichern",
      ja: "保存",
      tr: "Kaydet",
      vi: "Lưu",
      ko: "저장",
      it: "Salva",
      el: "Αποθήκευση",
      pl: "Zapisz",
      nl: "Opslaan",
      uk: "Зберегти",
      ro: "Salvează"
    }
  },
  {
    id: "no-items",
    jsx: `<T>No Items</T>`,
    targets: {
      en: "No Items",
      zh: "没有物品",
      hi: "कोई आइटम नहीं",
      es: "Sin artículos",
      fr: "Aucun article",
      bn: "কোনো আইটেম নেই",
      pt: "Nenhum item",
      ru: "Нет предметов",
      id: "Tidak ada item",
      de: "Keine Artikel",
      ja: "アイテムなし",
      tr: "Öğe yok",
      vi: "Không có mục",
      ko: "항목 없음",
      it: "Nessun articolo",
      el: "Δεν υπάρχουν αντικείμενα",
      pl: "Brak elementów",
      nl: "Geen items",
      uk: "Немає предметів",
      ro: "Niciun articol"
    }
  },
  {
    id: "create-new-item",
    jsx: `<T>Create new Item</T>`,
    targets: {
      en: "Create new Item",
      zh: "创建新物品",
      hi: "नया आइटम बनाएं",
      es: "Crear nuevo artículo",
      fr: "Créer un nouvel article",
      bn: "নতুন আইটেম তৈরি করুন",
      pt: "Criar novo item",
      ru: "Создать новый предмет",
      id: "Buat Item baru",
      de: "Neuen Artikel erstellen",
      ja: "新しいアイテムを作成",
      tr: "Yeni öğe oluştur",
      vi: "Tạo mục mới",
      ko: "새 항목 생성",
      it: "Crea nuovo articolo",
      el: "Δημιουργία νέου Αντικειμένου",
      pl: "Utwórz nowy element",
      nl: "Nieuw item maken",
      uk: "Створити новий предмет",
      ro: "Creează articol nou"
    }
  },
  {
    id: "remove-member",
    jsx: `<T>Remove member?</T>`,
    targets: {
      en: "Remove member?",
      zh: "移除成员？",
      hi: "क्या सदस्य हटाएं?",
      es: "¿Eliminar miembro?",
      fr: "Retirer le membre ?",
      bn: "সদস্য সরাবেন?",
      pt: "Remover membro?",
      ru: "Удалить участника?",
      id: "Hapus anggota?",
      de: "Mitglied entfernen?",
      ja: "メンバーを削除しますか？",
      tr: "Üye kaldırılsın mı?",
      vi: "Xóa thành viên?",
      ko: "멤버를 제거하시겠습니까?",
      it: "Rimuovere il membro?",
      el: ["Αυτό θα αφαιρέσει τον ", v1, " από την οργάνωση."],
      pl: "Usunąć członka?",
      nl: "Lid verwijderen?",
      uk: "Видалити учасника?",
      ro: "Elimini membrul?"
    }
  },
  {
    id: "yes",
    jsx: `<T>Yes</T>`,
    targets: {
      en: "Yes",
      zh: "是",
      hi: "हाँ",
      es: "Sí",
      fr: "Oui",
      bn: "হ্যাঁ",
      pt: "Sim",
      ru: "Да",
      id: "Ya",
      de: "Ja",
      ja: "はい",
      tr: "Evet",
      vi: "Có",
      ko: "예",
      it: "Sì",
      el: "Ναι",
      pl: "Tak",
      nl: "Ja",
      uk: "Так",
      ro: "Da"
    }
  },
  {
    id: "view",
    jsx: `<T>View</T>`,
    targets: {
      en: "View",
      zh: "查看",
      hi: "देखें",
      es: "Ver",
      fr: "Voir",
      bn: "দেখুন",
      pt: "Ver",
      ru: "Просмотр",
      id: "Lihat",
      de: "Ansehen",
      ja: "表示",
      tr: "Görüntüle",
      vi: "Xem",
      ko: "보기",
      it: "Visualizza",
      el: "Προβολή",
      pl: "Pokaż",
      nl: "Bekijk",
      uk: "Перегляд",
      ro: "Vezi"
    }
  },
  {
    id: "reject",
    jsx: `<T>Reject</T>`,
    targets: {
      en: "Reject",
      zh: "拒绝",
      hi: "अस्वीकार करें",
      es: "Rechazar",
      fr: "Refuser",
      bn: "বাতিল করুন",
      pt: "Rejeitar",
      ru: "Отклонить",
      id: "Tolak",
      de: "Ablehnen",
      ja: "却下",
      tr: "Reddet",
      vi: "Từ chối",
      ko: "거절",
      it: "Rifiuta",
      el: "Απόρριψη",
      pl: "Odrzuć",
      nl: "Afwijzen",
      uk: "Відхилити",
      ro: "Respinge"
    }
  },
  {
    id: "accept",
    jsx: `<T>Accept</T>`,
    targets: {
      en: "Accept",
      zh: "接受",
      hi: "स्वीकार करें",
      es: "Aceptar",
      fr: "Accepter",
      bn: "গ্রহণ করুন",
      pt: "Aceitar",
      ru: "Принять",
      id: "Terima",
      de: "Annehmen",
      ja: "承認",
      tr: "Kabul et",
      vi: "Chấp nhận",
      ko: "수락",
      it: "Accetta",
      el: "Αποδοχή",
      pl: "Akceptuj",
      nl: "Accepteren",
      uk: "Прийняти",
      ro: "Acceptă"
    }
  },
  {
    id: "all-day",
    jsx: `<T>all day</T>`,
    targets: {
      en: "all day",
      zh: "全天",
      hi: "पूरे दिन",
      es: "todo el día",
      fr: "toute la journée",
      bn: "পুরো দিন",
      pt: "o dia todo",
      ru: "весь день",
      id: "sepanjang hari",
      de: "ganztägig",
      ja: "終日",
      tr: "tüm gün",
      vi: "cả ngày",
      ko: "종일",
      it: "tutto il giorno",
      el: "όλη τη μέρα",
      pl: "cały dzień",
      nl: "de hele dag",
      uk: "весь день",
      ro: "toată ziua"
    }
  },
  {
    id: "there-was-an-error-while-fetching-the-orgs-you-bel",
    jsx: `<T>There was an error while fetching the orgs you belong to</T>`,
    targets: {
      en: "There was an error while fetching the orgs you belong to",
      zh: "获取你所属的组织时出错",
      hi: "जिन संगठनों का आप हिस्सा हैं, उन्हें प्राप्त करने में त्रुटि हुई",
      es: "Hubo un error al obtener las organizaciones a las que perteneces",
      fr: "Une erreur s’est produite lors de la récupération des organisations auxquelles vous appartenez",
      bn: "আপনি যার অংশ, সেই সংগঠনগুলো ফেচ করার সময় ত্রুটি হয়েছে",
      pt: "Ocorreu um erro ao buscar as organizações às quais você pertence",
      ru: "Произошла ошибка при получении организаций, в которых вы состоите",
      id: "Terjadi kesalahan saat mengambil organisasi yang Anda ikuti",
      de: "Beim Abrufen der Organisationen, denen Sie angehören, ist ein Fehler aufgetreten",
      ja: "所属する組織の取得中にエラーが発生しました",
      tr: "Üyesi olduğunuz organizasyonları alırken bir hata oluştu",
      vi: "Đã xảy ra lỗi khi lấy các tổ chức bạn thuộc",
      ko: "소속된 조직을 가져오는 중 오류가 발생했습니다",
      it: "Si è verificato un errore durante il recupero delle organizzazioni di cui fai parte",
      el: "Παρενεβήθη σφάλμα κατά την ανάκτηση των οργανώσεων στις οποίες ανήκετε",
      pl: "Wystąpił błąd podczas pobierania organizacji, do których należysz",
      nl: "Er was een fout bij het ophalen van de organisaties waaraan je behoort",
      uk: "Сталася помилка під час отримання організацій, до яких ви належите",
      ro: "A apărut o eroare la preluarea organizațiilor din care faci parte"
    }
  },
  {
    id: "you-are-not-a-member-of-an-organization-at",
    jsx: `<T>You are not a member of an organization at</T>`,
    targets: {
      en: "You are not a member of an organization at",
      zh: "你不是以下地址组织的成员",
      hi: "आप इस पते पर संगठन के सदस्य नहीं हैं",
      es: "No eres miembro de una organización en",
      fr: "Vous n’êtes pas membre d’une organisation à",
      bn: "আপনি এই ঠিকানায় কোনো সংগঠনের সদস্য নন",
      pt: "Você não é membro de uma organização em",
      ru: "Вы не являетесь участником организации по адресу",
      id: "Anda bukan anggota organisasi di",
      de: "Sie sind kein Mitglied einer Organisation unter",
      ja: "この組織のメンバーではありません",
      tr: "Şu adresteki bir organizasyonun üyesi değilsiniz",
      vi: "Bạn không phải thành viên của tổ chức tại",
      ko: "다음 주소의 조직 멤버가 아닙니다",
      it: "Non sei membro di un’organizzazione in",
      el: "Δεν είστε μέλος οργάνωσης στο",
      pl: "Nie jesteś członkiem organizacji pod adresem",
      nl: "Je bent geen lid van een organisatie op",
      uk: "Ви не є учасником організації за",
      ro: "Nu ești membru al unei organizații de la"
    }
  },
  {
    id: "no-upcoming-reservations-pick-an-item-from-the-it",
    jsx: `<T>No upcoming reservations. Pick an item from the Items tab to reserve it.</T>`,
    targets: {
      en: "No upcoming reservations. Pick an item from the Items tab to reserve it.",
      zh: "没有即将到来的预约。从物品选项卡中选择一个物品进行预约。",
      hi: "कोई आगामी बुकिंग नहीं। बुक करने के लिए Items टैब से कोई आइटम चुनें।",
      es: "No hay reservas próximas. Elige un artículo de la pestaña Artículos para reservarlo.",
      fr: "Aucune réservation à venir. Choisissez un article dans l’onglet Articles pour le réserver.",
      bn: "কোনো আসন্ন রিজার্ভেশন নেই। রিজার্ভ করতে Items ট্যাব থেকে একটি আইটেম বেছে নিন।",
      pt: "Nenhuma reserva futura. Escolha um item na aba Itens para reservá-lo.",
      ru: "Нет предстоящих бронирований. Выберите предмет на вкладке «Предметы», чтобы забронировать его.",
      id: "Tidak ada reservasi mendatang. Pilih item dari tab Item untuk memesannya.",
      de: "Keine anstehenden Reservierungen. Wählen Sie einen Artikel aus dem Tab Artikel, um ihn zu reservieren.",
      ja: "今後の予約はありません。アイテムタブからアイテムを選んで予約してください。",
      tr: "Yaklaşan rezervasyon yok. Rezerve etmek için Öğeler sekmesinden bir öğe seçin.",
      vi: "Chưa có đặt chỗ nào sắp tới. Chọn một mục từ tab Các mục để đặt.",
      ko: "예정된 예약이 없습니다. 항목 탭에서 항목을 선택하여 예약하세요.",
      it: "Nessuna prenotazione imminente. Scegli un articolo dalla scheda Articoli per prenotarlo.",
      el: "Δεν υπάρχουν επερχόμενες κρατήσεις. Επιλέξτε ένα αντικείμενο από την καρτέλα Αντικείμενα για να το κρατήσετε.",
      pl: "Brak nadchodzących rezerwacji. Wybierz element z zakładki Elementy, aby go zarezerwować.",
      nl: "Geen komende reserveringen. Kies een item uit het tabblad Items om het te reserveren.",
      uk: "Немає майбутніх бронювань. Оберіть предмет на вкладці «Предмети», щоб забронювати його.",
      ro: "Nicio rezervare viitoare. Alege un articol din fila Articole pentru a-l rezerva."
    }
  },
  {
    id: "awaiting-approval",
    jsx: `<T>Awaiting approval</T>`,
    targets: {
      en: "Awaiting approval",
      zh: "等待审批",
      hi: "अनुमति प्रतीक्षा में",
      es: "En espera de aprobación",
      fr: "En attente d’approbation",
      bn: "অনুমোদনের অপেক্ষায়",
      pt: "Aguardando aprovação",
      ru: "Ожидает одобрения",
      id: "Menunggu persetujuan",
      de: "Wartet auf Genehmigung",
      ja: "承認待ち",
      tr: "Onay bekleniyor",
      vi: "Đang chờ phê duyệt",
      ko: "승인 대기 중",
      it: "In attesa di approvazione",
      el: "Σε αναμονή έγκρισης",
      pl: "Oczekuje na zatwierdzenie",
      nl: "Wacht op goedkeuring",
      uk: "Очікує на схвалення",
      ro: "În așteptarea aprobării"
    }
  },
  {
    id: "canceled",
    jsx: `<T>Canceled</T>`,
    targets: {
      en: "Canceled",
      zh: "已取消",
      hi: "रद्द",
      es: "Cancelada",
      fr: "Annulée",
      bn: "বাতিল করা হয়েছে",
      pt: "Cancelada",
      ru: "Отменено",
      id: "Dibatalkan",
      de: "Storniert",
      ja: "キャンセル済み",
      tr: "İptal edildi",
      vi: "Đã hủy",
      ko: "취소됨",
      it: "Annullata",
      el: "Ακυρώθηκε",
      pl: "Anulowano",
      nl: "Geannuleerd",
      uk: "Скасовано",
      ro: "Anulat"
    }
  },
  {
    id: "confirmed",
    jsx: `<T>Confirmed</T>`,
    targets: {
      en: "Confirmed",
      zh: "已确认",
      hi: "पुष्टि की गई",
      es: "Confirmada",
      fr: "Confirmée",
      bn: "নিশ্চিত",
      pt: "Confirmada",
      ru: "Подтверждено",
      id: "Dikonfirmasi",
      de: "Bestätigt",
      ja: "確定済み",
      tr: "Onaylandı",
      vi: "Đã xác nhận",
      ko: "확인됨",
      it: "Confermata",
      el: "Επιβεβαιώθηκε",
      pl: "Potwierdzono",
      nl: "Bevestigd",
      uk: "Підтверджено",
      ro: "Confirmat"
    }
  },
  {
    id: "cancel-this-reservation",
    jsx: `<T>Cancel this reservation?</T>`,
    targets: {
      en: "Cancel this reservation?",
      zh: "取消此预约？",
      hi: "क्या यह बुकिंग रद्द करें?",
      es: "¿Cancelar esta reserva?",
      fr: "Annuler cette réservation ?",
      bn: "এই রিজার্ভেশনটি বাতিল করবেন?",
      pt: "Cancelar esta reserva?",
      ru: "Отменить это бронирование?",
      id: "Batalkan reservasi ini?",
      de: "Diese Reservierung stornieren?",
      ja: "この予約をキャンセルしますか？",
      tr: "Bu rezervasyonu iptal edilsin mi?",
      vi: "Hủy đặt chỗ này?",
      ko: "이 예약을 취소하시겠습니까?",
      it: "Annullare questa prenotazione?",
      el: "Ακύρωση αυτής της κράτησης;",
      pl: "Anulować tę rezerwację?",
      nl: "Deze reservering annuleren?",
      uk: "Скасувати це бронювання?",
      ro: "Anulezi această rezervare?"
    }
  },
  {
    id: "the-item-will-be-free-for-others-to-book",
    jsx: `<T>The item will be free for others to book.</T>`,
    targets: {
      en: "The item will be free for others to book.",
      zh: "该物品将可供他人预订。",
      hi: "आइटम अब दूसरों द्वारा बुक किया जा सकता है।",
      es: "El artículo estará libre para que otros lo reserven.",
      fr: "L’article sera libre pour que d’autres le réservent.",
      bn: "আইটেমটি এখন অন্যদের জন্য বুক করার জন্য মুক্ত হবে।",
      pt: "O item ficará livre para outros reservarem.",
      ru: "Предмет станет свободным для бронирования другими.",
      id: "Item akan tersedia untuk dipesan orang lain.",
      de: "Der Artikel wird für andere frei zum Buchen sein.",
      ja: "アイテムは他の人が予約できるよう空きになります。",
      tr: "Öğe, diğerlerinin rezerve etmesi için boş olacaktır.",
      vi: "Mục sẽ trống để người khác đặt.",
      ko: "이 항목은 다른 사람이 예약할 수 있게 됩니다.",
      it: "L’articolo sarà libero per essere prenotato da altri.",
      el: "Το αντικείμενο θα είναι ελεύθερο για κράτηση από άλλους.",
      pl: "Element będzie wolny do rezerwacji przez innych.",
      nl: "Het item zal vrij zijn voor anderen om te reserveren.",
      uk: "Предмет стане вільним для бронювання іншими.",
      ro: "Articolul va fi liber pentru a fi rezervat de alții."
    }
  },
  {
    id: "keep-it",
    jsx: `<T>Keep it</T>`,
    targets: {
      en: "Keep it",
      zh: "保留",
      hi: "यह रखें",
      es: "Conservarla",
      fr: "La conserver",
      bn: "এটি রাখুন",
      pt: "Manter",
      ru: "Оставить",
      id: "Simpan",
      de: "Behalten",
      ja: "そのままにする",
      tr: "Sakla",
      vi: "Giữ lại",
      ko: "보관하기",
      it: "Conservalo",
      el: "Αφήστε το",
      pl: "Zachowaj",
      nl: "Behouden",
      uk: "Залишити",
      ro: "Păstrează-l"
    }
  },
  {
    id: "cancel-reservation",
    jsx: `<T>Cancel reservation</T>`,
    targets: {
      en: "Cancel reservation",
      zh: "取消预约",
      hi: "बुकिंग रद्द करें",
      es: "Cancelar reserva",
      fr: "Annuler la réservation",
      bn: "রিজার্ভেশন বাতিল করুন",
      pt: "Cancelar reserva",
      ru: "Отменить бронирование",
      id: "Batal reservasi",
      de: "Reservierung stornieren",
      ja: "予約をキャンセル",
      tr: "Rezervasyonu iptal et",
      vi: "Hủy đặt chỗ",
      ko: "예약 취소",
      it: "Annulla prenotazione",
      el: "Ακύρωση κράτησης",
      pl: "Anuluj rezerwację",
      nl: "Reservering annuleren",
      uk: "Скасувати бронювання",
      ro: "Anulează rezervarea"
    }
  },
  {
    id: "my-reservations",
    jsx: `<T>My Reservations</T>`,
    targets: {
      en: "My Reservations",
      zh: "我的预约",
      hi: "मेरी बुकिंग",
      es: "Mis reservas",
      fr: "Mes réservations",
      bn: "আমার রিজার্ভেশন",
      pt: "Minhas reservas",
      ru: "Мои бронирования",
      id: "Reservasi Saya",
      de: "Meine Reservierungen",
      ja: "マイ予約",
      tr: "Rezervasyonlarım",
      vi: "Đặt chỗ của tôi",
      ko: "내 예약",
      it: "Le mie prenotazioni",
      el: "Οι Κρατήσεις Μου",
      pl: "Moje rezerwacje",
      nl: "Mijn reserveringen",
      uk: "Мої бронювання",
      ro: "Rezervările mele"
    }
  },
  {
    id: "pick-an-item-to-see-when-it-is-free-and-reserve-it",
    jsx: `<T>Pick an item to see when it is free and reserve it.</T>`,
    targets: {
      en: "Pick an item to see when it is free and reserve it.",
      zh: "选择一个物品以查看其空闲时间并预约。",
      hi: "देखने के लिए कि यह कब खाली है और बुक करने के लिए, कोई आइटम चुनें।",
      es: "Elige un artículo para ver cuándo está libre y reservarlo.",
      fr: "Choisissez un article pour voir quand il est libre et le réserver.",
      bn: "দেখতে ও রিজার্ভ করতে একটি আইটেম বেছে নিন।",
      pt: "Escolha um item para ver quando está livre e reservá-lo.",
      ru: "Выберите предмет, чтобы посмотреть, когда он свободен, и забронировать его.",
      id: "Pilih item untuk melihat kapan tersedia dan memesannya.",
      de: "Wählen Sie einen Artikel, um zu sehen, wann er frei ist, und reservieren Sie ihn.",
      ja: "アイテムを選ぶと、空き状況を確認して予約できます。",
      tr: "Ne zaman boş olduğunu görmek ve rezerve etmek için bir öğe seçin.",
      vi: "Chọn một mục để xem khi nào nó trống và đặt.",
      ko: "항목을 선택하여 사용 가능 여부를 확인하고 예약하세요.",
      it: "Scegli un articolo per vedere quando è libero e prenotarlo.",
      el: "Επιλέξτε ένα αντικείμενο για να δείτε πότε είναι ελεύθερο και να το κρατήσετε.",
      pl: "Wybierz element, aby zobaczyć, kiedy jest wolny, i zarezerwować go.",
      nl: "Kies een item om te zien wanneer het vrij is en reserveer het.",
      uk: "Оберіть предмет, щоб побачити, коли він вільний, і забронюйте його.",
      ro: "Alege un articol pentru a vedea când este liber și pentru a-l rezerva."
    }
  },
  {
    id: "there-was-an-error-while-fetching-your-admin-statu",
    jsx: `<T>There was an error while fetching your admin status</T>`,
    targets: {
      en: "There was an error while fetching your admin status",
      zh: "获取你的管理员状态时出错",
      hi: "आपकी एडमिन स्थिति प्राप्त करने में त्रुटि हुई",
      es: "Hubo un error al obtener tu estado de admin",
      fr: "Une erreur s’est produite lors de la récupération de votre statut admin",
      bn: "আপনার অ্যাডমিন স্ট্যাটাস ফেচ করার সময় ত্রুটি হয়েছে",
      pt: "Ocorreu um erro ao buscar seu status de admin",
      ru: "Произошла ошибка при получении вашего статуса админа",
      id: "Terjadi kesalahan saat mengambil status admin Anda",
      de: "Beim Abrufen Ihres Admin-Status ist ein Fehler aufgetreten",
      ja: "管理者ステータスの取得中にエラーが発生しました",
      tr: "Admin durumunuzu alırken bir hata oluştu",
      vi: "Đã xảy ra lỗi khi lấy trạng thái quản trị của bạn",
      ko: "관리자 상태를 가져오는 중 오류가 발생했습니다",
      it: "Si è verificato un errore durante il recupero del tuo stato admin",
      el: "Παρενεβήθη σφάλμα κατά την ανάκτηση της κατάστασης διαχειριστή",
      pl: "Wystąpił błąd podczas pobierania Twojego statusu admina",
      nl: "Er was een fout bij het ophalen van je beheerdersstatus",
      uk: "Сталася помилка під час отримання вашого статусу адміна",
      ro: "A apărut o eroare la preluarea statutului tău de admin"
    }
  },
  {
    id: "failed-fetch-for-org-at",
    jsx: `<T>Failed fetch for org at</T>`,
    targets: {
      en: "Failed fetch for org at",
      zh: "获取位于以下地址的组织失败",
      hi: "इस पते पर संगठन प्राप्त करने में विफल",
      es: "Error al obtener la organización en",
      fr: "Échec de la récupération de l’organisation à",
      bn: "এই ঠিকানায় সংগঠন ফেচ করা ব্যর্থ",
      pt: "Falha ao buscar a organização em",
      ru: "Не удалось получить организацию по адресу",
      id: "Gagal mengambil organisasi di",
      de: "Abrufen der Organisation unter fehlgeschlagen",
      ja: "の組織の取得に失敗しました",
      tr: "Şu adresteki organizasyonun alınması başarısız oldu",
      vi: "Không lấy được tổ chức tại",
      ko: "다음 주소의 조직을 가져오지 못했습니다",
      it: "Recupero dell’organizzazione in",
      el: "Αποτυχία ανάκτησης οργάνωσης στο",
      pl: "Pobranie organizacji z adresu nie powiodło się",
      nl: "Ophalen van organisatie op mislukt",
      uk: "Не вдалося отримати організацію за",
      ro: "Preluarea organizației de la a eșuat"
    }
  },
  {
    id: "organization-does-not-exists-at",
    jsx: `<T>Organization does not exists at</T>`,
    targets: {
      en: "Organization does not exists at",
      zh: "该地址不存在组织",
      hi: "संगठन इस पते पर मौजूद नहीं है",
      es: "La organización no existe en",
      fr: "L’organisation n’existe pas à",
      bn: "এই ঠিকানায় সংগঠন নেই",
      pt: "A organização não existe em",
      ru: "Организации по адресу не существует",
      id: "Organisasi tidak ada di",
      de: "Organisation existiert nicht unter",
      ja: "の組織が存在しません",
      tr: "Organizasyon şu adreste mevcut değil",
      vi: "Tổ chức không tồn tại tại",
      ko: "다음 주소에 조직이 없습니다",
      it: "L’organizzazione non esiste in",
      el: "Η οργάνωση δεν υπάρχει στο",
      pl: "Organizacja nie istnieje pod adresem",
      nl: "Organisatie bestaat niet op",
      uk: "Організація за не існує",
      ro: "Organizația nu există la"
    }
  },
  {
    id: "there-was-an-error-while-requesting-your-admin-sta",
    jsx: `<T>There was an error while requesting your admin status</T>`,
    targets: {
      en: "There was an error while requesting your admin status",
      zh: "请求你的管理员状态时出错",
      hi: "आपकी एडमिन स्थिति अनुरोध करने में त्रुटि हुई",
      es: "Hubo un error al solicitar tu estado de admin",
      fr: "Une erreur s’est produite lors de la demande de votre statut admin",
      bn: "আপনার অ্যাডমিন স্ট্যাটাস অনুরোধের সময় ত্রুটি হয়েছে",
      pt: "Ocorreu um erro ao solicitar seu status de admin",
      ru: "Произошла ошибка при запросе вашего статуса админа",
      id: "Terjadi kesalahan saat meminta status admin Anda",
      de: "Beim Abrufen Ihres Admin-Status ist ein Fehler aufgetreten",
      ja: "管理者ステータスのリクエスト中にエラーが発生しました",
      tr: "Admin durumunuzu isterken bir hata oluştu",
      vi: "Đã xảy ra lỗi khi yêu cầu trạng thái quản trị của bạn",
      ko: "관리자 상태를 요청하는 중 오류가 발생했습니다",
      it: "Si è verificato un errore durante la richiesta del tuo stato admin",
      el: "Παρενεβήθη σφάλμα κατά τον έλεγχο της κατάστασης διαχειριστή",
      pl: "Wystąpił błąd podczas żądania Twojego statusu admina",
      nl: "Er was een fout bij het aanvragen van je beheerdersstatus",
      uk: "Сталася помилка під час запиту вашого статусу адміна",
      ro: "A apărut o eroare la solicitarea statutului tău de admin"
    }
  },
  {
    id: "thats-a-bummer-looks-like-you-just-might-have-to",
    jsx: `<T>Thats a bummer. Looks like you just might have to wait around. And hope someone helps you out. Adds you or something. Well, good luck with that.</T>`,
    targets: {
      en: "Thats a bummer. Looks like you just might have to wait around. And hope someone helps you out. Adds you or something. Well, good luck with that.",
      zh: "真遗憾。看起来你可能得等着了。希望有人帮你一把，把你加进去什么的。祝你好运。",
      hi: "यह तो बुरा है। लगता है आपको बस इंतज़ार करना पड़ेगा। और उम्मीद कि कोई आपकी मदद कर दे। आपको जोड़ दे या कुछ ऐसा। चलो, इसमें आपको शुभकामनाएँ।",
      es: "Qué pena. Parece que probablemente tengas que esperar. Y esperar que alguien te ayude. Que te añada o algo así. Bueno, mucha suerte con eso.",
      fr: "C'est dommage. Il semble que vous deviez attendre. Et espérer que quelqu'un vous aide. Qu'il vous ajoute ou quelque chose. Bon, bonne chance avec ça.",
      bn: "এটা খুবই দুঃখজনক। মনে হচ্ছে আপনাকে শুধু অপেক্ষা করতে হবে। আর আশা করতে হবে কেউ আপনাকে সাহায্য করে। আপনাকে যোগ করে দেয় বা এমনকি। ঠিক আছে, এতে আপনার শুভকামনা।",
      pt: "Que pena. Parece que você talvez tenha que esperar. E torcer para que alguém te ajude. Que te adicione ou algo assim. Bem, boa sorte com isso.",
      ru: "Как жаль. Похоже, вам придётся подождать. И надеяться, что кто-то вам поможет. Добавит вас или что-то в этом роде. Ну, удачи с этим.",
      id: "Sayang sekali. Sepertinya Anda harus menunggu. Dan berharap seseorang membantu Anda. Menambahkan Anda atau semacamnya. Ya sudah, semoga berhasil.",
      de: "Das ist schade. Es sieht so aus, als müsstest du einfach warten. Und hoffen, dass dir jemand hilft. Dich hinzufügt oder so. Naja, viel Glück damit.",
      ja: "残念なことです。少し待つしかないようです。誰かが手伝ってくれることを祈りましょう。追加してくれるか何か。まあ、頑張って。",
      tr: "Ne yazık ki. Görünüşe göre biraz beklemeniz gerekecek. Ve birinin size yardım etmesini umut edeceksiniz. Sizi ekleyecek veya benzeri bir şey. Peki, bununla ilgili bol şans.",
      vi: "Thật đáng tiếc. Có vẻ như bạn chỉ có thể phải chờ. Và hy vọng có ai đó giúp bạn. Thêm bạn vào hoặc điều gì đó. Chà, chúc bạn may mắn.",
      ko: "아쉬군요. 그냥 기다려야 할 것 같습니다. 누군가 도와주길 바라야겠죠. 추가해 주거나 뭐 그런 거겠죠. 자, 화이팅하세요.",
      it: "Che peccato. Sembra che tu debba semplicemente aspettare. E sperare che qualcuno ti aiuti. Ti aggiunga o qualcosa del genere. Beh, in bocca al lupo.",
      el: "Πάρενε. Φαίνεται ότι ίσως απλώς να πρέπει να περιμένετε. Και να ελπίζετε ότι κάποιος θα σας βοηθήσει. Θα σας προσθέσει ή κάτι τέτοιο. Λοιπόν, καλή τύχη.",
      pl: "To przykro. Wygląda na to, że musisz po prostu poczekać. I liczyć, że ktoś Ci pomoże. Dodaje Cię lub coś takiego. Cóż, powodzenia.",
      nl: "Dat is jam. Het lijkt erop dat je simpelweg moet wachten. En hopen dat iemand je helpt. Je toevoegt of zo. Nou, veel succes ermee.",
      uk: "Це прикро. Схоже, вам доведеться просто почекати. І сподіватися, що хтось допоможе. Додасть вас або щось подібне. Ну, удачі з цим.",
      ro: "E păcat. Pare că trebuie pur și simplu să aștepți. Și să speri că cineva te ajută. Te adaugă sau ceva de genul. Ei bine, noroc cu asta."
    }
  },
  {
    id: "ask-an-admin-of-a-club-or-residence-hall-to-add-yo",
    jsx: `<T>Ask an admin of a club or residence hall to add you as a member. Once they do, its items will show up here.</T>`,
    targets: {
      en: "Ask an admin of a club or residence hall to add you as a member. Once they do, its items will show up here.",
      zh: "请社团或宿舍的管理员将你添加为成员。一旦他们这样做，其物品就会显示在这里。",
      hi: "एक क्लब या रेजिडेंस हॉल के एडमिन से आपको एक सदस्य के रूप में जोड़ने को कहें। एक बार वे ऐसा कर देंगे, तो उसके आइटम यहाँ दिखाई देंगे।",
      es: "Pide a un administrador de un club o residencia que te añada como miembro. Una vez que lo hagan, sus artículos aparecerán aquí.",
      fr: "Demandez à un administrateur d'un club ou d'une résidence de vous ajouter en tant que membre. Une fois fait, ses articles s'afficheront ici.",
      bn: "একটি ক্লাব বা রেজিডেন্স হলের অ্যাডমিনকে আপনাকে সদস্য হিসেবে যোগ করতে বলুন। একবার তারা তা করলে, তার আইটেমগুলো এখানে দেখা যাবে।",
      pt: "Peça a um administrador de um clube ou residência que adicione você como membro. Uma vez que façam isso, seus itens aparecerão aqui.",
      ru: "Попросите администратора организации или общежития добавить вас как участника. Как только они это сделают, его предметы появятся здесь.",
      id: "Minta admin klub atau asrama untuk menambahkan Anda sebagai anggota. Begitu mereka melakukannya, itemnya akan muncul di sini.",
      de: "Bitte einen Admin eines Vereins oder Wohnheims, dich als Mitglied hinzuzufügen. Sobald sie das tun, werden seine Artikel hier angezeigt.",
      ja: "クラブや寮の管理者にメンバーとして追加してもらうよう依頼してください。そうすると、そのアイテムがここに表示されます。",
      tr: "Bir kulüp veya yurdun yöneticisinden sizi bir üye olarak eklemesini isteyin. Bunu yaptıklarında, eşyaları burada görünecek.",
      vi: "Yêu cầu quản trị viên của một câu lạc bộ hoặc ký túc xá thêm bạn thành thành viên. Một khi họ làm điều đó, các vật phẩm của nó sẽ xuất hiện ở đây.",
      ko: "클럽이나 기숙사의 관리자에게 멤버로 추가해 달라고 요청하세요. 그렇게 하면 그 아이템이 여기에 표시됩니다.",
      it: "Chiedi a un amministratore di un club o di una residenza di aggiungerti come membro. Una volta fatto, i suoi articoli compariranno qui.",
      el: "Ζητήστε από διαχειριστή συλλόγου ή εστίας να σας προσθέσει ως μέλος. Μόλις το κάνει, τα αντικείμενά του θα εμφανιστούν εδώ.",
      pl: "Poproś administratora klubu lub domu studenckiego o dodanie Cię jako członka. Gdy to zrobią, jego przedmioty pojawią się tutaj.",
      nl: "Vraag een beheerder van een club of studentenwoning om je als lid toe te voegen. Zodra ze dat doen, verschijnen zijn items hier.",
      uk: "Попросіть адміністратора організації або гуртожитку додати вас як учасника. Щойно вони це зроблять, його речі з'являться тут.",
      ro: "Cereți unui administrator al unui club sau al unui cămin să vă adauge ca membru. Odată ce fac asta, articolele lui vor apărea aici."
    }
  },
  {
    id: "not-your-reservation",
    jsx: `<T>Not your reservation</T>`,
    targets: {
      en: "Not your reservation",
      zh: "不是你的预约",
      hi: "यह आपकी बुकिंग नहीं है",
      es: "No es tu reserva",
      fr: "Ce n’est pas votre réservation",
      bn: "এটি আপনার রিজার্ভেশন নয়",
      pt: "Não é sua reserva",
      ru: "Это не ваше бронирование",
      id: "Bukan reservasi Anda",
      de: "Nicht Ihre Reservierung",
      ja: "あなたの予約ではありません",
      tr: "Bu sizin rezervasyonunuz değil",
      vi: "Không phải đặt chỗ của bạn",
      ko: "당신의 예약이 아닙니다",
      it: "Non è la tua prenotazione",
      el: "Δεν είναι κράτησή σας",
      pl: "To nie jest Twoja rezerwacja",
      nl: "Niet je reservering",
      uk: "Це не ваше бронювання",
      ro: "Nu este rezervarea ta"
    }
  },
  {
    id: "this-reservation-belongs-to-someone-else-the-borr",
    jsx: `<T>This reservation belongs to someone else. The borrower can scan this code to check the item out.</T>`,
    targets: {
      en: "This reservation belongs to someone else. The borrower can scan this code to check the item out.",
      zh: "这个预约属于别人。借款人可以扫描此代码来借出该物品。",
      hi: "यह रिज़र्वेशन किसी और का है। उधार लेने वाला इस कोड को स्कैन करके आइटम चेक आउट कर सकता है।",
      es: "Esta reserva pertenece a otra persona. El prestamista puede escanear este código para descontar el artículo.",
      fr: "Cette réservation appartient à quelqu'un d'autre. L'emprunteur peut scanner ce code pour retirer l'article.",
      bn: "এই বুকিংটি কারওটির নয়। ধারকারী এই কোড স্ক্যান করে আইটেমটি চেক আউট করতে পারেন।",
      pt: "Esta reserva pertence a outra pessoa. O tomador pode escanear este código para retirar o item.",
      ru: "Это бронирование принадлежит кому-то другому. Заёмщик может отсканировать этот код, чтобы выдать предмет.",
      id: "Reservasi ini milik orang lain. Peminjam dapat memindai kode ini untuk melakukan checkout item.",
      de: "Diese Reservierung gehört jemand anderem. Der Leihnehmer kann diesen Code scannen, um den Artikel auszuleihen.",
      ja: "この予約は他の人のものです。借り手がこのコードをスキャンすると、アイテムをチェックアウトできます。",
      tr: "Bu rezervasyon başka birine ait. Ödünç alan bu kodu tarayarak eşyayı ödünç alabilir.",
      vi: "Đặt chỗ này thuộc về người khác. Người mượn có thể quét mã này để trả vật phẩm.",
      ko: "이 예약은 다른 사람의 것입니다. 빌린 사람이 이 코드를 스캔하면 아이템을 체크아웃할 수 있습니다.",
      it: "Questa prenotazione appartiene a qualcun altro. Il prestatore può scansionare questo codice per prelevare l'articolo.",
      el: "Αυτή η κράτηση ανήκει σε κάποιον άλλο. Ο δανειζόμενος μπορεί να σκανάρει αυτόν τον κωδικό για να εκδώσει το αντικείμενο.",
      pl: "Ta rezerwacja należy do kogoś innego. Wypożyczający może zeskanować ten kod, aby wypożyczyć przedmiot.",
      nl: "Deze reservering is van iemand anders. De leningnemer kan deze code scannen om het item uit te lenen.",
      uk: "Це бронювання належить комусь іншому. Позичальник може відсканувати цей код, щоб видати річ.",
      ro: "Această rezervare aparține cuiva altcuiva. Împrumutatorul poate scana acest cod pentru a deconta articolul."
    }
  },
  {
    id: "checked-out",
    jsx: `<T>Checked out</T>`,
    targets: {
      en: "Checked out",
      zh: "已借出",
      hi: "चेक आउट किया गया",
      es: "Retirado",
      fr: "Retiré",
      bn: "চেক আউট করা হয়েছে",
      pt: "Retirado",
      ru: "Выдан",
      id: "Dipinjam",
      de: "Ausgeliehen",
      ja: "貸出済み",
      tr: "Ödünç verildi",
      vi: "Đã mượn ra",
      ko: "대여됨",
      it: "Ritirato",
      el: "Εκδόθηκε",
      pl: "Wypożyczony",
      nl: "Uitgeleend",
      uk: "Видано",
      ro: "Retras"
    }
  },
  {
    id: "check-out-failed",
    jsx: `<T>Check-out failed</T>`,
    targets: {
      en: "Check-out failed",
      zh: "借出失败",
      hi: "चेक-आउट विफल",
      es: "El retiro falló",
      fr: "Échec du retrait",
      bn: "চেক-আউট ব্যর্থ",
      pt: "Falha na retirada",
      ru: "Ошибка выдачи",
      id: "Gagal meminjam",
      de: "Ausleihen fehlgeschlagen",
      ja: "貸出に失敗しました",
      tr: "Ödünç verme başarısız",
      vi: "Mượn ra thất bại",
      ko: "대여 실패",
      it: "Ritiro non riuscito",
      el: "Η έκδοση απέτυχε",
      pl: "Wypożyczenie nie powiodło się",
      nl: "Uitlenen mislukt",
      uk: "Не вдалося видати",
      ro: "Retragerea a eșuat"
    }
  },
  {
    id: "dashboard",
    jsx: `<T>Dashboard</T>`,
    targets: {
      en: "Dashboard",
      zh: "仪表盘",
      hi: "डैशबोर्ड",
      es: "Panel",
      fr: "Tableau de bord",
      bn: "ড্যাশবোর্ড",
      pt: "Painel",
      ru: "Панель",
      id: "Dasbor",
      de: "Dashboard",
      ja: "ダッシュボード",
      tr: "Panel",
      vi: "Bảng điều khiển",
      ko: "대시보드",
      it: "Pannello di controllo",
      el: "Πίνακας",
      pl: "Pulpit",
      nl: "Dashboard",
      uk: "Панель",
      ro: "Panou"
    }
  },
  {
    id: "no-items",
    jsx: `<T>No items</T>`,
    targets: {
      en: "No items",
      zh: "没有物品",
      hi: "कोई आइटम नहीं",
      es: "Sin artículos",
      fr: "Aucun article",
      bn: "কোনো আইটেম নেই",
      pt: "Nenhum item",
      ru: "Нет предметов",
      id: "Tidak ada item",
      de: "Keine Artikel",
      ja: "アイテムなし",
      tr: "Öğe yok",
      vi: "Không có mục",
      ko: "항목 없음",
      it: "Nessun articolo",
      el: "Δεν υπάρχουν αντικείμενα",
      pl: "Brak elementów",
      nl: "Geen items",
      uk: "Немає предметів",
      ro: "Niciun articol"
    }
  },
  {
    id: "revoke",
    jsx: `<T>Revoke</T>`,
    targets: {
      en: "Revoke",
      zh: "撤销",
      hi: "रद्द करें",
      es: "Revocar",
      fr: "Révoquer",
      bn: "বাতিল করুন",
      pt: "Revogar",
      ru: "Отозвать",
      id: "Cabut",
      de: "Widerrufen",
      ja: "取消",
      tr: "Geri al",
      vi: "Thu hồi",
      ko: "회수",
      it: "Revoca",
      el: "Ανακάλωση",
      pl: "Odwołaj",
      nl: "Intrekken",
      uk: "Відкликати",
      ro: "Revocă"
    }
  },
  {
    id: "this-action-is-not-reversible",
    jsx: `<T>This action is not reversible</T>`,
    targets: {
      en: "This action is not reversible",
      zh: "此操作不可撤销",
      hi: "यह कार्रवा पूर्ववत नहीं की जा सकती",
      es: "Esta acción no es reversible",
      fr: "Cette action est irréversible",
      bn: "এই কাজটি আর ফেরানো যাবে না",
      pt: "Esta ação não é reversível",
      ru: "Это действие необратимо",
      id: "Tindakan ini tidak dapat dibatalkan",
      de: "Diese Aktion ist nicht rückgängig zu machen",
      ja: "この操作は元に戻せません",
      tr: "Bu işlem geri alınamaz",
      vi: "Hành động này không thể hoàn tác",
      ko: "이 작업은 되돌릴 수 없습니다",
      it: "Questa azione non è reversibile",
      el: "Αυτή η ενέργεια δεν είναι αναστρέψιμη",
      pl: "Ta akcja nie jest odwracalna",
      nl: "Deze actie is niet omkeerbaar",
      uk: "Цю дію неможливо скасувати",
      ro: "Această acțiune nu este reversibilă"
    }
  },
  {
    id: "super-admin",
    jsx: `<T>Super Admin</T>`,
    targets: {
      en: "Super Admin",
      zh: "超级管理员",
      hi: "सुपर एडमिन",
      es: "Super Admin",
      fr: "Super Admin",
      bn: "সুপার অ্যাডমিন",
      pt: "Super Admin",
      ru: "Супер-админ",
      id: "Super Admin",
      de: "Super-Admin",
      ja: "スーパー管理者",
      tr: "Süper Admin",
      vi: "Quản trị siêu",
      ko: "슈퍼 관리자",
      it: "Super Admin",
      el: "Σούπερ Διαχειριστής",
      pl: "Super Admin",
      nl: "Superbeheerder",
      uk: "Супер-адмін",
      ro: "Super Admin"
    }
  },
  {
    id: "admin",
    jsx: `<T>Admin</T>`,
    targets: {
      en: "Admin",
      zh: "管理员",
      hi: "एडमिन",
      es: "Admin",
      fr: "Admin",
      bn: "অ্যাডমিন",
      pt: "Admin",
      ru: "Админ",
      id: "Admin",
      de: "Admin",
      ja: "管理者",
      tr: "Admin",
      vi: "Quản trị",
      ko: "관리자",
      it: "Admin",
      el: "Διαχειριστής",
      pl: "Admin",
      nl: "Beheerder",
      uk: "Адмін",
      ro: "Admin"
    }
  },
  {
    id: "for-me",
    jsx: `<T>For me</T>`,
    targets: {
      en: "For me",
      zh: "为我",
      hi: "मेरे लिए",
      es: "Para mí",
      fr: "Pour moi",
      bn: "আমার জন্য",
      pt: "Para mim",
      ru: "Для меня",
      id: "Untuk saya",
      de: "Für mich",
      ja: "自分のため",
      tr: "Benim için",
      vi: "Cho tôi",
      ko: "나를 위한",
      it: "Per me",
      el: "Για εμένα",
      pl: "Dla mnie",
      nl: "Voor mij",
      uk: "Для мене",
      ro: "Pentru mine"
    }
  },
  {
    id: "for-another-user",
    jsx: `<T>For another user</T>`,
    targets: {
      en: "For another user",
      zh: "为其他用户",
      hi: "किसी अन्य उपयोगकर्ता के लिए",
      es: "Para otro usuario",
      fr: "Pour un autre utilisateur",
      bn: "অন্য ব্যবহারকারীর জন্য",
      pt: "Para outro usuário",
      ru: "Для другого пользователя",
      id: "Untuk pengguna lain",
      de: "Für einen anderen Benutzer",
      ja: "他のユーザー用",
      tr: "Başka bir kullanıcı için",
      vi: "Cho người dùng khác",
      ko: "다른 사용자를 위한",
      it: "Per un altro utente",
      el: "Για άλλον χρήστη",
      pl: "Dla innego użytkownika",
      nl: "Voor een andere gebruiker",
      uk: "Для іншого користувача",
      ro: "Pentru alt utilizator"
    }
  },
  {
    id: "this-will-be-attributed-to-your-admin-account",
    jsx: `<T>This will be attributed to your admin account.</T>`,
    targets: {
      en: "This will be attributed to your admin account.",
      zh: "这将归属于你的管理员账户。",
      hi: "यह आपके एडमिन खाते में गिना जाएगा।",
      es: "Esto se atribuirá a tu cuenta de admin.",
      fr: "Cela sera attribué à votre compte admin.",
      bn: "এটি আপনার অ্যাডমিন অ্যাকাউন্টে যুক্ত হবে।",
      pt: "Isso será atribuído à sua conta de admin.",
      ru: "Это будет отнесено к вашему аккаунту админа.",
      id: "Ini akan dikaitkan ke akun admin Anda.",
      de: "Dies wird Ihrem Admin-Konto zugewiesen.",
      ja: "これはあなたの管理者アカウントに帰属されます。",
      tr: "Bu, admin hesabınıza atfedilecektir.",
      vi: "Điều này sẽ được ghi vào tài khoản quản trị của bạn.",
      ko: "이는 관리자 계정에 소속됩니다.",
      it: "Questo verrà attribuito al tuo account admin.",
      el: "Αυτό θα αποδοθεί στον λογαριασμό διαχειριστή σας.",
      pl: "To zostanie przypisane do Twojego konta admina.",
      nl: "Dit wordt toegeschreven aan je beheerdersaccount.",
      uk: "Це буде віднесено до вашого акаунта адміна.",
      ro: "Acest lucru va fi atribuit contului tău de admin."
    }
  },
  {
    id: "user-email",
    jsx: `<T>User email</T>`,
    targets: {
      en: "User email",
      zh: "用户邮箱",
      hi: "उपयोगकर्ता ईमेल",
      es: "Correo del usuario",
      fr: "E-mail de l’utilisateur",
      bn: "ব্যবহারকারীর ইমেইল",
      pt: "E-mail do usuário",
      ru: "Почта пользователя",
      id: "Email pengguna",
      de: "Benutzer-E-Mail",
      ja: "ユーザーメール",
      tr: "Kullanıcı e-postası",
      vi: "Email người dùng",
      ko: "사용자 이메일",
      it: "E-mail dell’utente",
      el: "Email χρήστη",
      pl: "E-mail użytkownika",
      nl: "Gebruikers-e-mail",
      uk: "Пошта користувача",
      ro: "E-mail utilizator"
    }
  },
  {
    id: "request-reservation",
    jsx: `<T>Request reservation?</T>`,
    targets: {
      en: "Request reservation?",
      zh: "申请预约？",
      hi: "क्या बुकिंग का अनुरोध करें?",
      es: "¿Solicitar reserva?",
      fr: "Demander une réservation ?",
      bn: "রিজার্ভেশন অনুরোধ করবেন?",
      pt: "Solicitar reserva?",
      ru: "Запросить бронирование?",
      id: "Minta reservasi?",
      de: "Reservierung anfragen?",
      ja: "予約をリクエストしますか？",
      tr: "Rezervasyon istensin mi?",
      vi: "Yêu cầu đặt chỗ?",
      ko: "예약을 요청하시겠습니까?",
      it: "Richiedere una prenotazione?",
      el: "Αίτημα κράτησης;",
      pl: "Poprosić o rezerwację?",
      nl: "Reservering aanvragen?",
      uk: "Запитати бронювання?",
      ro: "Soliciți o rezervare?"
    }
  },
  {
    id: "confirm-reservation",
    jsx: `<T>Confirm reservation?</T>`,
    targets: {
      en: "Confirm reservation?",
      zh: "确认预约？",
      hi: "क्या बुकिंग की पुष्टि करें?",
      es: "¿Confirmar reserva?",
      fr: "Confirmer la réservation ?",
      bn: "রিজার্ভেশন নিশ্চিত করবেন?",
      pt: "Confirmar reserva?",
      ru: "Подтвердить бронирование?",
      id: "Konfirmasi reservasi?",
      de: "Reservierung bestätigen?",
      ja: "予約を確認しますか？",
      tr: "Rezervasyon onaylansın mı?",
      vi: "Xác nhận đặt chỗ?",
      ko: "예약을 확인하시겠습니까?",
      it: "Confermare la prenotazione?",
      el: "Επιβεβαίωση κράτησης;",
      pl: "Potwierdzić rezerwację?",
      nl: "Reservering bevestigen?",
      uk: "Підтвердити бронювання?",
      ro: "Confirmi rezervarea?"
    }
  },
  {
    id: "damaged",
    jsx: `<T>Damaged</T>`,
    targets: {
      en: "Damaged",
      zh: "已损坏",
      hi: "क्षतिग्रस्त",
      es: "Dañado",
      fr: "Endommagé",
      bn: "ক্ষতিগ্রস্ত",
      pt: "Danificado",
      ru: "Повреждён",
      id: "Rusak",
      de: "Beschädigt",
      ja: "破損",
      tr: "Hasarlı",
      vi: "Hư hỏng",
      ko: "손상됨",
      it: "Danneggiato",
      el: "Καταστραμμένο",
      pl: "Uszkodzony",
      nl: "Beschadigd",
      uk: "Повреджено",
      ro: "Deteriorat"
    }
  },
  {
    id: "not-damaged",
    jsx: `<T>Not damaged</T>`,
    targets: {
      en: "Not damaged",
      zh: "未损坏",
      hi: "अक्षत",
      es: "No dañado",
      fr: "Non endommagé",
      bn: "অক্ষত",
      pt: "Não danificado",
      ru: "Не повреждён",
      id: "Tidak rusak",
      de: "Nicht beschädigt",
      ja: "破損なし",
      tr: "Hasarsız",
      vi: "Không hư hỏng",
      ko: "손상되지 않음",
      it: "Non danneggiato",
      el: "Μη καταστραμμένο",
      pl: "Nieszkodzony",
      nl: "Niet beschadigd",
      uk: "Не пошкоджено",
      ro: "Nedeteriorat"
    }
  },
  {
    id: "available",
    jsx: `<T>Available</T>`,
    targets: {
      en: "Available",
      zh: "可用",
      hi: "उपलब्ध",
      es: "Disponible",
      fr: "Disponible",
      bn: "উপলব্ধ",
      pt: "Disponível",
      ru: "Доступен",
      id: "Tersedia",
      de: "Verfügbar",
      ja: "利用可能",
      tr: "Mevcut",
      vi: "Có sẵn",
      ko: "사용 가능",
      it: "Disponibile",
      el: "Διαθέσιμο",
      pl: "Dostępny",
      nl: "Beschikbaar",
      uk: "Доступний",
      ro: "Disponibil"
    }
  },
  {
    id: "not-available",
    jsx: `<T>Not available</T>`,
    targets: {
      en: "Not available",
      zh: "不可用",
      hi: "उपलब्ध नहीं",
      es: "No disponible",
      fr: "Non disponible",
      bn: "উপলব্ধ নয়",
      pt: "Indisponível",
      ru: "Недоступен",
      id: "Tidak tersedia",
      de: "Nicht verfügbar",
      ja: "利用不可",
      tr: "Mevcut değil",
      vi: "Không có sẵn",
      ko: "사용 불가",
      it: "Non disponibile",
      el: "Μη διαθέσιμο",
      pl: "Niedostępny",
      nl: "Niet beschikbaar",
      uk: "Недоступний",
      ro: "Indisponibil"
    }
  },
  {
    id: "this-item-is-no-longer-in-the-organization",
    jsx: `<T>This item is no longer in the organization.</T>`,
    targets: {
      en: "This item is no longer in the organization.",
      zh: "该物品已不在组织中。",
      hi: "यह आइटम अब संगठन में नहीं है।",
      es: "Este artículo ya no está en la organización.",
      fr: "Cet article n’est plus dans l’organisation.",
      bn: "এই আইটেমটি আর সংগঠনে নেই।",
      pt: "Este item não está mais na organização.",
      ru: "Этот предмет больше не находится в организации.",
      id: "Item ini tidak lagi ada di organisasi.",
      de: "Dieser Artikel ist nicht mehr in der Organisation.",
      ja: "このアイテムはもはや組織内に存在しません。",
      tr: "Bu öğe artık organizasyonda değil.",
      vi: "Mục này không còn trong tổ chức nữa.",
      ko: "이 항목은 더 이상 조직에 없습니다.",
      it: "Questo articolo non è più nell’organizzazione.",
      el: "Αυτό το αντικείμενο δεν υπάρχει πλέον στην οργάνωση.",
      pl: "Ten element nie znajduje się już w organizacji.",
      nl: "Dit item is niet meer in de organisatie.",
      uk: "Цей предмет більше не в організації.",
      ro: "Acest articol nu mai este în organizație."
    }
  },
  {
    id: "delete-reservation",
    jsx: `<T>Delete reservation?</T>`,
    targets: {
      en: "Delete reservation?",
      zh: "删除预约？",
      hi: "क्या बुकिंग हटाएं?",
      es: "¿Eliminar reserva?",
      fr: "Supprimer la réservation ?",
      bn: "রিজার্ভেশন মুছবেন?",
      pt: "Excluir reserva?",
      ru: "Удалить бронирование?",
      id: "Hapus reservasi?",
      de: "Reservierung löschen?",
      ja: "予約を削除しますか？",
      tr: "Rezervasyon silinsin mi?",
      vi: "Xóa đặt chỗ?",
      ko: "예약을 삭제하시겠습니까?",
      it: "Eliminare la prenotazione?",
      el: "Διαγραφή κράτησης;",
      pl: "Usunąć rezerwację?",
      nl: "Reservering verwijderen?",
      uk: "Видалити бронювання?",
      ro: "Ștergi rezervarea?"
    }
  },
  {
    id: "deleting",
    jsx: `<T>Deleting…</T>`,
    targets: {
      en: "Deleting…",
      zh: "删除中…",
      hi: "हटाया जा रहा है…",
      es: "Eliminando…",
      fr: "Suppression…",
      bn: "মুছে ফেলা হচ্ছে…",
      pt: "Excluindo…",
      ru: "Удаление…",
      id: "Menghapus…",
      de: "Wird gelöscht…",
      ja: "削除中…",
      tr: "Siliniyor…",
      vi: "Đang xóa…",
      ko: "삭제 중…",
      it: "Eliminazione…",
      el: "Διαγραφή…",
      pl: "Usuwanie…",
      nl: "Verwijderen…",
      uk: "Видалення…",
      ro: "Se șterge…"
    }
  },
  {
    id: "click-a-time-to-start-a-reservation-or-drag-acros",
    jsx: `<T>Click a time to start a reservation, or drag across the times you want.</T>`,
    targets: {
      en: "Click a time to start a reservation, or drag across the times you want.",
      zh: "点击一个时间开始预约，或拖动到你想要的时间段。",
      hi: "बुकिंग शुरू करने के लिए किसी समय पर क्लिक करें, या अपने वांछित समयों तक ड्रैग करें।",
      es: "Haz clic en una hora para iniciar una reserva, o arrastra sobre las horas que quieres.",
      fr: "Cliquez sur une heure pour commencer une réservation, ou faites glisser sur les heures souhaitées.",
      bn: "রিজার্ভেশন শুরু করতে একটি সময় ক্লিক করুন, অথবা আপনার চাওয়া সময়গুলোর ড্র্যাগ করুন।",
      pt: "Clique em um horário para iniciar uma reserva, ou arraste pelos horários que deseja.",
      ru: "Нажмите на время, чтобы начать бронирование, или перетащите на нужное время.",
      id: "Klik waktu untuk memulai reservasi, atau seret ke waktu yang Anda inginkan.",
      de: "Klicken Sie auf eine Zeit, um eine Reservierung zu starten, oder ziehen Sie über die gewünschten Zeiten.",
      ja: "時間をクリックして予約を開始するか、希望する時間をドラッグしてください。",
      tr: "Bir rezervasyona başlamak için bir saate tıklayın veya istediğiniz saatlere sürükleyin.",
      vi: "Nhấp vào một thời điểm để bắt đầu đặt chỗ, hoặc kéo qua các thời điểm bạn muốn.",
      ko: "시간을 클릭하여 예약을 시작하거나, 원하는 시간까지 드래그하세요.",
      it: "Fai clic su un orario per iniziare una prenotazione, o trascina sugli orari che desideri.",
      el: "Κάντε κλικ σε ώρα για να ξεκινήσετε κράτηση, ή σύρετε στις ώρες που θέλετε.",
      pl: "Kliknij godzinę, aby rozpocząć rezerwację, lub przeciągnij przez wybrane godziny.",
      nl: "Klik op een tijd om een reservering te starten, of sleep over de tijden die je wilt.",
      uk: "Натисніть на час, щоб почати бронювання, або перетягніть через бажані часи.",
      ro: "Fă clic pe o oră pentru a începe o rezervare sau trage peste orele pe care le dorești."
    }
  },
  {
    id: "new-reservation",
    jsx: `<T>New reservation:</T>`,
    targets: {
      en: "New reservation:",
      zh: "新预约：",
      hi: "नई बुकिंग:",
      es: "Nueva reserva:",
      fr: "Nouvelle réservation :",
      bn: "নতুন রিজার্ভেশন:",
      pt: "Nova reserva:",
      ru: "Новое бронирование:",
      id: "Reservasi baru:",
      de: "Neue Reservierung:",
      ja: "新しい予約：",
      tr: "Yeni rezervasyon:",
      vi: "Đặt chỗ mới:",
      ko: "새 예약:",
      it: "Nuova prenotazione:",
      el: "Νέα κράτηση:",
      pl: "Nowa rezerwacja:",
      nl: "Nieuwe reservering:",
      uk: "Нове бронювання:",
      ro: "Rezervare nouă:"
    }
  },
  {
    id: "drag-the-block-to-move-it-or-pull-its-bottom-edge",
    jsx: `<T>Drag the block to move it, or pull its bottom edge to change the length.</T>`,
    targets: {
      en: "Drag the block to move it, or pull its bottom edge to change the length.",
      zh: "拖动方块以移动，或拉动其底边以更改时长。",
      hi: "ब्लॉक को हटाने के लिए ड्रैग करें, या लंबाई बदलने के लिए उसकी निचली किनारे को खींचें।",
      es: "Arrastra el bloque para moverlo, o tira de su borde inferior para cambiar la duración.",
      fr: "Faites glisser le bloc pour le déplacer, ou tirez son bord inférieur pour changer la durée.",
      bn: "ব্লকটি সরানতে ড্র্যাগ করুন, অথবা দৈর্ঘ্য পরিবর্তন করতে এর নিচের প্রান্তটি টানুন।",
      pt: "Arraste o bloco para movê-lo, ou puxe sua borda inferior para alterar a duração.",
      ru: "Перетащите блок, чтобы переместить его, или потяните за нижний край, чтобы изменить длительность.",
      id: "Seret blok untuk memindahkannya, atau tarik tepi bawahnya untuk mengubah durasi.",
      de: "Ziehen Sie den Block, um ihn zu verschieben, oder ziehen Sie die untere Kante, um die Dauer zu ändern.",
      ja: "ブロックをドラッグして移動するか、下端をドラッグして長さを変更します。",
      tr: "Bloğu taşımak için sürükleyin veya süreyi değiştirmek için alt kenarını çekin.",
      vi: "Kéo khối để di chuyển, hoặc kéo mép dưới của nó để thay đổi độ dài.",
      ko: "블록을 드래그하여 이동하거나, 아래 가장자리를 잡아 길이를 변경하세요.",
      it: "Trascina il blocco per spostarlo, o tira il suo bordo inferiore per cambiare la durata.",
      el: "Σύρετε το μπλοκ για να το μετακινήσετε, ή τραβήξτε την κάτω άκρη για να αλλάξετε το μήκος.",
      pl: "Przeciągnij blok, aby go przenieść, lub pociągnij jego dolną krawędź, aby zmienić długość.",
      nl: "Sleep het blok om het te verplaatsen, of trek de onderkant om de lengte te wijzigen.",
      uk: "Перетягніть блок, щоб перемістити його, або потягніть за нижній край, щоб змінити тривалість.",
      ro: "Trage blocul pentru a-l muta sau tragă marginea sa de jos pentru a-i schimba lungimea."
    }
  },
  {
    id: "reserve",
    jsx: `<T>Reserve</T>`,
    targets: {
      en: "Reserve",
      zh: "预约",
      hi: "बुक करें",
      es: "Reservar",
      fr: "Réserver",
      bn: "রিজার্ভ করুন",
      pt: "Reservar",
      ru: "Забронировать",
      id: "Reservasi",
      de: "Reservieren",
      ja: "予約する",
      tr: "Rezerve et",
      vi: "Đặt",
      ko: "예약",
      it: "Prenota",
      el: "Κράτηση",
      pl: "Zarezerwuj",
      nl: "Reserveren",
      uk: "Забронювати",
      ro: "Rezervă"
    }
  },
  {
    id: "check-out-qr-code",
    jsx: `<T>Check-out QR code</T>`,
    targets: {
      en: "Check-out QR code",
      zh: "借出二维码",
      hi: "चेक-आउट QR कोड",
      es: "Código QR de retiro",
      fr: "Code QR de retrait",
      bn: "চেক-আউট QR কোড",
      pt: "Código QR de retirada",
      ru: "QR-код для выдачи",
      id: "Kode QR pinjaman",
      de: "Ausleihe-QR-Code",
      ja: "貸出QRコード",
      tr: "Ödünç verme QR kodu",
      vi: "Mã QR mượn ra",
      ko: "대여 QR 코드",
      it: "Codice QR di ritiro",
      el: "Κωδικός QR έκδοσης",
      pl: "Kod QR do wypożyczenia",
      nl: "Uitlen QR-code",
      uk: "QR-код для видачі",
      ro: "Cod QR de retragere"
    }
  },
  {
    id: "the-borrower-scans-this-code-to-verify-their-ident",
    jsx: `<T>The borrower scans this code to verify their identity and check the item out.</T>`,
    targets: {
      en: "The borrower scans this code to verify their identity and check the item out.",
      zh: "借用人扫描此代码以验证身份并借出物品。",
      hi: "उधार लेने वाला इस कोड को स्कैन करके अपनी पहचान सत्यापित करता है और आइटम चेक आउट करता है।",
      es: "El prestatario escanea este código para verificar su identidad y retirar el artículo.",
      fr: "L’emprunteur scanne ce code pour vérifier son identité et retirer l’article.",
      bn: "ধারী এই কোড স্ক্যান করে তার পরিচয় যাচাই করেন এবং আইটেমটি চেক আউট করেন।",
      pt: "O emprestador escaneia este código para verificar sua identidade e retirar o item.",
      ru: "Заёмщик сканирует этот код, чтобы подтвердить личность и выдать предмет.",
      id: "Peminjam memindai kode ini untuk memverifikasi identitasnya dan meminjam item.",
      de: "Der Entleiher scannt diesen Code, um seine Identität zu bestätigen und den Artikel auszuleihen.",
      ja: "借り人はこのコードをスキャンして本人を確認し、アイテムを貸出します。",
      tr: "Ödünç alan bu kodu okutarak kimliğini doğrular ve öğeyi ödünç alır.",
      vi: "Người mượn quét mã này để xác minh danh tính và mượn ra mục.",
      ko: "대여자는 이 코드를 스캔하여 신원을 확인하고 항목을 대여합니다.",
      it: "Il prestatore scansiona questo codice per verificare la propria identità e ritirare l’articolo.",
      el: "Ο δανειζόμενος σκανάρει αυτόν τον κωδικό για να επαληθεύσει την ταυτότητά του και να εκδώσει το αντικείμενο.",
      pl: "Wypożyczający skanuje ten kod, aby zweryfikować tożsamość i wypożyczyć element.",
      nl: "De leenaar scant deze code om zijn identiteit te verifiëren en het item uit te lenen.",
      uk: "Позичальник сканує цей код, щоб підтвердити свою особистість і отримати предмет.",
      ro: "Împrumutătorul scanează acest cod pentru a-și verifica identitatea și pentru a retrage articolul."
    }
  },
  {
    id: "return",
    jsx: `<T>Return</T>`,
    targets: {
      en: "Return",
      zh: "归还",
      hi: "लौटाएं",
      es: "Devolver",
      fr: "Rendre",
      bn: "ফেরত দিন",
      pt: "Devolver",
      ru: "Вернуть",
      id: "Kembalikan",
      de: "Zurückgeben",
      ja: "返却",
      tr: "İade et",
      vi: "Trả lại",
      ko: "반환",
      it: "Restituisci",
      el: "Επιστροφή",
      pl: "Zwróć",
      nl: "Teruggeven",
      uk: "Повернути",
      ro: "Returnează"
    }
  },
  {
    id: "check-out",
    jsx: `<T>Check out</T>`,
    targets: {
      en: "Check out",
      zh: "借出",
      hi: "चेक आउट",
      es: "Retirar",
      fr: "Retirer",
      bn: "চেক আউট",
      pt: "Retirar",
      ru: "Выдать",
      id: "Pinjam",
      de: "Ausleihen",
      ja: "貸出",
      tr: "Ödünç ver",
      vi: "Mượn ra",
      ko: "대여",
      it: "Retira",
      el: "Έκδοση",
      pl: "Wypożycz",
      nl: "Uitlenen",
      uk: "Видати",
      ro: "Retrage"
    }
  },
  {
    id: "set-as-repaired",
    jsx: `<T>Set as repaired</T>`,
    targets: {
      en: "Set as repaired",
      zh: "设置为已修复",
      hi: "मरम्मत के रूप में सेट करें",
      es: "Marcar como reparado",
      fr: "Marquer comme réparé",
      bn: "মেরামত করা হিসেবে সেট করুন",
      pt: "Definir como reparado",
      ru: "Отметить как отремонтированный",
      id: "Tetapkan sebagai diperbaiki",
      de: "Als repariert markieren",
      ja: "修理済みに設定",
      tr: "Tamir edildi olarak ayarla",
      vi: "Đặt là đã sửa",
      ko: "수리됨으로 설정",
      it: "Imposta come riparato",
      el: "Ορισμός ως επισκευασμένο",
      pl: "Ustaw jako naprawiony",
      nl: "Instellen als gerepareerd",
      uk: "Позначити як відремонтований",
      ro: "Setează ca reparat"
    }
  },
  {
    id: "set-as-damaged",
    jsx: `<T>Set as damaged</T>`,
    targets: {
      en: "Set as damaged",
      zh: "设置为已损坏",
      hi: "क्षतिग्रस्त के रूप में सेट करें",
      es: "Marcar como dañado",
      fr: "Marquer comme endommagé",
      bn: "ক্ষতিগ্রস্ত হিসেবে সেট করুন",
      pt: "Definir como danificado",
      ru: "Отметить как повреждённый",
      id: "Tetapkan sebagai rusak",
      de: "Als beschädigt markieren",
      ja: "破損に設定",
      tr: "Hasarlı olarak ayarla",
      vi: "Đặt là hư hỏng",
      ko: "손상됨으로 설정",
      it: "Imposta come danneggiato",
      el: "Ορισμός ως καταστραμμένο",
      pl: "Ustaw jako uszkodzony",
      nl: "Instellen als beschadigd",
      uk: "Позначити як пошкоджений",
      ro: "Setează ca deteriorat"
    }
  },
  {
    id: "set-as-unavailable",
    jsx: `<T>Set as unavailable</T>`,
    targets: {
      en: "Set as unavailable",
      zh: "设置为不可用",
      hi: "अनुपलब्ध के रूप में सेट करें",
      es: "Marcar como no disponible",
      fr: "Marquer comme non disponible",
      bn: "অপলব্ধ হিসেবে সেট করুন",
      pt: "Definir como indisponível",
      ru: "Отметить как недоступный",
      id: "Tetapkan sebagai tidak tersedia",
      de: "Als nicht verfügbar markieren",
      ja: "利用不可に設定",
      tr: "Mevcut değil olarak ayarla",
      vi: "Đặt là không có sẵn",
      ko: "사용 불가로 설정",
      it: "Imposta come non disponibile",
      el: "Ορισμός ως μη διαθέσιμο",
      pl: "Ustaw jako niedostępny",
      nl: "Instellen als niet beschikbaar",
      uk: "Позначити як недоступний",
      ro: "Setează ca indisponibil"
    }
  },
  {
    id: "set-as-available",
    jsx: `<T>Set as available</T>`,
    targets: {
      en: "Set as available",
      zh: "设置为可用",
      hi: "उपलब्ध के रूप में सेट करें",
      es: "Marcar como disponible",
      fr: "Marquer comme disponible",
      bn: "উপলব্ধ হিসেবে সেট করুন",
      pt: "Definir como disponível",
      ru: "Отметить как доступный",
      id: "Tetapkan sebagai tersedia",
      de: "Als verfügbar markieren",
      ja: "利用可能に設定",
      tr: "Mevcut olarak ayarla",
      vi: "Đặt là có sẵn",
      ko: "사용 가능으로 설정",
      it: "Imposta come disponibile",
      el: "Ορισμός ως διαθέσιμο",
      pl: "Ustaw jako dostępny",
      nl: "Instellen als beschikbaar",
      uk: "Позначити як доступний",
      ro: "Setează ca disponibil"
    }
  },
  {
    id: "qr-code",
    jsx: `<T>QR code</T>`,
    targets: {
      en: "QR code",
      zh: "二维码",
      hi: "QR कोड",
      es: "Código QR",
      fr: "Code QR",
      bn: "QR কোড",
      pt: "Código QR",
      ru: "QR-код",
      id: "Kode QR",
      de: "QR-Code",
      ja: "QRコード",
      tr: "QR kodu",
      vi: "Mã QR",
      ko: "QR 코드",
      it: "Codice QR",
      el: "Κωδικός QR",
      pl: "Kod QR",
      nl: "QR-code",
      uk: "QR-код",
      ro: "Cod QR"
    }
  },
  {
    id: "create-org",
    jsx: `<T>Create Org</T>`,
    targets: {
      en: "Create Org",
      zh: "创建组织",
      hi: "संगठन बनाएं",
      es: "Crear organización",
      fr: "Créer une organisation",
      bn: "সংগঠন তৈরি করুন",
      pt: "Criar organização",
      ru: "Создать организацию",
      id: "Buat Organisasi",
      de: "Organisation erstellen",
      ja: "組織を作成",
      tr: "Organizasyon oluştur",
      vi: "Tạo tổ chức",
      ko: "조직 생성",
      it: "Crea organizzazione",
      el: "Δημιουργία Οργάνωσης",
      pl: "Utwórz organizację",
      nl: "Organisatie maken",
      uk: "Створити організацію",
      ro: "Creează organizație"
    }
  },
  {
    id: "create-organization",
    jsx: `<T>Create organization</T>`,
    targets: {
      en: "Create organization",
      zh: "创建组织",
      hi: "संगठन बनाएं",
      es: "Crear organización",
      fr: "Créer une organisation",
      bn: "সংগঠন তৈরি করুন",
      pt: "Criar organização",
      ru: "Создать организацию",
      id: "Buat organisasi",
      de: "Organisation erstellen",
      ja: "組織を作成",
      tr: "Organizasyon oluştur",
      vi: "Tạo tổ chức",
      ko: "조직 생성",
      it: "Crea organizzazione",
      el: "Δημιουργία οργάνωσης",
      pl: "Utwórz organizację",
      nl: "Organisatie maken",
      uk: "Створити організацію",
      ro: "Creează organizație"
    }
  },
  {
    id: "error",
    jsx: `<T>Error</T>`,
    targets: {
      en: "Error",
      zh: "错误",
      hi: "त्रुटि",
      es: "Error",
      fr: "Erreur",
      bn: "ত্রুটি",
      pt: "Erro",
      ru: "Ошибка",
      id: "Kesalahan",
      de: "Fehler",
      ja: "エラー",
      tr: "Hata",
      vi: "Lỗi",
      ko: "오류",
      it: "Errore",
      el: "Σφάλμα",
      pl: "Błąd",
      nl: "Fout",
      uk: "Помилка",
      ro: "Eroare"
    }
  },
  {
    id: "are-you-sure-you-want-to-delete-this-org",
    jsx: `<T>Are you sure you want to delete this org?</T>`,
    targets: {
      en: "Are you sure you want to delete this org?",
      zh: "确定要删除此组织吗？",
      hi: "क्या आप वाकई इस संगठन को हटाना चाहते हैं?",
      es: "¿Seguro que quieres eliminar esta organización?",
      fr: "Voulez-vous vraiment supprimer cette organisation ?",
      bn: "আপনি কি নিশ্চিত এই সংগঠনটি মুছে ফেলতে চান?",
      pt: "Tem certeza de que deseja excluir esta organização?",
      ru: "Вы уверены, что хотите удалить эту организацию?",
      id: "Yakin ingin menghapus organisasi ini?",
      de: "Möchten Sie diese Organisation wirklich löschen?",
      ja: "この組織を削除してもよろしいですか？",
      tr: "Bu organizasyonu silmek istediğinizden emin misiniz?",
      vi: "Bạn có chắc muốn xóa tổ chức này không?",
      ko: "이 조직을 삭제하시겠습니까?",
      it: "Sei sicuro di voler eliminare questa organizzazione?",
      el: "Είστε σίγουροι ότι θέλετε να διαγράψετε αυτήν την οργάνωση;",
      pl: "Czy na pewno chcesz usunąć tę organizację?",
      nl: "Weet je zeker dat je deze organisatie wilt verwijderen?",
      uk: "Ви впевнені, що хочете видалити цю організацію?",
      ro: "Ești sigur că vrei să ștergi această organizație?"
    }
  },
  {
    id: "description",
    jsx: `<T>Description</T>`,
    targets: {
      en: "Description",
      zh: "描述",
      hi: "विवरण",
      es: "Descripción",
      fr: "Description",
      bn: "বিবরণ",
      pt: "Descrição",
      ru: "Описание",
      id: "Deskripsi",
      de: "Beschreibung",
      ja: "説明",
      tr: "Açıklama",
      vi: "Mô tả",
      ko: "설명",
      it: "Descrizione",
      el: "Περιγραφή",
      pl: "Opis",
      nl: "Beschrijving",
      uk: "Опис",
      ro: "Descriere"
    }
  },
  {
    id: "path-optional",
    jsx: `<T>Path (optional)</T>`,
    targets: {
      en: "Path (optional)",
      zh: "路径（可选）",
      hi: "पथ (वैकल्पिक)",
      es: "Ruta (opcional)",
      fr: "Chemin (facultatif)",
      bn: "পথ (ঐচ্ছিক)",
      pt: "Caminho (opcional)",
      ru: "Путь (необязательно)",
      id: "Path (opsional)",
      de: "Pfad (optional)",
      ja: "パス（任意）",
      tr: "Yol (isteğe bağlı)",
      vi: "Đường dẫn (tùy chọn)",
      ko: "경로 (선택)",
      it: "Percorso (facoltativo)",
      el: "Διαδρομή (προαιρετικό)",
      pl: "Ścieżka (opcjonalnie)",
      nl: "Pad (optioneel)",
      uk: "Шлях (необов’язково)",
      ro: "Cale (opțional)"
    }
  },
  {
    id: "svg-data-url-optional",
    jsx: `<T>Svg data url (optional)</T>`,
    targets: {
      en: "Svg data url (optional)",
      zh: "Svg 数据 URL（可选）",
      hi: "Svg डेटा url (वैकल्पिक)",
      es: "Url de datos Svg (opcional)",
      fr: "Url de données Svg (facultatif)",
      bn: "Svg ডেটা url (ঐচ্ছিক)",
      pt: "Url de dados Svg (opcional)",
      ru: "Url данных Svg (необязательно)",
      id: "Url data Svg (opsional)",
      de: "Svg-Daten-URL (optional)",
      ja: "Svg データ URL（任意）",
      tr: "Svg veri url (isteğe bağlı)",
      vi: "Url dữ liệu Svg (tùy chọn)",
      ko: "Svg 데이터 URL (선택)",
      it: "Url dati Svg (facoltativo)",
      el: "Url δεδομένων Svg (προαιρετικό)",
      pl: "Url danych Svg (opcjonalnie)",
      nl: "Svg-data-url (optioneel)",
      uk: "Url даних Svg (необов’язково)",
      ro: "Url de date Svg (opțional)"
    }
  },
  {
    id: "no-orgs-yet",
    jsx: `<T>No orgs yet</T>`,
    targets: {
      en: "No orgs yet",
      zh: "还没有组织",
      hi: "अभी कोई संगठन नहीं",
      es: "Aún no hay organizaciones",
      fr: "Aucune organisation pour le moment",
      bn: "এখনও কোনো সংগঠন নেই",
      pt: "Nenhuma organização ainda",
      ru: "Пока нет организаций",
      id: "Belum ada organisasi",
      de: "Noch keine Organisationen",
      ja: "まだ組織がありません",
      tr: "Henüz organizasyon yok",
      vi: "Chưa có tổ chức nào",
      ko: "아직 조직이 없습니다",
      it: "Ancora nessuna organizzazione",
      el: "Δεν υπάρχουν ακόμη οργανώσεις",
      pl: "Jeszcze brak organizacji",
      nl: "Nog geen organisaties",
      uk: "Поки немає організацій",
      ro: "Nicio organizație încă"
    }
  },
  {
    id: "inventory-manager",
    jsx: `<T>Inventory Manager</T>`,
    targets: {
      en: "Inventory Manager",
      zh: "库存管理",
      hi: "इन्वेंटरी मैनेजर",
      es: "Gestor de inventario",
      fr: "Gestionnaire d’inventaire",
      bn: "ইনভেন্টরি ম্যানেজার",
      pt: "Gerenciador de inventário",
      ru: "Менеджер инвентаря",
      id: "Manajer Inventaris",
      de: "Inventar-Manager",
      ja: "在庫マネージャー",
      tr: "Envanter Yöneticisi",
      vi: "Quản lý kho",
      ko: "재고 관리자",
      it: "Gestore inventario",
      el: "Inventory Manager",
      pl: "Menedżer inwentarza",
      nl: "Voorraadminstaller",
      uk: "Менеджер інвентарю",
      ro: "Manager de inventar"
    }
  },
  {
    id: "sign-out",
    jsx: `<T>Sign out</T>`,
    targets: {
      en: "Sign out",
      zh: "退出登录",
      hi: "साइन आउट",
      es: "Cerrar sesión",
      fr: "Se déconnecter",
      bn: "সাইন আউট",
      pt: "Sair",
      ru: "Выйти",
      id: "Keluar",
      de: "Abmelden",
      ja: "ログアウト",
      tr: "Çıkış yap",
      vi: "Đăng xuất",
      ko: "로그아웃",
      it: "Esci",
      el: "Αποσύνδεση",
      pl: "Wyloguj się",
      nl: "Uitloggen",
      uk: "Вийти",
      ro: "Deconectare"
    }
  },
  {
    id: "log-in",
    jsx: `<T>Log In</T>`,
    targets: {
      en: "Log In",
      zh: "登录",
      hi: "लॉग इन",
      es: "Iniciar sesión",
      fr: "Se connecter",
      bn: "লগ ইন",
      pt: "Entrar",
      ru: "Войти",
      id: "Masuk",
      de: "Anmelden",
      ja: "ログイン",
      tr: "Giriş yap",
      vi: "Đăng nhập",
      ko: "로그인",
      it: "Accedi",
      el: "Σύνδεση",
      pl: "Zaloguj się",
      nl: "Inloggen",
      uk: "Увійти",
      ro: "Autentificare"
    }
  },
  {
    id: "close",
    jsx: `<T>Close</T>`,
    targets: {
      en: "Close",
      zh: "关闭",
      hi: "बंद करें",
      es: "Cerrar",
      fr: "Fermer",
      bn: "বন্ধ করুন",
      pt: "Fechar",
      ru: "Закрыть",
      id: "Tutup",
      de: "Schließen",
      ja: "閉じる",
      tr: "Kapat",
      vi: "Đóng",
      ko: "닫기",
      it: "Chiudi",
      el: "Κλείσιμο",
      pl: "Zamknij",
      nl: "Sluiten",
      uk: "Закрити",
      ro: "Închide"
    }
  },
  {
    id: "names-org",
    jsx: `<T>\n              <Var>{itemName}</Var>'s org\n            </T>`,
    bindings: { itemName: "X" },
    targets: {
      en: ["", v1, "'s org"],
      zh: ["", v1, " 的组织"],
      hi: ["", v1, " का संगठन"],
      es: ["Organización de ", v1, ""],
      fr: ["Organisation de ", v1, ""],
      bn: ["", v1, "-এর সংগঠন"],
      pt: ["Organização de ", v1, ""],
      ru: ["Организация ", v1, ""],
      id: ["Organisasi ", v1, ""],
      de: ["Organisation von ", v1, ""],
      ja: ["", v1, " の組織"],
      tr: ["", v1, " organizasyonu"],
      vi: ["Tổ chức của ", v1, ""],
      ko: ["", v1, "의 조직"],
      it: ["Organizzazione di ", v1, ""],
      el: ["", v1, "'s οργάνωση"],
      pl: ["Organizacja ", v1, ""],
      nl: ["Organisatie van ", v1, ""],
      uk: ["Організація ", v1, ""],
      ro: ["Organizația lui ", v1, ""]
    }
  },
  {
    id: "add-var",
    jsx: `<T>\n                      Add <Var>{memberName}</Var>\n                    </T>`,
    bindings: { memberName: "X" },
    targets: {
      en: ["Add ", v1, ""],
      zh: ["添加 ", v1, ""],
      hi: ["", v1, " जोड़ें"],
      es: ["Agregar ", v1, ""],
      fr: ["Ajouter ", v1, ""],
      bn: ["", v1, " যোগ করুন"],
      pt: ["Adicionar ", v1, ""],
      ru: ["Добавить ", v1, ""],
      id: ["Tambah ", v1, ""],
      de: ["", v1, " hinzufügen"],
      ja: ["", v1, " を追加"],
      tr: ["", v1, " ekle"],
      vi: ["Thêm ", v1, ""],
      ko: ["", v1, " 추가"],
      it: ["Aggiungi ", v1, ""],
      el: ["Προσθήκη ", v1, ""],
      pl: ["Dodaj ", v1, ""],
      nl: ["", v1, " toevoegen"],
      uk: ["Додати ", v1, ""],
      ro: ["Adaugă ", v1, ""]
    }
  },
  {
    id: "item-id",
    jsx: `<T>\n                      Item <Var>{reservation.itemId}</Var>\n                    </T>`,
    bindings: { reservation: { itemId: "X" } },
    targets: {
      en: ["Item ", v1, ""],
      zh: ["物品 ", v1, ""],
      hi: ["आइटम ", v1, ""],
      es: ["Artículo ", v1, ""],
      fr: ["Article ", v1, ""],
      bn: ["আইটেম ", v1, ""],
      pt: ["Item ", v1, ""],
      ru: ["Предмет ", v1, ""],
      id: ["Item ", v1, ""],
      de: ["Artikel ", v1, ""],
      ja: ["アイテム ", v1, ""],
      tr: ["Öğe ", v1, ""],
      vi: ["Mục ", v1, ""],
      ko: ["항목 ", v1, ""],
      it: ["Articolo ", v1, ""],
      el: ["Αντικείμενο ", v1, ""],
      pl: ["Element ", v1, ""],
      nl: ["Item ", v1, ""],
      uk: ["Предмет ", v1, ""],
      ro: ["Articol ", v1, ""]
    }
  },
  {
    id: "reservations-longer",
    jsx: `<T>\n                      Reservations longer than <Var>{MAX_FREE_RESERVE_HOURS}</Var> hours need an admin to approve them.\n                    </T>`,
    bindings: { MAX_FREE_RESERVE_HOURS: "48" },
    targets: {
      en: ["Reservations longer than ", v1, " hours need an admin to approve them."],
      zh: ["超过 ", v1, " 小时的预约需要管理员批准。"],
      hi: ["", v1, " घंटे से लंबी बुकिंगों को एडमिन की अनुमति की आवश्यकता होती है।"],
      es: ["Las reservas de más de ", v1, " horas necesitan que un admin las apruebe."],
      fr: ["Les réservations de plus de ", v1, " heures nécessitent qu’un admin les approuve."],
      bn: ["", v1, " ঘণ্টার বেশি দীর্ঘ রিজার্ভেশনের জন্য একজন অ্যাডমিনের অনুমোদন প্রয়োজন।"],
      pt: ["Reservas com mais de ", v1, " horas precisam de um admin para aprová-las."],
      ru: ["Бронирования длиннее ", v1, " часов требуют одобрения админа."],
      id: ["Reservasi lebih dari ", v1, " jam memerlukan persetujuan admin."],
      de: ["Reservierungen länger als ", v1, " Stunden müssen von einem Admin genehmigt werden."],
      ja: ["", v1, "時間を超える予約には管理者の承認が必要です。"],
      tr: ["", v1, " saatten uzun rezervasyonların onaylanması için bir admin gerekir."],
      vi: ["Các đặt chỗ dài hơn ", v1, " giờ cần quản trị viên phê duyệt."],
      ko: ["", v1, "시간을 초과하는 예약은 관리자의 승인이 필요합니다."],
      it: ["Le prenotazioni più lunghe di ", v1, " ore richiedono l’approvazione di un admin."],
      el: ["Κρατήσεις μεγαλύτερες από ", v1, " ώρες χρειάζονται έγκριση διαχειριστή."],
      pl: ["Rezerwacje dłuższe niż ", v1, " godzin wymagają zatwierdzenia przez admina."],
      nl: ["Reserveringen langer dan ", v1, " uur hebben een beheerder nodig om ze te goedkeuren."],
      uk: ["Бронювання довше ", v1, " годин потребують схвалення адміна."],
      ro: ["Rezervările mai lungi de ", v1, " ore au nevoie de un admin pentru a le aproba."]
    }
  },
  {
    id: "status-label",
    jsx: `<T>\n                      Status: <Var>{reservation.status}</Var>\n                    </T>`,
    bindings: { reservation: { status: "X" } },
    targets: {
      en: ["Status: ", v1, ""],
      zh: ["状态：", v1, ""],
      hi: ["स्थिति: ", v1, ""],
      es: ["Estado: ", v1, ""],
      fr: ["Statut : ", v1, ""],
      bn: ["অবস্থা: ", v1, ""],
      pt: ["Status: ", v1, ""],
      ru: ["Статус: ", v1, ""],
      id: ["Status: ", v1, ""],
      de: ["Status: ", v1, ""],
      ja: ["ステータス: ", v1, ""],
      tr: ["Durum: ", v1, ""],
      vi: ["Trạng thái: ", v1, ""],
      ko: ["상태: ", v1, ""],
      it: ["Stato: ", v1, ""],
      el: ["Κατάσταση: ", v1, ""],
      pl: ["Status: ", v1, ""],
      nl: ["Status: ", v1, ""],
      uk: ["Статус: ", v1, ""],
      ro: ["Status: ", v1, ""]
    }
  },
  {
    id: "check-out-item",
    jsx: `<T>Check out <Var>{itemName}</Var>?</T>`,
    bindings: { itemName: "X" },
    targets: {
      en: ["Check out ", v1, "?"],
      zh: ["借出 ", v1, "？"],
      hi: [v1, " को चेक आउट करें?"],
      es: ["¿Descontar ", v1, "?"],
      fr: ["Retirer ", v1, " ?"],
      bn: [v1, " চেক আউট করুন?"],
      pt: ["Retirar ", v1, "?"],
      ru: ["Выдать ", v1, "?"],
      id: ["Checkout ", v1, "?"],
      de: [v1, " ausleihen?"],
      ja: [v1, " をチェックアウトしますか？"],
      tr: [v1, " ödünç alınsın mı?"],
      vi: ["Trả lại ", v1, "?"],
      ko: [v1, " 을(를) 체크아웃할까요?"],
      it: ["Prelevare ", v1, "?"],
      el: ["Εκδίδετε ", v1, "?"],
      pl: ["Wypożyczyć ", v1, "?"],
      nl: [v1, " uitlenen?"],
      uk: ["Видати ", v1, "?"],
      ro: ["Decontare ", v1, "?"]
    }
  },
  {
    id: "type-borrower-email-name",
    jsx: `<T>
  Type the borrower's email to confirm this is <Var>{borrowerName}</Var>.
</T>`,
    bindings: { borrowerName: "X" },
    targets: {
      en: ["Type the borrower's email to confirm this is ", v1, "."],
      zh: ["输入借款人的邮箱以确认是 ", v1, "。"],
      hi: ["यह ", v1, " है, इसकी पुष्टि के लिए उधार लेने वाले का ईमेल टाइप करें।"],
      es: ["Escribe el correo del prestamista para confirmar que es ", v1, "."],
      fr: ["Saisissez l'e-mail de l'emprunteur pour confirmer qu'il s'agit de ", v1, "."],
      bn: ["এটি ", v1, " তা নিশ্চিত করতে ধারকারীর ইমেইল টাইপ করুন।"],
      pt: ["Digite o e-mail do tomador para confirmar que é ", v1, "."],
      ru: ["Введите электронную почту заёмщика, чтобы подтвердить, что это ", v1, "."],
      id: ["Ketik email peminjam untuk mengonfirmasi ini adalah ", v1, "."],
      de: ["Gib die E-Mail des Leihnehmers ein, um zu bestätigen, dass es ", v1, " ist."],
      ja: ["これは ", v1, " であることを確認するために、借り手のメールアドレスを入力してください。"],
      tr: ["Bu, ", v1, " olduğunu doğrulamak için ödünç alanın e-postasını yazın."],
      vi: ["Nhập email của người mượn để xác nhận đây là ", v1, "."],
      ko: ["이것이 ", v1, " 임을 확인하려면 빌린 사람의 이메일을 입력하세요."],
      it: ["Digita l'email del prestatore per confermare che si tratta di ", v1, "."],
      el: ["Καταγράψτε το email του δανειζόμενου για να επιβεβαιώσετε ότι πρόκειται για ", v1, "."],
      pl: ["Wpisz adres e-mail wypożyczającego, aby potwierdzić, że to ", v1, "."],
      nl: ["Typ het e-mailadres van de leningnemer om te bevestigen dat het ", v1, " is."],
      uk: ["Введіть електронну пошту позичальника, щоб підтвердити, що це ", v1, "."],
      ro: ["Tastați adresa de e-mail a împrumutatorului pentru a confirma că este ", v1, "."]
    }
  },
  {
    id: "type-borrower-email-generic",
    jsx: `<T>Type the borrower's email to confirm this is the right person.</T>`,
    targets: {
      en: "Type the borrower's email to confirm this is the right person.",
      zh: "输入借款人的邮箱以确认是正确的人。",
      hi: "सही व्यक्ति है, इसकी पुष्टि के लिए उधार लेने वाले का ईमेल टाइप करें।",
      es: "Escribe el correo del prestamista para confirmar que es la persona correcta.",
      fr: "Saisissez l'e-mail de l'emprunteur pour confirmer qu'il s'agit de la bonne personne.",
      bn: "সঠিক ব্যক্তি তা নিশ্চিত করতে ধারকারীর ইমেইল টাইপ করুন।",
      pt: "Digite o e-mail do tomador para confirmar que é a pessoa certa.",
      ru: "Введите электронную почту заёмщика, чтобы подтвердить, что это правильный человек.",
      id: "Ketik email peminjam untuk mengonfirmasi ini orang yang benar.",
      de: "Gib die E-Mail des Leihnehmers ein, um zu bestätigen, dass es die richtige Person ist.",
      ja: "正しい人物であることを確認するために、借り手のメールアドレスを入力してください。",
      tr: "Doğru kişi olduğunu doğrulamak için ödünç alanın e-postasını yazın.",
      vi: "Nhập email của người mượn để xác nhận đây là người đúng.",
      ko: "올바른 사람임을 확인하려면 빌린 사람의 이메일을 입력하세요.",
      it: "Digita l'email del prestatore per confermare che è la persona giusta.",
      el: "Καταγράψτε το email του δανειζόμενου για να επιβεβαιώσετε ότι είναι το σωστό άτομο.",
      pl: "Wpisz adres e-mail wypożyczającego, aby potwierdzić, że to właściwa osoba.",
      nl: "Typ het e-mailadres van de leningnemer om te bevestigen dat het de juiste persoon is.",
      uk: "Введіть електронну пошту позичальника, щоб підтвердити, що це правильна людина.",
      ro: "Tastați adresa de e-mail a împrumutatorului pentru a confirma că este persoana corectă."
    }
  },
  {
    id: "borrower-email-label",
    jsx: `<T>Borrower email</T>`,
    targets: {
      en: "Borrower email",
      zh: "借款人邮箱",
      hi: "उधार लेने वाले का ईमेल",
      es: "Correo del prestamista",
      fr: "E-mail de l'emprunteur",
      bn: "ধারকারীর ইমেইল",
      pt: "E-mail do tomador",
      ru: "Эл. почта заёмщика",
      id: "Email peminjam",
      de: "E-Mail des Leihnehmers",
      ja: "借り手のメールアドレス",
      tr: "Ödünç alanın e-postası",
      vi: "Email người mượn",
      ko: "빌린 사람의 이메일",
      it: "Email del prestatore",
      el: "Email δανειζόμενου",
      pl: "E-mail wypożyczającego",
      nl: "E-mail van de leningnemer",
      uk: "Ел. пошта позичальника",
      ro: "E-mail al împrumutatorului"
    }
  },
  {
    id: "item-damaged-unavailable",
    jsx: `<T>This item is damaged or unavailable, so it can&apos;t be reserved right now.</T>`,
    targets: {
      en: "This item is damaged or unavailable, so it can't be reserved right now.",
      zh: "此物品已损坏或不可用，因此目前无法预订。",
      hi: "यह आइटम खराब या अनुपलब्ध है, इसलिए इसे अभी रिज़र्व नहीं किया जा सकता।",
      es: "Este artículo está dañado o no está disponible, por lo que no se puede reservar ahora mismo.",
      fr: "Cet article est endommagé ou indisponible, il ne peut donc pas être réservé pour le moment.",
      bn: "এই আইটেমটি নষ্ট বা অনুপলব্ধ, তাই এখন এটি বুক করা যাবে না।",
      pt: "Este item está danificado ou indisponível, portanto não pode ser reservado no momento.",
      ru: "Этот предмет повреждён или недоступен, поэтому его нельзя забронировать прямо сейчас.",
      id: "Item ini rusak atau tidak tersedia, jadi tidak bisa dipesan untuk saat ini.",
      de: "Dieser Artikel ist beschädigt oder nicht verfügbar und kann daher derzeit nicht reserviert werden.",
      ja: "このアイテムは破損または利用できないため、現在予約できません。",
      tr: "Bu eşya hasarlı veya kullanılamıyor, bu yüzden şu anda rezervasyon yapılamıyor.",
      vi: "Vật phẩm này bị hỏng hoặc không khả dụng, vì vậy hiện không thể đặt chỗ.",
      ko: "이 아이템은 손상되었거나 사용할 수 없으므로 현재 예약할 수 없습니다.",
      it: "Questo articolo è danneggiato o non disponibile, quindi non può essere prenotato al momento.",
      el: "Αυτό το αντικείμενο είναι κατεστραμμένο ή μη διαθέσιμο, οπότε δεν μπορεί να κρατηθεί αυτή τη στιγμή.",
      pl: "Ten przedmiot jest uszkodzony lub niedostępny, więc nie można go zarezerwować w tej chwili.",
      nl: "Dit item is beschadigd of niet beschikbaar, dus het kan op dit moment niet gereserveerd worden.",
      uk: "Цей предмет пошкоджено або він недоступний, тому його не можна забронювати прямо зараз.",
      ro: "Acest articol este deteriorat sau indisponibil, deci nu poate fi rezervat în acest moment."
    }
  },
  {
    id: "sign-in-to-check-out",
    jsx: `<T>Sign in to check out</T>`,
    targets: {
      en: "Sign in to check out",
      zh: "登录以借出",
      hi: "चेक आउट करने के लिए साइन इन करें",
      es: "Inicia sesión para descontar",
      fr: "Connectez-vous pour retirer",
      bn: "চেক আউট করতে সাইন ইন করুন",
      pt: "Entre para retirar",
      ru: "Войдите, чтобы выдать",
      id: "Masuk untuk checkout",
      de: "Anmelden zum Ausleihen",
      ja: "チェックアウトにログイン",
      tr: "Çıkış yapmak için giriş yapın",
      vi: "Đăng nhập để trả lại",
      ko: "체크아웃하려면 로그인",
      it: "Accedi per prelevare",
      el: "Συνδεθείτε για έκδοση",
      pl: "Zaloguj się, aby wypożyczyć",
      nl: "Log in om uit te lenen",
      uk: "Увійдіть, щоб видати",
      ro: "Conectați-vă pentru a deconta"
    }
  },
  {
    id: "sign-in-to-verify",
    jsx: `<T>Sign in to verify your identity and check out this item.</T>`,
    targets: {
      en: "Sign in to verify your identity and check out this item.",
      zh: "登录以验证您的身份并借出该物品。",
      hi: "अपनी पहचान सत्यापित करने और इस आइटम का चेक आउट करने के लिए साइन इन करें।",
      es: "Inicia sesión para verificar tu identidad y descontar este artículo.",
      fr: "Connectez-vous pour vérifier votre identité et retirer cet article.",
      bn: "আপনার পরিচয় যাচাই করতে এবং এই আইটেমটি চেক আউট করতে সাইন ইন করুন।",
      pt: "Entre para verificar sua identidade e retirar este item.",
      ru: "Войдите, чтобы подтвердить свою личность и выдать этот предмет.",
      id: "Masuk untuk memverifikasi identitas Anda dan checkout item ini.",
      de: "Melde dich an, um deine Identität zu bestätigen und diesen Artikel auszuleihen.",
      ja: "アイデンティティを確認してこのアイテムをチェックアウトするには、ログインしてください。",
      tr: "Kimliğinizi doğrulamak ve bu eşyayı ödünç almak için giriş yapın.",
      vi: "Đăng nhập để xác minh danh tính của bạn và trả vật phẩm này.",
      ko: "신원을 확인하고 이 아이템을 체크아웃하려면 로그인하세요.",
      it: "Accedi per verificare la tua identità e prelevare questo articolo.",
      el: "Συνδεθείτε για να επαληθεύσετε την ταυτότητά σας και να εκδώσετε αυτό το αντικείμενο.",
      pl: "Zaloguj się, aby zweryfikować tożsamość i wypożyczyć ten przedmiot.",
      nl: "Log in om je identiteit te verifiëren en dit item uit te lenen.",
      uk: "Увійдіть, щоб підтвердити свою особу та видати цей предмет.",
      ro: "Conectați-vă pentru a vă verifica identitatea și pentru a deconta acest articol."
    }
  }
];

// ---------------------------------------------------------------------------
// Build the dictionaries and write them out.
// ---------------------------------------------------------------------------
const dicts = Object.fromEntries(LOCALES.map((l) => [l, {}]));

for (const source of SOURCES) {
  const key = strKey(source);
  for (const loc of LOCALES) dicts[loc][key] = STR[loc][source];
}

const jsxManifest = [];
for (const { id, jsx, bindings, targets } of JSX_MESSAGES) {
  const source = sourceJsxChildren(jsx, bindings);
  const key = jsxKey(source);
  for (const loc of LOCALES) dicts[loc][key] = targets[loc];
  jsxManifest.push({ id, jsx, bindings, source });
  console.log(`JSX  ${id.padEnd(20)} key=${key}  source=${JSON.stringify(source)}`);
}

// Manifest of the JSX messages this run covered. Consumed by scan.mjs /
// scaffold.mjs so they can tell "already translated" from "needs work" without
// re-parsing this file or re-running the runtime.
writeFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), ".jsx-manifest.json"),
  JSON.stringify(jsxManifest, null, 2) + "\n"
);

const outDir = path.resolve(fileURLToPath(import.meta.url), "../../../public/_gt");
for (const loc of LOCALES) {
  writeFileSync(path.join(outDir, `${loc}.json`), JSON.stringify(dicts[loc], null, 2) + "\n");
  console.log(`Wrote ${loc}.json (${Object.keys(dicts[loc]).length} entries)`);
}
console.log(`\nTotal distinct messages: ${Object.keys(dicts.en).length}`);
