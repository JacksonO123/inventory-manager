import { headers } from 'next/headers';
import { z } from 'zod';
import { CheckCircle2, XCircle } from 'lucide-react';
import { getGT } from 'gt-next/server';
import { T } from 'gt-next';
import { auth } from '../../../server/auth';
import { tsrFactory } from '../../../server/tsr-factory';
import { PageWrapper } from '../../../components/PageWrapper';
import { PageHeader } from '../../../components/PageHeader';
import { PageContentWrapper } from '../../../components/PageContentWrapper';
import { BackLink } from '../../../components/BackLink';
import { Card, CardContent } from '../../../components/ui/card';
import { QrCode } from '../../../components/Calendar/QrCode';
import { QrVerifyLogin } from './components/QrVerifyLogin';
import { tsrErrorMessage } from '../../../utils/utils';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ code: string }>;
};

const codeSchema = z.coerce.number().int().gte(0);

type Result =
  | { kind: 'success'; message: string }
  | { kind: 'failure'; message: string }
  | { kind: 'showQr'; verifyUrl: string };

export default async function QrVerifyPage({ params }: PageProps) {
  const { code } = await params;
  const nextHeaders = await headers();
  const [session, gt] = await Promise.all([auth.api.getSession({ headers: nextHeaders }), getGT()]);
  if (session === null) {
    return (
      <PageWrapper>
        <PageHeader />
        <PageContentWrapper>
          <Card className="min-w-xl">
            <CardContent className="flex flex-col items-center gap-6 py-16 text-center">
              <QrVerifyLogin code={code} />
              <BackLink href="/">
                <T>Dashboard</T>
              </BackLink>
            </CardContent>
          </Card>
        </PageContentWrapper>
      </PageWrapper>
    );
  }

  const parsed = codeSchema.safeParse(code);
  let result: Result;

  if (!parsed.success) {
    result = { kind: 'failure', message: gt('This QR code is invalid.') };
  } else {
    const tsr = await tsrFactory();
    const res = await tsr.reservation.checkOut.mutate({
      body: { reservationId: parsed.data }
    });

    if (res.status === 200) {
      result = { kind: 'success', message: gt('The item has been marked as checked out.') };
    } else if (res.status === 401) {
      const host = nextHeaders.get('host');
      const proto = nextHeaders.get('x-forwarded-proto') ?? 'http';
      result = {
        kind: 'showQr',
        verifyUrl: host !== null ? `${proto}://${host}/qr-verify/${parsed.data}` : ''
      };
    } else if (res.status === 403) {
      result = {
        kind: 'failure',
        message: gt('You are not allowed to check out this reservation.')
      };
    } else {
      result = { kind: 'failure', message: tsrErrorMessage(res.body, gt('Check-out failed.')) };
    }
  }

  return (
    <PageWrapper>
      <PageHeader />
      <PageContentWrapper>
        <Card className="min-w-xl">
          <CardContent className="flex flex-col items-center gap-6 py-16 text-center">
            {result.kind === 'showQr' ? (
              <>
                <QrCode value={result.verifyUrl} />
                <div className="flex flex-col gap-4 max-w-xl">
                  <h1 className="text-xl font-medium">
                    <T>Not your reservation</T>
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    <T>
                      This reservation belongs to someone else. The borrower can scan this code to
                      check the item out.
                    </T>
                  </p>
                </div>
              </>
            ) : (
              <>
                <div
                  className={
                    'rounded-full flex justify-center items-center size-16 ' +
                    (result.kind === 'success' ? 'bg-green-100' : 'bg-muted')
                  }
                >
                  {result.kind === 'success' ? (
                    <CheckCircle2 className="size-8 text-green-600" />
                  ) : (
                    <XCircle className="size-8 text-muted-foreground" />
                  )}
                </div>
                <div className="flex flex-col gap-4 max-w-xl">
                  <h1 className="text-xl font-medium">
                    {result.kind === 'success' ? <T>Checked out</T> : <T>Check-out failed</T>}
                  </h1>
                  <p className="text-sm text-muted-foreground">{result.message}</p>
                </div>
              </>
            )}
            <BackLink href="/">
              <T>Dashboard</T>
            </BackLink>
          </CardContent>
        </Card>
      </PageContentWrapper>
    </PageWrapper>
  );
}
