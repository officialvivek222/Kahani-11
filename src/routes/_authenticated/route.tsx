import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/studioClient";
import { ADMIN_DENIED_MESSAGE, clearAdminCache, getVerifiedAdminUser } from "@/lib/admin";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  head: () => ({
    meta: [{ name: "robots", content: "noindex, nofollow" }],
  }),
  beforeLoad: async ({ context }) => {
    const { user, isAdmin: allowed } = await getVerifiedAdminUser(context.queryClient);
    if (!user) {
      throw redirect({ to: "/auth" });
    }
    if (!allowed) {
      clearAdminCache(context.queryClient);
      await supabase.auth.signOut().catch(() => {});
      throw redirect({
        to: "/auth",
        search: { error: ADMIN_DENIED_MESSAGE },
      });
    }
  },
  component: Outlet,
});
