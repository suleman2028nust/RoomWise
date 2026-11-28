"use client";

import { useRouter } from "next/navigation";
import { motion, useScroll, useTransform } from "framer-motion";
import { useAuthStore } from "@/store/authStore";

export default function Hero() {
  const router = useRouter();
  const currentUser = useAuthStore((state) => state.currentUser);
  const openAuthModal = useAuthStore((state) => state.openAuthModal);
  const { scrollY } = useScroll();
  const overlayOpacity = useTransform(scrollY, [0, 650], [0.7, 0.06]);
  const imgScale = useTransform(scrollY, [0, 900], [1.1, 1]);

  const handleStartDesigning = () => {
    if (currentUser) {
      router.push("/projects");
    } else {
      openAuthModal("login");
    }
  };

  return (
    <section
      id="top"
      className="relative w-full min-h-screen h-[100vh] overflow-hidden bg-[#161513] text-[#F4F1EA]"
    >
      {/* Background Hero Image */}
      <motion.img
        src="https://images.unsplash.com/photo-1765279333918-949ddcb655ba?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=2400"
        alt="A dark, calm bedroom that brightens as you scroll"
        style={{ scale: imgScale }}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
      />

      {/* Dark overlay that brightens on scroll */}
      <motion.div
        style={{ opacity: overlayOpacity }}
        className="absolute inset-0 bg-[#0c0b0a] pointer-events-none"
      />

      {/* Gradient Overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 40%, rgba(0,0,0,0.6) 100%)",
        }}
      />

      {/* Hero Content */}
      <div className="relative z-10 h-full flex flex-col justify-between box-border px-[clamp(20px,4vw,56px)] pt-[clamp(96px,14vh,140px)] pb-[clamp(28px,5vh,56px)]">
        {/* Top Tagline */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 0.85, y: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="font-sans text-[13px] tracking-[0.14em] uppercase"
        >
          RoomWise Studio® — Intelligent home décor assistant
        </motion.div>

        {/* Headline, Subtext, Buttons & Stats Card */}
        <div className="flex flex-wrap items-end justify-between gap-8">
          <div className="max-w-[880px]">
            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
              className="font-display font-medium text-[clamp(37px,6.6vw,100px)] leading-[0.96] tracking-[-0.03em] m-0"
            >
              Your space.
              <br />
              Your vision.
              <br />
              <span className="text-[#DEC8A8]">Perfectly placed.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 0.9, y: 0 }}
              transition={{ duration: 0.8, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="font-sans text-[18px] leading-[1.55] max-w-[520px] my-[26px] mb-[30px] font-light"
            >
              Design smarter spaces with intelligent recommendations and immersive 3D visualization.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center gap-3 flex-wrap"
            >
              <button
                type="button"
                onClick={handleStartDesigning}
                className="rwb font-sans text-[15px] font-medium px-7 py-[15px] rounded-full bg-[#F4F1EA] text-[#161513] border-0 cursor-pointer hover:scale-105 active:scale-95 transition-transform focus-visible:ring-2 focus-visible:ring-[#F4F1EA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#161513] shadow-md"
              >
                Design Your Room
              </button>
              <a
                href="#story"
                className="rwb font-sans text-[15px] font-medium px-7 py-[15px] rounded-full border border-[rgba(244,241,234,0.6)] text-[#F4F1EA] no-underline hover:bg-white/10 hover:scale-105 active:scale-95 transition-all focus-visible:ring-2 focus-visible:ring-[#F4F1EA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#161513]"
              >
                Explore the Experience ↓
              </a>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
