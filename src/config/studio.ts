import { createContext, useContext } from "react";
// Central business configuration. Edit studio details here only.
export const studio = {
  name: "KAHANI STUDIO",
  shortName: "Kahani",
  tagline: "Every Picture Has a Story.",
  // TODO: Confirm studio founding city with client
  foundedCity: "" as string,
  // TODO: Confirm studio founding year with client
  foundedYear: "" as string | number,
  // TODO: Confirm studio city with client (legacy copy said Mumbai; Supabase settings use Bhadgaon)
  city: "Bhadgaon",
  phone: "+91 86004 54430",
  whatsapp: "918600454430", // international format, digits only — used for wa.me links
  // TODO: Confirm official studio email with client (currently personal Gmail)
  email: "sangketpatil372@gmail.com",
  // TODO: Confirm full studio street address with client (when empty, map & directions fall back to city)
  address: "",
  hours: "Mon – Sat, 10am – 7pm",
  social: {
    instagram: "https://www.instagram.com/kahani_photography_/",
    // TODO: Confirm correct YouTube channel with client
    youtube: "https://youtube.com/@newbhagvabandbhadagaon",
    facebook: "",
  },
  instagramHandle: "@kahani_photography_",
  currency: "INR",
  mapEmbed: "",
} as const;
export type StudioDetails = {
  name: string;
  shortName: string;
  tagline: string;
  city: string;
  foundedCity: string;
  foundedYear: number | string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  hours: string;
  social: { instagram: string; youtube: string; facebook?: string };
  instagramHandle: string;
  currency: string;
  mapEmbed?: string;
};

const TRACKING_PARAMS = new Set(["si", "bqrl", "fbclid", "igshid", "igsh"]);

export function cleanSocialUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const u = new URL(trimmed);
    for (const key of [...u.searchParams.keys()]) {
      if (key.startsWith("utm_") || TRACKING_PARAMS.has(key)) {
        u.searchParams.delete(key);
      }
    }
    return u.toString();
  } catch {
    return trimmed;
  }
}

export function getStudioMapQuery(s: Pick<StudioDetails, "address" | "city">): string {
  return s.address.trim() || s.city.trim() || studio.city;
}

export const StudioDetailsContext = createContext<StudioDetails>(studio);
export const useStudio = () => useContext(StudioDetailsContext);
export function studioFromSettings(value: unknown): StudioDetails {
  const s = (value ?? {}) as Record<string, string | number | undefined>;
  const str = (k: string) => (typeof s[k] === "string" ? (s[k] as string) : undefined);
  const rawFoundedYear = s["foundedYear"];
  const foundedYear =
    rawFoundedYear !== undefined && rawFoundedYear !== null && String(rawFoundedYear).trim() !== ""
      ? String(rawFoundedYear).trim()
      : studio.foundedYear;
  return {
    ...studio,
    name: str("name") ?? studio.name,
    city: str("city")?.trim() || studio.city,
    foundedCity: str("foundedCity")?.trim() ?? studio.foundedCity,
    foundedYear,
    phone: str("phone") ?? studio.phone,
    whatsapp: str("whatsapp") ?? studio.whatsapp,
    email: str("email") ?? studio.email,
    address: str("address")?.trim() ?? studio.address,
    social: {
      instagram: cleanSocialUrl(str("instagram") ?? studio.social.instagram),
      youtube: cleanSocialUrl(str("youtube") ?? studio.social.youtube),
      facebook: cleanSocialUrl(str("facebook") ?? ""),
    },
    mapEmbed: str("mapEmbed") ?? "",
  };
}

export const formatINR = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);

export const normalizeWhatsAppNumber = (num: string = studio.whatsapp) => {
  const digits = num.replace(/\D/g, "");
  if (!digits) return studio.whatsapp;
  return digits.length === 10 ? `91${digits}` : digits;
};

export const formatWhatsAppDisplay = (num: string = studio.whatsapp) => {
  const clean = normalizeWhatsAppNumber(num);
  if (clean.startsWith("91") && clean.length === 12) {
    return `+91 ${clean.slice(2, 7)} ${clean.slice(7)}`;
  }
  return `+${clean}`;
};

export const waLink = (message?: string, number: string = studio.whatsapp) =>
  `https://wa.me/${normalizeWhatsAppNumber(number)}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
