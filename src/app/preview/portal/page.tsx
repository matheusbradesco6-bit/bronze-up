import { notFound } from "next/navigation";
import BookingPortal from "../../portal-agendamentos/booking-portal";

export default function LocalPortalPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  return <BookingPortal demoMode />;
}
