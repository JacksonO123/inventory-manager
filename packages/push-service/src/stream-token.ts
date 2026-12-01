import { createHmac, timingSafeEqual } from 'crypto';
import { z } from 'zod';
import { streamTokenPayloadSchema, type StreamTokenPayload } from '@invm/api-contracts/schemas';

export const STREAM_TOKEN_TTL_MS = 60_000;

type SignedPayload = StreamTokenPayload & { iat: number; exp: number };

const signedPayloadSchema = z
  .object({
    iat: z.number().int(),
    exp: z.number().int()
  })
  .extend(streamTokenPayloadSchema.shape);

function toB64Url(input: Buffer): string {
  return input.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64Url(input: string): Buffer | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(padded, 'base64');
  } catch {
    return null;
  }
}

export function signStreamToken(
  payload: StreamTokenPayload,
  secret: string,
  ttlMs: number = STREAM_TOKEN_TTL_MS
): string {
  const now = Date.now();
  const signed: SignedPayload = { ...payload, iat: now, exp: now + ttlMs };
  const body = toB64Url(Buffer.from(JSON.stringify(signed), 'utf8'));
  const signature = toB64Url(createHmac('sha256', secret).update(body).digest());
  return `${body}.${signature}`;
}

export function verifyStreamToken(token: string, secret: string): StreamTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [body, signature] = parts;
  if (body === undefined || signature === undefined) return null;

  const expected = createHmac('sha256', secret).update(body).digest();
  const received = fromB64Url(signature);
  if (received === null || received.length !== expected.length) return null;
  if (!timingSafeEqual(received, expected)) return null;

  const bodyBuffer = fromB64Url(body);
  if (bodyBuffer === null) return null;

  let data: unknown;
  try {
    data = JSON.parse(bodyBuffer.toString('utf8'));
  } catch {
    return null;
  }

  const parsed = signedPayloadSchema.safeParse(data);
  if (!parsed.success) return null;
  if (parsed.data.exp <= Date.now()) return null;

  return { userId: parsed.data.userId, scopes: parsed.data.scopes };
}
