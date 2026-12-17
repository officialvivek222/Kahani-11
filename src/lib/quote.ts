import { formatINR, studio } from "@/config/studio";
import { formatEventDate } from "@/lib/utils";
import type { Quotation, QuotationRevision } from "@/types";

export { formatEventDate };

export interface QuoteInput {
  category: string;
  packageId?: string | undefined;
  packageTier: string;
  packagePrice: number; // 0 for custom
  includedDays?: number | undefined;
  addOns: { name: string; price: number }[];
  durationDays: number;
  eventDate: string;
  location: string;
  notes: string;
  name: string;
  mobile: string;
  whatsapp: string;
  email: string;
}

export const CUSTOM_BASE = 20000; // base consultation estimate for custom packages
export const EXTRA_DAY_RATE = 0.35; // each extra day adds 35% of package price

export const DEFAULT_PACKAGE_INCLUSIONS: Record<
  string,
  { includedDays: number; includedAddOns: string[] }
> = {
  "wedding-basic": { includedDays: 1, includedAddOns: [] },
  "wedding-premium": { includedDays: 2, includedAddOns: ["a2", "a5"] },
  "wedding-luxury": { includedDays: 3, includedAddOns: ["a2", "a3", "a5"] },
};

export function parseDaysFromFeatures(features?: string[] | string | null): number | null {
  if (!features) return null;
  const list = Array.isArray(features) ? features : [features];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const m = /\b(\d+)\s*days?\b/i.exec(item);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n >= 1) return Math.min(30, Math.floor(n));
    }
  }
  return null;
}

export function getPackageIncludedDays(pkg?: {
  id?: string | undefined;
  tier?: string | undefined;
  group?: string | undefined;
  features?: string[] | string | undefined;
  includedDays?: number | undefined;
}): number {
  if (!pkg || pkg.tier === "Custom") return 1;
  if (
    typeof pkg.includedDays === "number" &&
    Number.isFinite(pkg.includedDays) &&
    pkg.includedDays >= 1
  ) {
    return Math.floor(pkg.includedDays);
  }
  const byFeatures = parseDaysFromFeatures(pkg.features);
  if (byFeatures !== null) return byFeatures;
  const byId = pkg.id ? DEFAULT_PACKAGE_INCLUSIONS[pkg.id]?.includedDays : undefined;
  if (byId !== undefined) return byId;
  if (pkg.group && pkg.tier) {
    const slug = `${pkg.group}-${pkg.tier}`.toLowerCase().replace(/\s+/g, "-");
    const bySlug = DEFAULT_PACKAGE_INCLUSIONS[slug]?.includedDays;
    if (bySlug !== undefined) return bySlug;
  }
  return 1;
}

export function getPackageIncludedAddOns(pkg?: {
  id?: string | undefined;
  tier?: string | undefined;
  group?: string | undefined;
  includedAddOns?: string[] | undefined;
}): string[] {
  if (!pkg || pkg.tier === "Custom") return [];
  if (Array.isArray(pkg.includedAddOns)) return pkg.includedAddOns;
  const byId = pkg.id ? DEFAULT_PACKAGE_INCLUSIONS[pkg.id]?.includedAddOns : undefined;
  if (byId !== undefined) return byId;
  if (pkg.group && pkg.tier) {
    const slug = `${pkg.group}-${pkg.tier}`.toLowerCase().replace(/\s+/g, "-");
    const bySlug = DEFAULT_PACKAGE_INCLUSIONS[slug]?.includedAddOns;
    if (bySlug !== undefined) return bySlug;
  }
  return [];
}

export const groupFor = (cat: string) => {
  if (/Pre-Wedding/.test(cat)) return "Pre-Wedding";
  if (/^(Wedding|Cinematography)/.test(cat)) return "Wedding";
  if (/Birthday/.test(cat)) return "Birthday";
  if (/Engagement/.test(cat)) return "Engagement";
  if (/Event/.test(cat)) return "Events";
  return "Other Services";
};

export function calculateQuote(
  q: Pick<QuoteInput, "packageTier" | "packagePrice" | "addOns" | "durationDays" | "includedDays">,
) {
  const base = q.packageTier === "Custom" ? CUSTOM_BASE : q.packagePrice;
  const includedDays =
    q.packageTier === "Custom" ? 1 : Math.max(1, Math.floor(q.includedDays ?? 1));
  const duration =
    Number.isFinite(q.durationDays) && q.durationDays >= 1
      ? Math.floor(q.durationDays)
      : includedDays;
  const extraDays = Math.max(0, duration - includedDays);
  const extraDaysCost = Math.round(base * EXTRA_DAY_RATE * extraDays);
  const addOnsTotal = q.addOns.reduce((s, a) => s + a.price, 0);
  return {
    base,
    includedDays,
    extraDays,
    extraDaysCost,
    addOnsTotal,
    total: base + extraDaysCost + addOnsTotal,
  };
}

export function buildWhatsAppMessage(q: QuoteInput) {
  const c = calculateQuote(q);
  const lines = [
    `Hello ${studio.name}, I'd like a quotation.`,
    "",
    `*Category:* ${q.category}`,
    `*Package:* ${q.packageTier}${q.packageTier !== "Custom" ? ` (${formatINR(c.base)})` : ""}`,
    `*Add-ons:* ${q.addOns.length ? q.addOns.map((a) => a.name).join(", ") : "None"}`,
    `*Event date:* ${formatEventDate(q.eventDate)}`,
    `*Location:* ${q.location}`,
    `*Duration:* ${q.durationDays} day(s)`,
    q.notes ? `*Notes:* ${q.notes}` : "",
    "",
    `*Name:* ${q.name}`,
    `*Mobile:* ${q.mobile}`,
    `*WhatsApp:* ${q.whatsapp}`,
    `*Email:* ${q.email}`,
    "",
    `*Estimated total:* ${formatINR(c.total)} (estimate, subject to studio confirmation)`,
  ];
  return lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");
}

const QUOTATION_UI_ONLY_KEYS = new Set([
  "addOns",
  "addOnsList",
  "customer",
  "packageName",
  "createdAt",
  "id",
]);

/** Strips UI-only display fields before persisting a quotation payload. */
export function omitQuotationUiFields(item: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(item)) {
    if (!QUOTATION_UI_ONLY_KEYS.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

/** Merges admin quotation edits onto stored quote_submissions data while preserving originalEstimate and addOns. */
export function mergeQuotationSave(
  prevData: Record<string, unknown>,
  existingEstimate: number,
  incoming: Record<string, unknown>,
  status: string,
): { data: Record<string, unknown>; estimate: number } {
  const originalEstimate =
    typeof prevData["originalEstimate"] === "number"
      ? (prevData["originalEstimate"] as number)
      : existingEstimate;
  const cleanedIncoming = omitQuotationUiFields(incoming);
  const updatedData: Record<string, unknown> = {
    ...prevData,
    ...cleanedIncoming,
    originalEstimate,
    status,
  };
  if ("addOns" in prevData) {
    updatedData["addOns"] = prevData["addOns"];
  }
  const finalEstimate =
    typeof incoming["finalQuotation"] === "number"
      ? Math.round(incoming["finalQuotation"] as number)
      : typeof incoming["estimate"] === "number"
        ? Math.round(incoming["estimate"] as number)
        : existingEstimate;
  return { data: updatedData, estimate: finalEstimate };
}

/** Maps a raw quote_submissions database row into the UI Quotation shape. */
export function mapQuotationRow(row: {
  id: string;
  estimate: number;
  status: string;
  created_at: string;
  data: unknown;
}): Quotation {
  const q = (row.data as Record<string, unknown>) || {};
  const addOns = Array.isArray(q["addOns"])
    ? (q["addOns"] as Array<{ name: string; price?: number }>)
    : [];
  const addOnsText = addOns.map((a) => a.name).join(", ");
  const basePrice =
    typeof q["basePrice"] === "number"
      ? (q["basePrice"] as number)
      : typeof q["packagePrice"] === "number"
        ? (q["packagePrice"] as number)
        : 0;
  const additionalServicesPrice =
    typeof q["additionalServicesPrice"] === "number"
      ? (q["additionalServicesPrice"] as number)
      : addOns.reduce((acc, a) => acc + (a.price || 0), 0);
  const discount = typeof q["discount"] === "number" ? (q["discount"] as number) : 0;
  const extraCharges = typeof q["extraCharges"] === "number" ? (q["extraCharges"] as number) : 0;
  const originalEstimate =
    typeof q["originalEstimate"] === "number" ? (q["originalEstimate"] as number) : row.estimate;
  const finalQuotation =
    typeof q["finalQuotation"] === "number" ? (q["finalQuotation"] as number) : row.estimate;
  const category = (q["category"] as string) || "Custom";
  const packageTier = (q["packageTier"] as string) || "Standard";

  return {
    id: row.id,
    customer: (q["name"] as string) || "Guest",
    phone: (q["mobile"] as string) || (q["phone"] as string) || "",
    whatsapp: (q["whatsapp"] as string) || (q["mobile"] as string) || (q["phone"] as string) || "",
    email: (q["email"] as string) || "",
    location: (q["location"] as string) || "Studio / On-location",
    notes: (q["notes"] as string) || "",
    addOns: addOnsText,
    addOnsList: addOns.map((a) => ({ name: a.name, price: a.price || 0 })),
    durationDays: (q["durationDays"] as number) || 1,
    includedDays: typeof q["includedDays"] === "number" ? (q["includedDays"] as number) : undefined,
    packageName: `${category} · ${packageTier}`,
    category,
    packageTier,
    estimate: row.estimate,
    originalEstimate,
    basePrice,
    additionalServicesPrice,
    discount,
    extraCharges,
    finalQuotation,
    internalNotes: (q["internalNotes"] as string) || "",
    history: Array.isArray(q["history"]) ? (q["history"] as QuotationRevision[]) : [],
    eventDate: (q["eventDate"] as string) || "—",
    status: (row.status || "Pending") as Quotation["status"],
    createdAt: row.created_at,
  };
}
