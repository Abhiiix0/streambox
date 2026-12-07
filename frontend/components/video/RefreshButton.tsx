"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { FiRefreshCw } from "react-icons/fi";
import { Button } from "@/components/ui/Button";

export function RefreshButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant="secondary"
      disabled={isPending}
      onClick={() => startTransition(() => router.refresh())}
    >
      <FiRefreshCw aria-hidden className={isPending ? "animate-spin" : ""} />
      {isPending ? "Refreshing…" : "Refresh"}
    </Button>
  );
}
