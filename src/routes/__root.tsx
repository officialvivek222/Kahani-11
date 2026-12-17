import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { useLocation } from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { StudioContentProvider, publicContentOptions } from "@/lib/studio-content";
import { images } from "@/lib/images";
import { getStoredSessionState, supabase } from "@/integrations/supabase/studioClient";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { themeScript } from "@/lib/theme";

function NotFoundComponent() {
  useEffect(() => {
    document.title = "Page not found - Kahani Studio";
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

function LoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground">
      <div className="flex flex-col items-center gap-4 animate-pulse">
        <img
          src={images.logoDark}
          alt="Kahani Studio"
          width={180}
          height={63}
          className="h-11 w-auto object-contain dark:hidden"
        />
        <img
          src={images.logo}
          alt="Kahani Studio"
          width={180}
          height={63}
          className="hidden h-11 w-auto object-contain dark:block"
        />
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(publicContentOptions);
  },
  head: ({ matches, match }) => {
    const isNotFound =
      matches.length <= 1 ||
      Boolean((match as { globalNotFound?: boolean }).globalNotFound) ||
      matches.some((m) => (m as { status?: string }).status === "notFound");
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        ...(isNotFound ? [{ title: "Page not found - Kahani Studio" }] : []),
        ...(isNotFound ? [{ name: "robots", content: "noindex" }] : []),
        {
          name: "description",
          content: "Wedding, pre-wedding, portrait and event photography & cinematography studio.",
        },
        { name: "author", content: "Kahani Studio" },
        { property: "og:title", content: "Kahani Studio — Every Picture Has a Story" },
        {
          property: "og:description",
          content: "Wedding, pre-wedding, portrait and event photography & cinematography studio.",
        },
        { property: "og:type", content: "website" },
        { property: "og:image", content: "https://kahanistudio.in/og-image.jpg" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: "https://kahanistudio.in/og-image.jpg" },
      ],
      links: [
        { rel: "preload", as: "image", href: images.hero, type: "image/webp" },
        { rel: "icon", href: "/favicon.ico", sizes: "any" },
        { rel: "icon", href: "/favicon.png", type: "image/png" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=DM+Sans:wght@400;500&family=Playfair+Display:ital@1&display=swap",
        },
      ],
      scripts: [
        {
          children: themeScript,
        },
      ],
    };
  },
  component: RootComponent,
  pendingComponent: LoadingScreen,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { pathname } = useLocation();
  const isAdmin = pathname.startsWith("/admin");
  const isAuthSurface = isAdmin || pathname === "/auth" || pathname === "/reset-password";
  const router = useRouter();
  useEffect(() => {
    if (!isAuthSurface && getStoredSessionState() !== "valid") return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) return;
      if (event === "SIGNED_OUT") queryClient.clear();
      void router.invalidate();
      if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
    });
    return () => subscription.unsubscribe();
  }, [isAuthSurface, router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <HeadContent />
      <StudioContentProvider>
        {!isAdmin && <Navbar />}
        <main>
          <Outlet />
        </main>
        {!isAdmin && <Footer />}
        <Toaster position="top-center" />
      </StudioContentProvider>
    </QueryClientProvider>
  );
}
