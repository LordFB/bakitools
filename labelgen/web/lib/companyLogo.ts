import fs from "fs";
import path from "path";
import { templatedir } from "./cli";

export const COMPANY_LOGO_URL = "/api/company-logo";

export function companyLogoPath(): string {
  return path.resolve(templatedir(), "..", "..", "data", "company-logo.svg");
}

export function fallbackLogoPath(): string {
  return path.resolve(templatedir(), "..", "web", "public", "logos", "bakery-mark.svg");
}

export function activeCompanyLogoPath(): string {
  const uploaded = companyLogoPath();
  return fs.existsSync(uploaded) ? uploaded : fallbackLogoPath();
}
