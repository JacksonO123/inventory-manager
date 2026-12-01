'use client';

import { usePushStream } from '../hooks/use-push-stream';

type PushStreamMountProps = {
  scopes: string[];
};

export function PushStreamMount({ scopes }: PushStreamMountProps) {
  usePushStream(scopes);
  return null;
}
