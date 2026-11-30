import Link from "next/link";
import { FiAlertCircle } from "react-icons/fi";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/EmptyState";
import { ROUTES } from "@/lib/constants";

export default function NotFound() {
  return (
    <EmptyState
      icon={<FiAlertCircle aria-hidden />}
      title="Not found"
      description="The page or video you are looking for does not exist."
      action={
        <Link href={ROUTES.home} className={buttonStyles()}>
          Back to home
        </Link>
      }
    />
  );
}
