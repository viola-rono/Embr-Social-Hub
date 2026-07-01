import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";

const slides = [
  {
    bg: "from-[#FF8C42] via-[#FF5572] to-[#C850C0]",
    emoji: "🔥",
    title: "Welcome to embr",
    subtitle: "The place where moments ignite connections",
  },
  {
    bg: "from-[#FF5572] via-[#C850C0] to-[#6A5AE0]",
    emoji: "✨",
    title: "Share Your World",
    subtitle: "Photos, videos, feelings, music — all in one spark",
  },
  {
    bg: "from-[#6A5AE0] via-[#FF5572] to-[#FF8C42]",
    emoji: "💬",
    title: "Real Connections",
    subtitle: "Follow people you love, share what matters",
  },
];

export default function WelcomePage() {
  const [, navigate] = useLocation();
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrent((c) => (c + 1) % slides.length);
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  const slide = slides[current];

  return (
    <div className={`min-h-screen flex flex-col items-center justify-between bg-gradient-to-br ${slide.bg} transition-all duration-1000 p-8`}>
      <div className="flex-1 flex flex-col items-center justify-center text-center text-white gap-8 w-full max-w-sm">
        <AnimatePresence mode="wait">
          <motion.div
            key={current}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -30 }}
            transition={{ duration: 0.5 }}
            className="flex flex-col items-center gap-6"
          >
            <div className="w-32 h-32 rounded-3xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-7xl shadow-2xl">
              {slide.emoji}
            </div>
            <div>
              <h1 className="text-4xl font-bold mb-3">{slide.title}</h1>
              <p className="text-white/80 text-lg leading-relaxed">{slide.subtitle}</p>
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="flex gap-2">
          {slides.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrent(i)}
              className={`h-2 rounded-full transition-all ${i === current ? "w-8 bg-white" : "w-2 bg-white/40"}`}
            />
          ))}
        </div>
      </div>

      <div className="w-full max-w-sm flex flex-col gap-3 pb-4">
        <button
          onClick={() => navigate("/register")}
          className="w-full py-4 rounded-2xl bg-white text-[#FF5572] font-bold text-lg shadow-xl active:scale-95 transition-transform"
        >
          Get Started
        </button>
        <button
          onClick={() => navigate("/login")}
          className="w-full py-4 rounded-2xl border-2 border-white/50 text-white font-semibold text-lg active:scale-95 transition-transform"
        >
          I already have an account
        </button>
        <button
          onClick={() => navigate("/about")}
          className="text-white/60 text-sm py-2"
        >
          Learn more about embr
        </button>
      </div>
    </div>
  );
}
