"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Navigation is grouped by what the pages are about, not by when they were
 * built: stock-keeping, the sandwich system, and money. Overzicht stays loose
 * as the landing page.
 */
const GROUPS: { label: string | null; links: { href: string; label: string }[] }[] = [
  { label: null, links: [{ href: "/", label: "Overzicht" }] },
  {
    label: "Voorraad",
    links: [
      { href: "/producten", label: "Producten" },
      { href: "/voorraad", label: "Partijen" },
      { href: "/inkoop", label: "Inkoop" },
    ],
  },
  {
    label: "Broodjes",
    links: [
      { href: "/broodjes", label: "Menu" },
      { href: "/broodjes/ingredienten", label: "Ingrediënten" },
      { href: "/broodjes/verkoop", label: "Verkoop" },
    ],
  },
  {
    label: "Financieel",
    links: [
      { href: "/winst", label: "Winst" },
      { href: "/financieel", label: "Resultaat" },
    ],
  },
];

function isActive(path: string, href: string): boolean {
  if (href === "/") return path === "/";
  // /broodjes must not light up while on /broodjes/verkoop, so an exact match
  // is required wherever a deeper route exists under the same prefix.
  const deeper = GROUPS.flatMap((g) => g.links).some(
    (l) => l.href !== href && l.href.startsWith(`${href}/`)
  );
  return deeper ? path === href : path === href || path.startsWith(`${href}/`);
}

export default function Nav() {
  const path = usePathname();
  return (
    <nav className="nav">
      {GROUPS.map((group, i) => (
        <div key={group.label ?? `g${i}`} className="nav-group">
          {group.label && <span className="nav-group-label">{group.label}</span>}
          <div className="nav-group-links">
            {group.links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={isActive(path, l.href) ? "active" : undefined}
              >
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}
