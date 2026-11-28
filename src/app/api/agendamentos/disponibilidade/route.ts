import { NextRequest, NextResponse } from "next/server";
import { listAvailableSlots } from "@/lib/whatsapp/appointments";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as { date?: string };

  if (!body.date) {
    return NextResponse.json({ error: "Informe a data no corpo da requisição." }, { status: 400 });
  }

  const result = await listAvailableSlots(body.date);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json(result);
}