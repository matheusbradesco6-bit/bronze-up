export type PortalClient = {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  birthDate: string | null;
  notes: string;
};

export function validClientFields(value: unknown): value is Omit<PortalClient, "id" | "code"> {
  if (typeof value !== "object" || value === null
    || !("name" in value) || typeof value.name !== "string" || !value.name.trim() || value.name.trim().length > 120
    || !("phone" in value) || typeof value.phone !== "string" || value.phone.length > 40 || (value.phone.trim() !== "" && !/\d/.test(value.phone))
    || !("email" in value) || typeof value.email !== "string" || value.email.length > 254 || (value.email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email))
    || !("notes" in value) || typeof value.notes !== "string" || value.notes.length > 2000
    || !("birthDate" in value) || !(value.birthDate === null || typeof value.birthDate === "string")) return false;
  if (value.birthDate !== null) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value.birthDate) || value.birthDate < "0001-01-01") return false;
    const parsed = new Date(`${value.birthDate}T00:00:00Z`);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value.birthDate || value.birthDate > today) return false;
  }
  return true;
}
