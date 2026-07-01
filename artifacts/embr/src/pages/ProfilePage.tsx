import { useEffect, useState } from "react";
import { useParams, useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import BottomNav from "@/components/layout/BottomNav";
import { ArrowLeft, Settings, Bell, Link2, MapPin, Calendar, Grid3X3, Film, Bookmark, Plus } from "lucide-react";
import { formatCount, cn } from "@/lib/utils";
import { toast } from "sonner";

interface PostThumb { id: string; media_urls: string[]; thumbnail_url: string | null; content_type: string; }

const HIGHLIGHTS = ["New", "Sunsets", "Travel", "Coffee", "Flowers", "My Dog"];

export default function ProfilePage() {
  const { userId } = useParams();
  const [, navigate] = useLocation();
  const { user, profile: myProfile, refreshProfile } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [posts, setPosts] = useState<PostThumb[]>([]);
  const [tab, setTab] = useState<"posts" | "reels" | "saved">("posts");
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(true);

  const targetId = userId || user?.id;
  const isOwn = !userId || userId === user?.id;

  useEffect(() => {
    if (!targetId) return;
    const load = async () => {
      const { data: profileData } = await supabase.from("profiles").select("*").eq("id", targetId).single();
      setProfile(profileData);
      if (!isOwn && user) {
        const { data: follow } = await supabase.from("follows").select("id").eq("follower_id", user.id).eq("following_id", targetId).maybeSingle();
        setIsFollowing(!!follow);
      }
      await loadPosts("posts", targetId);
      setLoading(false);
    };
    load();
  }, [targetId, user]);

  const loadPosts = async (t: string, uid: string) => {
    if (t === "saved") {
      const { data: saves } = await supabase.from("post_saves").select("post_id").eq("user_id", uid);
      if (saves?.length) {
        const { data: savedPosts } = await supabase.from("posts").select("id, media_urls, thumbnail_url, content_type").in("id", saves.map(s => s.post_id));
        setPosts(savedPosts || []);
      } else { setPosts([]); }
    } else {
      const query = supabase.from("posts").select("id, media_urls, thumbnail_url, content_type").eq("user_id", uid);
      if (t === "reels") query.eq("content_type", "video");
      const { data } = await query.order("created_at", { ascending: false });
      setPosts(data || []);
    }
  };

  const handleFollow = async () => {
    if (!user) return;
    if (isFollowing) {
      await supabase.from("follows").delete().eq("follower_id", user.id).eq("following_id", targetId!);
      setIsFollowing(false);
      setProfile((p: any) => p ? { ...p, followers_count: p.followers_count - 1 } : p);
      toast(`Unfollowed @${profile?.username}`);
    } else {
      await supabase.from("follows").insert({ follower_id: user.id, following_id: targetId });
      setIsFollowing(true);
      setProfile((p: any) => p ? { ...p, followers_count: p.followers_count + 1 } : p);
      toast(`Following @${profile?.username}`);
    }
  };

  const handleTabChange = async (t: "posts" | "reels" | "saved") => {
    setTab(t);
    await loadPosts(t, targetId!);
  };

  if (loading) return (
    <div className="min-h-screen bg-background animate-pulse">
      <div className="h-48 embr-gradient" />
      <div className="px-4 -mt-12">
        <div className="w-24 h-24 rounded-full bg-muted border-4 border-card" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header gradient */}
      <div className="embr-gradient h-36 relative px-4 pt-12 flex items-start justify-between">
        {!isOwn && <button onClick={() => navigate(-1 as any)} className="text-white"><ArrowLeft size={22} /></button>}
        {isOwn && <span />}
        <div className="flex items-center gap-3 text-white">
          <Bell size={20} />
          <Settings size={20} onClick={() => navigate("/settings")} className="cursor-pointer" />
        </div>
      </div>

      {/* Avatar + info */}
      <div className="px-4 pb-4">
        <div className="flex items-end justify-between -mt-12 mb-3">
          <div className="relative">
            <div className="w-24 h-24 rounded-full overflow-hidden bg-muted border-4 border-card">
              {profile?.avatar_url
                ? <img src={profile.avatar_url} className="w-full h-full object-cover" alt={profile.display_name} />
                : <div className="w-full h-full embr-gradient flex items-center justify-center">
                    <span className="text-white font-bold text-3xl">{(profile?.display_name || "U")[0]}</span>
                  </div>
              }
            </div>
            {profile?.id && <div className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-green-400 border-2 border-card" />}
          </div>
        </div>

        {/* Stats */}
        <div className="bg-muted rounded-2xl p-3 flex justify-around mb-4">
          {[
            { label: "Posts", value: profile?.posts_count || 0 },
            { label: "Followers", value: profile?.followers_count || 0 },
            { label: "Following", value: profile?.following_count || 0 },
          ].map(stat => (
            <div key={stat.label} className="text-center">
              <p className="font-bold text-lg">{formatCount(stat.value)}</p>
              <p className="text-xs text-muted-foreground">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Name + bio */}
        <div className="mb-4">
          <div className="flex items-center gap-2 mb-1">
            <h2 className="font-bold text-xl">{profile?.display_name}</h2>
            {profile?.is_verified && <span className="text-primary">✓</span>}
          </div>
          <p className="text-sm text-muted-foreground mb-0.5">@{profile?.username}</p>
          {profile?.bio && <p className="text-sm mt-2 leading-relaxed">{profile.bio}</p>}
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
            {profile?.location && (
              <span className="text-sm text-muted-foreground flex items-center gap-1">
                <MapPin size={12} /> {profile.location}
              </span>
            )}
            {profile?.created_at && (
              <span className="text-sm text-muted-foreground flex items-center gap-1">
                <Calendar size={12} /> Joined {new Date(profile.created_at).toLocaleDateString("en", { month: "long", year: "numeric" })}
              </span>
            )}
            {profile?.website && (
              <a href={profile.website} target="_blank" rel="noreferrer" className="text-sm text-primary flex items-center gap-1">
                <Link2 size={12} /> {profile.website.replace("https://", "")}
              </a>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex gap-2 mb-4">
          {isOwn ? (
            <>
              <button onClick={() => navigate("/settings")} className="flex-1 py-2 rounded-full border border-border font-semibold text-sm">Edit Profile</button>
              <button onClick={() => navigate("/settings")} className="flex-1 py-2 rounded-full border border-border font-semibold text-sm">Settings</button>
              <button className="w-10 h-10 rounded-full border border-border flex items-center justify-center">
                <Plus size={18} />
              </button>
            </>
          ) : (
            <>
              <button onClick={handleFollow} className={cn("flex-1 py-2 rounded-full font-semibold text-sm", isFollowing ? "border border-border text-foreground" : "embr-gradient text-white")}>
                {isFollowing ? "Following" : "Follow"}
              </button>
              <button onClick={() => navigate(`/inbox/${profile?.id}`)} className="flex-1 py-2 rounded-full border border-border font-semibold text-sm">Message</button>
            </>
          )}
        </div>

        {/* Highlights */}
        <div className="flex gap-4 overflow-x-auto no-scrollbar mb-4">
          {HIGHLIGHTS.map((h, i) => (
            <div key={i} className="flex flex-col items-center gap-1 flex-shrink-0">
              <div className={cn("w-16 h-16 rounded-full border-2 flex items-center justify-center", i === 0 ? "border-dashed border-border" : "border-border overflow-hidden bg-muted")}>
                {i === 0 ? <Plus size={20} className="text-muted-foreground" /> : <div className="w-full h-full embr-gradient opacity-60" />}
              </div>
              <span className="text-xs text-center w-16 truncate text-muted-foreground">{h}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-t border-border">
        {[
          { key: "posts", icon: Grid3X3 },
          { key: "reels", icon: Film },
          ...(isOwn ? [{ key: "saved", icon: Bookmark }] : []),
        ].map(({ key, icon: Icon }) => (
          <button
            key={key}
            onClick={() => handleTabChange(key as any)}
            className={cn("flex-1 py-3 flex justify-center border-b-2 transition-colors", tab === key ? "border-primary text-primary" : "border-transparent text-muted-foreground")}
          >
            <Icon size={20} />
          </button>
        ))}
      </div>

      {/* Posts grid */}
      <div className="grid grid-cols-3 gap-0.5">
        {posts.map(p => (
          <button key={p.id} onClick={() => navigate(`/post/${p.id}`)} className="aspect-square overflow-hidden bg-muted relative">
            <img src={p.thumbnail_url || p.media_urls?.[0] || ""} className="w-full h-full object-cover" alt="" />
            {p.content_type === "video" && (
              <div className="absolute top-1 right-1"><Film size={14} className="text-white drop-shadow" /></div>
            )}
          </button>
        ))}
        {posts.length === 0 && (
          <div className="col-span-3 py-16 text-center text-muted-foreground">
            <Grid3X3 size={32} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm">No posts yet</p>
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
