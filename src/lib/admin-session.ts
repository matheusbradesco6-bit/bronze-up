export const adminSessionCookieName = "bronzeup_admin_session";
export const adminSessionDurationSeconds = 8 * 60 * 60;

const encoder = new TextEncoder();

export function getAdminAuthConfiguration() {
  const password = process.env.BRONZEUP_ADMIN_PASSWORD;
  const secret = process.env.BRONZEUP_ADMIN_SESSION_SECRET;

  if (!password || password.length < 12 || !secret || secret.length < 32) {
    return null;
  }

  return { username: "bronzeup", password, secret };
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function importSigningKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createAdminSessionToken(username: string, secret: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + adminSessionDurationSeconds;
  const payload = `${username}:${expiresAt}`;
  const signature = await crypto.subtle.sign("HMAC", await importSigningKey(secret), encoder.encode(payload));
  return `${expiresAt}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function isSessionTokenValid(token: string | undefined, username: string, secret: string) {
  if (!token) return false;

  const [expiresAtText, signatureText, ...extraParts] = token.split(".");
  if (!expiresAtText || !signatureText || extraParts.length > 0) return false;

  const expiresAt = Number(expiresAtText);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return false;

  let signature: Uint8Array;
  try {
    signature = fromBase64Url(signatureText);
  } catch {
    return false;
  }

  const signatureBuffer = new Uint8Array(new ArrayBuffer(signature.byteLength));
  signatureBuffer.set(signature);
  return crypto.subtle.verify(
    "HMAC",
    await importSigningKey(secret),
    signatureBuffer,
    encoder.encode(`${username}:${expiresAt}`),
  );
}

export async function isAdminSessionTokenValid(token: string | undefined) {
  const configuration = getAdminAuthConfiguration();
  return configuration ? isSessionTokenValid(token, configuration.username, configuration.secret) : false;
}
