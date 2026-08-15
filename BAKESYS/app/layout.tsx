import type { Metadata } from "next";
import Nav from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "BAKESYS · Bakkerijbeheer",
  description: "Voorraad, houdbaarheid en winstinzicht voor de ambachtelijke bakkerij",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>
        <header className="header">
          <div className="logo">
            BAKE<span>SYS</span>
          </div>
          <Nav />
        </header>
        {children}
      </body>
    </html>
  );
}
