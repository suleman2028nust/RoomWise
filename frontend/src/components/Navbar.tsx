"use client";

import Link from "next/link";
import ThemeSwitch from "./ThemeSwitch";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { useAuthStore } from "@/store/authStore";

const NAV_ITEMS = [
  { name: "Explore", href: "#story", id: "story", isRoute: false },
  { name: "Features", href: "#features", id: "features", isRoute: false },
  { name: "How It Works", href: "#how", id: "how", isRoute: false },
  { name: "About", href: "#faq", id: "faq", isRoute: false },
];

export default function Navbar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 30,
    mass: 0.4,
  });

  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("story");
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const currentUser = useAuthStore((state) => state.currentUser);
  const initAuth = useAuthStore((state) => state.initAuth);
  const openAuthModal = useAuthStore((state) => state.openAuthModal);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  const handleStartDesigning = () => {
    if (currentUser) {
      router.push("/projects");
    } else {
      openAuthModal("login");
    }
  };

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
      setIsMobile(window.innerWidth < 960);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        });
      },
      { rootMargin: "-40% 0px -50% 0px" }
    );

    NAV_ITEMS.forEach((item) => {
      const el = document.getElementById(item.id);
      if (el) observer.observe(el);
    });

    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
      window.removeEventListener("keydown", handleKeyDown);
      observer.disconnect();
    };
  }, []);

  const closeMenu = () => setMobileOpen(false);

  return (
    <>
      <header
        className="fixed top-3 md:top-4 left-4 right-4 md:left-8 md:right-8 z-50 max-w-[1240px] mx-auto transition-all duration-300"
      >
        <div
          style={{
            backgroundColor: scrolled
              ? "var(--color-canvas)"
              : "rgba(22, 21, 19, 0.55)",
            backdropFilter: scrolled ? "none" : "blur(16px)",
            WebkitBackdropFilter: scrolled ? "none" : "blur(16px)",
            borderColor: scrolled
              ? "rgba(22, 21, 19, 0.12)"
              : "rgba(244, 241, 234, 0.15)",
            color: scrolled ? "var(--color-ink)" : "#F4F1EA",
            boxShadow: scrolled
              ? "0 10px 30px -5px rgba(22, 21, 19, 0.08), 0 0 0 1px rgba(22, 21, 19, 0.04)"
              : "0 14px 40px -10px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.08)",
          }}
          className="relative h-[62px] md:h-[66px] rounded-full px-4 md:px-7 flex items-center justify-between border transition-all duration-300"
        >
          {/* Brand Logo with Luxury Dot Accent */}
          <a
            href="#top"
            onClick={closeMenu}
            aria-label="RoomWise home"
            className="group flex items-center gap-1.5 text-decoration-none select-none"
          >
            <span className="font-display font-medium text-[21px] md:text-[24px] tracking-tight leading-none group-hover:opacity-90 transition-opacity">
              RoomWise
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#B5744C] animate-pulse" />
          </a>

          {/* Desktop Navigation with Gliding Pill Highlight */}
          {!isMobile && (
            <nav
              aria-label="Primary"
              className="flex items-center gap-1 p-1 rounded-full bg-black/[0.04] dark:bg-white/[0.04] relative"
              onMouseLeave={() => setHoveredNav(null)}
            >
              {NAV_ITEMS.map((item) => {
                const isActive = activeSection === item.id;
                const isHovered = hoveredNav === item.id;
                const linkStyle = {
                  color:
                    isActive || isHovered
                      ? scrolled
                        ? "var(--color-ink)"
                        : "#F4F1EA"
                      : scrolled
                      ? "var(--color-muted)"
                      : "rgba(244, 241, 234, 0.7)",
                };
                const pillBg = (
                  (isHovered || (isActive && !hoveredNav)) && (
                    <motion.div
                      layoutId="navPillHighlight"
                      transition={{
                        type: "spring",
                        stiffness: 380,
                        damping: 32,
                      }}
                      style={{
                        backgroundColor: scrolled
                          ? "rgba(22, 21, 19, 0.08)"
                          : "rgba(244, 241, 234, 0.12)",
                      }}
                      className="absolute inset-0 rounded-full z-[-1]"
                    />
                  )
                );

                return item.isRoute ? (
                  <Link
                    key={item.name}
                    href={item.href}
                    onMouseEnter={() => setHoveredNav(item.id)}
                    className="relative px-3.5 py-2 rounded-full text-[13.5px] font-sans font-medium flex items-center gap-1.5 transition-colors duration-200 z-10 focus-visible:ring-2 focus-visible:ring-[#B5744C] focus-visible:ring-offset-1 text-decoration-none"
                    style={linkStyle}
                  >
                    {pillBg}
                    <span>{item.name}</span>
                  </Link>
                ) : (
                  <a
                    key={item.name}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    onMouseEnter={() => setHoveredNav(item.id)}
                    className="relative px-3.5 py-2 rounded-full text-[13.5px] font-sans font-medium flex items-center gap-1.5 transition-colors duration-200 z-10 focus-visible:ring-2 focus-visible:ring-[#B5744C] focus-visible:ring-offset-1 text-decoration-none"
                    style={linkStyle}
                  >
                    {pillBg}
                    <span>{item.name}</span>
                  </a>
                );
              })}
            </nav>
          )}

          {/* Right Action: Button & Mobile Toggle */}
          <div className="flex items-center gap-1 md:gap-3">
            <ThemeSwitch />
            <button
              type="button"
              onClick={handleStartDesigning}
              style={{
                backgroundColor: scrolled ? "var(--color-solid)" : "#F4F1EA",
                color: scrolled ? "#F4F1EA" : "#161513",
                boxShadow: scrolled
                  ? "0 4px 14px rgba(22, 21, 19, 0.25)"
                  : "0 4px 16px rgba(244, 241, 234, 0.35)",
              }}
              className="group font-sans text-xs md:text-sm font-medium px-5 md:px-6 py-2.5 md:py-3 rounded-full flex items-center gap-2 transition-all duration-300 hover:scale-[1.03] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[#B5744C] focus-visible:ring-offset-2 cursor-pointer"
            >
              <span>Start<span className="hidden sm:inline"> Designing</span></span>
              <span className="transition-transform duration-300 group-hover:translate-x-1">
                →
              </span>
            </button>

            {/* Mobile Hamburger Button (44x44px minimum touch target for Fitts's Law) */}
            {isMobile && (
              <button
                type="button"
                aria-label={mobileOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen(!mobileOpen)}
                style={{
                  borderColor: scrolled
                    ? "rgba(22, 21, 19, 0.25)"
                    : "rgba(244, 241, 234, 0.25)",
                }}
                className="w-11 h-11 rounded-full border flex flex-col gap-1 items-center justify-center p-0 cursor-pointer hover:opacity-80 transition-opacity focus-visible:ring-2 focus-visible:ring-[#B5744C] focus-visible:ring-offset-2"
              >
                <span
                  className="w-4 h-[1.5px] bg-current transition-transform duration-300"
                  style={{
                    transform: mobileOpen
                      ? "translateY(2.5px) rotate(45deg)"
                      : "none",
                  }}
                />
                <span
                  className="w-4 h-[1.5px] bg-current transition-transform duration-300"
                  style={{
                    transform: mobileOpen
                      ? "translateY(-2.5px) rotate(-45deg)"
                      : "none",
                  }}
                />
              </button>
            )}
          </div>

          {/* Top scroll progress micro-indicator at the bottom of the pill dock */}
          <div className="absolute left-6 right-6 bottom-0 h-[2px] overflow-hidden rounded-full pointer-events-none opacity-60">
            <motion.div
              style={{ scaleX }}
              className="h-full w-full bg-[#B5744C] origin-left"
            />
          </div>
        </div>

        {/* Mobile Fullscreen Glassmorphic Menu */}
        {isMobile && mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            style={{
              backgroundColor: "var(--color-canvas)",
              backdropFilter: "blur(20px)",
              WebkitBackdropFilter: "blur(20px)",
              borderColor: "rgba(22, 21, 19, 0.12)",
              color: "var(--color-ink)",
            }}
            className="mt-2.5 rounded-3xl p-6 border shadow-2xl flex flex-col gap-2"
          >
            {NAV_ITEMS.map((item) =>
              item.isRoute ? (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={closeMenu}
                  className="font-serif text-3xl py-3 border-b border-ink/10 flex items-center justify-between group hover:opacity-80 transition-opacity text-decoration-none text-ink"
                >
                  <span>{item.name}</span>
                  <span className="text-sm font-sans text-ink/40 group-hover:translate-x-1 transition-transform">
                    →
                  </span>
                </Link>
              ) : (
                <a
                  key={item.name}
                  href={item.href}
                  onClick={closeMenu}
                  className="font-serif text-3xl py-3 border-b border-ink/10 flex items-center justify-between group hover:opacity-80 transition-opacity text-decoration-none text-ink"
                >
                  <span>{item.name}</span>
                  <span className="text-sm font-sans text-ink/40 group-hover:translate-x-1 transition-transform">
                    →
                  </span>
                </a>
              )
            )}
          </motion.div>
        )}
      </header>
    </>
  );
}
