import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/data/siteConfig";
import { experiments, getExperiment } from "@/features/playground/registry";
import ExperimentEntry from "@/features/playground/ExperimentEntry";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return experiments.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item = getExperiment(slug);
  if (!item) return {};
  return {
    title: item.title,
    description: item.description.en,
    alternates: { canonical: siteConfig.siteUrl ? `${siteConfig.siteUrl.replace(/\/$/, "")}/playground/${slug}` : undefined },
    robots: { index: item.status === "ready", follow: true },
  };
}

export default async function ExperimentPage({ params }: Props) {
  const { slug } = await params;
  const item = getExperiment(slug);
  if (!item) notFound();
  return <ExperimentEntry experiment={item} />;
}
