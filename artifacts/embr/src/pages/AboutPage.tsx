import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { ArrowLeft, Flame, Heart, Music, MapPin, Image, Users } from "lucide-react";

const features = [
  { icon: Image, title: "Rich Posts", desc: "Share up to 10 photos or 2-minute videos with auto-compression" },
  { icon: Music, title: "Add Music", desc: "Search millions of songs and attach them to your posts" },
  { icon: MapPin, title: "Tag Locations", desc: "Let your friends know where you are in the world" },
  { icon: Heart, title: "Reactions", desc: "Like, love, wow, haha — express exactly how you feel" },
  { icon: Users, title: "Friends & Follow", desc: "Build your community and see their stories first" },
  { icon: Flame, title: "Explore & Discover", desc: "Find new people, trending posts, and hashtags" },
];

export default function AboutPage() {
  const [, navigate] = useLocation();

  return (
    <div className="min-h-screen bg-background">
      <div className="embr-gradient p-6 pt-12 pb-8">
        <button onClick={() => navigate("/welcome")} className="text-white mb-6 flex items-center gap-2">
          <ArrowLeft size={20} />
          <span>Back</span>
        </button>
        <div className="text-white">
          <div className="text-5xl mb-3">🔥</div>
          <h1 className="text-3xl font-bold mb-2">embr</h1>
          <p className="text-white/80 text-lg">Where moments ignite connections</p>
        </div>
      </div>

      <div className="p-6 max-w-lg mx-auto">
        <p className="text-muted-foreground mb-8 leading-relaxed text-base">
          embr is a social platform built for authentic moments. Share your life through photos, videos,
          feelings, and music — and connect with people who matter.
        </p>

        <h2 className="font-bold text-xl mb-4">What you can do</h2>
        <div className="flex flex-col gap-4 mb-8">
          {features.map((f, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.08 }}
              className="flex items-start gap-4 bg-card rounded-2xl p-4 border border-border"
            >
              <div className="w-10 h-10 embr-gradient rounded-xl flex items-center justify-center flex-shrink-0">
                <f.icon size={18} className="text-white" />
              </div>
              <div>
                <p className="font-semibold">{f.title}</p>
                <p className="text-muted-foreground text-sm">{f.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>

        <button
          onClick={() => navigate("/register")}
          className="w-full py-4 rounded-2xl embr-gradient text-white font-bold text-lg shadow-lg active:scale-95 transition-transform"
        >
          Join embr
        </button>
      </div>
    </div>
  );
}
