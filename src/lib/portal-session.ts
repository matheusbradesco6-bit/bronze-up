import { isSessionTokenValid } from "@/lib/admin-session";

export const portalSessionCookieName = "bronzeup_portal_session";
export const portalSessionDurationSeconds = 8 * 60 * 60;

export function getPortalAuthConfiguration() {
  const password = process.env.BRONZEUP_PORTAL_PASSWORD;
  const secret = process.env.BRONZEUP_PORTAL_SESSION_SECRET;
  if (!password || password.length < 6 || !secret || secret.length < 32) return null;
  return { username: "bronzeup", password, secret };
}

export async function isPortalSessionTokenValid(token: string | undefined) {
  const configuration = getPortalAuthConfiguration();
  return configuration ? isSessionTokenValid(token, configuration.username, configuration.secret) : false;
}
