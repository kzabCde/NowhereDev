"use client";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "../../components/ExperimentShell";
import { typographySchema } from "./model";
import { typographyRenderer } from "./renderer";

export default function TypographyExperiment() {
  const { language } = useLanguage();
  return <>
    <ExperimentShell slug="typography" schema={typographySchema} factory={typographyRenderer} />
    <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted-foreground">{language === "th" ? "พิมพ์ข้อความไทยหรืออังกฤษ เลือกฟอนต์และรูปแบบ Wave, Stack, Orbit หรือ Stretch จากนั้นกดเล่นเพื่อเคลื่อนไหว ปรับค่าได้แม้หยุดภาพ" : "Enter Thai or English text, choose a typeface and a Wave, Stack, Orbit or Stretch pattern, then press Play to animate. Controls also update the paused composition."}</p>
  </>;
}
