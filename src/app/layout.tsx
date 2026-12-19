import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sales Action System · ABC SDN BHD",
  description: "Daily sales actions, leads and follow-ups for the ABC SDN BHD sales team.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
