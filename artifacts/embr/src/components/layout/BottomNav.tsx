import { useLocation } from "wouter";
import { Home, Users, Bell, Menu, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNotifications } from "@/contexts/NotificationsContext";
import { motion, AnimatePresence } from "framer-motion";

const tabs = [
  { icon: Home, label: "Home", path: "/" },
  { icon: Users, label: "Friends", path: "/explore" },
  { icon: null, label: "", path: "/create" },
  { icon: Bell, label: "Alerts", path: "/notifications" },
  { icon: Menu, label: "Menu", path: "/profile" },
];

export default function BottomNav() {
  const [location, navigate] = useLocation();
  const { unreadCount } = useNotifications();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border">
      <div className="max-w-lg mx-auto flex items-center justify-around h-16 px-2">
        {tabs.map((tab, i) => {
          if (!tab.icon) {
            return (
              <button
                key={i}
                onClick={() => navigate("/create")}
                className="flex items-center justify-center w-14 h-14 -mt-6 rounded-full embr-gradient shadow-lg active:scale-90 transition-transform"
              >
                <Plus size={28} className="text-white" strokeWidth={2.5} />
              </button>
            );
          }

          const active = tab.path === "/" ? location === "/" : location.startsWith(tab.path);
          const isBell = tab.path === "/notifications";

          return (
            <button
              key={i}
              onClick={() => navigate(tab.path)}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 flex-1 h-full transition-colors relative",
                active ? "text-primary" : "text-muted-foreground"
              )}
            >
              <div className="relative">
                <tab.icon size={22} strokeWidth={active ? 2.5 : 1.8} />
                <AnimatePresence>
                  {isBell && unreadCount > 0 && (
                    <motion.div
                      key="badge"
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 400, damping: 20 }}
                      className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-[3px] rounded-full embr-gradient flex items-center justify-center"
                    >
                      <span className="text-white text-[9px] font-bold leading-none">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <span className={cn("text-[10px]", active ? "font-semibold" : "font-normal")}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
