import { useEffect, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import BottomNav from "@/components/layout/BottomNav";
import { Search, ArrowLeft, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface UserResult {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_verified: boolean;
  followers_count: number;
  is_following?: boolean;
}

interface PostThumb {
  id: string;
  media_urls: string[];
  thumbnail_url: string | null;
  content_type: string;
}

export default function ExplorePage() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const initTag = params.get("tag") || "";
  const { user } = useAuth();
  const [q, setQ] = useState(initTag);
  const [activeQ, setActiveQ] = useState(initTag);
  const [users, setUsers] = useState<UserResult[]>([]);
  const [posts, setPosts] = useState<PostThumb[]>([]);
  const [tab, setTab] = useState<"users" | "posts">("users");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setActiveQ(q), 400);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setLoading(true);
      if (activeQ) {
        // Search users
        const { data: usersData } = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url, is_verified, followers_count")
          .or(`username.ilike.%${activeQ}%,display_name.ilike.%${activeQ}%`)
          .neq("id", user.id)
          .limit(30);
        if (usersData) {
          const ids = usersData.map(u => u.id);
          const { data: follows } = await supabase.from("follows").select("following_id").eq("follower_id", user.id).in("following_id", ids);
          const followSet = new Set(follows?.map(f => f.following_id) || []);
          setUsers(usersData.map(u => ({ ...u, is_following: followSet.has(u.id) })));
        }
        // Search posts by hashtag
        const { data: postsData } = await supabase
          .from("posts")
          .select("id, media_urls, thumbnail_url, content_type")
          .contains("hashtags", [activeQ.replace("#", "")])
          .eq("visibility", "public")
          .limit(30);
        setPosts(postsData || []);
      } else {
        // Show all users
        const { data: usersData } = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url, is_verified, followers_count")
          .neq("id", user.id)
          .order("followers_count", { ascending: false })
          .limit(50);
        if (usersData) {
          const ids = usersData.map(u => u.id);
          const { data: follows } = await supabase.from("follows").select("following_id").eq("follower_id", user.id).in("following_id", ids);
          const followSet = new Set(follows?.map(f => f.following_id) || []);
          setUsers(usersData.map(u => ({ ...u, is_following: followSet.has(u.id) })));
        }
        // Show explore posts (random/public)
        const { data: postsData } = await supabase
          .from("posts")
          .select("id, media_urls, thumbnail_url, content_type")
          .eq("visibility", "public")
          .not("media_urls", "eq", "{}")
          .order("views_count", { ascending: false })
          .limit(30);
        setPosts(postsData || []);
      }
      setLoading(false);
    };
    load();
  }, [activeQ, user]);

  const handleFollow = async (targetUser: UserResult) => {
    if (!user) return;
    const wasFollowing = targetUser.is_following;
    setUsers(prev => prev.map(u => u.id === targetUser.id ? { ...u, is_following: !wasFollowing } : u));
    if (wasFollowing) {
      await supabase.from("follows").delete().eq("follower_id", user.id).eq("following_id", targetUser.id);
      toast(`Unfollowed @${targetUser.username}`);
    } else {
      await supabase.from("follows").insert({ follower_id: user.id, following_id: targetUser.id });
      toast(`Following @${targetUser.username}`);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <div className="embr-gradient px-4 pt-12 pb-4 sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1 as any)} className="text-white">
            <ArrowLeft size={22} />
          </button>
          <div className="flex-1 flex items-center gap-2 bg-white/20 rounded-full px-4 py-2">
            <Search size={16} className="text-white/70" />
            <input
              type="text"
              placeholder="Search people or #hashtags"
              value={q}
              onChange={e => setQ(e.target.value)}
              className="flex-1 bg-transparent text-white placeholder:text-white/60 text-sm focus:outline-none"
            />
          </div>
        </div>
        <div className="flex gap-4 mt-3">
          {(["users", "posts"] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} className={cn("text-sm font-semibold capitalize pb-1 border-b-2 transition-colors", tab === t ? "text-white border-white" : "text-white/50 border-transparent")}>
              {t}
            </button>
          ))}
        </div>
      </div>

      {loading && <div className="flex justify-center py-8"><div className="w-8 h-8 embr-gradient rounded-full animate-pulse" /></div>}

      {tab === "users" && (
        <div className="px-4 py-3 flex flex-col gap-3">
          {users.map(u => (
            <div key={u.id} className="flex items-center gap-3 bg-card border border-border rounded-2xl p-3">
              <button onClick={() => navigate(`/profile/${u.id}`)} className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-12 h-12 rounded-full overflow-hidden bg-muted flex-shrink-0">
                  {u.avatar_url
                    ? <img src={u.avatar_url} className="w-full h-full object-cover" alt="" />
                    : <div className="w-full h-full embr-gradient flex items-center justify-center">
                        <span className="text-white font-bold">{u.display_name[0]}</span>
                      </div>
                  }
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <p className="font-semibold text-sm truncate">{u.display_name}</p>
                    {u.is_verified && <span className="text-primary text-xs">✓</span>}
                  </div>
                  <p className="text-xs text-muted-foreground">@{u.username}</p>
                  <p className="text-xs text-muted-foreground">{u.followers_count} followers</p>
                </div>
              </button>
              <button
                onClick={() => handleFollow(u)}
                className={cn(
                  "px-4 py-1.5 rounded-full text-sm font-semibold transition-all flex-shrink-0",
                  u.is_following
                    ? "bg-muted text-muted-foreground"
                    : "embr-gradient text-white"
                )}
              >
                {u.is_following ? "Following" : "Follow"}
              </button>
            </div>
          ))}
          {users.length === 0 && !loading && (
            <div className="text-center py-12 text-muted-foreground">
              <p className="text-3xl mb-2">🔍</p>
              <p className="font-semibold">No users found</p>
            </div>
          )}
        </div>
      )}

      {tab === "posts" && (
        <div className="grid grid-cols-3 gap-0.5 px-0.5 pt-1">
          {posts.map(p => (
            <button key={p.id} onClick={() => navigate(`/post/${p.id}`)} className="aspect-square overflow-hidden bg-muted relative">
              <img
                src={p.thumbnail_url || p.media_urls?.[0] || ""}
                className="w-full h-full object-cover"
                alt=""
              />
              {p.content_type === "video" && (
                <div className="absolute top-1 right-1 bg-black/60 rounded-sm px-1 py-0.5">
                  <span className="text-white text-[9px]">▶</span>
                </div>
              )}
            </button>
          ))}
        </div>
      )}

      <BottomNav />
    </div>
  );
}
