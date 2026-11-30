'use client';

import { Popover, PopoverTrigger } from './ui/popover';
import { PopoverContent } from './ui/popover';
import { authClient } from '../client/auth-client';
import { Button } from './ui/button';
import { LoadingSpinner } from './LoadingSpinner';
import Link from 'next/link';
import { useAdmin } from '../hooks/use-admin';
import { Badge } from './ui/badge';
import { T, LocaleSelector, useGT } from 'gt-next';

export function PageHeader() {
  const session = authClient.useSession();
  const { admin, superAdmin } = useAdmin();
  const gt = useGT();

  return (
    <header className="flex justify-between h-16 items-center border-b">
      <div className="h-full flex gap-2 items-center">
        <Link href="/" className="h-full flex items-center px-4">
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
      <div className="flex gap-6 items-center text-md p-4">
        <LocaleSelector />
        {session.isPending ? (
          <LoadingSpinner className="size-8" />
        ) : session.data ? (
          <Popover>
            <PopoverTrigger
              render={
                <button className="rounded-full border flex items-center cursor-pointer bg-white pl-3 gap-2">
                  <span>{session.data.user.email}</span>
                  {session.data.user.image && (
                    <img src={session.data.user.image} className="rounded-full aspect-square h-8" />
                  )}
                </button>
              }
            />
            <PopoverContent align="end">
              <Button onClick={() => authClient.signOut()}>{gt('Sign out')}</Button>
            </PopoverContent>
          </Popover>
        ) : (
          <div className="flex gap-4">
            <Button onClick={() => authClient.signIn.social({ provider: 'google' })}>
              {gt('Log In')}
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
