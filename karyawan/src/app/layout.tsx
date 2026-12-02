/* eslint-disable @next/next/no-page-custom-font -- App Router root layout loads fonts for every route. */
import type { Metadata } from "next";
import { themeScript } from "@konseling/domain/theme";
import "./globals.css";
import { ThemeToggle } from "@/components/theme-toggle";
export const metadata: Metadata = {
  icons: { icon: "/foodinesia.png" },
  title: "Konseling Kerja | Foodpeople",
  description:
    "Pengajuan konseling kerja bersama tim Human Capital Foodinesia.",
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
      <body>
        <ThemeToggle />
        {children}
      </body>
    </html>
  );
}
