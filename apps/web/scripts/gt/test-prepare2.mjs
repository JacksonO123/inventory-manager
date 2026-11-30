import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const req = createRequire(fileURLToPath(await import.meta.resolve('gt-next')));
const { prepareT } = req('/Users/jacksonotto/code/inventory-manager/apps/web/../../node_modules/.pnpm/@generaltranslation+react-core@11.4.24_react@19.3.1/node_modules/@generaltranslation/react-core/dist/utils/translation/prepareT.shared.mjs');
const { hashMessage, initializeI18nConfig } = req('gt-i18n/internal');
const React = (await import('react')).default;

initializeI18nConfig({ defaultLocale: 'en', locales: ['en','es','fr','ja'] });

const Var = (props) => null;
Var._gtt = 'variable-variable';
Var.displayName = 'Var';

// Case 1: plain text, check targetOptions.$_hash and whether hash differs by locale
for (const locale of ['en', 'es']) {
  const p = prepareT({ sourceChildren: 'Inventory Manager', params: {}, locale });
  console.log(locale, 'targetOptions:', JSON.stringify(p.targetOptions));
  console.log(locale, 'hashMessage(sourceJsxChildren, targetOptions):', hashMessage(p.sourceJsxChildren, p.targetOptions));
}

// Case 2: text + Var
const VarEl = React.createElement(Var, { 'data-_gt': { id: 2, injectionType: 'manual', transformation: 'variable', variableType: 'variable' } }, 'x');
for (const locale of ['en', 'es']) {
  const p = prepareT({ sourceChildren: ['Back to ', VarEl], params: {}, locale });
  console.log(locale, 'mixed sourceJsxChildren:', JSON.stringify(p.sourceJsxChildren));
  console.log(locale, 'mixed targetOptions:', JSON.stringify(p.targetOptions));
  console.log(locale, 'mixed hash:', hashMessage(p.sourceJsxChildren, p.targetOptions));
}
