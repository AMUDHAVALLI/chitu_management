import { LogOut } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { Avatar } from "@/components/avatar";
import { BackButton } from "@/components/back-button";
import { BottomNav } from "@/components/bottom-nav";
import { Logo } from "@/components/logo";
import { requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n/en";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const links: Parameters<typeof BottomNav>[0]["links"] = [
    ...(user.role === "owner" ? [{ href: "/dashboard" as const, label: t.nav.home }] : []),
    { href: "/collect", label: t.nav.collect },
    { href: "/groups", label: t.nav.groups },
    { href: "/members", label: t.nav.members },
    ...(user.role === "owner" ? [{ href: "/settings" as const, label: t.nav.users }] : []),
  ];

  return (
    <div className="mx-auto max-w-2xl pb-28">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b-2 border-gold/60 bg-card/95 px-4 py-2 backdrop-blur">
        <Logo className="size-11 shrink-0" />
        <Link href="/account" className="flex min-w-0 flex-1 items-center gap-3 py-1">
          <Avatar name={user.name} />
          <span className="truncate font-semibold">{user.name}</span>
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            className="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-muted"
          >
            <LogOut aria-hidden="true" className="size-5" />
            {t.nav.signOut}
          </button>
        </form>
      </header>
      <main className="grid gap-4 p-4">
        <BackButton home={user.role === "owner" ? "/dashboard" : "/collect"} />
        {children}
      </main>
      <BottomNav links={links} />
    </div>
  );
}
