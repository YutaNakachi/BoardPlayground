import Link from "@/components/AppLink";
import { BACK_TO_HOME_LABEL } from "@/lib/site";

type Props = {
  className?: string;
};

export function BackToHomeLink({
  className = "text-sm text-fg-muted transition hover:text-white",
}: Props) {
  return (
    <Link href="/" className={className}>
      {BACK_TO_HOME_LABEL}
    </Link>
  );
}
