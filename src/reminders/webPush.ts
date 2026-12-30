/**
 * Web Push with nothing but WebCrypto, so the same code runs in the browser and in Node:
 * message encryption (RFC 8291) and the sender's signature (VAPID, RFC 8292).
 */

export interface PushKeys {
  /** Uncompressed point as base64url, the form `pushManager.subscribe` takes. */
  publicKey: string;
  privateKey: JsonWebKey;
}

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

const CURVE = { namedCurve: 'P-256' };
const RECORD_SIZE = 4096;
const VALID_SECONDS = 12 * 60 * 60;
const TIMEOUT_MS = 20_000;
const CONTACT = 'https://tgbox.github.io/StockPot/';

type Bytes = Uint8Array<ArrayBuffer>;

export function toBase64Url(data: ArrayBuffer | Uint8Array): string {
  const binary = String.fromCharCode(...new Uint8Array(data));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(encoded: string): Bytes {
  const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

const utf8 = (text: string): Bytes => Uint8Array.from(new TextEncoder().encode(text));

function join(...parts: Uint8Array[]): Bytes {
  const all = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    all.set(part, offset);
    offset += part.length;
  }
  return all;
}

export async function createPushKeys(): Promise<PushKeys> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', ...CURVE }, true, ['sign']);
  return {
    publicKey: toBase64Url(await crypto.subtle.exportKey('raw', pair.publicKey)),
    privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey),
  };
}

async function derive(input: Bytes, salt: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', input, 'HKDF', false, ['deriveBits']);
  const params = { name: 'HKDF', hash: 'SHA-256', salt, info };
  return new Uint8Array(await crypto.subtle.deriveBits(params, key, length * 8));
}

const createSender = () =>
  crypto.subtle.generateKey({ name: 'ECDH', ...CURVE }, false, ['deriveBits']);

/** `sender` and `salt` must be new for every message; they are parameters only for the test. */
export async function encryptPush(
  text: string,
  { p256dh, auth }: Pick<PushTarget, 'p256dh' | 'auth'>,
  sender?: CryptoKeyPair,
  salt = crypto.getRandomValues(new Uint8Array(16)),
): Promise<Bytes> {
  const { publicKey, privateKey } = sender ?? (await createSender());
  const receiver = fromBase64Url(p256dh);
  const receiverKey = await crypto.subtle.importKey(
    'raw',
    receiver,
    { name: 'ECDH', ...CURVE },
    false,
    [],
  );
  const senderPoint = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey));
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: receiverKey }, privateKey, 256),
  );
  const info = join(utf8('WebPush: info\0'), receiver, senderPoint);
  const secret = await derive(shared, fromBase64Url(auth), info, 32);
  const contentKey = await derive(secret, salt, utf8('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await derive(secret, salt, utf8('Content-Encoding: nonce\0'), 12);

  const key = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
  // The byte 2 marks the last record.
  const plain = join(utf8(text), Uint8Array.of(2));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain);
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, RECORD_SIZE);
  return join(salt, size, Uint8Array.of(senderPoint.length), senderPoint, new Uint8Array(cipher));
}

export async function authorize(endpoint: string, keys: PushKeys, now = Date.now()) {
  const encode = (value: object) => toBase64Url(utf8(JSON.stringify(value)));
  const content = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + VALID_SECONDS,
    sub: CONTACT,
  })}`;
  const key = await crypto.subtle.importKey(
    'jwk',
    keys.privateKey,
    { name: 'ECDSA', ...CURVE },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    utf8(content),
  );
  return `vapid t=${content}.${toBase64Url(signature)}, k=${keys.publicKey}`;
}

/** Hands a message to the push service of the device's browser. Returns the HTTP status. */
export async function sendPush(target: PushTarget, keys: PushKeys, text: string): Promise<number> {
  const response = await fetch(target.endpoint, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      Authorization: await authorize(target.endpoint, keys),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      // A reminder that arrives after the day is over is of no use.
      TTL: String(VALID_SECONDS),
      // Otherwise a phone that lies still may hold it back for hours.
      Urgency: 'high',
    },
    body: await encryptPush(text, target),
  });
  return response.status;
}
