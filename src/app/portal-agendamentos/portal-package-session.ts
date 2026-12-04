import type { PackageItem } from "./portal-package";

export type PackageSession = {
  enrollmentId: string;
  packageId: string;
  packageName: string;
  items: PackageItem[];
  serviceId: string;
  number: number;
};

export type PackageEnrollment = {
  enrollmentId: string;
  packageId: string;
  packageName: string;
  items: PackageItem[];
  used: { serviceId: string; number: number }[];
};

export function nextPackageSession(total: number, used: number[]): number | null {
  for (let number = 1; number <= total; number++) {
    if (!used.includes(number)) return number;
  }
  return null;
}

export function packageSessionText(session: PackageSession): string {
  const service = session.items.find((item) => item.id === session.serviceId);
  if (!service) throw new Error("Serviço do pacote não encontrado.");
  return `${session.packageName}: ${session.number}ª sessão de ${service.sessions} — ${service.name}`;
}

export function groupPackageSessions(sessions: PackageSession[]): PackageEnrollment[] {
  const enrollments = new Map<string, PackageEnrollment>();
  for (const session of sessions) {
    const previous = enrollments.get(session.enrollmentId);
    if (previous && (previous.packageId !== session.packageId
      || previous.packageName !== session.packageName || JSON.stringify(previous.items) !== JSON.stringify(session.items))) {
      throw new Error("Os dados do pacote são inconsistentes.");
    }
    const enrollment = previous ?? {
      enrollmentId: session.enrollmentId, packageId: session.packageId,
      packageName: session.packageName, items: session.items, used: [],
    };
    enrollment.used.push({ serviceId: session.serviceId, number: session.number });
    enrollments.set(session.enrollmentId, enrollment);
  }
  return [...enrollments.values()];
}

export function validPackageSession(value: unknown): value is PackageSession {
  if (typeof value !== "object" || value === null
    || !("enrollmentId" in value) || typeof value.enrollmentId !== "string" || !value.enrollmentId
    || !("packageId" in value) || typeof value.packageId !== "string" || !value.packageId
    || !("packageName" in value) || typeof value.packageName !== "string" || !value.packageName.trim()
    || !("serviceId" in value) || typeof value.serviceId !== "string"
    || !("number" in value) || typeof value.number !== "number" || !Number.isInteger(value.number)
    || !("items" in value) || !Array.isArray(value.items) || value.items.length < 1 || value.items.length > 100
    || !value.items.every((item: unknown) => typeof item === "object" && item !== null
      && "id" in item && typeof item.id === "string" && !!item.id && "name" in item && typeof item.name === "string" && !!item.name.trim()
      && "sessions" in item && typeof item.sessions === "number" && Number.isInteger(item.sessions) && item.sessions >= 1 && item.sessions <= 1000)) return false;
  if (new Set(value.items.map((item: PackageItem) => item.id)).size !== value.items.length) return false;
  const item = value.items.find((entry: PackageItem) => entry.id === value.serviceId);
  return !!item && value.number >= 1 && value.number <= item.sessions;
}
