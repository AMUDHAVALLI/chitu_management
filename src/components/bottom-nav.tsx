"use client";

import { HandCoins, House, Settings, UsersRound, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Icons are chosen here: a server component cannot pass one to the browser.
const ICONS = {
  "/dashboard": House,
  "/collect": HandCoins,
  "/groups": Wallet,
  "/members": UsersRound,
  "/settings": Settings,
};

export function BottomNav({ links }: { links: { href: keyof typeof ICONS; label: string }[] }) {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t bg-card shadow-[0_-4px_20px_rgb(8_26_58/0.07)]">
      <ul className="mx-auto flex max-w-2xl pb-[env(safe-area-inset-bottom)]">
        {links.map((link) => {
          const Icon = ICONS[link.href];
          const active = path === link.href || path.startsWith(`${link.href}/`);
          return (
            <li key={link.href} className="flex-1">
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`grid justify-items-center gap-1 py-2 text-xs font-semibold ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <span className={`rounded-full px-4 py-1 ${active ? "bg-secondary" : ""}`}>
                  <Icon aria-hidden="true" className="size-6" />
                </span>
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
