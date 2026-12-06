import { cloneElement, isValidElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import Home from '../apps/web/src/app/(root)/page';
import Organizations from '../apps/web/src/app/orgs/page';
import Organization from '../apps/web/src/app/orgs/[org]/page';
import Item from '../apps/web/src/app/orgs/[org]/[item]/page';
import AdminLayout from '../apps/web/src/app/super-admin/layout';
import Manage from '../apps/web/src/app/super-admin/manage/page';
import Verify from '../apps/web/src/app/qr-verify/[code]/page';
import { Providers } from '../apps/web/src/providers';
import { Toaster } from '../apps/web/src/components/ui/toast';
import { tsr } from './services';

// Resolve async page components at the same boundary where Next supplies their rendered children.
async function resolvePage(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolvePage));
  if (!isValidElement<Record<string, ReactNode>>(node)) return node;
  if (typeof node.type === 'function' && node.type.constructor.name === 'AsyncFunction') {
    return resolvePage(await (node.type as (props: unknown) => Promise<ReactNode>)(node.props));
  }
  const props: Record<string, ReactNode> = {};
  for (const [key, value] of Object.entries(node.props)) {
    if (isValidElement(value) || Array.isArray(value)) props[key] = await resolvePage(value);
  }
  return cloneElement(node, props);
}
async function mount() {
  const [, path, org, item] = location.pathname.split('/');
  const params = Promise.resolve({ org, item, code: org });
  let view;
  if (!path) view = await Home();
  else if (path === 'super-admin') view = await AdminLayout({ children: <Manage /> });
  else if (path === 'qr-verify') view = await Verify({ params });
  else if (path === 'orgs' && item)
    view = await Item({
      params,
      searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(location.search)))
    });
  else if (path === 'orgs' && org) view = await Organization({ params });
  else if (path === 'orgs') view = await Organizations();
  else throw new Error('Unexpected test path ' + location.pathname);
  const content = await resolvePage(view);
  const status = await tsr.user.getAdminStatus.query();
  createRoot(document.getElementById('root')!).render(
    <Providers adminStatus={status.body}>
      {content}
      <Toaster />
    </Providers>
  );
}
mount().catch((error) => {
  if (error.message !== 'test navigation') throw error;
});
