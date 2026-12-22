"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { useAuthStore } from "@/store/authStore";

export default function FinalCTA() {
  const router = useRouter();
  const currentUser = useAuthStore((state) => state.currentUser);
  const openAuthModal = useAuthStore((state) => state.openAuthModal);

  const handleStartDesigning = () => {
    if (currentUser) {
      router.push("/projects");
    } else {
      openAuthModal("login");
    }
  };

  return (
    <section
      id="cta"
      className="w-full bg-solid text-[#F4F1EA] px-[clamp(20px,4vw,56px)] py-[clamp(100px,18vh,180px)]"
    >
      <div className="max-w-[1240px] mx-auto flex flex-col items-start">
        <motion.h2
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          className="font-display font-medium text-[clamp(35px,6vw,90px)] leading-[1.02] tracking-[-0.03em] text-[#F4F1EA] m-0 max-w-[1000px]"
        >
          Ready to plan your room?
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 0.8, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="font-sans text-[clamp(16px,2vw,20px)] leading-[1.55] mt-8 mb-10 max-w-[540px]"
        >
          Bring your measurements and a budget. You can try different layouts and save the ones you like.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
        >
          <button
            type="button"
            onClick={handleStartDesigning}
            className="rwb font-sans text-base font-medium bg-[#F4F1EA] text-[#161513] px-9 py-4.5 rounded-full border-0 cursor-pointer shadow-lg hover:scale-105 active:scale-95 transition-transform focus-visible:ring-2 focus-visible:ring-[#F4F1EA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#161513]"
          >
            Start Designing
          </button>
        </motion.div>
      </div>
    </section>
  );
}
