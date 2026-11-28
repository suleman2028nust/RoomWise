import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Ticker from "@/components/Ticker";
import ScrollStory from "@/components/ScrollStory";
import Statement from "@/components/Statement";
import FeaturesRules from "@/components/FeaturesRules";
import CostCalculator from "@/components/CostCalculator";
import BeforeAfterSlider from "@/components/BeforeAfterSlider";
import ProcessSteps from "@/components/ProcessSteps";
import FAQ from "@/components/FAQ";
import FinalCTA from "@/components/FinalCTA";
import Footer from "@/components/Footer";
import RoomWiseStudio from "@/components/studio/RoomWiseStudio";
import AuthModal from "@/components/AuthModal";

export default function Home() {
  return (
    <>
      {/* Skip to Main Content Link for Keyboard Accessibility (WCAG 2.4.1) */}
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>

      <main
        id="main-content"
        className="min-h-screen bg-[#F4F1EA] text-[#161513] relative selection:bg-[#B5744C] selection:text-[#F4F1EA]"
      >
        <Navbar />
        <Hero />
        <Ticker />
        <ScrollStory />
        <Statement />
        <FeaturesRules />
        <CostCalculator />
        <BeforeAfterSlider />
        <ProcessSteps />
        <FAQ />
        <FinalCTA />
        <Footer />
        <RoomWiseStudio />
        <AuthModal />
      </main>
    </>
  );
}
