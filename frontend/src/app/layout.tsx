import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Car-O-Gama — Understand the Market. Know Your Car's Worth.",
  description: "AI/ML-powered Indian used-car asking-price valuation and market research platform.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-white text-charcoal dark:bg-gray-950 dark:text-gray-100 antialiased transition-colors">
        {children}
      </body>
    </html>
  );
}
