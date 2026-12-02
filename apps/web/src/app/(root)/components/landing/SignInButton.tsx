'use client';

import { ArrowRight } from 'lucide-react';
import { T } from 'gt-next';
import { authClient } from '../../../../client/auth-client';
import { Button } from '../../../../components/ui/button';
import { cn } from 'cn';

type SignInButtonProps = {
  className?: string;
  children?: React.ReactNode;
};

export function SignInButton({ className, children }: SignInButtonProps) {
  return (
    <Button
      size="lg"
      className={cn('h-11 px-5 text-base', className)}
      onClick={() => authClient.signIn.social({ provider: 'google' })}
    >
      {children ?? <T>Sign in with Google</T>}
      <ArrowRight data-icon="inline-end" />
    </Button>
  );
}
