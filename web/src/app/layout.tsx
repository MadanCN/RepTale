import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Reptale — training made simple for gyms",
  description: "Plans, progress and attendance for gyms, trainers and members.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
