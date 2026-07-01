import { useEffect, useState, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import BottomNav from "@/components/layout/BottomNav";
import StoriesBar from "@/components/stories/StoriesBar";
import PostCard from "@/components/post/PostCard";
import { Search, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = ["All", "Photos", "Videos", "Text"];

export default function HomePage() {
  const [, navigate] = useLocation();
  const { user, profile } = useAuth();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("All");
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const loaderRef = useRef<HTMLDivElement>(null);

  const fetchPosts = useCallback(async (reset = false) => {
    if (!user) return;
    const offset = reset ? 0 : page * 10;
    let query = supabase
      .from("posts")
      .select("*, profiles(id, username, display_name, avatar_url, is_verified)")
      .eq("visibility", "public")
      .order("created_at", { ascending: false })
      .range(offset, offset + 9);
    if (tab === "Photos") query = query.eq("content_type", "image");
    else if (tab === "Videos") query = query.eq("content_type", "video");
    else if (tab === "Text") query = query.eq("content_type", "text");

    const { data } = await query;
    if (!data) { setLoading(false); return; }

    // Enrich with like/save status
    const postIds = data.map(p => p.id);
    const [{ data: likes }, { data: saves }] = await Promise.all([
      supabase.from("post_likes").select("post_id, reaction").eq("user_id", user.id).in("post_id", postIds),
      supabase.from("post_saves").select("post_id").eq("user_id", user.id).in("post_id", postIds),
    ]);
    const likeMap = new Map(likes?.map(l => [l.post_id, l.reaction]) || []);
    const saveSet = new Set(saves?.map(s => s.post_id) || []);
    const enriched = data.map(p => ({
      ...p,
      is_liked: likeMap.has(p.id),
      my_reaction: likeMap.get(p.id) || null,
      is_saved: saveSet.has(p.id),
    }));

    if (reset) setPosts(enriched);
    else setPosts(prev => [...prev, ...enriched]);
    setHasMore(data.length === 10);
    setLoading(false);
  }, [user, tab, page]);

  useEffect(() => { setPage(0); setLoading(true); fetchPosts(true); }, [tab]);
  useEffect(() => { if (page > 0) fetchPosts(); }, [page]);

  // Infinite scroll
  useEffect(() => {
    if (!loaderRef.current || !hasMore) return;
    const obs = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) setPage(p => p + 1);
    }, { threshold: 0.1 });
    obs.observe(loaderRef.current);
    return () => obs.disconnect();
  }, [hasMore, loading]);

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <div className="embr-gradient px-4 pt-12 pb-4 sticky top-0 z-40">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-white font-bold text-xl">Hello, {profile?.display_name?.split(" ")[0] || "there"} 👋</h1>
            <p className="text-white/70 text-sm">What&apos;s on your mind?</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => navigate("/explore")} className="text-white">
              <Search size={22} />
            </button>
            <button onClick={() => navigate("/inbox")} className="text-white">
              <MessageCircle size={22} />
            </button>
          </div>
        </div>
      </div>

      {/* Stories */}
      <div className="bg-card border-b border-border">
        <StoriesBar />
      </div>

      {/* Create post bar */}
      <div className="bg-card border-b border-border px-4 py-3">
        <button
          onClick={() => navigate("/create")}
          className="w-full flex items-center gap-3"
        >
          <div className="w-9 h-9 rounded-full overflow-hidden bg-muted flex-shrink-0">
            {profile?.avatar_url
              ? <img src={profile.avatar_url} className="w-full h-full object-cover" alt="You" />
              : <div className="w-full h-full embr-gradient flex items-center justify-center">
                  <span className="text-white font-bold">{(profile?.display_name || "Y")[0]}</span>
                </div>
            }
          </div>
          <div className="flex-1 bg-muted rounded-full px-4 py-2 text-left text-sm text-muted-foreground">
            Share your thoughts...
          </div>
        </button>
        <div className="flex items-center justify-around mt-3">
          {[
            { emoji: "🖼️", label: "Photo", action: () => navigate("/create?type=photo") },
            { emoji: "🎬", label: "Video", action: () => navigate("/create?type=video") },
            { emoji: "😊", label: "Feeling", action: () => navigate("/create?type=feeling") },
          ].map(item => (
            <button key={item.label} onClick={item.action} className="flex items-center gap-1.5 text-sm text-muted-foreground font-medium px-3 py-1">
              <span>{item.emoji}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-4 py-3 overflow-x-auto no-scrollbar">
        {TABS.map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "px-4 py-1.5 rounded-full text-sm font-medium transition-all flex-shrink-0",
              tab === t ? "embr-gradient text-white shadow-sm" : "bg-muted text-muted-foreground"
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Posts */}
      <div className="px-3">
        {loading && posts.length === 0
          ? Array.from({ length: 3 }).map((_, i) => <PostSkeleton key={i} />)
          : posts.map(post => (
              <PostCard
                key={post.id}
                post={post}
                onDelete={id => setPosts(prev => prev.filter(p => p.id !== id))}
              />
            ))
        }
        {posts.length === 0 && !loading && (
          <div className="text-center py-16 text-muted-foreground">
            <p className="text-4xl mb-3">🔥</p>
            <p className="font-semibold">No posts yet</p>
            <p className="text-sm mt-1">Follow people or create your first post!</p>
          </div>
        )}
        <div ref={loaderRef} className="h-4" />
        {loading && posts.length > 0 && <PostSkeleton />}
      </div>

      <BottomNav />
    </div>
  );
}

function PostSkeleton() {
  return (
    <div className="bg-card border border-border rounded-2xl p-4 mb-3 animate-pulse">
      <div className="flex items-center gap-3 mb-3">
        <div className="w-11 h-11 rounded-full bg-muted" />
        <div className="flex-1">
          <div className="h-3.5 w-28 bg-muted rounded mb-1.5" />
          <div className="h-2.5 w-20 bg-muted rounded" />
        </div>
      </div>
      <div className="space-y-2 mb-3">
        <div className="h-3 bg-muted rounded w-full" />
        <div className="h-3 bg-muted rounded w-4/5" />
      </div>
      <div className="aspect-[4/3] bg-muted rounded-xl" />
    </div>
  );
}
