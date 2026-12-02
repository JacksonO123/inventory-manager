'use client';

import { ArrowRight } from 'lucide-react';
import { useGT } from 'gt-next';
import { authClient } from '../../../../client/auth-client';
import { Button } from '../../../../components/ui/button';
import { cn } from 'cn';

type SignInButtonProps = {
  className?: string;
  children?: React.ReactNode;
};

export function SignInButton({ className, children }: SignInButtonProps) {
  const gt = useGT();
  return (
    <Button
      size="lg"
      className={cn('h-11 px-5 text-base', className)}
      onClick={() => authClient.signIn.social({ provider: 'google' })}
    >
      {children ?? gt('Sign in with Google')}
      <ArrowRight data-icon="inline-end" />
    </Button>
  );
}
