const REQUIRED_ENVIRONMENT_VARIABLES = [
  "WHATSAPP_VERIFY_TOKEN",
  "WHATSAPP_ACCESS_TOKEN",
  "WHATSAPP_PHONE_NUMBER_ID",
] as const;

export type WhatsAppConfig = {
  verifyToken: string;
  accessToken: string;
  phoneNumberId: string;
};

export function getWhatsAppConfig(): WhatsAppConfig | null {
  const [verifyToken, accessToken, phoneNumberId] = REQUIRED_ENVIRONMENT_VARIABLES.map((key) => process.env[key]?.trim());

  if (!verifyToken || !accessToken || !phoneNumberId) {
    return null;
  }

  return { verifyToken, accessToken, phoneNumberId };
}

export function getMissingWhatsAppEnvironmentVariables() {
  return REQUIRED_ENVIRONMENT_VARIABLES.filter((key) => !process.env[key]?.trim());
}