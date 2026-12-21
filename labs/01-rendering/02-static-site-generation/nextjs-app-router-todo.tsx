/**
 * Production Next.js App Router scaffold for SSG public banking product pages.
 * Complete TODO 1–4 as practice (reference solution is in notes/01-rendering/02-static-site-generation.md).
 */

import { notFound } from "next/navigation";

interface RawCmsProduct {
  slug: string;
  title: string;
  summary: string;
  annualRatePercent: number;
  internalRiskNote: string;
}

interface PublicProductDto {
  slug: string;
  title: string;
  summary: string;
  annualRatePercent: number;
}

// TODO 1: Enforce pure static generation at build time.
// export const dynamic = ...;

// TODO 2: Return 404 for unknown slugs instead of attempting runtime SSR.
// export const dynamicParams = ...;

// TODO 3: Tell Next.js which [slug] routes to pre-render during `next build`.
// export async function generateStaticParams() { ... }

function toPublicDto(raw: RawCmsProduct): PublicProductDto {
  // TODO 4: Strip internalRiskNote before passing data to JSX / serialized payloads.
  return raw as unknown as PublicProductDto;
}

async function getProduct(slug: string): Promise<PublicProductDto | null> {
  const res = await fetch(`${process.env.CMS_URL}/products/${slug}`, {
    cache: "force-cache",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`CMS error: ${res.status}`);
  const raw: RawCmsProduct = await res.json();
  return toPublicDto(raw);
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  return (
    <main>
      <h1>{product.title}</h1>
      <p>{product.summary}</p>
      <p>Indicative Rate: {product.annualRatePercent}% p.a.</p>
    </main>
  );
}
