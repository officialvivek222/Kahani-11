import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatEventDate(isoDate: string): string {
  const trimmed = (isoDate || "").trim();
  if (!trimmed) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(trimmed);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function shortId(id: string): string {
  return (id || "").slice(0, 8).toUpperCase();
}
