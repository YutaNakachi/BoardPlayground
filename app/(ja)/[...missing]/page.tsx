import { notFound } from "next/navigation";

// Keep unmatched URLs inside the Japanese layout and its not-found boundary.
export default function MissingPage() {
  notFound();
}
