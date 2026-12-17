import { describe, expect, it } from "vitest";
import {
  calculateQuote,
  buildWhatsAppMessage,
  CUSTOM_BASE,
  formatEventDate,
  getPackageIncludedAddOns,
  getPackageIncludedDays,
  groupFor,
  mapQuotationRow,
  mergeQuotationSave,
  omitQuotationUiFields,
} from "./quote";
import {
  cleanSocialUrl,
  formatWhatsAppDisplay,
  getStudioMapQuery,
  normalizeWhatsAppNumber,
  studio,
  studioFromSettings,
  waLink,
} from "@/config/studio";

describe("groupFor", () => {
  it("correctly groups wedding and cinematography", () => {
    expect(groupFor("Wedding Photography")).toBe("Wedding");
    expect(groupFor("Cinematography")).toBe("Wedding");
  });
  it("prioritizes pre-wedding over unanchored cinematography", () => {
    expect(groupFor("Pre-Wedding Photography")).toBe("Pre-Wedding");
    expect(groupFor("Pre-Wedding Cinematography")).toBe("Pre-Wedding");
  });
  it("correctly groups other categories", () => {
    expect(groupFor("Birthday Photography")).toBe("Birthday");
    expect(groupFor("Engagement Photography")).toBe("Engagement");
    expect(groupFor("Event Photography")).toBe("Events");
    expect(groupFor("Portrait Photography")).toBe("Other Services");
    expect(groupFor("Maternity Photography")).toBe("Other Services");
  });
});

describe("calculateQuote", () => {
  it("adds package price and add-ons for a single day", () => {
    const r = calculateQuote({
      packageTier: "Premium",
      packagePrice: 100000,
      addOns: [{ name: "Drone", price: 18000 }],
      durationDays: 1,
    });
    expect(r.total).toBe(118000);
  });
  it("charges 35% of package per extra day", () => {
    const r = calculateQuote({
      packageTier: "Basic",
      packagePrice: 100000,
      addOns: [],
      durationDays: 3,
    });
    expect(r.extraDaysCost).toBe(70000);
    expect(r.total).toBe(170000);
  });
  it("does not charge extra days when duration is within includedDays", () => {
    const premium = calculateQuote({
      packageTier: "Premium",
      packagePrice: 162000,
      includedDays: 2,
      addOns: [],
      durationDays: 2,
    });
    expect(premium.extraDays).toBe(0);
    expect(premium.extraDaysCost).toBe(0);
    expect(premium.total).toBe(162000);

    const premiumExtra = calculateQuote({
      packageTier: "Premium",
      packagePrice: 162000,
      includedDays: 2,
      addOns: [],
      durationDays: 3,
    });
    expect(premiumExtra.extraDays).toBe(1);
    expect(premiumExtra.extraDaysCost).toBe(56700);
    expect(premiumExtra.total).toBe(218700);

    const luxury = calculateQuote({
      packageTier: "Luxury",
      packagePrice: 272000,
      includedDays: 3,
      addOns: [],
      durationDays: 3,
    });
    expect(luxury.extraDays).toBe(0);
    expect(luxury.extraDaysCost).toBe(0);
    expect(luxury.total).toBe(272000);
  });
  it("resolves default package includedDays and includedAddOns safely", () => {
    expect(getPackageIncludedDays({ id: "wedding-basic", tier: "Basic" })).toBe(1);
    expect(getPackageIncludedDays({ id: "wedding-premium", tier: "Premium" })).toBe(2);
    expect(getPackageIncludedDays({ id: "wedding-luxury", tier: "Luxury" })).toBe(3);
    expect(getPackageIncludedDays({ tier: "Custom", includedDays: 5 })).toBe(1);
    expect(getPackageIncludedAddOns({ id: "wedding-premium", tier: "Premium" })).toEqual([
      "a2",
      "a5",
    ]);
    expect(getPackageIncludedAddOns({ id: "wedding-luxury", tier: "Luxury" })).toEqual([
      "a2",
      "a3",
      "a5",
    ]);
  });
  it("parses features days when includedDays is unset, clears non-wedding default add-ons, and counts Wedding Premium + 3 days", () => {
    const parsedDays = getPackageIncludedDays({
      id: "pre-wedding-premium",
      group: "Pre-Wedding",
      tier: "Premium",
      features: ["Full editing", "2 days coverage"],
    });
    expect(parsedDays).toBe(2);
    const parsedCalc = calculateQuote({
      packageTier: "Premium",
      packagePrice: 50000,
      includedDays: parsedDays,
      addOns: [],
      durationDays: 2,
    });
    expect(parsedCalc.extraDays).toBe(0);
    expect(parsedCalc.extraDaysCost).toBe(0);

    expect(
      getPackageIncludedAddOns({
        id: "engagement-premium",
        group: "Engagement",
        tier: "Premium",
      }),
    ).toEqual([]);

    const wpDays = getPackageIncludedDays({
      id: "wedding-premium",
      group: "Wedding",
      tier: "Premium",
    });
    const wp3 = calculateQuote({
      packageTier: "Premium",
      packagePrice: 162000,
      includedDays: wpDays,
      addOns: [],
      durationDays: 3,
    });
    expect(wpDays).toBe(2);
    expect(wp3.extraDays).toBe(1);
    expect(wp3.extraDaysCost).toBe(56700);
  });
  it("uses custom base for custom packages", () => {
    expect(
      calculateQuote({ packageTier: "Custom", packagePrice: 0, addOns: [], durationDays: 1 }).total,
    ).toBe(CUSTOM_BASE);
  });
});

describe("buildWhatsAppMessage", () => {
  it("includes customer name and estimate disclaimer", () => {
    const m = buildWhatsAppMessage({
      category: "Wedding",
      packageTier: "Basic",
      packagePrice: 85000,
      addOns: [],
      durationDays: 1,
      eventDate: "2027-01-01",
      location: "Pune",
      notes: "",
      name: "Asha",
      mobile: "1",
      whatsapp: "1",
      email: "a@b.c",
    });
    expect(m).toContain("Asha");
    expect(m).toContain("1 Jan 2027");
    expect(m).toContain("subject to studio confirmation");
  });
  it("formats ISO dates in en-IN format cleanly", () => {
    expect(formatEventDate("2027-03-15")).toBe("15 Mar 2027");
  });
});

describe("waLink and WhatsApp number helpers", () => {
  it("normalizes 10-digit Indian numbers with 91 prefix", () => {
    expect(normalizeWhatsAppNumber("9820011223")).toBe("919820011223");
    expect(normalizeWhatsAppNumber("+91 98200 11223")).toBe("919820011223");
  });

  it("formats display numbers cleanly", () => {
    expect(formatWhatsAppDisplay("918600454430")).toBe("+91 86004 54430");
    expect(formatWhatsAppDisplay()).toBe("+91 86004 54430");
  });

  it("generates wa.me link with normalized country code and encoded message", () => {
    const link = waLink("Hello Studio", "9820011223");
    expect(link).toBe("https://wa.me/919820011223?text=Hello%20Studio");
  });

  it("strips tracking query params from social URLs and falls back address to city", () => {
    expect(
      cleanSocialUrl("https://www.instagram.com/kahani_photography_?bqrl=Mno1OWY1eDRmMXZw"),
    ).toBe("https://www.instagram.com/kahani_photography_");
    expect(cleanSocialUrl("https://youtube.com/@newbhagvabandbhadagaon?si=MBh8smlpTfyMOxUN")).toBe(
      "https://youtube.com/@newbhagvabandbhadagaon",
    );

    const parsed = studioFromSettings({
      address: "",
      city: "Bhadgaon",
      instagram: "https://www.instagram.com/kahani_photography_/?bqrl=abc",
      youtube: "https://youtube.com/@newbhagvabandbhadagaon?si=xyz",
    });
    expect(parsed.social.instagram).toBe("https://www.instagram.com/kahani_photography_/");
    expect(parsed.social.youtube).toBe("https://youtube.com/@newbhagvabandbhadagaon");
    expect(getStudioMapQuery(parsed)).toBe("Bhadgaon");
    expect(
      getStudioMapQuery({ ...studio, address: "Main Road, Bhadgaon 424105", city: "Bhadgaon" }),
    ).toBe("Main Road, Bhadgaon 424105");
  });
});

describe("admin quotation save & row mapping helpers", () => {
  it("strips UI-only fields and preserves originalEstimate and addOns array across saves", () => {
    const dbAddOns = [{ name: "Drone Photography", price: 18000 }];
    const initialDbData = {
      name: "Asha",
      mobile: "9876543210",
      category: "Wedding Photography",
      packageTier: "Premium",
      packagePrice: 162000,
      addOns: dbAddOns,
      durationDays: 2,
      eventDate: "2027-03-15",
    };

    const stripped = omitQuotationUiFields({
      id: "q-123",
      customer: "Asha",
      packageName: "Wedding Photography · Premium",
      addOns: "Drone Photography",
      addOnsList: dbAddOns,
      createdAt: "2026-12-01T00:00:00Z",
      finalQuotation: 190000,
      internalNotes: "VIP client",
    });
    expect(stripped).toEqual({ finalQuotation: 190000, internalNotes: "VIP client" });

    // First save stores existing estimate (180000) in originalEstimate and keeps dbAddOns
    const first = mergeQuotationSave(
      initialDbData,
      180000,
      { addOns: "Overwritten string", finalQuotation: 190000, originalEstimate: 999 },
      "Sent",
    );
    expect(first.estimate).toBe(190000);
    expect(first.data["originalEstimate"]).toBe(180000);
    expect(first.data["addOns"]).toEqual(dbAddOns);

    // Second save keeps originalEstimate (180000) unchanged even though row estimate is now 190000
    const second = mergeQuotationSave(
      first.data,
      first.estimate,
      { finalQuotation: 175000 },
      "Sent",
    );
    expect(second.estimate).toBe(175000);
    expect(second.data["originalEstimate"]).toBe(180000);
    expect(second.data["addOns"]).toEqual(dbAddOns);

    // UI mapping exposes originalEstimate separately and still displays add-on names
    const mapped = mapQuotationRow({
      id: "q-123",
      estimate: second.estimate,
      status: "Sent",
      created_at: "2026-12-01T00:00:00Z",
      data: second.data,
    });
    expect(mapped.originalEstimate).toBe(180000);
    expect(mapped.finalQuotation).toBe(175000);
    expect(mapped.addOns).toBe("Drone Photography");
    expect(mapped.addOnsList).toEqual(dbAddOns);
  });
});
