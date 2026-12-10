import type { MetadataRoute } from "next";
import { siteConfig } from "@/data/siteConfig";
import { experiments } from "@/features/playground/registry";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!siteConfig.siteUrl) return [];

  return [
    {
      url: siteConfig.siteUrl.replace(/\/$/, ""),
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${siteConfig.siteUrl.replace(/\/$/, "")}/playground`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    ...experiments.filter((item) => item.status === "ready").map((item) => ({
      url: `${siteConfig.siteUrl.replace(/\/$/, "")}/playground/${item.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
