import type { MetadataRoute } from "next";
import { paginasPublicas } from "@/lib/seo";
import { site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return paginasPublicas.map((p) => ({ url: `${site.url}${p === "/" ? "" : p}` }));
}
