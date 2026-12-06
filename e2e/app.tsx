import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { SuperAdminContent } from '../apps/web/src/app/(root)/components/super-admin/content';
import { CalendarAndItemsTabGroup } from '../apps/web/src/app/orgs/[org]/components/CalendarAndItemsTabGroup';
import { OrgMemberHandler } from '../apps/web/src/app/orgs/[org]/components/OrgMemberHandler';
import { ItemPageContents } from '../apps/web/src/app/orgs/[org]/[item]/content';
import { useOrgs } from '../apps/web/src/stores/orgs';
import { AdminProvider } from '../apps/web/src/providers/AdminProvider';
import { ThemeProvider } from '../apps/web/src/providers/ThemeProvider';

import ManageAdmins from '../apps/web/src/app/super-admin/manage/content';
import { UserTabGroup } from '../apps/web/src/app/orgs/[org]/components/user/UserTabGroup';
import { useReservations } from '../apps/web/src/stores/reservations';
import { useItems } from '../apps/web/src/stores/items';

import { PageHeader } from '../apps/web/src/components/PageHeader';
import QrVerifyPage from '../apps/web/src/app/qr-verify/[code]/page';
import { LandingPage } from '../apps/web/src/app/(root)/components/landing/LandingPage';

import AuthError from '../apps/web/src/app/auth-error/page';
import { AdminPage } from '../apps/web/src/app/orgs/[org]/components/admin/AdminPage';

const regularAdmin = location.search === '?admin';
const member = location.search === '?member';
if (location.pathname.startsWith('/orgs/media-lab')) {
  useOrgs
    .getState()
    .setOrgs([
      { id: 11, name: 'Media Lab', path: 'media-lab', description: 'Equipment', svgDataUrl: null }
    ]);
  useItems.getState().setItemsFor(11, () => [
    {
      id: 22,
      orgId: 11,
      name: 'Camera',
      description: null,
      svgDataUrl: null,
      is_available: true,
      is_damaged: false,
      is_lent_out: false
    }
  ]);
  useReservations.getState().setReservationsFor(22, () =>
    ['1', '2'].map((borrower, index) => ({
      id: String(31 + index),
      borrower,
      borrowerName: index ? 'Sam' : 'Ada',
      orgId: 11,
      itemId: 22,
      allDay: false,
      status: 'pending',
      start: new Date('2030-06-05T10:00Z'),
      end: new Date('2030-06-05T16:00Z')
    }))
  );
}
function App({ initialContent }: { initialContent: React.ReactNode }) {
  const [path, setPath] = useState(location.pathname);
  const [, , slug, item] = path.split('/');
  const org = useOrgs((state) => state.orgs.find((org) => org.path === slug));
  const itemsByOrg = useItems((state) => state.items);
  window.onpopstate = () => setPath(location.pathname);
  return (
    <div
      className="h-screen flex flex-col"
      onClick={(event) => {
        const link = (event.target as Element).closest('a[href]');
        if (!link || initialContent) return;
        event.preventDefault();
        history.pushState(null, '', link.getAttribute('href'));
        setPath(location.pathname);
      }}
    >
      {!path.startsWith('/qr-verify/') && path !== '/auth-error' && <PageHeader />}
      {initialContent ||
        (path === '/super-admin/manage' ? (
          <ManageAdmins initialAdmins={[]} initialSuperAdmins={[]} />
        ) : path === '/' ? (
          <SuperAdminContent />
        ) : !org ? (
          'Unknown organization'
        ) : item ? (
          <ItemPageContents
            itemsByOrg={itemsByOrg}
            org={org}
            itemId={Number(item)}
            initialDate={new Date('2030-06-05T12:00:00Z')}
          />
        ) : member ? (
          <UserTabGroup org={org} />
        ) : (
          <>
            <OrgMemberHandler org={org} />
            <CalendarAndItemsTabGroup org={org} />
          </>
        ))}
    </div>
  );
}
async function mount() {
  const initialContent =
    location.pathname === '/auth-error' ? (
      <AuthError />
    ) : regularAdmin && location.pathname === '/orgs/media-lab' ? (
      await AdminPage({ org: useOrgs.getState().orgs[0]! })
    ) : location.pathname.startsWith('/qr-verify/') ? (
      await QrVerifyPage({ params: Promise.resolve({ code: location.pathname.split('/').pop()! }) })
    ) : sessionStorage.getItem('signedOut') || location.search === '?guest' ? (
      await LandingPage()
    ) : null;
  createRoot(document.getElementById('root')!).render(
    <ThemeProvider>
      <AdminProvider adminStatus={{ admin: !member, superAdmin: !member && !regularAdmin }}>
        <App initialContent={initialContent} />
      </AdminProvider>
    </ThemeProvider>
  );
}
void mount();
