import type { LocalizedText } from "@/components/providers/LanguageProvider";

export type Category = "graphics" | "mathematics" | "typography" | "audio" | "physics" | "ai";
export type Experiment = {
  id: string;
  slug: string;
  title: string;
  category: Category;
  description: LocalizedText;
  status: "planned" | "ready";
};
export const categories: Record<Category, LocalizedText> = {
  graphics: { en: "Graphics", th: "กราฟิก" },
  mathematics: { en: "Mathematics", th: "คณิตศาสตร์" },
  typography: { en: "Typography", th: "ตัวอักษร" },
  audio: { en: "Audio", th: "เสียง" },
  physics: { en: "Physics", th: "ฟิสิกส์" },
  ai: { en: "AI", th: "ปัญญาประดิษฐ์" },
};
export const experiments: readonly Experiment[] = [
  { id: "001", slug: "fluid", title: "Fluid Dynamics", category: "graphics", description: { en: "Explore fluid motion and forces.", th: "ทดลองการไหลและแรงของของเหลว" }, status: "planned" },
  { id: "002", slug: "formula", title: "Form & Formula", category: "mathematics", description: { en: "Turn equations into generative art.", th: "สร้างงานศิลปะจากสมการ" }, status: "planned" },
  { id: "003", slug: "typography", title: "Type in Motion", category: "typography", description: { en: "Compose kinetic typography.", th: "สร้างตัวอักษรเคลื่อนไหว" }, status: "planned" },
  { id: "004", slug: "particles", title: "Particle Theory", category: "graphics", description: { en: "Shape and interact with particles.", th: "ทดลองควบคุมอนุภาค" }, status: "planned" },
  { id: "005", slug: "audio", title: "Sound Sculpture", category: "audio", description: { en: "Translate sound into visuals.", th: "แปลงเสียงเป็นกราฟิก" }, status: "planned" },
  { id: "006", slug: "gravity", title: "Gravity Room", category: "physics", description: { en: "Experiment with gravity and collisions.", th: "ทดลองแรงโน้มถ่วงและการชน" }, status: "planned" },
  { id: "007", slug: "shader", title: "Material Lab", category: "graphics", description: { en: "Explore light and procedural materials.", th: "ทดลองแสงและพื้นผิววัสดุ" }, status: "planned" },
  { id: "008", slug: "neural", title: "Neural Lab", category: "ai", description: { en: "Observe a neural network learning.", th: "สังเกตการเรียนรู้ของโครงข่ายประสาท" }, status: "planned" },
];
export function getExperiment(slug: string): Experiment | undefined {
  return experiments.find((item) => item.slug === slug);
}

export type GalleryFilter = "all" | Category;
export const galleryFilters: readonly GalleryFilter[] = [
  "all", "graphics", "mathematics", "typography", "audio", "physics", "ai",
];
export function filterExperiments(filter: GalleryFilter): readonly Experiment[] {
  return filter === "all" ? experiments : experiments.filter((item) => item.category === filter);
}
export function galleryCounts(): Record<GalleryFilter, number> {
  return Object.fromEntries(galleryFilters.map((filter) => [filter, filterExperiments(filter).length])) as Record<GalleryFilter, number>;
}
