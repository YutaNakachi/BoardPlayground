import type { Metadata } from "next";
import { BackToHomeLink } from "@/components/BackToHomeLink";
import { PageContainer } from "@/components/PageContainer";

export const metadata: Metadata = {
  title: "ページが見つかりません",
};

export default function NotFound() {
  return (
    <PageContainer className="py-24 text-center">
      <p className="text-sm font-medium tracking-widest text-accent">404</p>
      <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight">ページが見つかりません</h1>
      <p className="mt-4 text-fg-muted">
        URL が間違っているか、ページが移動した可能性があります。
      </p>
      <div className="mt-8">
        <BackToHomeLink className="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent-strong px-5 text-sm font-medium text-white transition hover:bg-accent-strong-hover" />
      </div>
    </PageContainer>
  );
}
