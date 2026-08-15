import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bakeflyer · Flyers en allergenenlijsten",
  description: "Sandwichmenu's en allergenenlijsten als PDF voor de ambachtelijke bakkerij",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
