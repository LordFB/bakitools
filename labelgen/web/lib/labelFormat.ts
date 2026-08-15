export const LABEL_MEDIA_SIZE = "29x90";
export const LABEL_DISPLAY_NAME = "Brother DK-11201 — 29 × 90 mm";
export const DEFAULT_TEMPLATE_ID = "29x90-single";

export function usesConfiguredLabel(template: { media?: { size?: string } } | null | undefined): boolean {
  return template?.media?.size === LABEL_MEDIA_SIZE;
}
