import type { Metadata } from "next";
import { Deck } from "./deck";

export const metadata: Metadata = { title: "Technical pitch", robots: { index: false } };

export default function TechnicalPitch() {
  return <Deck />;
}
