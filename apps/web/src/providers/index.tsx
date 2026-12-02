import { AdminContextType } from '../contexts/admin-context';
import { AdminProvider } from './AdminProvider';
import { ReactQueryProvider } from './ReactQueryProvider';
import { ThemeProvider } from './ThemeProvider';

type ProvidersProps = {
  children: React.ReactNode;
  adminStatus: AdminContextType;
};

export function Providers({ children, adminStatus }: ProvidersProps) {
  return (
    <ThemeProvider>
      <ReactQueryProvider>
        <AdminProvider adminStatus={adminStatus}>{children}</AdminProvider>
      </ReactQueryProvider>
    </ThemeProvider>
  );
}
