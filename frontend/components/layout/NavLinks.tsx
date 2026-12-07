"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FiFilm, FiHome, FiUpload } from "react-icons/fi";
import { ROUTES } from "@/lib/constants";

const links = [
  { href: ROUTES.home, label: "Home", icon: FiHome },
  { href: ROUTES.upload, label: "Upload", icon: FiUpload },
  { href: ROUTES.myVideos, label: "My videos", icon: FiFilm },
];

export function NavList({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="flex items-center gap-1">
      {links.map(({ href, label, icon: Icon }) => {
        const isActive = pathname === href;

        return (
          <Link
            key={href}
            href={href}
            prefetch={false}
            aria-current={isActive ? "page" : undefined}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              isActive
                ? "bg-muted-surface text-foreground"
                : "text-muted hover:text-foreground"
            }`}
          >
            <Icon aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function NavLinks() {
  return <NavList pathname={usePathname()} />;
}
