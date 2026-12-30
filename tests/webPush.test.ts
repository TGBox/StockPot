import { describe, expect, it } from 'vitest';
import {
  authorize,
  createPushKeys,
  encryptPush,
  fromBase64Url,
  toBase64Url,
} from '../src/reminders/webPush';

describe('web push', () => {
  it('encrypts like the example in RFC 8291', async () => {
    const point = fromBase64Url(
      'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    );
    const curve = { name: 'ECDH', namedCurve: 'P-256' };
    const publicKey = await crypto.subtle.importKey('raw', point, curve, true, []);
    const privateKey = await crypto.subtle.importKey(
      'jwk',
      {
        kty: 'EC',
        crv: 'P-256',
        x: toBase64Url(point.slice(1, 33)),
        y: toBase64Url(point.slice(33)),
        d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
      },
      curve,
      false,
      ['deriveBits'],
    );
    const message = await encryptPush(
      'When I grow up, I want to be a watermelon',
      {
        p256dh:
          'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
        auth: 'BTBZMqHH6r4Tts7J_aSIgg',
      },
      { publicKey, privateKey },
      fromBase64Url('DGv6ra1nlYgDCS1FRnbzlw'),
    );
    expect(toBase64Url(message)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });

  it('signs for the push service of the device', async () => {
    const keys = await createPushKeys();
    const now = Date.UTC(2026, 11, 30);
    const header = await authorize('https://push.example.com/send/abc', keys, now);
    const [, head, claims, signature, publicKey] =
      /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header) ?? [];
    expect(publicKey).toBe(keys.publicKey);
    expect(JSON.parse(new TextDecoder().decode(fromBase64Url(claims)))).toEqual({
      aud: 'https://push.example.com',
      exp: now / 1000 + 12 * 60 * 60,
      sub: 'https://tgbox.github.io/StockPot/',
    });
    const key = await crypto.subtle.importKey(
      'raw',
      fromBase64Url(keys.publicKey),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const isValid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      fromBase64Url(signature),
      new TextEncoder().encode(`${head}.${claims}`),
    );
    expect(isValid).toBe(true);
  });
});
