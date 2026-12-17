import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { getAdminContent, saveAdminContent } from "@/lib/studio.functions";
import { decodeContent, encodeContent } from "@/lib/studio-content";
import { mapQuotationRow, omitQuotationUiFields } from "@/lib/quote";
import { studio } from "@/config/studio";
import type {
  AddOn,
  Category,
  Inquiry,
  Package,
  PortfolioItem,
  Quotation,
  Testimonial,
} from "@/types";

type ListApi<T> = {
  items: T[];
  upsert: (item: T) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
interface Store {
  portfolio: ListApi<PortfolioItem>;
  categories: ListApi<Category>;
  packages: ListApi<Package>;
  addOns: ListApi<AddOn>;
  inquiries: ListApi<Inquiry>;
  quotations: ListApi<Quotation>;
  testimonials: ListApi<Testimonial>;
  settings: typeof initialSettings;
  setSettings: (s: typeof initialSettings) => Promise<void>;
}
const initialSettings = {
  name: studio.name as string,
  logoUrl: "",
  city: studio.city as string,
  foundedCity: studio.foundedCity as string,
  foundedYear: studio.foundedYear as string | number,
  phone: studio.phone as string,
  whatsapp: studio.whatsapp as string,
  email: studio.email as string,
  address: studio.address as string,
  instagram: studio.social.instagram as string,
  facebook: studio.social.facebook as string,
  youtube: studio.social.youtube as string,
  mapEmbed: (studio.mapEmbed || "") as string,
};
const Ctx = createContext<Store | null>(null);
export const adminContentOptions = queryOptions({
  queryKey: ["studio-admin"],
  queryFn: () => getAdminContent(),
  staleTime: 60_000,
});

export function AdminStoreProvider({ children }: { children: ReactNode }) {
  const { data } = useSuspenseQuery(adminContentOptions);
  const client = useQueryClient();
  const save = saveAdminContent;
  const content = decodeContent(data.content);
  const [overrides, setOverrides] = useState<Record<string, Record<string, unknown>>>({});
  const queue = useRef(Promise.resolve());
  type SaveInput = {
    kind:
      | "portfolio"
      | "categories"
      | "packages"
      | "addOns"
      | "testimonials"
      | "settings"
      | "inquiries"
      | "quotations";
    id: string;
    data?: unknown;
    remove?: boolean;
  };
  const persist = (input: SaveInput) => {
    queue.current = queue.current
      .catch(() => {})
      .then(async () => {
        try {
          await save(input);
          await client.invalidateQueries({ queryKey: ["studio-public"] });
          await client.invalidateQueries({ queryKey: ["studio-admin"] });
          toast.success("Saved");
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Could not save");
          throw e;
        }
      });
    return queue.current;
  };
  const list = <T extends { id: string }>(kind: SaveInput["kind"], items: T[]): ListApi<T> => ({
    items: items.map((item) => ({ ...item, ...(overrides[kind]?.[item.id] as object) })),
    upsert: async (item) => {
      setOverrides((o) => ({ ...o, [kind]: { ...o[kind], [item.id]: item } }));
      try {
        const payload =
          kind === "quotations"
            ? omitQuotationUiFields(item as Record<string, unknown>)
            : kind === "inquiries"
              ? item
              : encodeContent(item);
        await persist({ kind, id: item.id, data: payload });
      } catch {
        setOverrides((o) => ({ ...o, [kind]: {} }));
      }
    },
    remove: async (id) => {
      try {
        await persist({ kind, id, remove: true });
      } catch {
        /* Error shown by persist */
      }
    },
  });
  const inquiries = data.contacts.map((row) => {
    const d = (row.data as Record<string, unknown>) || {};
    return {
      ...(d as unknown as Inquiry),
      id: row.id,
      name: (d["name"] as string) || "Guest",
      phone: (d["phone"] as string) || (d["mobile"] as string) || "",
      email: (d["email"] as string) || "",
      category: (d["category"] as string) || "General",
      message: (d["message"] as string) || "",
      status: (row.status || d["status"] || "New") as Inquiry["status"],
      createdAt: row.created_at,
      eventDate: (d["eventDate"] as string) || (d["date"] as string) || "—",
    };
  });
  const quotations = data.quotes.map((row) => mapQuotationRow(row));
  const settings = {
    ...initialSettings,
    ...(data.content.find((r) => r.kind === "settings")?.data as object),
  };
  const value: Store = {
    portfolio: list("portfolio", content.portfolio),
    categories: list("categories", content.categories),
    packages: list("packages", content.packages),
    addOns: list("addOns", content.addOns),
    inquiries: list("inquiries", inquiries),
    quotations: list<Quotation>("quotations", quotations),
    testimonials: list("testimonials", content.testimonials),
    settings,
    setSettings: async (s) => {
      await persist({ kind: "settings", id: "studio", data: s });
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useAdmin = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("AdminStoreProvider missing");
  return c;
};
export const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;
