import { Toaster } from '../components/ui/toast';
import { Providers } from '../providers';
import { tsrFactory } from '../server/tsr-factory';
import { GTProvider } from 'gt-next';
import { getGT, getLocale } from 'gt-next/server';
import './global.css';

export async function generateMetadata() {
  const gt = await getGT();
  return {
    title: gt('Inventory Manager'),
    description: gt('A place for managing your inventory')
  };
}

export const dynamic = 'force-dynamic';

const themeInitScript = `(function(){try{var t=localStorage.getItem('theme');var d=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [tsr, locale] = await Promise.all([tsrFactory(), getLocale()]);
  const adminStatus = await tsr.user.getAdminStatus.query();

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <GTProvider>
          <Providers
            adminStatus={
              adminStatus.status === 200 ? adminStatus.body : { admin: false, superAdmin: false }
            }
          >
            {children}
            <Toaster />
          </Providers>
        </GTProvider>
      </body>
    </html>
  );
}
