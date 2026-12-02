import { Toaster } from '../components/ui/toast';
import { Providers } from '../providers';
import { tsrFactory } from '../server/tsr-factory';
import './global.css';

export const metadata = {
  title: 'Inventory Manager',
  description: 'A place for managing your inventory'
};

export const dynamic = 'force-dynamic';

const themeInitScript = `(function(){try{var t=localStorage.getItem('theme');var d=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const tsr = await tsrFactory();
  const adminStatus = await tsr.user.getAdminStatus.query();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <Providers
        adminStatus={
          adminStatus.status === 200 ? adminStatus.body : { admin: false, superAdmin: false }
        }
      >
        <body>
          {children}
          <Toaster />
        </body>
      </Providers>
    </html>
  );
}
