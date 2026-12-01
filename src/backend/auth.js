const encoder = new TextEncoder();
const decoder = new TextDecoder();

let cachedFallbackSecret = null;

function getSessionSecret(env) {
  if (env && env.SESSION_SECRET) {
    return String(env.SESSION_SECRET);
  }
  // Sem SESSION_SECRET, um segredo aleatório mudaria a cada instância do Worker e derrubaria
  // as sessões. A chave da Service Account é secreta e igual em todas as instâncias.
  if (env && env.GOOGLE_PRIVATE_KEY) {
    return `wfs-session-v1|${String(env.GOOGLE_PRIVATE_KEY).trim()}`;
  }
  if (!cachedFallbackSecret) {
    const fallbackSecretBytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(fallbackSecretBytes);
    cachedFallbackSecret = Array.from(fallbackSecretBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return cachedFallbackSecret;
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function constantTimeEqual(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  const len = Math.max(sa.length, sb.length);
  let diff = sa.length ^ sb.length;
  for (let i = 0; i < len; i++) {
    const ca = i < sa.length ? sa.charCodeAt(i) : 0;
    const cb = i < sb.length ? sb.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

async function getHmacKey(secret) {
  return globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signToken(payload, env, ttlSeconds = 12 * 3600) {
  const body = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds
  };
  const headerB64 = bytesToBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payloadB64 = bytesToBase64Url(encoder.encode(JSON.stringify(body)));
  const data = `${headerB64}.${payloadB64}`;
  const key = await getHmacKey(getSessionSecret(env));
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return `${data}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

export async function verifyToken(token, env) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const data = `${headerB64}.${payloadB64}`;
    const key = await getHmacKey(getSessionSecret(env));
    const sigBytes = base64UrlToBytes(sigB64);
    const valid = await globalThis.crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(data));
    if (!valid) return null;
    const payload = JSON.parse(decoder.decode(base64UrlToBytes(payloadB64)));
    if (!payload || typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function hashPassword(password) {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(String(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `pbkdf2$${bytesToBase64Url(salt)}$${bytesToBase64Url(new Uint8Array(bits))}`;
}

export async function verifyPasswordHash(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
  try {
    const salt = base64UrlToBytes(parts[1]);
    const expected = parts[2];
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      encoder.encode(String(password)),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await globalThis.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    const actual = bytesToBase64Url(new Uint8Array(bits));
    return constantTimeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function extractBearerToken(authHeader) {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}
