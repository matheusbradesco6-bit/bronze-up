import { NextRequest, NextResponse } from "next/server";
import { createAppointment } from "@/lib/whatsapp/appointments";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    customerName?: string;
    customerPhone?: string;
    service?: string;
    date?: string;
    time?: string;
  };

  if (!body.customerName || !body.customerPhone || !body.service || !body.date || !body.time) {
    return NextResponse.json({ error: "Preencha customerName, customerPhone, service, date e time." }, { status: 400 });
  }

  const result = await createAppointment({
    customerName: body.customerName,
    customerPhone: body.customerPhone,
    service: body.service,
    date: body.date,
    time: body.time,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json(result, { status: 201 });
}