import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronLeft, MessageCircle, Mail } from "lucide-react";
import type * as React from "react";
import { useMemo, useRef, useState } from "react";
import { submitQuote } from "@/lib/studio.functions";
import {
  durationDaysSchema,
  eventDateSchema,
  firstZodErrors,
  indianMobileSchema,
  quoteInquirySchema,
  todayIsoDate,
} from "@/lib/studio-schemas";
import { FormField } from "@/components/site/FormField";
import { StudioPicture } from "@/components/site/StudioPicture";
import { Button } from "@/components/ui/button";
import { z } from "zod";
import { formatINR, useStudio, waLink } from "@/config/studio";
import { useStudioContent } from "@/lib/studio-content";
import {
  buildWhatsAppMessage,
  calculateQuote,
  CUSTOM_BASE,
  getPackageIncludedAddOns,
  getPackageIncludedDays,
  groupFor,
  type QuoteInput,
} from "@/lib/quote";
import { btn, field } from "@/lib/ui";
import { cn, formatEventDate } from "@/lib/utils";

export const Route = createFileRoute("/quote")({
  validateSearch: (
    s: Record<string, unknown>,
  ): {
    category?: string | undefined;
    package?: string | undefined;
    tier?: string | undefined;
  } => ({
    category: typeof s["category"] === "string" ? s["category"] : undefined,
    package: typeof s["package"] === "string" ? s["package"] : undefined,
    tier: typeof s["tier"] === "string" ? s["tier"] : undefined,
  }),
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { property: "og:image", content: "https://kahanistudio.in/og-image.jpg" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "https://kahanistudio.in/og-image.jpg" },
      { title: "Get a Quote — Kahani Studio" },
      {
        name: "description",
        content:
          "Build a personalised photography quotation in five simple steps and send it on WhatsApp.",
      },
      { property: "og:title", content: "Custom Quotation — Kahani Studio" },
      {
        property: "og:description",
        content: "Choose your package and add-ons to see an instant estimate.",
      },
    ],
  }),
  component: Quote,
});

const steps = ["Category", "Package", "Add-ons", "Event", "Your details", "Summary"];

const eventSchema = z.object({
  eventDate: eventDateSchema,
  location: z
    .string({
      required_error: "Enter event location / venue",
      invalid_type_error: "Enter event location / venue",
    })
    .trim()
    .min(2, "Enter event location / venue")
    .max(120, "Location must be 120 characters or less"),
  durationDays: durationDaysSchema,
});
const contactSchema = z.object({
  name: z
    .string({
      required_error: "Please enter your full name",
      invalid_type_error: "Please enter your full name",
    })
    .trim()
    .min(2, "Please enter your full name")
    .max(100, "Name must be 100 characters or less"),
  mobile: indianMobileSchema,
  whatsapp: indianMobileSchema,
  email: z
    .string({
      required_error: "Enter a valid email address",
      invalid_type_error: "Enter a valid email address",
    })
    .trim()
    .email("Enter a valid email address")
    .max(255, "Email must be 255 characters or less"),
});

function Quote() {
  const studio = useStudio();
  const { addOns, categories, packages } = useStudioContent();
  const search = Route.useSearch();
  const pkgFromUrl = search.package ? packages.find((p) => p.id === search.package) : undefined;

  const pkgGroupMatchesCat = pkgFromUrl
    ? categories.some(
        (c) =>
          c.active &&
          (c.name.toLowerCase() === pkgFromUrl.group.toLowerCase() ||
            c.short?.toLowerCase() === pkgFromUrl.group.toLowerCase() ||
            groupFor(c.name).toLowerCase() === pkgFromUrl.group.toLowerCase()),
      )
    : false;

  let initialCat =
    categories.find(
      (c) =>
        c.active &&
        (c.name === search.category ||
          c.short === search.category ||
          groupFor(c.name) === search.category),
    )?.name ?? "";

  if (pkgFromUrl) {
    if (pkgGroupMatchesCat) {
      if (!initialCat) {
        initialCat =
          categories.find(
            (c) =>
              c.active &&
              (c.name.toLowerCase() === pkgFromUrl.group.toLowerCase() ||
                groupFor(c.name).toLowerCase() === pkgFromUrl.group.toLowerCase()),
          )?.name ?? "";
      }
    } else {
      initialCat =
        categories.find((c) => c.active && groupFor(c.name) === "Other Services")?.name ||
        categories.find((c) => c.active)?.name ||
        "";
    }
  }

  const initialPkg = pkgFromUrl
    ? pkgFromUrl
    : search.tier
      ? packages.find(
          (p) =>
            (initialCat ? p.group === groupFor(initialCat) : true) &&
            p.tier.toLowerCase() === search.tier?.toLowerCase(),
        )
      : undefined;

  const initialTier = initialPkg
    ? initialPkg.tier
    : search.tier?.toLowerCase() === "custom"
      ? "Custom"
      : "";

  const initialIncludedDays = initialTier === "Custom" ? 1 : getPackageIncludedDays(initialPkg);

  const [step, setStep] = useState(initialCat ? 1 : 0);
  const [durationRaw, setDurationRaw] = useState<string>(String(initialIncludedDays));
  const [q, setQ] = useState<QuoteInput>({
    category: initialCat,
    packageId: initialPkg?.id,
    packageTier: initialTier,
    packagePrice: initialPkg?.price ?? 0,
    includedDays: initialIncludedDays,
    addOns: [],
    durationDays: initialIncludedDays,
    eventDate: "",
    location: "",
    notes: "",
    name: "",
    mobile: "",
    whatsapp: "",
    email: "",
  });
  const [errors, setErrors] = useState<
    Partial<
      Record<
        | "step"
        | "eventDate"
        | "location"
        | "durationDays"
        | "name"
        | "mobile"
        | "whatsapp"
        | "email",
        string
      >
    >
  >({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const submittingRef = useRef(false);
  const started = useRef(false);
  const stepStart = useRef<HTMLDivElement>(null);
  const shouldFocusHeading = useRef(false);
  const reducedMotion = useReducedMotion();
  const saveQuote = submitQuote;

  const groupPkgs = useMemo(() => {
    const active = packages.filter((p) => p.active);
    const catName = q.category.trim().toLowerCase();
    if (!catName) return [];

    const standardGroups = [
      "Wedding",
      "Pre-Wedding",
      "Birthday",
      "Engagement",
      "Events",
      "Other Services",
    ];

    const isOtherServices = groupFor(q.category) === "Other Services";
    const customPkgs = isOtherServices
      ? active.filter((p) => !standardGroups.includes(p.group))
      : [];

    let matched = active.filter(
      (p) =>
        p.group.toLowerCase() === catName ||
        catName.includes(p.group.toLowerCase()) ||
        p.group.toLowerCase().includes(catName),
    );
    if (matched.length > 0) {
      const all = [...new Set([...matched, ...customPkgs])];
      return all.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.price - b.price);
    }
    const std = groupFor(q.category);
    matched = active.filter((p) => p.group === std);
    if (matched.length > 0) {
      const all = [...new Set([...matched, ...customPkgs])];
      return all.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.price - b.price);
    }
    matched = active.filter((p) => p.group === "Other Services");
    const all = [...new Set([...matched, ...customPkgs])];
    return all.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.price - b.price);
  }, [packages, q.category]);

  const selectedPkg = q.packageId
    ? (groupPkgs.find((p) => p.id === q.packageId) ?? packages.find((p) => p.id === q.packageId))
    : groupPkgs.find((p) => p.tier.toLowerCase() === q.packageTier.toLowerCase());

  const priceOf = (tier: string) =>
    tier === "Custom"
      ? 0
      : (selectedPkg?.price ?? groupPkgs.find((p) => p.tier === tier)?.price ?? 0);

  const includedDays = q.packageTier === "Custom" ? 1 : getPackageIncludedDays(selectedPkg);

  const includedAddOnSet = useMemo(
    () => new Set(q.packageTier === "Custom" ? [] : getPackageIncludedAddOns(selectedPkg)),
    [q.packageTier, selectedPkg],
  );

  const effectiveAddOns = useMemo(
    () =>
      q.addOns.filter((selected) => {
        const catalogItem = addOns.find((a) => a.name === selected.name);
        return catalogItem ? !includedAddOnSet.has(catalogItem.id) : true;
      }),
    [q.addOns, addOns, includedAddOnSet],
  );

  const full: QuoteInput = {
    ...q,
    packageId: selectedPkg?.id ?? q.packageId,
    packagePrice: selectedPkg?.price ?? priceOf(q.packageTier),
    includedDays,
    addOns: effectiveAddOns,
  };
  const calc = useMemo(
    () => calculateQuote(full),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [full.packageTier, full.packagePrice, full.includedDays, full.addOns, full.durationDays],
  );

  const up = <K extends keyof QuoteInput>(k: K, v: QuoteInput[K]) => {
    setSaved(false);
    setNotice("");
    setQ((p) => ({ ...p, [k]: v }));
  };
  const startQuote = () => {
    if (started.current) return;
    started.current = true;
    window.__lovableEvents?.track?.("project.quote_started");
  };
  const next = () => {
    setErrors({});
    if (step === 0 && !q.category) return setErrors({ step: "Please choose a category." });
    if (step === 1 && !q.packageTier) return setErrors({ step: "Please choose a package." });
    if (step === 3) {
      if (!durationRaw.trim()) {
        const r = eventSchema.safeParse({ ...q, durationDays: Number.NaN });
        if (!r.success) {
          return setErrors(firstZodErrors(r.error));
        }
      }
      const r = eventSchema.safeParse(q);
      if (!r.success) return setErrors(firstZodErrors(r.error));
      setQ((prev) => ({
        ...prev,
        eventDate: r.data.eventDate,
        location: r.data.location,
        durationDays: r.data.durationDays,
      }));
    }
    if (step === 4) {
      const r = contactSchema.safeParse(q);
      if (!r.success) return setErrors(firstZodErrors(r.error));
      setQ((prev) => ({
        ...prev,
        name: r.data.name,
        mobile: r.data.mobile,
        whatsapp: r.data.whatsapp,
        email: r.data.email,
      }));
    }
    startQuote();
    shouldFocusHeading.current = true;
    setStep((s) => Math.min(s + 1, steps.length - 1));
  };
  const toggleAddOn = (a: { id: string; name: string; price: number }) => {
    if (includedAddOnSet.has(a.id)) return;
    const selected = !effectiveAddOns.some((x) => x.name === a.name);
    up(
      "addOns",
      selected
        ? [...effectiveAddOns, { name: a.name, price: a.price }]
        : effectiveAddOns.filter((x) => x.name !== a.name),
    );
    window.__lovableEvents?.track?.("project.add_on_chosen", { add_on_id: a.id, selected });
  };
  const sendInquiry = async () => {
    if (submittingRef.current || busy || saved) return;
    submittingRef.current = true;
    setBusy(true);
    setNotice("");
    try {
      const data = quoteInquirySchema.parse(full);
      const result = await saveQuote({ data });
      setSaved(true);
      setNotice(
        `Your quotation request is saved for ${formatEventDate(data.eventDate)}. Reference: ${result.id.slice(0, 8)}. Estimated total: ${formatINR(result.estimate)}.`,
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not save your request. Please try again.");
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <section className="container-x pb-24 pt-28 sm:pt-32 lg:pb-32 lg:pt-44">
      <p className="eyebrow text-bronze">Custom quotation</p>
      <h1 className="text-page mt-4 max-w-3xl">Build your story, see your estimate.</h1>

      <ol aria-label="Quotation progress" className="mt-8 grid grid-cols-6 gap-2 sm:mt-12">
        {steps.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined}>
            <div className={cn("h-1", i <= step ? "bg-foreground" : "bg-border")} />
            <p
              className={cn(
                "mt-3 hidden text-[11px] uppercase tracking-[0.16em] sm:block",
                i === step ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {String(i + 1).padStart(2, "0")} {s}
            </p>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs uppercase tracking-[0.16em] text-muted-foreground sm:hidden">
        Step {step + 1} of {steps.length} — {steps[step]}
      </p>

      <div className="mt-8 grid gap-8 lg:mt-12 lg:grid-cols-12 lg:gap-12">
        <div ref={stepStart} className="min-w-0 scroll-mt-24 lg:col-span-8">
          <div
            aria-live="polite"
            className="mb-6 flex items-baseline justify-between gap-4 border-y border-border py-3 lg:hidden"
          >
            <span className="text-xs uppercase text-muted-foreground">Estimate</span>
            <span className="shrink-0 font-display text-[28px]">{formatINR(calc.total)}</span>
          </div>
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              variants={{
                enter: { opacity: 1 },
                exit: { opacity: 0 },
              }}
              initial={{ opacity: 0 }}
              animate="enter"
              exit="exit"
              transition={{ duration: reducedMotion ? 0 : 0.2 }}
              onAnimationComplete={(definition) => {
                if (definition === "enter" && shouldFocusHeading.current) {
                  shouldFocusHeading.current = false;
                  stepStart.current?.scrollIntoView({
                    block: "start",
                    behavior: reducedMotion ? "auto" : "smooth",
                  });
                  const heading =
                    stepStart.current?.querySelector<HTMLHeadingElement>("h2[tabindex='-1']");
                  heading?.focus({ preventScroll: true });
                }
              }}
            >
              {step === 0 && (
                <Step title="What are we photographing?" focusHeadingRef={shouldFocusHeading}>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {categories
                      .filter((c) => c.active)
                      .map((c) => (
                        <Button
                          variant="ghost"
                          aria-pressed={q.category === c.name}
                          key={c.id}
                          onClick={() => {
                            startQuote();
                            setSaved(false);
                            setNotice("");
                            setDurationRaw("1");
                            setQ((prev) => ({
                              ...prev,
                              category: c.name,
                              packageId: undefined,
                              packageTier: "",
                              packagePrice: 0,
                              includedDays: 1,
                              durationDays: 1,
                            }));
                          }}
                          className={cn(
                            "group relative aspect-[4/5] h-auto min-w-0 whitespace-normal rounded-none p-0 overflow-hidden text-left",
                            q.category === c.name &&
                              "ring-2 ring-bronze ring-offset-2 ring-offset-background",
                          )}
                        >
                          <StudioPicture
                            src={c.image}
                            alt={c.name}
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-overlay/75 to-transparent" />
                          <span className="absolute bottom-3 left-3 right-3 font-display text-[20px] leading-tight text-paper">
                            {c.name.replace(" Photography", "")}
                          </span>
                          {q.category === c.name && (
                            <Check
                              className="absolute right-3 top-3 bg-bronze p-1 text-paper"
                              size={22}
                            />
                          )}
                        </Button>
                      ))}
                  </div>
                </Step>
              )}
              {step === 1 && (
                <Step title="Choose a package" focusHeadingRef={shouldFocusHeading}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {groupPkgs.map((p) => {
                      const isSelected =
                        q.packageId === p.id ||
                        (!q.packageId && q.packageTier.toLowerCase() === p.tier.toLowerCase());
                      return (
                        <Button
                          variant="ghost"
                          aria-pressed={isSelected}
                          key={p.id}
                          onClick={() => {
                            startQuote();
                            const nextIncludedDays = getPackageIncludedDays(p);
                            const nextIncludedSet = new Set(getPackageIncludedAddOns(p));
                            setSaved(false);
                            setNotice("");
                            setDurationRaw(String(nextIncludedDays));
                            setQ((prev) => ({
                              ...prev,
                              packageId: p.id,
                              packageTier: p.tier,
                              packagePrice: p.price,
                              includedDays: nextIncludedDays,
                              durationDays: nextIncludedDays,
                              addOns: prev.addOns.filter((selected) => {
                                const catalogItem = addOns.find((a) => a.name === selected.name);
                                return catalogItem ? !nextIncludedSet.has(catalogItem.id) : true;
                              }),
                            }));
                            window.__lovableEvents?.track?.("project.package_selected", {
                              package_id: p.id,
                              tier: p.tier,
                              group: groupFor(q.category),
                            });
                          }}
                          className={cn(
                            "block h-auto min-w-0 whitespace-normal rounded-none border p-5 text-left transition-colors sm:p-6",
                            isSelected
                              ? "border-bronze bg-card"
                              : "border-border hover:border-foreground/40",
                          )}
                        >
                          <div className="flex items-baseline justify-between">
                            <span className="text-heading-card font-display">{p.tier}</span>
                            {isSelected && <Check size={18} className="text-bronze" />}
                          </div>
                          <p className="mt-2 font-display text-[28px]">{formatINR(p.price)}</p>
                          <p className="mt-2 text-sm text-muted-foreground">
                            {p.description || p.features.slice(0, 3).join(" · ")}
                          </p>
                        </Button>
                      );
                    })}

                    <Button
                      variant="ghost"
                      aria-pressed={q.packageTier === "Custom"}
                      onClick={() => {
                        startQuote();
                        setSaved(false);
                        setNotice("");
                        setDurationRaw("1");
                        setQ((prev) => ({
                          ...prev,
                          packageId: undefined,
                          packageTier: "Custom",
                          packagePrice: 0,
                          includedDays: 1,
                          durationDays: 1,
                        }));
                        window.__lovableEvents?.track?.("project.package_selected", {
                          tier: "Custom",
                          group: groupFor(q.category),
                        });
                      }}
                      className={cn(
                        "block h-auto min-w-0 whitespace-normal rounded-none border p-5 text-left transition-colors sm:p-6",
                        q.packageTier === "Custom"
                          ? "border-bronze bg-card"
                          : "border-border hover:border-foreground/40",
                      )}
                    >
                      <div className="flex items-baseline justify-between">
                        <span className="text-heading-card font-display">Custom</span>
                        {q.packageTier === "Custom" && <Check size={18} className="text-bronze" />}
                      </div>
                      <p className="mt-2 font-display text-[28px]">From {formatINR(CUSTOM_BASE)}</p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        Build it your way — we'll tailor coverage after a call.
                      </p>
                    </Button>
                  </div>
                </Step>
              )}
              {step === 2 && (
                <Step
                  title="Anything extra?"
                  hint="Optional — choose as many as you like."
                  focusHeadingRef={shouldFocusHeading}
                >
                  <div className="divide-y divide-border border-y border-border">
                    {addOns
                      .filter((a) => a.active)
                      .map((a) => {
                        const isIncluded = includedAddOnSet.has(a.id);
                        const on = !isIncluded && effectiveAddOns.some((x) => x.name === a.name);
                        const addOnId = `quote-addon-${a.id}`;
                        return (
                          <label
                            key={a.id}
                            htmlFor={addOnId}
                            className={cn(
                              "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 py-5 sm:grid-cols-[auto_minmax(0,1fr)_auto]",
                              isIncluded ? "cursor-default opacity-75" : "cursor-pointer",
                            )}
                          >
                            <input
                              id={addOnId}
                              aria-label={isIncluded ? `${a.name} (Included in package)` : a.name}
                              type="checkbox"
                              checked={isIncluded || on}
                              disabled={isIncluded}
                              onChange={() => toggleAddOn(a)}
                              className="size-5 shrink-0 accent-bronze disabled:cursor-not-allowed"
                            />
                            <span className="min-w-0">
                              <span className="block">{a.name}</span>
                              <span className="text-sm text-muted-foreground">{a.description}</span>
                            </span>
                            {isIncluded ? (
                              <span className="col-start-2 inline-flex w-fit items-center border border-bronze/40 bg-bronze/10 px-2.5 py-0.5 text-xs font-medium uppercase tracking-[0.14em] text-bronze sm:col-start-3">
                                Included
                              </span>
                            ) : (
                              <span className="col-start-2 font-display text-[20px] sm:col-start-3">
                                + {formatINR(a.price)}
                              </span>
                            )}
                          </label>
                        );
                      })}
                  </div>
                </Step>
              )}
              {step === 3 && (
                <Step title="Tell us about the event" focusHeadingRef={shouldFocusHeading}>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <FormField label="Event date" err={errors.eventDate}>
                      {(a11y) => (
                        <input
                          {...a11y}
                          type="date"
                          min={todayIsoDate()}
                          className={field}
                          value={q.eventDate}
                          onChange={(e) => up("eventDate", e.target.value)}
                        />
                      )}
                    </FormField>
                    <FormField
                      label="Duration (days)"
                      err={errors.durationDays}
                      hint={`Includes ${includedDays} ${includedDays === 1 ? "day" : "days"}. Extra days are charged separately.`}
                    >
                      {(a11y) => (
                        <input
                          {...a11y}
                          type="number"
                          min={1}
                          max={10}
                          className={field}
                          value={durationRaw}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setDurationRaw(raw);
                            up("durationDays", raw.trim() === "" ? Number.NaN : Number(raw));
                          }}
                        />
                      )}
                    </FormField>
                  </div>
                  <FormField label="Location / venue" err={errors.location}>
                    {(a11y) => (
                      <input
                        {...a11y}
                        className={field}
                        value={q.location}
                        onChange={(e) => up("location", e.target.value)}
                        placeholder="e.g. Taj Lake Palace, Udaipur"
                      />
                    )}
                  </FormField>
                  <FormField label="Additional notes">
                    {(a11y) => (
                      <textarea
                        {...a11y}
                        rows={4}
                        className={field}
                        value={q.notes}
                        maxLength={1000}
                        onChange={(e) => up("notes", e.target.value)}
                        placeholder="Guest count, rituals, special requests…"
                      />
                    )}
                  </FormField>
                </Step>
              )}
              {step === 4 && (
                <Step title="How can we reach you?" focusHeadingRef={shouldFocusHeading}>
                  <FormField label="Full name" err={errors.name}>
                    {(a11y) => (
                      <input
                        {...a11y}
                        className={field}
                        value={q.name}
                        maxLength={100}
                        onChange={(e) => up("name", e.target.value)}
                        autoComplete="name"
                      />
                    )}
                  </FormField>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <FormField label="Mobile number" err={errors.mobile}>
                      {(a11y) => (
                        <input
                          {...a11y}
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel"
                          maxLength={16}
                          className={field}
                          value={q.mobile}
                          onChange={(e) => up("mobile", e.target.value)}
                        />
                      )}
                    </FormField>
                    <FormField label="WhatsApp number" err={errors.whatsapp}>
                      {(a11y) => (
                        <input
                          {...a11y}
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel"
                          maxLength={16}
                          className={field}
                          value={q.whatsapp}
                          onChange={(e) => up("whatsapp", e.target.value)}
                        />
                      )}
                    </FormField>
                  </div>
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => up("whatsapp", q.mobile)}
                    className="min-h-12 px-0 text-xs uppercase tracking-[0.16em] text-bronze"
                  >
                    Same as mobile
                  </Button>
                  <FormField label="Email" err={errors.email}>
                    {(a11y) => (
                      <input
                        {...a11y}
                        type="email"
                        className={field}
                        value={q.email}
                        onChange={(e) => up("email", e.target.value)}
                        autoComplete="email"
                      />
                    )}
                  </FormField>
                </Step>
              )}
              {step === 5 && (
                <Step title="Your quotation summary" focusHeadingRef={shouldFocusHeading}>
                  <dl className="grid gap-px bg-border sm:grid-cols-2">
                    {[
                      ["Category", q.category],
                      ["Package", q.packageTier],
                      ["Add-ons", effectiveAddOns.map((a) => a.name).join(", ") || "None"],
                      ["Event date", formatEventDate(q.eventDate)],
                      ["Location", q.location],
                      ["Duration", `${q.durationDays} day(s)`],
                      ["Name", q.name],
                      ["Mobile", q.mobile],
                      ["WhatsApp", q.whatsapp],
                      ["Email", q.email],
                    ].map(([k, v]) => (
                      <div key={k} className="min-w-0 bg-background p-5">
                        <dt className="eyebrow text-muted-foreground">{k}</dt>
                        <dd className="mt-1 break-words [overflow-wrap:anywhere]">{v}</dd>
                      </div>
                    ))}
                    {q.notes && (
                      <div className="bg-background p-5 sm:col-span-2">
                        <dt className="eyebrow text-muted-foreground">Notes</dt>
                        <dd className="mt-1">{q.notes}</dd>
                      </div>
                    )}
                  </dl>
                  <div className="grid gap-3 pt-4 sm:flex sm:flex-wrap">
                    <a
                      href={waLink(buildWhatsAppMessage(full), studio.whatsapp)}
                      onClick={() =>
                        window.__lovableEvents?.track?.("project.whatsapp_inquiry_clicked", {
                          source: "quote",
                        })
                      }
                      target="_blank"
                      rel="noreferrer"
                      className={btn("bronze")}
                    >
                      <MessageCircle size={16} />
                      Send on WhatsApp
                    </a>
                    <button
                      type="button"
                      className={btn("outline")}
                      disabled={busy || saved}
                      onClick={sendInquiry}
                    >
                      <Mail size={16} />
                      {busy ? "Saving…" : saved ? "Inquiry saved" : "Send inquiry"}
                    </button>
                  </div>
                  {notice && (
                    <p
                      role="status"
                      className="border border-border bg-card p-4 text-sm text-muted-foreground"
                    >
                      {notice}
                    </p>
                  )}
                </Step>
              )}
            </motion.div>
          </AnimatePresence>
          {errors.step && <p className="mt-4 text-sm text-destructive">{errors.step}</p>}
          <div className="sticky bottom-0 z-20 mt-8 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 border-t border-border bg-background py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:static sm:flex sm:justify-between">
            <Button
              variant="ghost"
              disabled={step === 0}
              onClick={() => {
                setErrors({});
                shouldFocusHeading.current = true;
                setStep((s) => s - 1);
              }}
              className="min-h-12 px-2 text-[13px] uppercase disabled:opacity-30"
            >
              <ChevronLeft size={16} />
              Back
            </Button>
            {step < steps.length - 1 && (
              <Button
                onClick={next}
                className={cn(
                  btn("solid"),
                  "h-auto min-h-12 whitespace-normal px-3 tracking-normal sm:px-7",
                )}
              >
                {step === 4 ? "Review quotation" : "Continue"}
              </Button>
            )}
          </div>
        </div>

        <aside className="min-w-0 lg:col-span-4">
          <div className="sticky top-28 border border-border bg-card p-6 lg:p-8">
            <p className="eyebrow text-muted-foreground">Estimate</p>
            <p className="mt-3 font-display text-[48px] leading-none">{formatINR(calc.total)}</p>
            <div className="hairline my-6" />
            <ul className="space-y-3 text-sm">
              <Row
                k={`${q.packageTier || "Package"}${q.category ? ` · ${groupFor(q.category)}` : ""}`}
                v={calc.base}
              />
              {calc.extraDays > 0 && (
                <Row k={`Extra days × ${calc.extraDays}`} v={calc.extraDaysCost} />
              )}
              {effectiveAddOns.map((a) => (
                <Row key={a.name} k={a.name} v={a.price} />
              ))}
            </ul>
            <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
              This is an estimate only. The final price is subject to studio confirmation based on
              dates, travel and requirements.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}

function Step({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  focusHeadingRef?: React.MutableRefObject<boolean>;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-5">
      <h2
        tabIndex={-1}
        className="text-heading-card font-display outline-none focus-visible:ring-2 focus-visible:ring-bronze/50"
      >
        {title}
      </h2>
      {hint && <p className="-mt-3 text-sm text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}
function Row({ k, v }: { k: string; v: number }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-4">
      <span className="min-w-0 break-words text-muted-foreground">{k}</span>
      <span className="shrink-0">{formatINR(v)}</span>
    </li>
  );
}
