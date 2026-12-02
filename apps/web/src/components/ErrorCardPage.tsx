import { SearchX } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { Card, CardContent } from './ui/card';
import { PageWrapper } from './PageWrapper';
import { PageContentWrapper } from './PageContentWrapper';
import { BackLink } from './BackLink';
import { T } from 'gt-next';

type ErrorCardProps = {
  children: React.ReactNode;
  title: React.ReactNode;
  icon?: React.ReactNode;
  showDashboardLink?: boolean;
};

export function ErrorCardPage(props: ErrorCardProps) {
  return (
    <PageWrapper>
      <PageHeader />
      <PageContentWrapper>
        <ErrorCard {...props} />
      </PageContentWrapper>
    </PageWrapper>
  );
}

export function ErrorCard({ children, title, icon, showDashboardLink = true }: ErrorCardProps) {
  return (
    <Card className="min-w-xl">
      <CardContent className="flex flex-col items-center gap-6 py-16 text-center">
        <div className="rounded-full bg-muted size-16 flex justify-center items-center">
          <div className="text-muted-foreground">
            {icon !== undefined ? icon : <SearchX className="size-8 text-muted-foreground" />}
          </div>
        </div>
        <div className="flex flex-col gap-4 max-w-xl">
          <h1 className="text-xl font-medium">{title}</h1>
          <p className="text-sm text-muted-foreground">{children}</p>
        </div>
        {showDashboardLink && (
          <BackLink href="/">
            <T>Dashboard</T>
          </BackLink>
        )}
      </CardContent>
    </Card>
  );
}
