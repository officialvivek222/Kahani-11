import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { StudioDetailsContext, studio } from "@/config/studio";
import { StudioContentContext } from "@/lib/studio-content-context";
import { addOns, categories, packages, portfolio, testimonials } from "@/data/mock";
import { Route as QuoteRoute } from "@/routes/quote";
import { Route as ContactRoute } from "@/routes/contact";
import { Route as AboutRoute } from "@/routes/about";
import { Route as RootRoute } from "@/routes/__root";
import { Footer } from "@/components/site/Footer";
import { Navbar } from "@/components/site/Navbar";
import { PackageCard } from "@/components/site/PackageCard";
import { AUTH_STORAGE_KEY, getStoredSessionState } from "@/integrations/supabase/studioClient";
import { shortId } from "@/lib/utils";

beforeAll(() => {
  if (typeof window !== "undefined" && !("IntersectionObserver" in window)) {
    class MockIntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    Object.defineProperty(window, "IntersectionObserver", {
      writable: true,
      value: MockIntersectionObserver,
    });
  }
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

function renderAtPath(Component: React.ComponentType, path: string, studioOverride = studio) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const rootRoute = createRootRoute({
    component: () => (
      <QueryClientProvider client={queryClient}>
        <StudioDetailsContext.Provider value={studioOverride}>
          <StudioContentContext.Provider
            value={{ categories, portfolio, packages, addOns, testimonials }}
          >
            <Navbar />
            <main>
              <Component />
            </main>
            <Footer />
          </StudioContentContext.Provider>
        </StudioDetailsContext.Provider>
      </QueryClientProvider>
    ),
  });
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => null,
  });
  const targetRoute = createRoute({
    getParentRoute: () => rootRoute,
    path,
    component: () => null,
  });
  const routeTree = rootRoute.addChildren([indexRoute, targetRoute]);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return render(<RouterProvider router={router} />);
}

describe("Quote wizard end-to-end UI flow & validations", () => {
  it("handles Wedding Basic/Premium/Luxury extra days, included add-ons, validations, accessibility and en-IN dates", async () => {
    Element.prototype.scrollIntoView = vi.fn();

    const QuoteComp = QuoteRoute.options.component!;
    const queryClient = new QueryClient();
    const rootRoute = createRootRoute({
      component: () => (
        <QueryClientProvider client={queryClient}>
          <StudioDetailsContext.Provider value={studio}>
            <StudioContentContext.Provider
              value={{ categories, portfolio, packages, addOns, testimonials }}
            >
              <QuoteComp />
            </StudioContentContext.Provider>
          </StudioDetailsContext.Provider>
        </QueryClientProvider>
      ),
    });
    const quoteTestRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/quote",
      validateSearch: () => ({}),
      component: () => null,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([quoteTestRoute]),
      history: createMemoryHistory({ initialEntries: ["/quote"] }),
    });
    render(<RouterProvider router={router} />);

    // Step 0: Select Wedding Photography
    const weddingBtn = await screen.findByRole("button", { name: /^Wedding Photography/i });
    fireEvent.click(weddingBtn);
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Step 1: Select Premium (₹1,62,000, includes 2 days + Cinematography + Premium Album)
    const premiumBtn = await screen.findByRole("button", { name: /Premium/i }, { timeout: 3000 });
    fireEvent.click(premiumBtn);
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Step 2: Check Cinematography & Premium Album are disabled + show "Included"
    await screen.findByText("Anything extra?", {}, { timeout: 3000 });
    const cinemaBox = screen.getByLabelText(
      "Cinematography (Included in package)",
    ) as HTMLInputElement;
    const albumBox = screen.getByLabelText(
      "Premium Album (Included in package)",
    ) as HTMLInputElement;
    const droneBox = screen.getByLabelText("Drone Photography") as HTMLInputElement;
    expect(cinemaBox.disabled).toBe(true);
    expect(albumBox.disabled).toBe(true);
    expect(droneBox.disabled).toBe(false);
    expect(screen.getAllByText("Included").length).toBeGreaterThanOrEqual(2);

    // Select optional Drone Photography (+ ₹18,000 -> ₹1,80,000)
    fireEvent.click(droneBox);
    expect(screen.getAllByText("₹1,80,000").length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Step 3: Event step pre-filled with 2 days, hint shows, NO extra days charge
    const durationInput = (await screen.findByLabelText(
      "Duration (days)",
      {},
      { timeout: 3000 },
    )) as HTMLInputElement;
    expect(durationInput.value).toBe("2");
    expect(
      screen.getByText("Includes 2 days. Extra days are charged separately."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Extra days ×/i)).not.toBeInTheDocument();

    // Change duration to 3 -> Extra days × 1 = ₹56,700 -> total ₹2,36,700
    fireEvent.change(durationInput, { target: { value: "3" } });
    expect(screen.getByText(/Extra days × 1/i)).toBeInTheDocument();
    expect(screen.getByText("₹56,700")).toBeInTheDocument();
    expect(screen.getAllByText("₹2,36,700").length).toBeGreaterThanOrEqual(1);

    // Clear duration -> error "Please enter the number of days" (not NaN), empty date -> "Please choose your event date"
    fireEvent.change(durationInput, { target: { value: "" } });
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(await screen.findByText("Please choose your event date")).toBeInTheDocument();
    expect(screen.getByText("Please enter the number of days")).toBeInTheDocument();

    // Accessibility check: aria-invalid + aria-describedby
    const dateInput = screen.getByLabelText("Event date") as HTMLInputElement;
    expect(dateInput.getAttribute("aria-invalid")).toBe("true");
    expect(dateInput.getAttribute("aria-describedby")).toBeTruthy();

    // Past date error + invalid duration limits
    fireEvent.change(dateInput, { target: { value: "2020-01-01" } });
    fireEvent.change(durationInput, { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(await screen.findByText("Event date cannot be in the past")).toBeInTheDocument();
    expect(screen.getByText("Duration must be at least 1 day")).toBeInTheDocument();

    fireEvent.change(durationInput, { target: { value: "11" } });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(await screen.findByText("Duration can be up to 10 days")).toBeInTheDocument();

    // Go back twice to Package step, switch to Luxury -> strips Drone, sets 3 included days
    fireEvent.click(screen.getByRole("button", { name: /Back/i }));
    await screen.findByText("Anything extra?", {}, { timeout: 3000 });
    fireEvent.click(screen.getByRole("button", { name: /Back/i }));
    await screen.findByText("Choose a package", {}, { timeout: 3000 });
    fireEvent.click(screen.getByRole("button", { name: /Luxury/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    await screen.findByText("Anything extra?", {}, { timeout: 3000 });
    const droneLuxuryBox = screen.getByLabelText(
      "Drone Photography (Included in package)",
    ) as HTMLInputElement;
    expect(droneLuxuryBox.disabled).toBe(true);
    expect(screen.getAllByText("₹2,72,000").length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Fill Event step cleanly and proceed to Details
    const luxuryDuration = (await screen.findByLabelText(
      "Duration (days)",
      {},
      { timeout: 3000 },
    )) as HTMLInputElement;
    expect(luxuryDuration.value).toBe("3");
    expect(
      screen.getByText("Includes 3 days. Extra days are charged separately."),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Event date"), { target: { value: "2027-03-15" } });
    fireEvent.change(screen.getByLabelText("Location / venue"), { target: { value: "Udaipur" } });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Step 4: Details validation (name, mobile 1111111111, +91 stripping)
    const nameInput = await screen.findByLabelText("Full name", {}, { timeout: 3000 });
    await waitFor(
      () => {
        expect(document.activeElement).toBe(
          screen.getByRole("heading", { name: "How can we reach you?" }),
        );
      },
      { timeout: 3000 },
    );
    const mobileInput = screen.getByLabelText("Mobile number") as HTMLInputElement;
    const whatsappInput = screen.getByLabelText("WhatsApp number") as HTMLInputElement;
    expect(mobileInput.type).toBe("tel");
    expect(mobileInput.inputMode).toBe("numeric");
    expect(mobileInput.maxLength).toBe(16);

    fireEvent.change(nameInput, { target: { value: "A" } });
    fireEvent.change(mobileInput, { target: { value: "1111111111" } });
    fireEvent.change(whatsappInput, { target: { value: "1111111111" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Review quotation/i }));

    expect(await screen.findByText("Please enter your full name")).toBeInTheDocument();
    expect(screen.getAllByText("Enter a valid 10-digit mobile number").length).toBe(2);

    // Fix inputs with +91 prefix & spaces -> strips prefix & proceeds to Summary with "15 Mar 2027"
    fireEvent.change(nameInput, { target: { value: "Rohan Sharma" } });
    fireEvent.change(mobileInput, { target: { value: "+91 98765 43210" } });
    fireEvent.change(whatsappInput, { target: { value: "91 87654 32109" } });
    fireEvent.click(screen.getByRole("button", { name: /Review quotation/i }));

    await screen.findByText("Your quotation summary", {}, { timeout: 3000 });
    expect(screen.getByText("15 Mar 2027")).toBeInTheDocument();
    expect(screen.getByText("9876543210")).toBeInTheDocument();
    expect(screen.getByText("8765432109")).toBeInTheDocument();
  }, 15000);
});

describe("Content, accessibility, storage & route title guards", () => {
  it("renders foundedCity and foundedYear cleanly on About page and Bhadgaon directions fallback on Contact", async () => {
    const CompAbout = AboutRoute.options.component!;
    renderAtPath(CompAbout, "/about", {
      ...studio,
      foundedCity: "Bhadgaon",
      foundedYear: 2014,
    });
    expect(await screen.findByText(/Founded in Bhadgaon in 2014/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Studio login" })).toHaveAttribute("rel", "nofollow");
    cleanup();

    renderAtPath(CompAbout, "/about", {
      ...studio,
      foundedCity: "",
      foundedYear: "",
    });
    expect(
      await screen.findByText(/Kahani Studio is a small team of photographers/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Founded in/)).not.toBeInTheDocument();
    cleanup();

    const CompContact = ContactRoute.options.component!;
    renderAtPath(CompContact, "/contact", { ...studio, address: "", city: "Bhadgaon" });
    const dirLink = await screen.findByRole("link", { name: /Get directions/i });
    expect(dirLink).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=Bhadgaon",
    );
    const phoneInput = screen.getByLabelText("Phone") as HTMLInputElement;
    expect(phoneInput.type).toBe("tel");
    expect(phoneInput.inputMode).toBe("numeric");
    expect(phoneInput.maxLength).toBe(16);
    fireEvent.change(phoneInput, { target: { value: "1111111111" } });
    fireEvent.click(screen.getByRole("button", { name: /Send inquiry/i }));
    expect(await screen.findByText("Enter a valid 10-digit mobile number")).toBeInTheDocument();
  });

  it("only displays Most loved badge when package popular === true and formats short IDs", () => {
    expect(shortId("550e8400-e29b-41d4-a716-446655440000")).toBe("550E8400");

    const Comp = () => (
      <div>
        <PackageCard
          pkg={{
            id: "w-prem",
            group: "Wedding",
            tier: "Premium",
            price: 162000,
            description: "Desc",
            features: ["2 days"],
            active: true,
          }}
        />
      </div>
    );
    renderAtPath(Comp, "/packages");
    expect(screen.queryByText("Most loved")).not.toBeInTheDocument();
  });

  it("handles expired/stale kahani-auth-token quietly without network calls", () => {
    localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({ access_token: "expired", refresh_token: "bad", expires_at: 1000 }),
    );
    expect(getStoredSessionState()).toBe("expired");

    localStorage.setItem(AUTH_STORAGE_KEY, "{not-valid-json");
    expect(getStoredSessionState()).toBe("none");
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it("sets Page not found - Kahani Studio title in root head on unknown routes", async () => {
    const headRes = await RootRoute.options.head!({
      matches: [{ id: "__root__", globalNotFound: true }] as never,
      match: { id: "__root__", globalNotFound: true } as never,
      params: {},
    });
    expect(headRes.meta).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ title: "Page not found - Kahani Studio" }),
        expect.objectContaining({ name: "robots", content: "noindex" }),
      ]),
    );
  });
});
