import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bakelabel · Etikettenmaker",
  description: "Etikettenmaker voor de ambachtelijke bakkerij — voldoet aan EU 1169/2011",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
