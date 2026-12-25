import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n/en";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const links = [
    ...(user.role === "owner" ? [{ href: "/dashboard", label: t.nav.home }] : []),
    { href: "/collect", label: t.nav.collect },
    { href: "/groups", label: t.nav.groups },
    { href: "/members", label: t.nav.members },
    ...(user.role === "owner" ? [{ href: "/settings", label: t.nav.users }] : []),
  ];

  return (
    <div className="mx-auto max-w-2xl pb-24">
      <header className="flex items-center justify-between gap-2 p-4">
        <Link href="/account" className="truncate py-2 font-medium underline">
          {user.name}
        </Link>
        <form action={signOut}>
          <Button type="submit" variant="outline">
            {t.nav.signOut}
          </Button>
        </form>
      </header>
      <main className="grid gap-4 px-4">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 border-t bg-background">
        <ul className="mx-auto flex max-w-2xl">
          {links.map((link) => (
            <li key={link.href} className="flex-1">
              <Link href={link.href} className="block py-4 text-center font-medium">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
