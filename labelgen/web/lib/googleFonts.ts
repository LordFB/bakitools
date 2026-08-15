export interface FontCss {
  family: string;
  urls: { weight: number; url: string }[];
}

const LEGACY_UA =
  "Mozilla/5.0 (Linux; U; Android 4.4.4; Nexus 5 Build/KTU84P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/33.0.1750.136 Mobile Safari/537.36";

export function safeFilename(s: string): string {
  return s.replace(/[\\/:*?"<>|]/g, "").trim();
}

export async function fetchFontUrls(family: string): Promise<FontCss | null> {
  const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:ital,wght@0,400;0,700&display=swap`;
  const res = await fetch(url, {
    headers: { "User-Agent": LEGACY_UA },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const css = await res.text();
  const blocks = css.split("@font-face").slice(1);
  const urls: { weight: number; url: string }[] = [];
  for (const block of blocks) {
    const wm = block.match(/font-weight:\s*(\d+)/);
    const um = block.match(
      /url\((https:\/\/[^)]+)\)\s*format\('([a-z0-9]+)'\)/,
    );
    if (!wm || !um) continue;
    const format = um[2].toLowerCase();
    if (format !== "truetype" && !um[1].endsWith(".ttf")) continue;
    urls.push({ weight: parseInt(wm[1], 10), url: um[1] });
  }
  if (urls.length === 0) return null;
  return { family, urls };
}

function repoPath(family: string): string {
  return family.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function repoFileName(family: string, weight: string): string {
  return `${family.replace(/[^a-zA-Z0-9]+/g, "")}-${weight}.ttf`;
}

export async function fetchStaticTtfFromRepo(family: string): Promise<
  { weight: number; url: string }[]
> {
  const out: { weight: number; url: string }[] = [];
  const dir = repoPath(family);
  const probes: { dir: string; weight: number; name: string }[] = [
    { dir, weight: 400, name: repoFileName(family, "Regular") },
    { dir, weight: 700, name: repoFileName(family, "Bold") },
    { dir, weight: 400, name: `${family.replace(/[^a-zA-Z0-9]+/g, "")}[wght].ttf` },
  ];
  for (const p of probes) {
    for (const base of ["ofl", "apache"]) {
      const u = `https://github.com/google/fonts/raw/main/${base}/${p.dir}/${p.name}`;
      const encoded = u.replace(/\[/g, "%5B").replace(/\]/g, "%5D");
      try {
        const head = await fetch(encoded, { method: "GET", signal: AbortSignal.timeout(8000) });
        if (head.ok) {
          out.push({ weight: p.weight, url: encoded });
          break;
        }
      } catch {
        /* try next */
      }
    }
  }
  return out;
}

export async function downloadFontBytes(url: string): Promise<Buffer | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) return null;
  return Buffer.from(await res.arrayBuffer());
}

export function weightToName(weight: number): string {
  if (weight >= 700) return "Bold";
  if (weight >= 600) return "Semibold";
  if (weight === 500) return "Medium";
  return "Regular";
}
