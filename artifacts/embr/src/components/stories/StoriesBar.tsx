import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

interface StoryGroup {
  user: { id: string; username: string; display_name: string; avatar_url: string | null };
  hasUnviewed: boolean;
}

export default function StoriesBar() {
  const [, navigate] = useLocation();
  const { user, profile } = useAuth();
  const [groups, setGroups] = useState<StoryGroup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      // Get users that current user follows + self, then get their active stories
      const { data: followingIds } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", user.id);
      const ids = [user.id, ...(followingIds?.map(f => f.following_id) || [])];

      const { data: stories } = await supabase
        .from("stories")
        .select("user_id, id, profiles(id, username, display_name, avatar_url)")
        .in("user_id", ids)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false });

      if (!stories) { setLoading(false); return; }

      // Get viewed stories
      const { data: viewed } = await supabase
        .from("story_views")
        .select("story_id")
        .eq("user_id", user.id);
      const viewedIds = new Set(viewed?.map(v => v.story_id) || []);

      // Group by user
      const map = new Map<string, StoryGroup>();
      for (const s of stories) {
        const p = (s.profiles as any);
        if (!p) continue;
        if (!map.has(s.user_id)) {
          map.set(s.user_id, {
            user: { id: p.id, username: p.username, display_name: p.display_name, avatar_url: p.avatar_url },
            hasUnviewed: false,
          });
        }
        if (!viewedIds.has(s.id)) map.get(s.user_id)!.hasUnviewed = true;
      }
      setGroups(Array.from(map.values()));
      setLoading(false);
    };
    load();
  }, [user]);

  return (
    <div className="flex gap-4 px-4 py-3 overflow-x-auto no-scrollbar">
      {/* Your story */}
      <button
        onClick={() => navigate("/create")}
        className="flex flex-col items-center gap-1 flex-shrink-0"
      >
        <div className="relative w-16 h-16">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-muted border-2 border-border flex items-center justify-center">
            {profile?.avatar_url
              ? <img src={profile.avatar_url} className="w-full h-full object-cover" alt="You" />
              : <div className="w-full h-full embr-gradient flex items-center justify-center">
                  <span className="text-white font-bold text-xl">{(profile?.display_name || "Y")[0]}</span>
                </div>
            }
          </div>
          <div className="absolute bottom-0 right-0 w-5 h-5 rounded-full embr-gradient flex items-center justify-center border-2 border-card">
            <Plus size={10} className="text-white" />
          </div>
        </div>
        <span className="text-xs text-muted-foreground w-16 text-center truncate">Your Story</span>
      </button>

      {/* Skeleton */}
      {loading && Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="flex flex-col items-center gap-1 flex-shrink-0">
          <div className="w-16 h-16 rounded-full bg-muted animate-pulse" />
          <div className="w-12 h-2 rounded bg-muted animate-pulse" />
        </div>
      ))}

      {/* Story groups */}
      {!loading && groups.filter(g => g.user.id !== user?.id).map(g => (
        <button key={g.user.id} className="flex flex-col items-center gap-1 flex-shrink-0">
          <div className={cn("w-16 h-16 rounded-full", g.hasUnviewed ? "story-ring" : "border-2 border-border")}>
            <div className={cn(g.hasUnviewed ? "story-ring-inner" : "")}>
              <div className="w-14 h-14 rounded-full overflow-hidden bg-muted flex items-center justify-center mx-auto">
                {g.user.avatar_url
                  ? <img src={g.user.avatar_url} className="w-full h-full object-cover" alt={g.user.display_name} />
                  : <span className="font-bold text-lg text-muted-foreground">{g.user.display_name[0]}</span>
                }
              </div>
            </div>
          </div>
          <span className="text-xs text-foreground w-16 text-center truncate">{g.user.username}</span>
        </button>
      ))}
    </div>
  );
}
