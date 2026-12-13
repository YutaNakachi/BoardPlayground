import { homeImage } from "@/components/seo/HomeImage";

export const dynamic = "force-static";

export function GET() {
  return homeImage("en");
}
