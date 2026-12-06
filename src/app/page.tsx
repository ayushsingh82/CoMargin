import { CompareSection } from "@/components/landing/compare-section";
import { FaqSection } from "@/components/landing/faq-section";
import { CtaBand, Footer } from "@/components/landing/footer";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Inside } from "@/components/landing/inside";
import { MarginModes } from "@/components/landing/margin-modes";
import { LandingNav } from "@/components/landing/nav";
import { Section } from "@/components/landing/section";
import { Showcase } from "@/components/landing/showcase";

export default function Home() {
  return (
    <div id="top" className="overflow-x-clip font-display">
      <LandingNav />
      <main>
        <Hero />
        <Showcase />
        <HowItWorks />
        <MarginModes />
        <CompareSection />
        <Inside />
        <Section
          id="faq"
          title="Questions, answered"
          lede="Tap a question. The answers come from the same math the terminal runs."
        >
          <FaqSection />
        </Section>
        <CtaBand />
      </main>
      <Footer />
    </div>
  );
}
