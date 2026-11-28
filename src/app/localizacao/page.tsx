import { redirect } from "next/navigation";
import { siteConfig } from "@/data/site-content";

export default function LocalizacaoPage() {
  redirect(siteConfig.mapsUrl);
}
