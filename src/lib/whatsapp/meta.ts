import { getWhatsAppConfig } from "@/lib/whatsapp/config";

export type WhatsAppTextMessage = {
  to: string;
  body: string;
};

export async function sendWhatsAppTextMessage(message: WhatsAppTextMessage) {
  const config = getWhatsAppConfig();

  if (!config) {
    return { ok: false as const, error: "As variáveis de ambiente do WhatsApp não foram configuradas." };
  }

  const response = await fetch(`https://graph.facebook.com/v22.0/${config.phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: message.to,
      type: "text",
      text: { body: message.body },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    return { ok: false as const, error: errorText };
  }

  return { ok: true as const };
}