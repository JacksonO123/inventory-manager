import Link from 'next/link';
import { Button } from './ui/button';
import { ArrowLeft } from 'lucide-react';
import { T, Var } from 'gt-next';

type BackLinkProps = React.ComponentProps<typeof Link>;

export function BackLink({ children, ...props }: BackLinkProps) {
  return (
    <Link {...props} className="w-fit">
      <Button variant="ghost" size="sm">
        <ArrowLeft />
        <T>
          Back to <Var>{children}</Var>
        </T>
      </Button>
    </Link>
  );
}
