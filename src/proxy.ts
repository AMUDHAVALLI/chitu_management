import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";

/** Refreshes the session and sends signed-out visitors to the login page. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl(), supabaseKey(), {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const open = 
    request.nextUrl.pathname === "/login" ||
    request.nextUrl.pathname.startsWith("/bill/") ||
    // Has its own secret; the timer cannot sign in.
    request.nextUrl.pathname === "/api/cron/reminders";
  if (!data && !open) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return response;
}

export const config = {
  // The install files must be readable before signing in.
  matcher: ["/((?!_next/static|_next/image|manifest.webmanifest|icons/|icon.png|apple-icon.png).*)"],
};
