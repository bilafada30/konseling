/* eslint-disable @next/next/no-page-custom-font -- App Router root layout loads fonts for every route. */
import type { Metadata } from "next";
import { themeScript } from "@konseling/domain/theme";
import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "./globals.css";
export const metadata: Metadata = {
  icons: { icon: "/foodinesia.png" },
  title: "Editor TA | Konseling Kerja",
  description: "Pengajuan, catatan sesi, dan rekapan konseling kerja.",
};
export default function Layout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=DM+Sans:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
