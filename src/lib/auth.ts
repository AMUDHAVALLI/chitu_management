import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";

export type CurrentUser = { id: string; name: string; role: "owner" | "collector" };

/** The signed-in, active user, or a redirect to the login page. */
export const requireUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("name, role, active")
    .eq("id", auth.user.id)
    .maybeSingle();
  if (!profile?.active) redirect("/login?blocked=1");

  return { id: auth.user.id, name: profile.name, role: profile.role };
});

export async function requireOwner(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "owner") redirect("/groups");
  return user;
}
