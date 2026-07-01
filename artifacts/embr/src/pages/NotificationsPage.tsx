import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import BottomNav from "@/components/layout/BottomNav";
import { ArrowLeft, Bell } from "lucide-react";
import { formatTimeAgo, cn } from "@/lib/utils";

interface Notification {
  id: string;
  type: string;
  is_read: boolean;
  message: string | null;
  created_at: string;
  actor?: { id: string; username: string; display_name: string; avatar_url: string | null };
  post?: { id: string; media_urls: string[]; thumbnail_url: string | null };
}

const TYPE_ICONS: Record<string, string> = {
  like: "❤️", comment: "💬", follow: "👤", mention: "📣",
  reply: "↩️", reshare: "🔄", message: "✉️",
};
const TYPE_MESSAGES: Record<string, string> = {
  like: "liked your post",
  comment: "commented on your post",
  follow: "started following you",
  mention: "mentioned you",
  reply: "replied to your comment",
  reshare: "shared your post",
  message: "sent you a message",
};

export default function NotificationsPage() {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const { data } = await supabase
        .from("notifications")
        .select(`
          id, type, is_read, message, created_at,
          actor:actor_id(id, username, display_name, avatar_url),
          post:post_id(id, media_urls, thumbnail_url)
        `)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50);
      setNotifications((data || []) as any);
      setLoading(false);
      // Mark all as read
      await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    };
    load();
  }, [user]);

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="embr-gradient px-4 pt-12 pb-4 flex items-center gap-3">
        <button onClick={() => navigate(-1 as any)} className="text-white">
          <ArrowLeft size={22} />
        </button>
        <h1 className="text-white font-bold text-xl">Notifications</h1>
      </div>

      <div className="flex flex-col divide-y divide-border">
        {loading && Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3 animate-pulse">
            <div className="w-12 h-12 rounded-full bg-muted" />
            <div className="flex-1">
              <div className="h-3 w-40 bg-muted rounded mb-1.5" />
              <div className="h-2.5 w-24 bg-muted rounded" />
            </div>
          </div>
        ))}

        {!loading && notifications.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-20 text-muted-foreground">
            <Bell size={48} className="text-muted" />
            <p className="font-semibold">No notifications yet</p>
            <p className="text-sm">We'll let you know when something happens</p>
          </div>
        )}

        {notifications.map(n => (
          <button
            key={n.id}
            onClick={() => n.post && navigate(`/post/${n.post.id}`)}
            className={cn("flex items-center gap-3 px-4 py-3 text-left w-full transition-colors", !n.is_read ? "bg-primary/5" : "hover:bg-muted/50")}
          >
            <div className="relative flex-shrink-0">
              <div className="w-12 h-12 rounded-full overflow-hidden bg-muted">
                {n.actor?.avatar_url
                  ? <img src={n.actor.avatar_url} className="w-full h-full object-cover" alt="" />
                  : <div className="w-full h-full embr-gradient flex items-center justify-center">
                      <span className="text-white font-bold">{(n.actor?.display_name || "?")[0]}</span>
                    </div>
                }
              </div>
              <div className="absolute -bottom-1 -right-1 text-base">{TYPE_ICONS[n.type] || "🔔"}</div>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm leading-snug">
                <span className="font-semibold">{n.actor?.display_name}</span>
                {" "}{TYPE_MESSAGES[n.type] || n.message || "interacted with you"}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">{formatTimeAgo(n.created_at)}</p>
            </div>
            {n.post && (
              <div className="w-12 h-12 rounded-lg overflow-hidden bg-muted flex-shrink-0">
                <img src={n.post.thumbnail_url || n.post.media_urls?.[0] || ""} className="w-full h-full object-cover" alt="" />
              </div>
            )}
            {!n.is_read && <div className="w-2.5 h-2.5 rounded-full bg-primary flex-shrink-0" />}
          </button>
        ))}
      </div>

      <BottomNav />
    </div>
  );
}
