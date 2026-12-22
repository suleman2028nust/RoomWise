import type { Metadata } from "next";
import "./globals.css";
import { ThemeSync } from "@/components/ThemeSwitch";
import MotionProvider from "@/components/MotionProvider";

export const metadata: Metadata = {
  title: "RoomWise — Intelligent Home Décor Assistant",
  description:
    "Plan, visualise and refine your room in 3D before spending a single rupee on furniture.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `(() => {
          let theme;
          try { theme = localStorage.getItem('roomwise-theme'); } catch {}
          document.documentElement.dataset.theme = theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
        })()` }} />
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=cabinet-grotesk@400,500,700,800,900&f[]=switzer@300,400,500,600,700&display=swap"
        />
      </head>
      <body className="bg-canvas text-ink font-sans antialiased selection:bg-[#B5744C] selection:text-[#F4F1EA]">
        <ThemeSync />
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
