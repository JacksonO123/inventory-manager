'use client';

import { ArrowRight, Lock } from 'lucide-react';
import { T } from 'gt-next';
import { authClient } from '../../../../client/auth-client';
import { Button } from '../../../../components/ui/button';

type QrVerifyLoginProps = {
  code: string;
};

export function QrVerifyLogin({ code }: QrVerifyLoginProps) {
  return (
    <>
      <div className="rounded-full flex justify-center items-center size-16 bg-muted">
        <Lock className="size-8 text-muted-foreground" />
      </div>
      <div className="flex flex-col gap-4 max-w-xl">
        <h1 className="text-xl font-medium">
          <T>Sign in to check out</T>
        </h1>
        <p className="text-sm text-muted-foreground">
          <T>Sign in to verify your identity and check out this item.</T>
        </p>
      </div>
      <Button
        size="lg"
        className="h-11 px-5 text-base"
        onClick={() =>
          authClient.signIn.social({
            provider: 'google',
            callbackURL: `/qr-verify/${code}`
          })
        }
      >
        <T>Sign in with Google</T>
        <ArrowRight data-icon="inline-end" />
      </Button>
    </>
  );
}
