import { useContext, type ReactNode } from "react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { getPublicContent } from "./studio.functions";
import { images, resolveImage } from "./images";
import { StudioContentContext, type StudioContent } from "./studio-content-context";
import type { Json } from "@/integrations/supabase/types";
import { studio, StudioDetailsContext, studioFromSettings } from "@/config/studio";
import {
  addOns as defaultAddOns,
  categories as defaultCategories,
  packages as defaultPackages,
  portfolio as defaultPortfolio,
  testimonials as defaultTestimonials,
} from "@/data/mock";
import { getPackageIncludedAddOns, getPackageIncludedDays } from "./quote";

const defaultContent: StudioContent = {
  categories: defaultCategories,
  portfolio: defaultPortfolio,
  packages: defaultPackages,
  addOns: defaultAddOns,
  testimonials: defaultTestimonials,
};

export type { StudioContent } from "./studio-content-context";
export function decodeContent(rows: { kind: string; id: string; data: Json }[]): StudioContent {
  const result: StudioContent = {
    categories: [],
    portfolio: [],
    packages: [],
    addOns: [],
    testimonials: [],
  };
  for (const row of rows) {
    if (!(row.kind in result)) continue;
    const item: Record<string, unknown> = { ...(row.data as Record<string, unknown>), id: row.id };
    if (typeof item["image"] === "string") item["image"] = resolveImage(item["image"]);
    if (row.kind === "packages") {
      item["includedDays"] = getPackageIncludedDays(
        item as {
          id?: string;
          tier?: string;
          group?: string;
          features?: string[];
          includedDays?: number;
        },
      );
      item["includedAddOns"] = getPackageIncludedAddOns(
        item as { id?: string; tier?: string; group?: string; includedAddOns?: string[] },
      );
    }
    (result[row.kind as keyof StudioContent] as unknown[]).push(item);
  }
  result.categories.sort((a, b) => {
    if (a.order !== undefined && b.order !== undefined) {
      return a.order - b.order || a.id.localeCompare(b.id, undefined, { numeric: true });
    }
    if (a.order !== undefined) return -1;
    if (b.order !== undefined) return 1;
    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });
  return result;
}
export function encodeContent(item: unknown) {
  const data = { ...(item as Record<string, unknown>) };
  if (typeof data["image"] === "string") {
    const pair = Object.entries(images).find(([, v]) => v === data["image"]);
    if (pair) data["image"] = `image:${pair[0]}`;
  }
  return data;
}
export const publicContentOptions = queryOptions({
  queryKey: ["studio-public"],
  queryFn: () => getPublicContent(),
  staleTime: 30000,
});
export function StudioContentProvider({ children }: { children: ReactNode }) {
  const { data } = useQuery(publicContentOptions);
  const settingsData = data?.find((r) => r.kind === "settings")?.data;
  const details = settingsData ? studioFromSettings(settingsData) : studio;
  const content = data ? decodeContent(data) : defaultContent;

  return (
    <StudioDetailsContext.Provider value={details}>
      <StudioContentContext.Provider value={content}>{children}</StudioContentContext.Provider>
    </StudioDetailsContext.Provider>
  );
}
export function useStudioContent() {
  const data = useContext(StudioContentContext);
  if (!data) throw new Error("Studio content missing");
  return data;
}
