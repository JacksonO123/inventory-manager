import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

let assets: Record<string, string>;
test.beforeAll(async () => {
  const services = path.resolve('e2e/services.tsx');
  const result = await build({
    entryPoints: ['e2e/app.tsx', 'e2e/route-app.tsx'],
    outdir: 'e2e-build',
    tsconfig: 'apps/web/tsconfig.json',
    bundle: true,
    write: false,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [
      {
        name: 'local-services',
        setup(builder) {
          builder.onResolve(
            {
              filter:
                /^(gt-next(\/server)?|next\/(headers|navigation)|.*\/(server\/(tsr|tsr-factory|auth)|client\/auth-client|env))$/
            },
            () => ({ path: services })
          );
          builder.onResolve({ filter: /^next\/(link|dynamic)$/ }, (args) => ({
            path: args.path,
            namespace: 'next'
          }));
          builder.onLoad({ filter: /.*/, namespace: 'next' }, (args) => ({
            contents: `export { ${args.path.endsWith('link') ? 'Link' : 'dynamic'} as default } from ${JSON.stringify(services)}`,
            resolveDir: process.cwd()
          }));
        }
      }
    ]
  });
  assets = Object.fromEntries(
    result.outputFiles.map((file) => ['/' + path.basename(file.path), file.text])
  );
  const from = path.resolve('apps/web/src/app/global.css');
  const css = await postcss([tailwind({ base: path.resolve('apps/web/src') })]).process(
    await readFile(from, 'utf8'),
    { from }
  );
  for (const entry of ['/app.css', '/route-app.css']) assets[entry] += css.css;
});

export function browserAsset(path: string) {
  return assets[path];
}

export async function setup(page: import('@playwright/test').Page, start = '/') {
  const context = page.context();
  await page.clock.setFixedTime(new Date('2030-06-04T12:00:00Z'));
  const calls: Record<string, any[]> = {};
  const unexpected: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await context.routeWebSocket('**/*', () => {});
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://inventory.test') {
      if (route.request().isNavigationRequest())
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script>'
        });
      if (url.pathname in assets)
        return route.fulfill({
          contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript',
          body: assets[url.pathname]
        });
      if (url.pathname.startsWith('/mock/')) {
        const operation = url.pathname.slice(6);
        const input = JSON.parse(route.request().postData()!);
        (calls[operation] ??= []).push(input);
        if (operation === 'qrCheckout' && input.body.reservationId === 98)
          return route.fulfill({ status: 401, json: {} });
        if (operation === 'qrCheckout' && input.body.reservationId === 99)
          return route.fulfill({ status: 403, json: {} });
        const responses: Record<string, unknown> = {
          orgBookings: [],
          adminOrgInfo: [
            {
              org: {
                id: 11,
                path: 'media-lab',
                name: 'Media Lab',
                description: 'Equipment',
                svgDataUrl: null
              },
              items: [
                {
                  id: 22,
                  name: 'Camera',
                  description: null,
                  svgDataUrl: null,
                  is_available: true,
                  is_damaged: false,
                  is_lent_out: false
                }
              ]
            }
          ],
          token: { token: 'legacy' },
          positions: {},
          createOrg: { id: 10 + calls.createOrg?.length },
          createItem: { id: 22, is_damaged: false },
          editItem: {},
          deleteItem: {},
          events: [],
          book: {
            ...input.body?.event,
            id: '33',
            borrowerName: input.body?.borrowerEmail === 'sam@example.test' ? 'Sam' : 'Ada',
            borrowerEmail: input.body?.borrowerEmail
          },
          userExists: { exists: input.body?.email === 'sam@example.test' },
          signIn: {},
          signOut: {},
          qrCheckout: {},
          valid: { valid: true },
          addUser: { userId: 'User' },
          addAdmin: { userId: 'Admin' },
          removeUser: {},
          removeAdmin: {},
          orgEvents: [],
          accept: {},
          validAdmin: { status: 'success' },
          validSuper: { status: 'success' },
          memberships: [],
          membershipsByEmail: ['Media Lab'],
          grantSuper: { userId: 'super-staff' },
          revokeSuper: {},
          promote: {},
          demote: {},
          revoke: {},
          grant: { userId: 'staff' },
          lent: {},
          move: { status: 'accepted' },
          cancel: {},
          updateOrg: {},
          deleteOrg: {}
        };
        if (operation in responses) return route.fulfill({ json: responses[operation] });
      }
    }
    unexpected.push(url.href);
    await route.abort();
  });
  await page.goto('https://inventory.test' + start);
  return {
    calls,
    check: () => {
      expect(unexpected).toEqual([]);
      expect(errors).toEqual([]);
    }
  };
}
