import type { Metadata } from "next";
import "./globals.css";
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
    <html lang="en" className="scroll-smooth">
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=cabinet-grotesk@400,500,700,800,900&f[]=switzer@300,400,500,600,700&display=swap"
        />
      </head>
      <body className="bg-[#F4F1EA] text-[#161513] font-sans antialiased selection:bg-[#B5744C] selection:text-[#F4F1EA]">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
