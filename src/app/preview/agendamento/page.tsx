import { notFound } from "next/navigation";
import AppointmentDemo from "./preview";

export default function LocalAppointmentPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  return <AppointmentDemo />;
}
