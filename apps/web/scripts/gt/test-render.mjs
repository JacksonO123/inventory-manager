import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import React from 'react';
const req = createRequire(fileURLToPath(await import.meta.resolve('gt-next')));
const RC = execSync(`find "$(pwd)/../../node_modules/.pnpm" -path "*@generaltranslation+react-core@11.4.24*/node_modules/@generaltranslation/react-core/dist" | head -1`, { cwd: process.cwd() }).toString().trim();
const { prepareT } = req(RC + '/utils/translation/prepareT.shared.mjs');
const { renderPreparedT } = req(RC + '/utils/rendering/renderPipeline.mjs');
const { initializeI18nConfig } = req('gt-i18n/internal');
const { renderToStaticMarkup } = await import('react-dom/server');

initializeI18nConfig({ defaultLocale: 'en', locales: ['en', 'es', 'fr', 'ja'] });

const Var = (props) => null;
Var._gtt = 'variable-variable';
Var.displayName = 'Var';

function run(label, sourceChildren, target, locale = 'es') {
  const p = prepareT({ sourceChildren, params: {}, locale });
  const out = renderPreparedT({
    taggedSourceChildren: p.taggedSourceChildren,
    sourceJsxChildren: p.sourceJsxChildren,
    targetOptions: p.targetOptions,
    targetJsxChildren: target,
    locale,
    defaultLocale: 'en',
    enableI18n: true,
    shouldTranslate: true,
    hash: p.targetOptions.$_hash,
  });
  console.log(label + ':');
  console.log('   ', renderToStaticMarkup(out));
}

// Case 1: plain text <T>Inventory Manager</T>, target = translated string
run('CASE1 plain, target=string', 'Inventory Manager', 'Gestor de inventario');

// Case 2: plain text, target = tree {t:'a',i:1,c:'...'}
run('CASE2 plain, target=tree', 'Inventory Manager', { t: 'a', i: 1, c: 'Gestor de inventario' });

// Case 3: mixed text+Var, target = array with placeholder
{
  const VarEl = React.createElement(Var, { 'data-_gt': { id: 2, injectionType: 'manual', transformation: 'variable', variableType: 'variable' } }, 'x');
  run('CASE3 mixed, target=array', ['Back to ', VarEl], ['Volver a ', { i: 1, k: '_gt_value_1', v: 'v' }]);
}
