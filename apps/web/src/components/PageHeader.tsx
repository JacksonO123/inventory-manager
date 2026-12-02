'use client';

import { Popover, PopoverTrigger } from './ui/popover';
import { PopoverContent } from './ui/popover';
import { authClient } from '../client/auth-client';
import { Button } from './ui/button';
import { LoadingSpinner } from './LoadingSpinner';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAdmin } from '../hooks/use-admin';
import { Badge } from './ui/badge';
import { T } from 'gt-next';
import { LocaleDropdown } from './LocaleDropdown';
import { SquareArrowUpRightExit } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

export function PageHeader() {
  const session = authClient.useSession();
  const { admin, superAdmin } = useAdmin();
  const router = useRouter();
  const pathname = usePathname();

  const dontShowManageAdminLinkPathnames = ['/super-admin/manage'];

  return (
    <header className="flex justify-between h-16 items-center border-b">
      <div className="h-full flex gap-4 justify-between items-center flex-1">
        <div className="h-full flex gap-2 items-center max-md:flex-col max-md:items-start max-md:justify-center max-md:gap-0.5 max-md:pl-2">
          <Link href="/" className="h-full max-md:h-auto flex items-center px-4 max-md:px-0">
            <h1 className="text-lg text-nowrap">
              <T>Inventory Manager</T>
            </h1>
          </Link>
          {superAdmin ? (
            <Badge className="p-2" variant="outline">
              <T>Super Admin</T>
            </Badge>
          ) : admin ? (
            <Badge className="p-2" variant="outline">
              <T>Admin</T>
            </Badge>
          ) : (
            <></>
          )}
        </div>
        {superAdmin &&
          pathname !== null &&
          !dontShowManageAdminLinkPathnames.includes(pathname) && (
            <Link href="/super-admin/manage">
              <Button className="underline" size="sm" variant="ghost">
                <T>Manage Admins</T>
                <SquareArrowUpRightExit />
              </Button>
            </Link>
          )}
      </div>
      <div className="flex gap-6 items-center text-md p-4">
        <ThemeToggle />
        <LocaleDropdown />
        {session.isPending ? (
          <LoadingSpinner className="size-8" />
        ) : session.data ? (
          <Popover>
            <PopoverTrigger
              render={
                <button className="rounded-full border flex items-center cursor-pointer bg-card pl-3 gap-2">
                  <span className="min-w-0 truncate">{session.data.user.email}</span>
                  {session.data.user.image && (
                    <img src={session.data.user.image} className="rounded-full h-8 w-8 shrink-0" />
                  )}
                </button>
              }
            />
            <PopoverContent align="end">
              <Button
                onClick={() =>
                  authClient.signOut({
                    fetchOptions: {
                      onSuccess: () => {
                        router.push('/');
                        router.refresh();
                      }
                    }
                  })
                }
              >
                <T>Sign out</T>
              </Button>
            </PopoverContent>
          </Popover>
        ) : (
          <div className="flex gap-4">
            <Button
              onClick={() =>
                authClient.signIn.social({
                  provider: 'google',
                  callbackURL: pathname ?? '/'
                })
              }
            >
              <T>Log In</T>
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
