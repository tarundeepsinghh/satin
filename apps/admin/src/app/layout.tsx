import type { Metadata } from "next";
import { Jost, Marcellus } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const jost = Jost({ variable: "--font-sans", subsets: ["latin"], weight: ["300", "400", "500", "600"] });
const marcellus = Marcellus({ variable: "--font-marcellus", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: { default: "Satin Admin", template: "%s · Satin Admin" },
  description: "Orders, payments and production for Satin by Sukhmani.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${jost.variable} ${marcellus.variable} h-full antialiased`}>
      <body className="min-h-full bg-background font-sans text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
