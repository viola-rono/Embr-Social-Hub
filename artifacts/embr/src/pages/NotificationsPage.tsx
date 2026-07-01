import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications, type Notification } from "@/contexts/NotificationsContext";
import BottomNav from "@/components/layout/BottomNav";
import { ArrowLeft, Bell, CheckCheck, UserPlus } from "lucide-react";
import { formatTimeAgo, cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

const TYPE_ICONS: Record<string, string> = {
  like: "❤️",
  comment: "💬",
  follow: "👤",
  mention: "📣",
  reply: "↩️",
  reshare: "🔄",
  message: "✉️",
  tag: "🏷️",
};

const TYPE_MESSAGES: Record<string, string> = {
  like: "liked your post",
  comment: "commented on your post",
  follow: "started following you",
  mention: "mentioned you in a comment",
  reply: "replied to your comment",
  reshare: "shared your post",
  message: "sent you a message",
  tag: "tagged you in a post",
};

interface SuggestedUser {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  followers_count: number;
  is_following: boolean;
  mutual_count?: number;
}

export default function NotificationsPage() {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { notifications, loading, markAllRead, markOneRead, clearBadge, fetchNotifications } = useNotifications();
  const [activeTab, setActiveTab] = useState<"all" | "likes" | "comments" | "follows">("all");
  const [suggestions, setSuggestions] = useState<SuggestedUser[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);

  // Clear badge and mark all read on mount
  useEffect(() => {
    clearBadge();
    fetchNotifications();
  }, [clearBadge, fetchNotifications]);

  // Load follower suggestions
  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setSuggestionsLoading(true);
      // Get who the user is following
      const { data: following } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", user.id);
      const followingIds = new Set(following?.map(f => f.following_id) || []);
      followingIds.add(user.id);

      // Get followers of people the user follows (friends-of-friends)
      let suggested: SuggestedUser[] = [];
      if (followingIds.size > 1) {
        const ids = [...followingIds].filter(id => id !== user.id);
        const { data: foafs } = await supabase
          .from("follows")
          .select("following_id, profiles!following_id(id, username, display_name, avatar_url, followers_count)")
          .in("follower_id", ids)
          .not("following_id", "in", `(${[...followingIds].join(",")})`)
          .limit(20);

        const seen = new Map<string, { user: any; count: number }>();
        for (const f of foafs || []) {
          const p = (f.profiles as any);
          if (!p) continue;
          const existing = seen.get(p.id);
          if (existing) existing.count++;
          else seen.set(p.id, { user: p, count: 1 });
        }
        suggested = Array.from(seen.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 8)
          .map(({ user: u, count }) => ({
            id: u.id,
            username: u.username,
            display_name: u.display_name,
            avatar_url: u.avatar_url,
            followers_count: u.followers_count,
            is_following: false,
            mutual_count: count,
          }));
      }

      // Fallback: show popular users
      if (suggested.length < 4) {
        const { data: popular } = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url, followers_count")
          .not("id", "in", `(${[...followingIds].join(",")})`)
          .order("followers_count", { ascending: false })
          .limit(8);
        for (const p of popular || []) {
          if (!suggested.find(s => s.id === p.id)) {
            suggested.push({
              id: p.id,
              username: p.username,
              display_name: p.display_name,
              avatar_url: p.avatar_url,
              followers_count: p.followers_count,
              is_following: false,
            });
          }
        }
        suggested = suggested.slice(0, 8);
      }

      setSuggestions(suggested);
      setSuggestionsLoading(false);
    };
    load();
  }, [user]);

  const handleFollow = async (s: SuggestedUser) => {
    if (!user) return;
    setSuggestions(prev => prev.map(u => u.id === s.id ? { ...u, is_following: !u.is_following } : u));
    if (s.is_following) {
      await supabase.from("follows").delete().eq("follower_id", user.id).eq("following_id", s.id);
    } else {
      await supabase.from("follows").insert({ follower_id: user.id, following_id: s.id });
      toast(`Following @${s.username} 🔥`);
    }
  };

  const handleNotificationClick = async (n: Notification) => {
    // Mark this one as read
    if (!n.is_read) await markOneRead(n.id);

    // Navigate based on type
    switch (n.type) {
      case "like":
      case "reshare":
      case "tag":
      case "mention":
        if (n.post_id) navigate(`/post/${n.post_id}`);
        break;
      case "comment":
      case "reply":
        // Go to post — the comment will be visible there
        if (n.post_id) navigate(`/post/${n.post_id}`);
        else if (n.actor_id) navigate(`/profile/${n.actor_id}`);
        break;
      case "follow":
        if (n.actor_id) navigate(`/profile/${n.actor_id}`);
        break;
      case "message":
        if (n.actor_id) navigate(`/inbox/${n.actor_id}`);
        break;
      default:
        if (n.post_id) navigate(`/post/${n.post_id}`);
        else if (n.actor_id) navigate(`/profile/${n.actor_id}`);
    }
  };

  const filtered = notifications.filter(n => {
    if (activeTab === "all") return true;
    if (activeTab === "likes") return n.type === "like";
    if (activeTab === "comments") return n.type === "comment" || n.type === "reply" || n.type === "mention";
    if (activeTab === "follows") return n.type === "follow";
    return true;
  });

  const unreadFiltered = filtered.filter(n => !n.is_read).length;

  const TABS = [
    { key: "all", label: "All" },
    { key: "likes", label: "Likes" },
    { key: "comments", label: "Comments" },
    { key: "follows", label: "Follows" },
  ] as const;

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <div className="embr-gradient px-4 pt-12 pb-0 sticky top-0 z-40">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate(-1 as any)} className="text-white">
              <ArrowLeft size={22} />
            </button>
            <h1 className="text-white font-bold text-xl">Notifications</h1>
          </div>
          {unreadFiltered > 0 && (
            <button
              onClick={markAllRead}
              className="flex items-center gap-1.5 text-white/90 text-xs font-semibold bg-white/20 px-3 py-1.5 rounded-full"
            >
              <CheckCheck size={14} />
              Mark all read
            </button>
          )}
        </div>

        {/* Filter tabs */}
        <div className="flex gap-1 pb-3 overflow-x-auto no-scrollbar">
          {TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "px-4 py-1.5 rounded-full text-sm font-medium flex-shrink-0 transition-all",
                activeTab === tab.key
                  ? "bg-white text-primary shadow-sm"
                  : "text-white/70 bg-white/15"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* People you may know */}
      {activeTab === "all" && (suggestions.length > 0 || suggestionsLoading) && (
        <div className="border-b border-border bg-card">
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <div className="flex items-center gap-2">
              <UserPlus size={16} className="text-primary" />
              <h2 className="font-semibold text-sm">People you may know</h2>
            </div>
            <button onClick={() => navigate("/explore")} className="text-primary text-xs font-semibold">
              See all
            </button>
          </div>
          <div className="flex gap-3 px-4 pb-4 overflow-x-auto no-scrollbar">
            {suggestionsLoading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex flex-col items-center gap-2 flex-shrink-0 w-20 animate-pulse">
                    <div className="w-16 h-16 rounded-full bg-muted" />
                    <div className="h-2.5 w-14 bg-muted rounded" />
                    <div className="h-5 w-16 bg-muted rounded-full" />
                  </div>
                ))
              : suggestions.map(s => (
                  <div key={s.id} className="flex flex-col items-center gap-2 flex-shrink-0 w-20">
                    <button onClick={() => navigate(`/profile/${s.id}`)}>
                      <div className="w-16 h-16 rounded-full overflow-hidden bg-muted border-2 border-border">
                        {s.avatar_url
                          ? <img src={s.avatar_url} className="w-full h-full object-cover" alt={s.display_name} />
                          : <div className="w-full h-full embr-gradient flex items-center justify-center">
                              <span className="text-white font-bold text-xl">{s.display_name[0]}</span>
                            </div>
                        }
                      </div>
                    </button>
                    <p className="text-xs font-medium text-center w-full truncate">{s.username}</p>
                    {s.mutual_count && s.mutual_count > 0 && (
                      <p className="text-[10px] text-muted-foreground text-center">
                        {s.mutual_count} mutual{s.mutual_count > 1 ? "s" : ""}
                      </p>
                    )}
                    <button
                      onClick={() => handleFollow(s)}
                      className={cn(
                        "w-full py-1 rounded-full text-xs font-semibold transition-all",
                        s.is_following
                          ? "border border-border text-muted-foreground"
                          : "embr-gradient text-white"
                      )}
                    >
                      {s.is_following ? "Following" : "Follow"}
                    </button>
                  </div>
                ))
            }
          </div>
        </div>
      )}

      {/* Notification list */}
      <div className="divide-y divide-border">
        {loading && notifications.length === 0 && Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3 animate-pulse">
            <div className="w-12 h-12 rounded-full bg-muted flex-shrink-0" />
            <div className="flex-1">
              <div className="h-3 w-40 bg-muted rounded mb-1.5" />
              <div className="h-2.5 w-24 bg-muted rounded" />
            </div>
          </div>
        ))}

        {!loading && filtered.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-20 text-muted-foreground">
            <Bell size={48} className="text-muted opacity-40" />
            <p className="font-semibold">No notifications</p>
            <p className="text-sm">
              {activeTab === "all" ? "We'll let you know when something happens" : `No ${activeTab} yet`}
            </p>
          </div>
        )}

        <AnimatePresence initial={false}>
          {filtered.map((n, idx) => (
            <NotificationRow
              key={n.id}
              notification={n}
              index={idx}
              onClick={() => handleNotificationClick(n)}
              onProfileClick={() => n.actor_id && navigate(`/profile/${n.actor_id}`)}
            />
          ))}
        </AnimatePresence>
      </div>

      <BottomNav />
    </div>
  );
}

function NotificationRow({
  notification: n,
  index,
  onClick,
  onProfileClick,
}: {
  notification: Notification;
  index: number;
  onClick: () => void;
  onProfileClick: () => void;
}) {
  return (
    <motion.button
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ delay: Math.min(index * 0.03, 0.3) }}
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 px-4 py-3 text-left w-full transition-colors",
        !n.is_read ? "bg-primary/5" : "hover:bg-muted/40"
      )}
    >
      {/* Avatar with type badge */}
      <div className="relative flex-shrink-0">
        <button
          onClick={e => { e.stopPropagation(); onProfileClick(); }}
          className="block"
        >
          <div className="w-12 h-12 rounded-full overflow-hidden bg-muted ring-2 ring-border">
            {n.actor?.avatar_url ? (
              <img
                src={n.actor.avatar_url}
                className="w-full h-full object-cover"
                alt={n.actor.display_name}
              />
            ) : (
              <div className="w-full h-full embr-gradient flex items-center justify-center">
                <span className="text-white font-bold text-lg">
                  {(n.actor?.display_name || "?")[0].toUpperCase()}
                </span>
              </div>
            )}
          </div>
        </button>
        {/* Type badge */}
        <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-card border-2 border-card flex items-center justify-center text-sm shadow-sm">
          {TYPE_ICONS[n.type] || "🔔"}
        </div>
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0">
        <p className="text-sm leading-snug">
          <button
            onClick={e => { e.stopPropagation(); onProfileClick(); }}
            className="font-bold hover:underline"
          >
            {n.actor?.display_name || "Someone"}
          </button>
          <span className="text-foreground/80">
            {" "}{TYPE_MESSAGES[n.type] || n.message || "interacted with you"}
          </span>
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">{formatTimeAgo(n.created_at)}</p>

        {/* Navigation hint */}
        <p className="text-[10px] text-primary/70 mt-0.5 font-medium">
          {getNavigationHint(n)}
        </p>
      </div>

      {/* Post thumbnail */}
      {n.post && (
        <div className="w-12 h-12 rounded-xl overflow-hidden bg-muted flex-shrink-0 border border-border">
          {n.post.media_urls?.[0] || n.post.thumbnail_url ? (
            <img
              src={n.post.thumbnail_url || n.post.media_urls[0]}
              className="w-full h-full object-cover"
              alt=""
            />
          ) : (
            <div className="w-full h-full bg-muted flex items-center justify-center text-xs text-muted-foreground">
              📝
            </div>
          )}
        </div>
      )}

      {/* Unread dot */}
      {!n.is_read && (
        <div className="w-2.5 h-2.5 rounded-full bg-primary flex-shrink-0" />
      )}
    </motion.button>
  );
}

function getNavigationHint(n: Notification): string {
  switch (n.type) {
    case "comment":
    case "mention":
      return n.post_id ? "Tap to view post & comment →" : "";
    case "reply":
      return n.post_id ? "Tap to view conversation →" : "";
    case "like":
    case "reshare":
    case "tag":
      return n.post_id ? "Tap to view post →" : "";
    case "follow":
      return "Tap to view profile →";
    case "message":
      return "Tap to open chat →";
    default:
      return "";
  }
}
