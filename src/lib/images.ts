// Centralised image registry — WebP primary assets with JPG fallbacks.
import logo from "@/assets/logo.png";
import logoDark from "@/assets/logo-dark.png";
import hero from "@/assets/hero-wedding.webp";
import heroFallback from "@/assets/hero-wedding.jpg";
import prewedding from "@/assets/prewedding.webp";
import preweddingFallback from "@/assets/prewedding.jpg";
import engagement from "@/assets/engagement.webp";
import engagementFallback from "@/assets/engagement.jpg";
import portrait from "@/assets/portrait.webp";
import portraitFallback from "@/assets/portrait.jpg";
import event from "@/assets/event.webp";
import eventFallback from "@/assets/event.jpg";
import maternity from "@/assets/maternity.webp";
import maternityFallback from "@/assets/maternity.jpg";
import baby from "@/assets/baby.webp";
import babyFallback from "@/assets/baby.jpg";
import haldi from "@/assets/haldi.webp";
import haldiFallback from "@/assets/haldi.jpg";
import cinema from "@/assets/cinema.webp";
import cinemaFallback from "@/assets/cinema.jpg";
import product from "@/assets/product.webp";
import productFallback from "@/assets/product.jpg";
import birthday from "@/assets/birthday.webp";
import birthdayFallback from "@/assets/birthday.jpg";
import bride from "@/assets/bride.webp";
import brideFallback from "@/assets/bride.jpg";
import instagram from "@/assets/instagram.png";
import youtube from "@/assets/youtube.png";

export const images = {
  logo,
  logoDark,
  hero,
  prewedding,
  engagement,
  portrait,
  event,
  maternity,
  baby,
  haldi,
  cinema,
  product,
  birthday,
  bride,
  instagram,
  youtube,
};

export type ImageKey = keyof typeof images;

export const imageFallbacks: Partial<Record<ImageKey, string>> = {
  hero: heroFallback,
  prewedding: preweddingFallback,
  engagement: engagementFallback,
  portrait: portraitFallback,
  event: eventFallback,
  maternity: maternityFallback,
  baby: babyFallback,
  haldi: haldiFallback,
  cinema: cinemaFallback,
  product: productFallback,
  birthday: birthdayFallback,
  bride: brideFallback,
};

export const imageDimensions: Record<ImageKey, { width: number; height: number }> = {
  logo: { width: 600, height: 209 },
  logoDark: { width: 600, height: 209 },
  hero: { width: 1920, height: 1088 },
  prewedding: { width: 832, height: 1216 },
  engagement: { width: 1024, height: 1024 },
  portrait: { width: 832, height: 1216 },
  event: { width: 1216, height: 832 },
  maternity: { width: 832, height: 1216 },
  baby: { width: 1024, height: 1024 },
  haldi: { width: 1216, height: 832 },
  cinema: { width: 1216, height: 832 },
  product: { width: 1024, height: 1024 },
  birthday: { width: 1024, height: 1024 },
  bride: { width: 832, height: 1216 },
  instagram: { width: 512, height: 512 },
  youtube: { width: 512, height: 512 },
};

export function getImageInfo(src: string): {
  webp?: string;
  fallback: string;
  width?: number;
  height?: number;
} {
  const entry = (Object.entries(images) as [ImageKey, string][]).find(([, val]) => val === src);
  if (!entry) return { fallback: src };
  const [key] = entry;
  const dims = imageDimensions[key];
  const fallback = imageFallbacks[key];
  if (fallback) {
    return { webp: src, fallback, width: dims.width, height: dims.height };
  }
  return { fallback: src, width: dims.width, height: dims.height };
}

export function resolveImage(value: string) {
  const key = value.replace(/^image:/, "") as ImageKey;
  return value.startsWith("image:") ? (images[key] ?? images.hero) : value;
}
