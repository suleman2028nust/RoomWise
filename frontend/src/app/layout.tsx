import type { Metadata } from "next";
import { Inter, Instrument_Serif } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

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
    <html lang="en" className={`${inter.variable} ${instrumentSerif.variable} scroll-smooth`}>
      <body className="bg-[#F4F1EA] text-[#161513] font-sans antialiased selection:bg-[#B5744C] selection:text-[#F4F1EA]">
        {children}
      </body>
    </html>
  );
}
