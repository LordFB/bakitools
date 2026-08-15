import fs from "fs";
import path from "path";
import { templatedir } from "./cli";
import { usesConfiguredLabel } from "./labelFormat";

export function templateUsesConfiguredLabel(templateId: string): boolean {
  if (!/^[a-zA-Z0-9_-]+$/.test(templateId)) return false;
  try {
    const file = path.join(templatedir(), `${templateId}.json`);
    return usesConfiguredLabel(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch {
    return false;
  }
}
