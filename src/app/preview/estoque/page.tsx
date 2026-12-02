import { notFound } from "next/navigation";
import StockPreview from "../../portal-agendamentos/stock-preview";

export default function LocalStockPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  return <StockPreview demoMode />;
}
