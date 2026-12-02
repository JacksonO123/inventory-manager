import Link from 'next/link';
import { ErrorCardPage } from '../../components/ErrorCardPage';
import { T, useGT } from 'gt-next';

export default function AuthError() {
  const gt = useGT();
  return (
    <ErrorCardPage title={gt('Auth Error')}>
      <T>Whoops, looks like something went wrong.</T>{' '}
      <Link href="/">
        <T>Try again</T>
      </Link>
    </ErrorCardPage>
  );
}
