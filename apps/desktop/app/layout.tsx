import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { BackendStatusProvider } from "@/lib/backend-status";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "BookSync",
  description: "Desktop-first reading with sync support",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-cream-100 text-charcoal-900 antialiased">
        <BackendStatusProvider>{children}</BackendStatusProvider>
      </body>
    </html>
  );
}
