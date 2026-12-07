import Link from "next/link";
import { Suspense } from "react";
import { FiPlay } from "react-icons/fi";
import { APP_NAME, ROUTES } from "@/lib/constants";
import { NavLinks, NavList } from "./NavLinks";

export function Header() {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href={ROUTES.home} prefetch={false} className="flex items-center gap-2 font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-white">
            <FiPlay aria-hidden className="fill-current" />
          </span>
          {APP_NAME}
        </Link>

        <Suspense fallback={<NavList pathname={null} />}>
          <NavLinks />
        </Suspense>
      </div>
    </header>
  );
}
