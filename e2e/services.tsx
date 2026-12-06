import {
  lazy,
  Suspense,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode
} from 'react';

import { hashSource } from 'generaltranslation/id';
import spanish from '../apps/web/public/_gt/es.json';

const listenLocale = (notify: () => void) => {
  window.addEventListener('locale-change', notify);
  return () => window.removeEventListener('locale-change', notify);
};
const localeSnapshot = () => localStorage.getItem('fixtureLocale') ?? 'en';
export const useLocale = () => useSyncExternalStore(listenLocale, localeSnapshot);
function textFor(message: string, format: 'JSX' | 'ICU') {
  if (localeSnapshot() !== 'es') return message;
  const value = (spanish as Record<string, unknown>)[
    hashSource({ source: message, dataFormat: format })
  ];
  return typeof value === 'string' ? value : message;
}
export function T({ children }: { children: ReactNode }) {
  useLocale();
  return <>{typeof children === 'string' ? textFor(children, 'JSX') : children}</>;
}
export const Var = ({ children }: { children: ReactNode }) => <>{children}</>;
const translate = (message: string, values: Record<string, string> = {}) =>
  textFor(message, 'ICU').replace(/\{(\w+)\}/g, (_, key) => values[key] ?? key);
export const useGT = () => {
  useLocale();
  return translate;
};
const session = { user: { id: '1', name: 'Ada', email: 'ada@example.test' } };
declare global {
  interface Window {
    inventoryActor?: { id: string; email: string; name: string } | null;
  }
}
export function redirect(path: string): never {
  location.replace(path);
  throw new Error('test navigation');
}
function currentSession() {
  if (window.inventoryActor !== undefined)
    return sessionStorage.getItem('signedOut') || !window.inventoryActor
      ? null
      : { user: window.inventoryActor };
  return sessionStorage.getItem('signedOut') || location.search === '?guest' ? null : session;
}
const routeSession = currentSession();
export const authClient = {
  useSession: () => ({
    data: window.inventoryActor === undefined ? currentSession() : routeSession
  }),
  signIn: {
    social: async (options: { callbackURL?: string }) => {
      await endpoint('signIn').mutate(options);
      sessionStorage.removeItem('signedOut');
      location.assign(options.callbackURL ?? '/');
    }
  },
  signOut: async ({ fetchOptions }: { fetchOptions: { onSuccess: () => void } }) => {
    await endpoint('signOut').mutate({});
    sessionStorage.setItem('signedOut', 'yes');
    fetchOptions.onSuccess();
  }
};
export const getGT = async () => translate;
export const auth = { api: { getSession: async () => currentSession() } };
export const headers = async () =>
  new Headers({ host: location.host, 'x-forwarded-proto': 'https' });
export const tsrFactory = async () => tsr;
export const usePathname = () => location.pathname;
export const useRouter = () => ({
  push: (path: string) => history.pushState(null, '', path),
  refresh: () => location.reload()
});
export function useLocaleSelector() {
  const [fallback, setFallback] = useState('en');
  const stored = useLocale();
  const locale = window.inventoryActor === undefined ? fallback : stored;
  const setLocale = (value: string) => {
    if (window.inventoryActor === undefined) {
      setFallback(value);
      return;
    }
    localStorage.setItem('fixtureLocale', value);
    window.dispatchEvent(new Event('locale-change'));
  };
  return {
    locale,
    setLocale,
    locales: ['en', 'es'],
    getLocaleProperties: (code: string) => ({
      nativeName: code === 'en' ? 'English' : 'Español',
      emoji: ''
    })
  };
}
export const env = {
  WEB_BASE_URL: 'https://inventory.test',
  PUSH_SERVER_WS_URL: 'wss://inventory.test'
};

export const Link = 'a';
export function dynamic(loader: () => Promise<ComponentType>) {
  const Component = lazy(async () => ({ default: await loader() }));
  return (props: object) => (
    <Suspense>
      <Component {...props} />
    </Suspense>
  );
}

// Mutations cross the browser boundary so tests can inspect the submitted payload.
function endpoint(name: string) {
  return {
    mutate: async (input: unknown) => {
      const response = await fetch('/mock/' + name, {
        method: 'POST',
        body: JSON.stringify(input)
      });
      return {
        status: response.status,
        body: JSON.parse(await response.text(), (key, value) =>
          (key === 'start' || key === 'end') && typeof value === 'string' ? new Date(value) : value
        )
      };
    }
  };
}
function query(name: string) {
  return { query: (input: unknown = {}) => endpoint(name).mutate(input) };
}
export const tsr = {
  ReactQueryProvider: T,
  user: { getAdminStatus: query('role'), checkUserExists: endpoint('userExists') },
  admin: {
    getAllWithEmail: query('admins'),
    promote: endpoint('promote'),
    addAdmin: endpoint('grant'),
    revokeAdmin: endpoint('revoke')
  },
  superAdmin: {
    getAllWithEmail: query('superAdmins'),
    isSuperAdmin: endpoint('isSuper'),
    addSuperAdmin: endpoint('grantSuper'),
    revokeSuperAdmin: endpoint('revokeSuper'),
    isValidSuperAdminEmail: endpoint('validSuper'),
    isValidAdminEmail: endpoint('validAdmin'),
    demote: endpoint('demote')
  },
  organizations: {
    getAll: query('orgs'),
    getByPath: query('org'),
    getPositions: query('order'),
    getOrgsForUser: query('myOrgs'),
    getAdminMembers: query('adminMembers'),
    getUserMembers: query('userMembers'),
    getInfoForAdmin: { query: () => endpoint('adminOrgInfo').mutate({}) },
    getMembershipOrgsByEmail: endpoint('membershipsByEmail'),
    getMembershipOrgs: endpoint('memberships'),
    isValidNewUserMember: endpoint('valid'),
    isValidNewAdminMember: endpoint('valid'),
    addAdminMember: endpoint('addAdmin'),
    addUserMember: endpoint('addUser'),
    removeAdminMember: endpoint('removeAdmin'),
    removeUserMember: endpoint('removeUser'),
    create: endpoint('createOrg'),
    update: endpoint('updateOrg'),
    delete: endpoint('deleteOrg'),
    setPositions: endpoint('positions')
  },
  item: {
    getAll: query('items'),
    getByIdAndOrgPath: query('item'),
    createItem: endpoint('createItem'),
    editItem: endpoint('editItem'),
    deleteItem: endpoint('deleteItem'),
    setLentOut: endpoint('lent')
  },
  reservation: {
    getStreamToken: endpoint('token'),
    getWithOrgPath: { query: endpoint('orgBookings').mutate },
    checkOut: endpoint('qrCheckout'),
    accept: endpoint('accept'),
    getWithOrgIdBetweenDates: endpoint('orgEvents'),
    getByItemIdAndOrgPathBetweenDates: endpoint('events'),
    addReservation: endpoint('book'),
    updateReservation: endpoint('move'),
    deleteReservation: endpoint('cancel')
  }
};
