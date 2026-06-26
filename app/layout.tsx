import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: "SoulRank Protocol — On-chain Wallet Reputation",
  description:
    "A dynamic soulbound reputation passport. Every score is a real GenLayer transaction — an AI Risk Analyst under validator consensus."
};

export const viewport: Viewport = {
  themeColor: "#05060f"
};

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body>
        <div className="aurora" aria-hidden>
          <div className="orb orb-1" />
          <div className="orb orb-2" />
          <div className="orb orb-3" />
        </div>
        <div className="grid-faint" aria-hidden />
        {children}
      </body>
    </html>
  );
}
