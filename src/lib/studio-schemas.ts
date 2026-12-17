import { z } from "zod";
import { cleanSocialUrl } from "@/config/studio";

const reqStr = (msg: string) => z.string({ required_error: msg, invalid_type_error: msg }).trim();
const text = reqStr("Enter text").max(1000, "Must be 1000 characters or less");
const idField = reqStr("Missing identifier")
  .min(1, "Missing identifier")
  .max(100, "Identifier too long");
const name = reqStr("Please enter a name")
  .min(1, "Please enter a name")
  .max(100, "Name must be 100 characters or less");
const fullName = reqStr("Please enter your full name")
  .min(2, "Please enter your full name")
  .max(100, "Name must be 100 characters or less");

export function todayIsoDate(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

export function normalizeIndianMobile(input: string): string {
  const noSpaces = input.trim().replace(/\s+/g, "");
  return noSpaces.replace(/^(?:\+91|91)(?=\d{10}$)/, "");
}

export const indianMobileSchema = z
  .string({
    required_error: "Enter a valid 10-digit mobile number",
    invalid_type_error: "Enter a valid 10-digit mobile number",
  })
  .trim()
  .transform(normalizeIndianMobile)
  .refine((v) => /^[6-9]\d{9}$/.test(v), "Enter a valid 10-digit mobile number");

export const eventDateSchema = z
  .string({
    required_error: "Please choose your event date",
    invalid_type_error: "Please choose your event date",
  })
  .trim()
  .min(1, "Please choose your event date")
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter date as YYYY-MM-DD")
  .refine(
    (d) => !/^\d{4}-\d{2}-\d{2}$/.test(d) || d >= todayIsoDate(),
    "Event date cannot be in the past",
  );

export const durationDaysSchema = z
  .number({
    required_error: "Please enter the number of days",
    invalid_type_error: "Please enter the number of days",
  })
  .int("Duration must be a whole number of days")
  .min(1, "Duration must be at least 1 day")
  .max(10, "Duration can be up to 10 days");

export function firstZodErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "step");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

const emailSchema = reqStr("Enter a valid email address")
  .email("Enter a valid email address")
  .max(255, "Email must be 255 characters or less");
const features = z
  .array(text, { invalid_type_error: "Enter a list of features" })
  .max(50, "Maximum 50 features allowed");
const price = z
  .number({ required_error: "Enter a price", invalid_type_error: "Enter a valid price" })
  .int("Price must be a whole number")
  .min(0, "Price cannot be negative")
  .max(100000000, "Price is too high");
const positivePrice = z
  .number({ required_error: "Price is required", invalid_type_error: "Price must be a number" })
  .int("Price must be a whole number")
  .min(1, "Price must be more than 0")
  .max(100000000, "Price is too high");
const bool = (msg = "Choose true or false") =>
  z.boolean({ required_error: msg, invalid_type_error: msg });
const image = reqStr("Choose a valid image")
  .max(2048, "Image path is too long")
  .refine(
    (v) =>
      v.startsWith("image:") ||
      /^https:\/\//.test(v) ||
      v.startsWith("/assets/") ||
      v.startsWith("/src/assets/"),
    "Choose a valid image",
  );
export const contentSchemas = {
  categories: z.object({
    id: idField,
    slug: reqStr("Enter a URL slug").min(1, "Enter a URL slug").max(100, "Slug is too long"),
    name,
    short: reqStr("Enter a short label").min(1, "Enter a short label").max(100, "Too long"),
    description: text,
    image,
    active: bool(),
    features,
    highlights: features.optional(),
    order: z
      .number({ invalid_type_error: "Order must be a number" })
      .int("Order must be a whole number")
      .min(0, "Order cannot be negative")
      .max(999, "Order must be under 1000")
      .optional(),
  }),
  portfolio: z.object({
    id: idField,
    title: reqStr("Enter a project title").min(1, "Enter a project title").max(100, "Too long"),
    location: text,
    category: z.enum(["Wedding", "Pre-Wedding", "Engagement", "Events", "Portraits"], {
      errorMap: () => ({ message: "Choose a valid portfolio category" }),
    }),
    image,
    ratio: z.enum(["portrait", "landscape", "square"], {
      errorMap: () => ({ message: "Choose a valid aspect ratio" }),
    }),
    featured: bool(),
  }),
  packages: z.object({
    id: idField,
    group: reqStr("Enter a category name")
      .min(1, "Enter a category name")
      .max(60, "Category name must be 60 characters or less"),
    tier: reqStr("Enter a package name")
      .min(1, "Enter a package name")
      .max(60, "Package name must be 60 characters or less")
      .refine((v) => v.toLowerCase() !== "custom", "Package name cannot be 'Custom'"),
    price,
    includedDays: z
      .number({ invalid_type_error: "Enter included days" })
      .int("Included days must be a whole number")
      .min(1, "Must include at least 1 day")
      .max(30, "Maximum 30 included days")
      .optional()
      .default(1),
    includedAddOns: z.array(idField).max(20, "Maximum 20 included add-ons").optional().default([]),
    description: text,
    features,
    active: bool(),
    popular: bool().optional(),
    order: z
      .number({ invalid_type_error: "Order must be a number" })
      .int("Order must be a whole number")
      .min(0, "Order cannot be negative")
      .max(999, "Order must be under 1000")
      .optional(),
  }),
  addOns: z.object({
    id: idField,
    name: reqStr("Name must be at least 3 characters")
      .min(3, "Name must be at least 3 characters")
      .max(100, "Name must be 100 characters or less"),
    price: positivePrice,
    description: reqStr("Description must be at least 5 characters")
      .min(5, "Description must be at least 5 characters")
      .max(1000, "Description must be 1000 characters or less"),
    active: bool(),
  }),
  testimonials: z.object({
    id: idField,
    name: fullName,
    event: text,
    rating: z
      .number({ required_error: "Choose a rating", invalid_type_error: "Choose a rating" })
      .int("Rating must be a whole number")
      .min(1, "Rating must be between 1 and 5")
      .max(5, "Rating must be between 1 and 5"),
    review: reqStr("Enter the review").min(1, "Enter the review").max(1000, "Review is too long"),
    published: bool(),
  }),
};
export const settingsSchema = z.object({
  name: reqStr("Studio name is required")
    .min(1, "Studio name is required")
    .max(100, "Studio name must be 100 characters or less"),
  logoUrl: z
    .string({ invalid_type_error: "Enter a valid logo URL" })
    .trim()
    .max(2048, "URL is too long")
    .refine(
      (v) => !v || (v.startsWith("https://") && z.string().url().safeParse(v).success),
      "Logo URL must be a valid https:// URL",
    ),
  foundedCity: z
    .string({ invalid_type_error: "Enter founding city" })
    .trim()
    .max(100, "City is too long")
    .optional()
    .default(""),
  city: z
    .string({ invalid_type_error: "Enter a city" })
    .trim()
    .max(100, "City is too long")
    .optional(),
  foundedYear: z
    .preprocess(
      (v) => (v === null || v === undefined ? "" : typeof v === "number" ? String(v) : v),
      z.string().trim(),
    )
    .refine(
      (v) => !v || (/^\d{4}$/.test(v) && Number(v) >= 1900 && Number(v) <= 2100),
      "Enter a valid 4-digit year (1900–2100)",
    )
    .optional()
    .default(""),
  phone: reqStr("Phone number is required").refine(
    (v) => /^[6-9]\d{9}$/.test(normalizeIndianMobile(v)),
    "Enter a valid 10-digit Indian phone number",
  ),
  whatsapp: reqStr("WhatsApp number is required").regex(
    /^91\d{10}$/,
    "Enter a 12-digit WhatsApp number starting with 91",
  ),
  email: emailSchema,
  address: reqStr("Address must be at least 10 characters")
    .min(10, "Address must be at least 10 characters")
    .max(1000, "Address must be 1000 characters or less"),
  instagram: reqStr("Instagram URL is required")
    .transform(cleanSocialUrl)
    .refine(
      (v) => v.startsWith("https://www.instagram.com/") && z.string().url().safeParse(v).success,
      "Instagram URL must start with https://www.instagram.com/",
    )
    .refine((v) => v.length <= 2048, "URL is too long"),
  facebook: z
    .string({ invalid_type_error: "Enter a valid URL" })
    .max(2048, "URL is too long")
    .optional(),
  youtube: reqStr("YouTube URL is required")
    .transform(cleanSocialUrl)
    .refine(
      (v) =>
        (v.startsWith("https://www.youtube.com/") || v.startsWith("https://youtube.com/")) &&
        z.string().url().safeParse(v).success,
      "YouTube URL must start with https://www.youtube.com/ or https://youtube.com/",
    )
    .refine((v) => v.length <= 2048, "URL is too long"),
  mapEmbed: z
    .string({ invalid_type_error: "Enter valid map embed code" })
    .max(4000, "Map embed code is too long")
    .refine(
      (v) => !v.trim() || getMapSrc(v) !== null,
      "This is not a valid Google Maps embed code. Please paste an iframe or embed URL from google.com/maps.",
    )
    .optional(),
});

export function getMapSrc(input: string | null | undefined): string | null {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  let url = trimmed;
  const iframeMatch = trimmed.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  if (iframeMatch && iframeMatch[1]) {
    url = iframeMatch[1].trim();
  }

  const isGoogleEmbed = /^https:\/\/(www\.)?google\.com\/maps\/embed/i.test(url);
  const isMapsOutputEmbed =
    /^https:\/\/maps\.google\.com\/maps\?/i.test(url) && url.includes("output=embed");

  if (isGoogleEmbed || isMapsOutputEmbed) {
    return url;
  }

  return null;
}
export const contactInquirySchema = z.object({
  name: fullName,
  phone: indianMobileSchema,
  email: emailSchema,
  category: reqStr("Choose a photography type").min(1, "Choose a photography type").max(100),
  message: reqStr("Tell us a little more about your event")
    .min(5, "Tell us a little more (at least 5 characters)")
    .max(1000, "Message must be 1000 characters or less"),
});
export const quoteInquirySchema = z.object({
  category: reqStr("Please choose a category").min(1, "Please choose a category").max(100),
  packageId: z.string().max(100, "Invalid package reference").optional(),
  packageTier: reqStr("Please choose a package")
    .min(1, "Please choose a package")
    .max(60, "Package name is too long"),
  packagePrice: price,
  addOns: z
    .array(z.object({ name, price }), { invalid_type_error: "Invalid add-ons selection" })
    .max(20, "Maximum 20 add-ons allowed"),
  durationDays: durationDaysSchema,
  eventDate: eventDateSchema,
  location: reqStr("Enter event location / venue")
    .min(2, "Enter event location / venue")
    .max(120, "Location must be 120 characters or less"),
  notes: text,
  name: fullName,
  mobile: indianMobileSchema,
  whatsapp: indianMobileSchema,
  email: emailSchema,
});
export const inquiryStatuses = z.enum(
  ["New", "Contacted", "Follow-up", "Quotation Sent", "Converted", "Cancelled"],
  { errorMap: () => ({ message: "Choose a valid inquiry status" }) },
);
export const quotationStatuses = z.enum(["Pending", "Sent", "Accepted", "Declined"], {
  errorMap: () => ({ message: "Choose a valid quotation status" }),
});
