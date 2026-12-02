import { createHmac } from 'crypto';
import { STREAM_TOKEN_TTL_MS, signStreamToken, verifyStreamToken } from './stream-token';

const SECRET = 'test-secret';
const PAYLOAD = { userId: 'user-1', scopes: ['org:7'] };

function b64Url(input: Buffer): string {
  return input.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('signStreamToken / verifyStreamToken', () => {
  it('round-trips a signed payload', () => {
    const token = signStreamToken(PAYLOAD, SECRET);
    expect(verifyStreamToken(token, SECRET)).toEqual(PAYLOAD);
  });

  it('rejects a token signed with a different secret', () => {
    const token = signStreamToken(PAYLOAD, 'other-secret');
    expect(verifyStreamToken(token, SECRET)).toBeNull();
  });

  it('rejects a token whose payload was tampered with', () => {
    const token = signStreamToken(PAYLOAD, SECRET);
    const [, signature] = token.split('.');
    const tamperedBody = b64Url(
      Buffer.from(
        JSON.stringify({ ...PAYLOAD, scopes: ['org:8'], iat: 0, exp: Date.now() + 1000 }),
        'utf8'
      )
    );
    expect(verifyStreamToken(`${tamperedBody}.${signature}`, SECRET)).toBeNull();
  });

  it('rejects a validly-signed payload that fails validation', () => {
    const body = b64Url(
      Buffer.from(
        JSON.stringify({
          userId: 'user-1',
          scopes: 'not-an-array',
          iat: 0,
          exp: Date.now() + 1000
        }),
        'utf8'
      )
    );
    const signature = b64Url(createHmac('sha256', SECRET).update(body).digest());
    expect(verifyStreamToken(`${body}.${signature}`, SECRET)).toBeNull();
  });

  it('rejects an expired token', () => {
    const token = signStreamToken(PAYLOAD, SECRET, -1);
    expect(verifyStreamToken(token, SECRET)).toBeNull();
  });

  it('rejects malformed tokens', () => {
    expect(verifyStreamToken('', SECRET)).toBeNull();
    expect(verifyStreamToken('not-a-token', SECRET)).toBeNull();
    expect(verifyStreamToken('a.b.c', SECRET)).toBeNull();
    expect(verifyStreamToken('!!!.!!!', SECRET)).toBeNull();
  });

  it('accepts a token just before expiry', () => {
    const token = signStreamToken(PAYLOAD, SECRET, STREAM_TOKEN_TTL_MS);
    expect(verifyStreamToken(token, SECRET)).toEqual(PAYLOAD);
  });
});
