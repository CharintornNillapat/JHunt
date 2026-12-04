import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import GlobalWebGLStage from "@/components/GlobalWebGLStage";
import MagneticCursor from "@/components/MagneticCursor";
import IntroCurtain from "@/components/IntroCurtain";
import Navbar from "@/components/Navbar";
import RouteTransition from "@/components/RouteTransition";
import { getSiteUrl } from "@/lib/site-url";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#05070d",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl() ?? "http://localhost:3000"),
  title: {
    default: "JHunt: Thailand Tech Market Intelligence & AI Blueprint Hub",
    template: "%s | JHunt",
  },
  description:
    "Production portfolio architecture specifications reverse-engineered from live Thailand tech demand signals across JobsDB, Blognone, and JobThai.",
  keywords: [
    "Thailand tech jobs",
    "Bangkok software engineering",
    "tech stack demand",
    "system architecture blueprints",
    "portfolio specs",
    "salary benchmarks Thailand",
  ],
  authors: [{ name: "JHunt Telemetry Engine" }],
  creator: "JHunt",
  publisher: "JHunt",
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: "JHunt",
    title: "JHunt: Thailand Tech Market Intelligence & AI Blueprint Hub",
    description:
      "Production portfolio architecture specifications reverse-engineered from live Thailand tech demand signals.",
  },
  twitter: {
    card: "summary_large_image",
    title: "JHunt: Thailand Tech Market Intelligence & AI Blueprint Hub",
    description:
      "Production portfolio architecture specifications reverse-engineered from live Thailand tech demand signals.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark antialiased`}
    >
      <body className="min-h-screen bg-[#05070d] text-zinc-100 flex flex-col font-sans selection:bg-cyan-500/25 selection:text-cyan-200 relative overflow-x-hidden">
        <GlobalWebGLStage />
        <MagneticCursor />
        <IntroCurtain />
        <Navbar />
        <div className="relative z-10 flex-1 flex flex-col">
          <RouteTransition>{children}</RouteTransition>
        </div>
      </body>
    </html>
  );
}
