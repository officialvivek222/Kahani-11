import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function normalizeIndianMobile(input: string): string {
  const noSpaces = input.trim().replace(/\s+/g, "");
  return noSpaces.replace(/^(?:\+91|91)(?=\d{10}$)/, "");
}

function todayIsoDate(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

function formatEventDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || "").trim());
  if (!m) return isoDate;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

const indianMobileSchema = z
  .string({ required_error: "Enter a valid 10-digit mobile number" })
  .trim()
  .transform(normalizeIndianMobile)
  .refine((v) => /^[6-9]\d{9}$/.test(v), "Enter a valid 10-digit mobile number");

const quoteInquirySchema = z.object({
  name: z
    .string({ required_error: "Please enter your full name" })
    .trim()
    .min(2, "Please enter your full name")
    .max(100, "Name must be 100 characters or less"),
  mobile: indianMobileSchema,
  whatsapp: indianMobileSchema,
  email: z
    .string({ required_error: "Enter a valid email address" })
    .trim()
    .email("Enter a valid email address")
    .max(255, "Email must be 255 characters or less"),
  category: z.string().min(1, "Please choose a category"),
  packageId: z.string().max(100).optional(),
  packageTier: z.string().trim().min(1, "Please choose a package").max(60),
  packagePrice: z.number().int().min(0).default(0),
  addOns: z.array(z.object({ name: z.string(), price: z.number().int().min(0) })).default([]),
  durationDays: z
    .number({
      required_error: "Please enter the number of days",
      invalid_type_error: "Please enter the number of days",
    })
    .int("Duration must be a whole number of days")
    .min(1, "Duration must be at least 1 day")
    .max(10, "Duration can be up to 10 days"),
  eventDate: z
    .string({ required_error: "Please choose your event date" })
    .trim()
    .min(1, "Please choose your event date")
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter date as YYYY-MM-DD")
    .refine(
      (d) => !/^\d{4}-\d{2}-\d{2}$/.test(d) || d >= todayIsoDate(),
      "Event date cannot be in the past",
    ),
  location: z
    .string({ required_error: "Enter event location / venue" })
    .trim()
    .min(2, "Enter event location / venue")
    .max(120, "Location must be 120 characters or less"),
  notes: z.string().max(1000).optional().default(""),
});

const CUSTOM_BASE = 20000;
const EXTRA_DAY_RATE = 0.35;

const DEFAULT_PACKAGE_INCLUSIONS: Record<
  string,
  { includedDays: number; includedAddOns: string[] }
> = {
  "wedding-basic": { includedDays: 1, includedAddOns: [] },
  "wedding-premium": { includedDays: 2, includedAddOns: ["a2", "a5"] },
  "wedding-luxury": { includedDays: 3, includedAddOns: ["a2", "a3", "a5"] },
};

function parseDaysFromFeatures(features?: string[] | string | null): number | null {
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

function getPackageIncludedDays(pkg?: {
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

function getPackageIncludedAddOns(pkg?: {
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

function groupFor(cat: string) {
  if (/Pre-Wedding/.test(cat)) return "Pre-Wedding";
  if (/^(Wedding|Cinematography)/.test(cat)) return "Wedding";
  if (/Birthday/.test(cat)) return "Birthday";
  if (/Engagement/.test(cat)) return "Engagement";
  if (/Event/.test(cat)) return "Events";
  return "Other Services";
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const data = quoteInquirySchema.parse(body);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const ip =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    if (ip !== "unknown") {
      const { data: allowed, error: rateError } = await supabase.rpc("allow_inquiry", {
        _key: `inquiry:${ip}`,
      });
      if (rateError || !allowed) {
        return new Response(
          JSON.stringify({ error: "Too many inquiries. Please try again later." }),
          {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }
    }

    const { data: rows, error: contentError } = await supabase
      .from("studio_content")
      .select("kind,data")
      .in("kind", ["categories", "packages", "addOns"]);

    if (contentError || !rows) {
      return new Response(JSON.stringify({ error: "Could not confirm current prices" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    interface CategoryData {
      active?: boolean;
      name?: string;
    }
    interface PackageData {
      id?: string;
      active?: boolean;
      group?: string;
      tier?: string;
      price?: number;
      features?: string[] | string;
      includedDays?: number;
      includedAddOns?: string[];
    }
    interface AddOnData {
      id?: string;
      active?: boolean;
      name?: string;
      price?: number;
    }

    const cats = rows.filter((r) => r.kind === "categories").map((r) => r.data as CategoryData);
    if (!cats.some((c) => c.active && c.name === data.category)) {
      return new Response(JSON.stringify({ error: "Choose an available category" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const pkgs = rows.filter((r) => r.kind === "packages").map((r) => r.data as PackageData);
    const targetGroup = groupFor(data.category);
    let pkg: PackageData | undefined;
    if (data.packageId) {
      pkg = pkgs.find((p) => p.active && p.id === data.packageId);
    }
    if (!pkg && data.packageTier) {
      pkg = pkgs.find(
        (p) =>
          p.active &&
          p.group === targetGroup &&
          typeof p.tier === "string" &&
          p.tier.toLowerCase() === data.packageTier.toLowerCase(),
      );
    }
    if (data.packageTier !== "Custom" && !pkg) {
      return new Response(JSON.stringify({ error: "Choose an available package" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const includedDays = data.packageTier === "Custom" ? 1 : getPackageIncludedDays(pkg);
    const includedAddOnIds = new Set(
      data.packageTier === "Custom" ? [] : getPackageIncludedAddOns(pkg),
    );

    const extras = rows.filter((r) => r.kind === "addOns").map((r) => r.data as AddOnData);
    const uniqueNames = [...new Set(data.addOns.map((a) => a.name))];
    const addOns = uniqueNames
      .map((name) => {
        const a = extras.find((item) => item.active && item.name === name);
        if (!a) throw new Error("Choose an available add-on");
        return a;
      })
      .filter((a) => !a.id || !includedAddOnIds.has(a.id))
      .map((a) => ({ name: String(a.name), price: Number(a.price ?? 0) }));

    const packagePrice = pkg?.price ?? 0;
    const base = data.packageTier === "Custom" ? CUSTOM_BASE : packagePrice;
    const extraDays = Math.max(0, Math.floor(data.durationDays || includedDays) - includedDays);
    const extraDaysCost = Math.round(base * EXTRA_DAY_RATE * extraDays);
    const addOnsTotal = addOns.reduce((s, a) => s + a.price, 0);
    const estimate = base + extraDaysCost + addOnsTotal;

    const verified = { ...data, packagePrice, includedDays, addOns };

    const { data: row, error: insertError } = await supabase
      .from("quote_submissions")
      .insert({ data: verified, estimate, status: "Pending" })
      .select("id")
      .single();

    if (insertError) {
      return new Response(JSON.stringify({ error: "Could not save quotation" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const resendKey = Deno.env.get("RESEND_API_KEY");
    const toEmail = Deno.env.get("STUDIO_NOTIFICATION_EMAIL") || "hello@kahanistudio.in";
    const fromEmail =
      Deno.env.get("RESEND_FROM") || "Kahani Studio <notifications@kahanistudio.in>";

    if (resendKey) {
      const subject = `[Kahani Studio] New Quote Request from ${data.name} (${data.category} - ${data.packageTier})`;
      const addOnsSummary =
        addOns.length > 0
          ? addOns.map((a) => `- ${a.name} (₹${a.price.toLocaleString("en-IN")})`).join("\n")
          : "None";

      const textContent = `New Quotation Request Received:\n\nCustomer: ${data.name}\nMobile: ${data.mobile}\nWhatsApp: ${data.whatsapp}\nEmail: ${data.email}\nCategory: ${data.category}\nPackage Tier: ${data.packageTier}\nEvent Date: ${formatEventDate(data.eventDate)}\nDuration: ${data.durationDays} day(s)\nLocation: ${data.location}\nEstimated Total: ₹${estimate.toLocaleString("en-IN")}\n\nAdd-ons:\n${addOnsSummary}\n\nNotes:\n${data.notes || "None"}\n\nSent at: ${new Date().toISOString()}`;

      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendKey}`,
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [toEmail],
            subject,
            text: textContent,
          }),
        });
        if (!res.ok) {
          console.error("Resend API failed:", await res.text());
        }
      } catch (err) {
        console.error("Resend email send error:", err);
      }
    }

    return new Response(JSON.stringify({ id: row.id, estimate }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = err instanceof z.ZodError ? err.errors[0]?.message : (err as Error).message;
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
