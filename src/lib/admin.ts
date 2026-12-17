import type { QueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { getSafeUser, supabase } from "@/integrations/supabase/studioClient";

export const ADMIN_DENIED_MESSAGE = "This account does not have admin access.";

const ADMIN_ROLE_STALE_MS = 5 * 60_000;
const ADMIN_ROLE_GC_MS = 10 * 60_000;

export const adminRoleQueryKey = (userId: string) => ["admin-role", userId] as const;
export const authenticatedAdminQueryKey = ["authenticated-admin"] as const;

async function fetchIsAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  if (error) {
    throw error;
  }
  return Boolean(data);
}

/**
 * Checks whether a signed-in user belongs to the studio administrators list (`user_roles`).
 * When a TanStack `QueryClient` is provided, the result is cached across admin route transitions.
 */
export async function isAdmin(userId: string, queryClient?: QueryClient): Promise<boolean> {
  if (!userId) return false;
  if (!queryClient) {
    try {
      return await fetchIsAdmin(userId);
    } catch {
      return false;
    }
  }

  try {
    return await queryClient.ensureQueryData({
      queryKey: adminRoleQueryKey(userId),
      queryFn: () => fetchIsAdmin(userId),
      staleTime: ADMIN_ROLE_STALE_MS,
      gcTime: ADMIN_ROLE_GC_MS,
    });
  } catch {
    queryClient.removeQueries({ queryKey: adminRoleQueryKey(userId) });
    return false;
  }
}

export async function getVerifiedAdminUser(
  queryClient: QueryClient,
): Promise<{ user: User | null; isAdmin: boolean }> {
  const result = await queryClient.ensureQueryData({
    queryKey: authenticatedAdminQueryKey,
    queryFn: async () => {
      const user = await getSafeUser();
      if (!user) {
        return { user: null, isAdmin: false };
      }
      const allowed = await isAdmin(user.id, queryClient);
      return { user, isAdmin: allowed };
    },
    staleTime: ADMIN_ROLE_STALE_MS,
    gcTime: ADMIN_ROLE_GC_MS,
  });

  if (!result.user || !result.isAdmin) {
    clearAdminCache(queryClient);
  }

  return result;
}

export function clearAdminCache(queryClient?: QueryClient): void {
  if (!queryClient) return;
  queryClient.removeQueries({ queryKey: authenticatedAdminQueryKey });
  queryClient.removeQueries({ queryKey: ["admin-role"] });
}
