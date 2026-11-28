import { NextRequest, NextResponse } from "next/server";
import { buildWhatsAppReply } from "@/lib/whatsapp/conversation";
import { getMissingWhatsAppEnvironmentVariables, getWhatsAppConfig } from "@/lib/whatsapp/config";
import { sendWhatsAppTextMessage } from "@/lib/whatsapp/meta";

type MetaWebhookPayload = {
  entry?: Array<{
    changes?: Array<{
      value?: {
        contacts?: Array<{ profile?: { name?: string }; wa_id?: string }>;
        messages?: Array<{ from?: string; text?: { body?: string }; type?: string }>;
      };
    }>;
  }>;
};

export async function GET(request: NextRequest) {
  const config = getWhatsAppConfig();

  if (!config) {
    return NextResponse.json(
      { error: "WhatsApp não configurado.", missing: getMissingWhatsAppEnvironmentVariables() },
      { status: 500 },
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === config.verifyToken && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ error: "Falha na verificação do webhook." }, { status: 403 });
}

export async function POST(request: NextRequest) {
  const payload = (await request.json()) as MetaWebhookPayload;
  const value = payload.entry?.[0]?.changes?.[0]?.value;
  const message = value?.messages?.[0];
  const contact = value?.contacts?.[0];

  if (!message?.from || message.type !== "text" || !message.text?.body) {
    return NextResponse.json({ received: true, ignored: true });
  }

  const reply = await buildWhatsAppReply({
    customerName: contact?.profile?.name,
    customerPhone: message.from,
    text: message.text.body,
  });

  const sendResult = await sendWhatsAppTextMessage({ to: message.from, body: reply.body });

  if (!sendResult.ok) {
    return NextResponse.json({ received: true, sent: false, error: sendResult.error }, { status: 500 });
  }

  return NextResponse.json({ received: true, sent: true });
}