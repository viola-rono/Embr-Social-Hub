import { useLocation } from "wouter";
import { Home, Users, Bell, Menu, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { icon: Home, label: "Home", path: "/" },
  { icon: Users, label: "Friends", path: "/explore" },
  { icon: null, label: "", path: "/create" },
  { icon: Bell, label: "Notifications", path: "/notifications" },
  { icon: Menu, label: "Menu", path: "/profile" },
];

export default function BottomNav() {
  const [location, navigate] = useLocation();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border safe-area-pb">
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
          return (
            <button
              key={i}
              onClick={() => navigate(tab.path)}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 flex-1 h-full transition-colors",
                active ? "text-primary" : "text-muted-foreground"
              )}
            >
              <tab.icon size={22} strokeWidth={active ? 2.5 : 1.8} />
              <span className={cn("text-[10px]", active ? "font-semibold" : "font-normal")}>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
