import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { PAMPESA_APP_NAME } from "@pampesa/shared-types";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: `${PAMPESA_APP_NAME} Station`,
    template: `%s · ${PAMPESA_APP_NAME} Station`,
  },
  description:
    "Fuel station management for Kenya — shifts, nozzle meters, M-Pesa reconciliation, and multi-station control.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} font-sans`}>
        {children}
      </body>
    </html>
  );
}