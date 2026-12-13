import { PageContainer } from "@/components/PageContainer";
import { homePaths } from "@/lib/i18n";

export default function NotFound() {
  return (
    <PageContainer className="text-center">
      <p className="text-accent">404</p>
      <h1 className="my-6 font-display text-3xl font-bold">Page not found</h1>
      <a className="btn-primary btn-md" href={homePaths.en}>Browse games</a>
    </PageContainer>
  );
}
