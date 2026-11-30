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
 * Run from anywhere via:  node apps/web/scripts/gt/generate.mjs
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import React from 'react';

const req = createRequire(fileURLToPath(await import.meta.resolve('gt-next')));
const { initializeI18nConfig, hashMessage } = req('gt-i18n/internal');

const DEFAULT_LOCALE = 'en';
const LOCALES = ['en', 'es', 'fr', 'ja'];
initializeI18nConfig({ defaultLocale: DEFAULT_LOCALE, locales: LOCALES });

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
// STRING messages: source text -> { es, fr, ja }
// (en is the default locale and always renders the source, so only es/fr/ja.)
// ---------------------------------------------------------------------------
const STRINGS = {
  '1 day': { es: '1 día', fr: '1 jour', ja: '1日' },
  AM: { es: 'AM', fr: 'AM', ja: 'AM' },
  Accept: { es: 'Aceptar', fr: 'Accepter', ja: '受入' },
  'Add {name}': { es: 'Agregar {name}', fr: 'Ajouter {name}', ja: '{name} を追加' },
  'Add {type}': { es: 'Agregar {type}', fr: 'Ajouter {type}', ja: '{type} を追加' },
  'A place for managing your inventory': { es: 'Un lugar para gestionar tu inventario', fr: 'Un endroit pour gérer votre inventaire', ja: '在庫を管理するための場所' },
  Admin: { es: 'Admin', fr: 'Admin', ja: '管理者' },
  'Admin added successfully': { es: 'Admin agregado correctamente', fr: 'Admin ajouté avec succès', ja: '管理者が正常に追加されました' },
  'Admin revoked successfully': { es: 'Admin revocado correctamente', fr: 'Admin révoqué avec succès', ja: '管理者が正常に取消されました' },
  'Admin {action} successfully': { es: 'Admin {action} correctamente', fr: 'Admin {action} avec succès', ja: '管理者が正常に{action}されました' },
  Admins: { es: 'Admins', fr: 'Admins', ja: '管理者' },
  Anonymous: { es: 'Anónimo', fr: 'Anonyme', ja: '匿名' },
  'Are you sure you want to delete this org?': { es: '¿Seguro que quieres eliminar esta organización?', fr: 'Voulez-vous vraiment supprimer cette organisation ?', ja: 'この組織を削除してもよろしいですか？' },
  'Are you sure?': { es: '¿Seguro?', fr: 'Êtes-vous sûr ?', ja: 'よろしいですか？' },
  'Auth Error': { es: 'Error de autenticación', fr: 'Erreur d’authentification', ja: '認証エラー' },
  Calendar: { es: 'Calendario', fr: 'Calendrier', ja: 'カレンダー' },
  Cancel: { es: 'Cancelar', fr: 'Annuler', ja: 'キャンセル' },
  Close: { es: 'Cerrar', fr: 'Fermer', ja: '閉じる' },
  'Close toast': { es: 'Cerrar aviso', fr: 'Fermer la notification', ja: '通知を閉じる' },
  'Confirm reservation?': { es: '¿Confirmar reserva?', fr: 'Confirmer la réservation ?', ja: '予約を確認しますか？' },
  'Create Item': { es: 'Crear artículo', fr: 'Créer un article', ja: 'アイテムを作成' },
  'Create Org': { es: 'Crear organización', fr: 'Créer une organisation', ja: '組織を作成' },
  'Create new Item': { es: 'Crear nuevo artículo', fr: 'Créer un nouvel article', ja: '新しいアイテムを作成' },
  'Create organization': { es: 'Crear organización', fr: 'Créer une organisation', ja: '組織を作成' },
  Delete: { es: 'Eliminar', fr: 'Supprimer', ja: '削除' },
  'Delete reservation?': { es: '¿Eliminar reserva?', fr: 'Supprimer la réservation ?', ja: '予約を削除しますか？' },
  'Deleting…': { es: 'Eliminando…', fr: 'Suppression…', ja: '削除中…' },
  Demote: { es: 'Degradar', fr: 'Rétrograder', ja: '降格' },
  Description: { es: 'Descripción', fr: 'Description', ja: '説明' },
  'Description (optional)': { es: 'Descripción (opcional)', fr: 'Description (facultatif)', ja: '説明（任意）' },
  Edit: { es: 'Editar', fr: 'Modifier', ja: '編集' },
  'Edit orgs': { es: 'Editar organizaciones', fr: 'Modifier les organisations', ja: '組織を編集' },
  Email: { es: 'Correo', fr: 'E-mail', ja: 'メール' },
  'Email expected': { es: 'Se esperaba un correo', fr: 'E-mail attendu', ja: 'メールが必要です' },
  'Email validation error': { es: 'Error de validación de correo', fr: 'Erreur de validation de l’e-mail', ja: 'メールの検証エラー' },
  Error: { es: 'Error', fr: 'Erreur', ja: 'エラー' },
  'Error fetching admin status': { es: 'Error al obtener el estado de admin', fr: 'Erreur lors de la récupération du statut admin', ja: '管理者ステータスの取得エラー' },
  'Error fetching organization': { es: 'Error al obtener la organización', fr: 'Erreur lors de la récupération de l’organisation', ja: '組織の取得エラー' },
  'Failed fetch for org at': { es: 'Error al obtener la organización en', fr: 'Échec de la récupération de l’organisation à', ja: 'の組織の取得に失敗しました' },
  'Failed to accept reservation': { es: 'No se pudo aceptar la reserva', fr: 'Impossible d’accepter la réservation', ja: '予約の受入に失敗しました' },
  'Failed to add item reservation': { es: 'No se pudo agregar la reserva del artículo', fr: 'Impossible d’ajouter la réservation d’article', ja: 'アイテム予約の追加に失敗しました' },
  'Failed to add member': { es: 'No se pudo agregar el miembro', fr: 'Impossible d’ajouter le membre', ja: 'メンバーの追加に失敗しました' },
  'Failed to add org': { es: 'No se pudo agregar la organización', fr: 'Impossible d’ajouter l’organisation', ja: '組織の追加に失敗しました' },
  'Failed to add reservation': { es: 'No se pudo agregar la reserva', fr: 'Impossible d’ajouter la réservation', ja: '予約の追加に失敗しました' },
  'Failed to create item': { es: 'No se pudo crear el artículo', fr: 'Impossible de créer l’article', ja: 'アイテムの作成に失敗しました' },
  'Failed to delete org': { es: 'No se pudo eliminar la organización', fr: 'Impossible de supprimer l’organisation', ja: '組織の削除に失敗しました' },
  'Failed to delete reservation': { es: 'No se pudo eliminar la reserva', fr: 'Impossible de supprimer la réservation', ja: '予約の削除に失敗しました' },
  'Failed to fetch admin status': { es: 'No se pudo obtener el estado de admin', fr: 'Impossible de récupérer le statut admin', ja: '管理者ステータスの取得エラー' },
  'Failed to fetch orgs': { es: 'No se pudieron obtener las organizaciones', fr: 'Impossible de récupérer les organisations', ja: '組織の取得に失敗しました' },
  'Failed to fetch reservations for calendar': { es: 'No se pudieron obtener las reservas para el calendario', fr: 'Impossible de récupérer les réservations pour le calendrier', ja: 'カレンダーの予約を取得できませんでした' },
  'Failed to reject reservation': { es: 'No se pudo rechazar la reserva', fr: 'Impossible de refuser la réservation', ja: '予約の却下に失敗しました' },
  'Failed to remove member': { es: 'No se pudo eliminar el miembro', fr: 'Impossible de retirer le membre', ja: 'メンバーの削除に失敗しました' },
  'Failed to reorder orgs': { es: 'No se pudo reordenar las organizaciones', fr: 'Impossible de réorganiser les organisations', ja: '組織の並び替えに失敗しました' },
  'Failed to update org': { es: 'No se pudo actualizar la organización', fr: 'Impossible de mettre à jour l’organisation', ja: '組織の更新に失敗しました' },
  'Failed to update reservation': { es: 'No se pudo actualizar la reserva', fr: 'Impossible de mettre à jour la réservation', ja: '予約の更新に失敗しました' },
  'Failed to validate new member email': { es: 'No se pudo validar el correo del nuevo miembro', fr: 'Impossible de valider l’e-mail du nouveau membre', ja: '新しいメンバーのメールを検証できませんでした' },
  'Filter email': { es: 'Filtrar correo', fr: 'Filtrer par e-mail', ja: 'メールで絞り込み' },
  'For another user': { es: 'Para otro usuario', fr: 'Pour un autre utilisateur', ja: '他のユーザー用' },
  'For me': { es: 'Para mí', fr: 'Pour moi', ja: '自分のため' },
  'Invalid item id': { es: 'Id de artículo no válido', fr: 'Id d’article invalide', ja: '無効なアイテム ID' },
  'Inventory Manager': { es: 'Gestor de inventario', fr: 'Gestionnaire d’inventaire', ja: '在庫マネージャー' },
  'Item not found': { es: 'Artículo no encontrado', fr: 'Article introuvable', ja: 'アイテムが見つかりません' },
  Items: { es: 'Artículos', fr: 'Articles', ja: 'アイテム' },
  'Log In': { es: 'Iniciar sesión', fr: 'Se connecter', ja: 'ログイン' },
  'Looks like your not part of any orgs': { es: 'Parece que no eres parte de ninguna organización', fr: 'Il semble que vous ne fassiez partie d’aucune organisation', ja: 'どの組織にも所属していないようです' },
  'Manage Admins': { es: 'Gestionar admins', fr: 'Gérer les admins', ja: '管理者を管理' },
  Name: { es: 'Nombre', fr: 'Nom', ja: '名前' },
  'No items': { es: 'Sin artículos', fr: 'Aucun article', ja: 'アイテムなし' },
  'No, go fix it': { es: 'No, ve y arreglo', fr: 'Non, va le corriger', ja: 'いいえ、修正しに行く' },
  'Not a valid new member': { es: 'No es un nuevo miembro válido', fr: 'Nouveau membre non valide', ja: '有効な新しいメンバーではありません' },
  'Organization does not exists at': { es: 'La organización no existe en', fr: 'L’organisation n’existe pas à', ja: 'の組織が存在しません' },
  'Organization not found': { es: 'Organización no encontrada', fr: 'Organisation introuvable', ja: '組織が見つかりません' },
  PM: { es: 'PM', fr: 'PM', ja: 'PM' },
  'Path (optional)': { es: 'Ruta (opcional)', fr: 'Chemin (facultatif)', ja: 'パス（任意）' },
  Promote: { es: 'Promover', fr: 'Promouvoir', ja: '昇格' },
  Reject: { es: 'Rechazar', fr: 'Refuser', ja: '却下' },
  Remove: { es: 'Eliminar', fr: 'Retirer', ja: '削除' },
  'Remove member?': { es: '¿Eliminar miembro?', fr: 'Retirer le membre ?', ja: 'メンバーを削除しますか？' },
  'Reservation Requests': { es: 'Solicitudes de reserva', fr: 'Demandes de réservation', ja: '予約リクエスト' },
  'Reservation details': { es: 'Detalles de la reserva', fr: 'Détails de la réservation', ja: '予約の詳細' },
  Revoke: { es: 'Revocar', fr: 'Révoquer', ja: '取消' },
  Save: { es: 'Guardar', fr: 'Enregistrer', ja: '保存' },
  'Saving...': { es: 'Guardando...', fr: 'Enregistrement...', ja: '保存中...' },
  'Sign in to get access to items and orgs': { es: 'Inicia sesión para acceder a artículos y organizaciones', fr: 'Connectez-vous pour accéder aux articles et aux organisations', ja: 'アイテムと組織にアクセスするにはログインしてください' },
  'Sign out': { es: 'Cerrar sesión', fr: 'Se déconnecter', ja: 'ログアウト' },
  'Status: {status}': { es: 'Estado: {status}', fr: 'Statut : {status}', ja: 'ステータス: {status}' },
  'Successfully accepted reservation': { es: 'Reserva aceptada correctamente', fr: 'Réservation acceptée avec succès', ja: '予約を正常に受入しました' },
  'Successfully added item reservation': { es: 'Reserva del artículo agregada correctamente', fr: 'Réservation d’article ajoutée avec succès', ja: 'アイテム予約を正常に追加しました' },
  'Successfully added member': { es: 'Miembro agregado correctamente', fr: 'Membre ajouté avec succès', ja: 'メンバーを正常に追加しました' },
  'Successfully added org': { es: 'Organización agregada correctamente', fr: 'Organisation ajoutée avec succès', ja: '組織を正常に追加しました' },
  'Successfully deleted org': { es: 'Organización eliminada correctamente', fr: 'Organisation supprimée avec succès', ja: '組織を正常に削除しました' },
  'Successfully deleted reservation': { es: 'Reserva eliminada correctamente', fr: 'Réservation supprimée avec succès', ja: '予約を正常に削除しました' },
  'Successfully reject reservation': { es: 'Reserva rechazada correctamente', fr: 'Réservation refusée avec succès', ja: '予約を正常に却下しました' },
  'Successfully removed member': { es: 'Miembro eliminado correctamente', fr: 'Membre retiré avec succès', ja: 'メンバーを正常に削除しました' },
  'Successfully reordered orgs': { es: 'Organizaciones reordenadas correctamente', fr: 'Organisations réorganisées avec succès', ja: '組織を正常に並び替えました' },
  'Successfully updated org': { es: 'Organización actualizada correctamente', fr: 'Organisation mise à jour avec succès', ja: '組織を正常に更新しました' },
  'Successfully updated reservation': { es: 'Reserva actualizada correctamente', fr: 'Réservation mise à jour avec succès', ja: '予約を正常に更新しました' },
  'Super Admin': { es: 'Super Admin', fr: 'Super Admin', ja: 'スーパー管理者' },
  'Svg data url': { es: 'Url de datos Svg', fr: 'Url de données Svg', ja: 'Svg データ URL' },
  'Svg data url (optional)': { es: 'Url de datos Svg (opcional)', fr: 'Url de données Svg (facultatif)', ja: 'Svg データ URL（任意）' },
  "That item could not be found": { es: 'Ese artículo no pudo ser encontrado', fr: 'Cet article n’a pas pu être trouvé', ja: 'そのアイテムが見つかりませんでした' },
  'Thats a bummer. Looks like you just might have to wait around. And hope someone helps you out. Adds you or something. Well, good luck with that.': { es: 'Qué lástima. Parece que tendrás que esperar. Y esperar a que alguien te ayude. Te agrega o algo así. Bueno, buena suerte con eso.', fr: 'C’est dommage. Il semble que vous deviez attendre. Et espérer que quelqu’un vous aide. Vous ajoute ou quelque chose. Eh bien, bonne chance avec ça.', ja: '残念な結果になりました。しばらく待たなければならないかもしれません。誰かが手伝ってくれることを祈りましょう。あなたを追加するとか。さて、頑張って。' },
  'There was a problem requesting your admin status': { es: 'Hubo un problema al solicitar tu estado de admin', fr: 'Un problème est survenu lors de la demande de votre statut admin', ja: '管理者ステータスのリクエスト中に問題が発生しました' },
  'There was an error while fetching the orgs you belong to': { es: 'Hubo un error al obtener las organizaciones a las que perteneces', fr: 'Une erreur s’est produite lors de la récupération des organisations auxquelles vous appartenez', ja: '所属する組織の取得中にエラーが発生しました' },
  'There was an error while fetching your admin status': { es: 'Hubo un error al obtener tu estado de admin', fr: 'Une erreur s’est produite lors de la récupération de votre statut admin', ja: '管理者ステータスの取得中にエラーが発生しました' },
  'There was an error while requesting your admin status': { es: 'Hubo un error al solicitar tu estado de admin', fr: 'Une erreur s’est produite lors de la demande de votre statut admin', ja: '管理者ステータスのリクエスト中に問題が発生しました' },
  'This action is not reversible': { es: 'Esta acción no es reversible', fr: 'Cette action est irréversible', ja: 'この操作は元に戻せません' },
  'This action will grant super admin privileges to {email}': { es: 'Esta acción otorgará privilegios de super admin a {email}', fr: 'Cette action accordera les privilèges de super admin à {email}', ja: 'この操作により {email} にスーパー管理者権限が付与されます' },
  'This action will remove super admin privileges from {email}': { es: 'Esta acción removerá los privilegios de super admin de {email}', fr: 'Cette action retirera les privilèges de super admin de {email}', ja: 'この操作により {email} のスーパー管理者権限が削除されます' },
  'This will be attributed to your admin account.': { es: 'Esto se atribuirá a su cuenta de admin.', fr: 'Cela sera attribué à votre compte admin.', ja: 'これはあなたの管理者アカウントに帰属されます。' },
  Unknown: { es: 'Desconocido', fr: 'Inconnu', ja: '不明' },
  User: { es: 'Usuario', fr: 'Utilisateur', ja: 'ユーザー' },
  'User email': { es: 'Correo del usuario', fr: 'E-mail de l’utilisateur', ja: 'ユーザーメール' },
  Users: { es: 'Usuarios', fr: 'Utilisateurs', ja: 'ユーザー' },
  View: { es: 'Ver', fr: 'Voir', ja: '表示' },
  'Whoops, looks like something went wrong.': { es: 'Ups, parece que algo salió mal.', fr: 'Oups, il semble que quelque chose a mal tourné.', ja: 'おっと、何か問題が発生したようです。' },
  Yes: { es: 'Sí', fr: 'Oui', ja: 'はい' },
  admin: { es: 'admin', fr: 'admin', ja: '管理者' },
  'all day': { es: 'todo el día', fr: 'toute la journée', ja: '終日' },
  demoted: { es: 'degradado', fr: 'rétrogradé', ja: '降格' },
  promoted: { es: 'promovido', fr: 'promu', ja: '昇格' },
  'super admin': { es: 'super admin', fr: 'super admin', ja: 'スーパー管理者' },
  '{days} days': { es: '{days} días', fr: '{days} jours', ja: '{days}日' },
  '{hours}h': { es: '{hours}h', fr: '{hours}h', ja: '{hours}時間' },
  '{hours}h {remainderMins}m': { es: '{hours}h {remainderMins}m', fr: '{hours}h {remainderMins}m', ja: '{hours}時間{remainderMins}分' },
  '{mins} min': { es: '{mins} min', fr: '{mins} min', ja: '{mins}分' },
  "{name}'s reservation": { es: 'Reserva de {name}', fr: 'Réservation de {name}', ja: '{name} の予約' },
};

// ---------------------------------------------------------------------------
// JSX <T> messages.
//
// `jsx` is the EXACT <T>…</T> source (copied from the component) so the real
// Babel JSX transform yields the same `sourceJsxChildren` the runtime computes.
// `targets` mirrors that structure: translated text leaves plus the same
// variable placeholders / element wrappers.
// ---------------------------------------------------------------------------
const v1 = { i: 1, k: '_gt_value_1', v: 'v' };
const v2 = { i: 2, k: '_gt_value_2', v: 'v' };

const JSX_MESSAGES = [
  {
    id: 'try-again',
    jsx: `<T>Try again</T>`,
    targets: { es: 'Reintentar', fr: 'Réessayer', ja: '再試行' },
  },
  {
    id: 'dashboard',
    jsx: `<T>Dashboard</T>`,
    targets: { es: 'Panel', fr: 'Tableau de bord', ja: 'ダッシュボード' },
  },
  {
    id: 'inventory-manager',
    jsx: `<T>Inventory Manager</T>`,
    targets: { es: 'Gestor de inventario', fr: 'Gestionnaire d’inventaire', ja: '在庫マネージャー' },
  },
  {
    id: 'super-admin',
    jsx: `<T>Super Admin</T>`,
    targets: { es: 'Super Admin', fr: 'Super Admin', ja: 'スーパー管理者' },
  },
  {
    id: 'admin',
    jsx: `<T>Admin</T>`,
    targets: { es: 'Admin', fr: 'Admin', ja: '管理者' },
  },
  {
    id: 'back-link',
    // <T>\n  Back to <Var>{children}</Var>\n</T>
    jsx: `<T>
  Back to <Var>{children}</Var>
</T>`,
    bindings: { children: 'X' },
    targets: {
      es: ['Volver a ', v1],
      fr: ['Retour à ', v1],
      ja: ['に戻る：', v1],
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
      es: ['Esto eliminará ', v1, ' de la organización.'],
      fr: ['Cela supprimera ', v1, ' de l’organisation.'],
      ja: ['', v1, ' を組織から削除します。'],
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
      es: ['Introduce el correo del nuevo', ' ', { t: 'span', i: 1, c: ['Org ', v2] }],
      fr: ['Saisis l’e-mail du nouveau', ' ', { t: 'span', i: 1, c: ['Org ', v2] }],
      ja: ['新しい', ' ', { t: 'span', i: 1, c: ['Org ', v2] }],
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
      es: ['Introduce el correo del nuevo', ' ', { t: 'span', i: 1, c: v2 }],
      fr: ['Saisis l’e-mail du nouveau', ' ', { t: 'span', i: 1, c: v2 }],
      ja: ['新しい', ' ', { t: 'span', i: 1, c: v2 }],
    },
  },
];

// ---------------------------------------------------------------------------
// Build the dictionaries and write them out.
// ---------------------------------------------------------------------------
const dicts = Object.fromEntries(LOCALES.map((l) => [l, {}]));

for (const [source, targets] of Object.entries(STRINGS)) {
  const key = strKey(source);
  dicts.en[key] = source;
  for (const loc of ['es', 'fr', 'ja']) dicts[loc][key] = targets[loc];
}

for (const { id, jsx, bindings, targets } of JSX_MESSAGES) {
  const source = sourceJsxChildren(jsx, bindings);
  const key = jsxKey(source);
  dicts.en[key] = source;
  for (const loc of ['es', 'fr', 'ja']) dicts[loc][key] = targets[loc];
  console.log(`JSX  ${id.padEnd(20)} key=${key}  source=${JSON.stringify(source)}`);
}

const outDir = path.resolve(fileURLToPath(import.meta.url), '../../../public/_gt');
for (const loc of LOCALES) {
  writeFileSync(path.join(outDir, `${loc}.json`), JSON.stringify(dicts[loc], null, 2) + '\n');
  console.log(`Wrote ${loc}.json (${Object.keys(dicts[loc]).length} entries)`);
}
console.log(`\nTotal distinct messages: ${Object.keys(dicts.en).length}`);
