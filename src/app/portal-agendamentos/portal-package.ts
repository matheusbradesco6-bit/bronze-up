export type PackageItem = {
  id: string;
  name: string;
  sessions: number;
};

export type PortalPackage = {
  id: string;
  name: string;
  priceCents: number;
  items: PackageItem[];
};
