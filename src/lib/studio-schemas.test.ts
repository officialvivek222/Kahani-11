import { describe, expect, it } from "vitest";
import {
  contactInquirySchema,
  durationDaysSchema,
  eventDateSchema,
  quoteInquirySchema,
  contentSchemas,
  indianMobileSchema,
  settingsSchema,
  getMapSrc,
} from "./studio-schemas";
import { groupFor, calculateQuote, getPackageIncludedDays } from "./quote";
describe("Saved studio inquiries", () => {
  it("validates contact details before storage", () => {
    expect(
      contactInquirySchema.safeParse({
        name: "Client",
        phone: "+91 90000 00001",
        email: "invalid",
        category: "Wedding",
        message: "Event inquiry",
      }).success,
    ).toBe(false);
  });
  it("requires full event details for quotes", () => {
    expect(
      quoteInquirySchema.safeParse({ category: "Wedding Photography", packageTier: "Premium" })
        .success,
    ).toBe(false);
  });
  it("defaults package includedDays to 1, reads non-Wedding feature day count, and enforces add-on rules", () => {
    const parsed = contentSchemas.packages.safeParse({
      id: "p",
      group: "Wedding",
      tier: "Basic",
      price: 50000,
      description: "Test",
      features: [],
      active: true,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.includedDays).toBe(1);
      expect(parsed.data.includedAddOns).toEqual([]);
    }
    expect(
      getPackageIncludedDays({
        id: "custom-event-1",
        group: "Events",
        tier: "Gold",
        features: ["2 photographers", "2 days full event coverage"],
      }),
    ).toBe(2);
    expect(
      getPackageIncludedDays({
        id: "custom-event-2",
        group: "Events",
        tier: "Silver",
        features: ["4 hours coverage"],
      }),
    ).toBe(1);
    expect(
      contentSchemas.addOns.safeParse({
        id: "a1",
        name: "Drone",
        price: 10000,
        description: "abc",
        active: true,
      }).success,
    ).toBe(false);
    expect(
      contentSchemas.addOns.safeParse({
        id: "a1",
        name: "Dr",
        price: 10000,
        description: "Valid description",
        active: true,
      }).success,
    ).toBe(false);
    expect(
      contentSchemas.addOns.safeParse({
        id: "a1",
        name: "Drone",
        price: 0,
        description: "Valid description",
        active: true,
      }).success,
    ).toBe(false);
  });
  it("rejects invalid package prices", () => {
    expect(
      contentSchemas.packages.safeParse({
        id: "p",
        group: "Wedding",
        tier: "Basic",
        price: -1,
        description: "",
        features: [],
        active: true,
      }).success,
    ).toBe(false);
  });
  it("accepts locations up to 120 characters matching the quote form", () => {
    const validQuote = {
      category: "Wedding Photography",
      packageTier: "Premium",
      packagePrice: 162000,
      addOns: [{ name: "Drone Photography", price: 18000 }],
      durationDays: 1,
      eventDate: "2027-02-14",
      location:
        "Grand Ballroom, The Taj Mahal Palace & Tower Hotel, Apollo Bunder, Colaba, Mumbai, Maharashtra 400001 (115 chars)",
      notes: "",
      name: "Client Name",
      mobile: "+919876543210",
      whatsapp: "+919876543210",
      email: "client@example.com",
    };
    expect(quoteInquirySchema.safeParse(validQuote).success).toBe(true);
  });
  it("rejects empty and past event dates with friendly messages", () => {
    const emptyRes = eventDateSchema.safeParse("");
    expect(emptyRes.success).toBe(false);
    if (!emptyRes.success) {
      expect(emptyRes.error.issues[0]?.message).toBe("Please choose your event date");
    }
    const pastRes = eventDateSchema.safeParse("2020-01-01");
    expect(pastRes.success).toBe(false);
    if (!pastRes.success) {
      expect(pastRes.error.issues[0]?.message).toBe("Event date cannot be in the past");
    }
  });
  it("validates durationDays with custom friendly messages", () => {
    const nanRes = durationDaysSchema.safeParse(Number.NaN);
    expect(nanRes.success).toBe(false);
    if (!nanRes.success)
      expect(nanRes.error.issues[0]?.message).toBe("Please enter the number of days");

    const minRes = durationDaysSchema.safeParse(0);
    expect(minRes.success).toBe(false);
    if (!minRes.success)
      expect(minRes.error.issues[0]?.message).toBe("Duration must be at least 1 day");

    const maxRes = durationDaysSchema.safeParse(11);
    expect(maxRes.success).toBe(false);
    if (!maxRes.success)
      expect(maxRes.error.issues[0]?.message).toBe("Duration can be up to 10 days");
  });
  it("validates Indian mobile numbers and strips +91/91 prefixes and spaces", () => {
    expect(indianMobileSchema.safeParse("1111111111").success).toBe(false);
    expect(indianMobileSchema.safeParse("5876543210").success).toBe(false);
    const bad = indianMobileSchema.safeParse("1111111111");
    if (!bad.success) {
      expect(bad.error.issues[0]?.message).toBe("Enter a valid 10-digit mobile number");
    }
    const withCode = indianMobileSchema.safeParse("+91 98765 43210");
    expect(withCode.success).toBe(true);
    if (withCode.success) expect(withCode.data).toBe("9876543210");

    const with91 = indianMobileSchema.safeParse("91 8765432109");
    expect(with91.success).toBe(true);
    if (with91.success) expect(with91.data).toBe("8765432109");
  });
  it("rejects past event dates for quote inquiries", () => {
    const quote = {
      category: "Wedding Photography",
      packageTier: "Premium",
      packagePrice: 162000,
      addOns: [],
      durationDays: 1,
      eventDate: "2020-01-01",
      location: "Mumbai",
      notes: "",
      name: "Client Name",
      mobile: "+919876543210",
      whatsapp: "+919876543210",
      email: "client@example.com",
    };
    expect(quoteInquirySchema.safeParse(quote).success).toBe(false);
  });
  it("keeps server and client quote calculations consistent", () => {
    expect(groupFor("Wedding Photography")).toBe("Wedding");
    expect(
      calculateQuote({
        packageTier: "Premium",
        packagePrice: 162000,
        addOns: [{ name: "Drone Photography", price: 18000 }],
        durationDays: 1,
      }).total,
    ).toBe(180000);
  });

  it("validates settingsSchema rules, strips social tracking params, and rejects invalid URLs", () => {
    const valid = {
      name: "Kahani Studio",
      logoUrl: "",
      foundedCity: "Bhadgaon",
      foundedYear: "2014",
      phone: "+91 86004 54430",
      whatsapp: "918600454430",
      email: "info@kahanistudio.in",
      address: "14 Linking Road, Bandra, Mumbai",
      instagram: "https://www.instagram.com/kahani_photography_/?bqrl=123&igsh=abc&utm_source=ig",
      youtube: "https://youtube.com/@kahanistudio?si=xyz",
      mapEmbed: '<iframe src="https://www.google.com/maps/embed?pb=123"></iframe>',
    };
    const parsed = settingsSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.instagram).toBe("https://www.instagram.com/kahani_photography_/");
      expect(parsed.data.youtube).toBe("https://youtube.com/@kahanistudio");
    }
    // mapEmbed omitted is also valid
    const { mapEmbed: _, ...withoutMap } = valid;
    expect(settingsSchema.safeParse(withoutMap).success).toBe(true);

    // Rejects short address, non-www instagram host, bad whatsapp format, share map link
    expect(settingsSchema.safeParse({ ...valid, address: "Short" }).success).toBe(false);
    expect(
      settingsSchema.safeParse({ ...valid, instagram: "https://instagram.com/kahani" }).success,
    ).toBe(false);
    expect(settingsSchema.safeParse({ ...valid, whatsapp: "8600454430" }).success).toBe(false);
    expect(
      settingsSchema.safeParse({ ...valid, mapEmbed: "https://maps.app.goo.gl/abcdef123" }).success,
    ).toBe(false);
  });

  it("extracts and validates google map embed URLs correctly with getMapSrc", () => {
    // Full iframe HTML
    const iframe =
      '<iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3771.4" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy"></iframe>';
    expect(getMapSrc(iframe)).toBe("https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3771.4");

    // Direct embed URL
    expect(getMapSrc("https://www.google.com/maps/embed?pb=!1m18!1m12!1m3")).toBe(
      "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3",
    );

    // Old-style maps output=embed
    expect(getMapSrc("https://maps.google.com/maps?q=Bandra&output=embed")).toBe(
      "https://maps.google.com/maps?q=Bandra&output=embed",
    );

    // Rejects share links
    expect(getMapSrc("https://maps.app.goo.gl/abcdef123")).toBeNull();
    expect(getMapSrc("https://goo.gl/maps/xyz")).toBeNull();

    // Rejects non-embed URLs and untrusted domains
    expect(getMapSrc("https://example.com/map")).toBeNull();
    expect(getMapSrc('<script>alert("xss")</script>')).toBeNull();
    expect(getMapSrc("")).toBeNull();
    expect(getMapSrc(null)).toBeNull();
    expect(getMapSrc(undefined)).toBeNull();
  });
});
