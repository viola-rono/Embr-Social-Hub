import { useState, useCallback } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { formatTimeAgo, formatCount, cn } from "@/lib/utils";
import { Heart, MessageCircle, Bookmark, Share2, MoreHorizontal, Globe, Music, MapPin, Eye } from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

interface Post {
  id: string;
  user_id: string;
  text_content: string | null;
  media_urls: string[];
  media_type: "image" | "video" | null;
  thumbnail_url: string | null;
  content_type: "text" | "image" | "video";
  feeling: string | null;
  feeling_emoji: string | null;
  location: string | null;
  song_title: string | null;
  song_artist: string | null;
  hashtags: string[];
  theme_color: string | null;
  likes_count: number;
  comments_count: number;
  views_count: number;
  is_liked?: boolean;
  is_saved?: boolean;
  my_reaction?: string | null;
  created_at: string;
  profiles?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    is_verified: boolean;
  };
}

const REACTIONS = [
  { emoji: "👍", key: "like" },
  { emoji: "❤️", key: "love" },
  { emoji: "😂", key: "haha" },
  { emoji: "😮", key: "wow" },
  { emoji: "😢", key: "sad" },
  { emoji: "😡", key: "angry" },
];

export default function PostCard({ post: initialPost, onUpdate }: { post: Post; onUpdate?: (p: Post) => void }) {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const [post, setPost] = useState(initialPost);
  const [showReactions, setShowReactions] = useState(false);
  const [showAllMedia, setShowAllMedia] = useState(false);
  const [showAllText, setShowAllText] = useState(false);

  const profile = post.profiles;
  const visibleMedia = showAllMedia ? post.media_urls : post.media_urls.slice(0, 3);

  const handleLike = useCallback(async (reaction = "like") => {
    if (!user) return;
    setShowReactions(false);
    const wasLiked = post.is_liked;
    // Optimistic update
    setPost(p => ({
      ...p,
      is_liked: !wasLiked || p.my_reaction !== reaction,
      my_reaction: (!wasLiked || p.my_reaction !== reaction) ? reaction : null,
      likes_count: wasLiked && p.my_reaction === reaction ? p.likes_count - 1 : wasLiked ? p.likes_count : p.likes_count + 1,
    }));
    if (wasLiked && post.my_reaction === reaction) {
      await supabase.from("post_likes").delete().eq("post_id", post.id).eq("user_id", user.id);
    } else {
      await supabase.from("post_likes").upsert({ post_id: post.id, user_id: user.id, reaction }, { onConflict: "post_id,user_id" });
    }
  }, [user, post]);

  const handleSave = useCallback(async () => {
    if (!user) return;
    const wasSaved = post.is_saved;
    setPost(p => ({ ...p, is_saved: !wasSaved }));
    if (wasSaved) {
      await supabase.from("post_saves").delete().eq("post_id", post.id).eq("user_id", user.id);
      toast("Removed from saved");
    } else {
      await supabase.from("post_saves").insert({ post_id: post.id, user_id: user.id });
      toast("Post saved!");
    }
  }, [user, post]);

  const textContent = post.text_content || "";
  const isLong = textContent.length > 180;
  const displayText = isLong && !showAllText ? textContent.slice(0, 180) + "..." : textContent;

  const themeStyle = post.theme_color
    ? { background: post.theme_color, color: "white" }
    : undefined;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-card border border-border rounded-2xl overflow-hidden mb-3"
    >
      {/* Header */}
      <div className="flex items-center gap-3 p-3 pb-2">
        <button onClick={() => navigate(`/profile/${profile?.id || post.user_id}`)}>
          <div className={cn("w-11 h-11 rounded-full overflow-hidden bg-muted flex-shrink-0", profile?.avatar_url ? "" : "embr-gradient flex items-center justify-center")}>
            {profile?.avatar_url
              ? <img src={profile.avatar_url} className="w-full h-full object-cover" alt={profile.display_name} />
              : <span className="text-white font-bold text-lg">{(profile?.display_name || "U")[0].toUpperCase()}</span>
            }
          </div>
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1">
            <button onClick={() => navigate(`/profile/${profile?.id || post.user_id}`)} className="font-semibold text-sm truncate">
              {profile?.display_name || "User"}
            </button>
            {profile?.is_verified && <span className="text-primary text-xs">✓</span>}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>{formatTimeAgo(post.created_at)}</span>
            {post.location && (
              <>
                <span>·</span>
                <Globe size={10} />
                <span className="truncate max-w-[120px]">{post.location}</span>
              </>
            )}
          </div>
          {post.song_title && (
            <div className="flex items-center gap-1 text-xs text-primary mt-0.5">
              <Music size={10} />
              <span className="truncate">{post.song_title} – {post.song_artist}</span>
            </div>
          )}
        </div>
        <button className="text-muted-foreground p-1">
          <MoreHorizontal size={20} />
        </button>
      </div>

      {/* Text */}
      {post.text_content && (
        <div className="px-3 pb-2">
          {post.content_type === "text" && post.theme_color ? (
            <div
              className="rounded-xl p-6 text-center text-xl font-bold leading-snug min-h-[180px] flex items-center justify-center"
              style={themeStyle}
            >
              {post.text_content}
            </div>
          ) : (
            <p className="text-sm leading-relaxed">
              {displayText}
              {isLong && (
                <button onClick={() => setShowAllText(!showAllText)} className="text-primary font-semibold ml-1">
                  {showAllText ? "less" : "more"}
                </button>
              )}
            </p>
          )}
          {/* Hashtags */}
          {post.hashtags?.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {post.hashtags.map(tag => (
                <button key={tag} onClick={() => navigate(`/explore?tag=${tag}`)} className="text-primary text-sm font-medium">#{tag}</button>
              ))}
            </div>
          )}
          {/* Feeling */}
          {post.feeling && (
            <p className="text-sm text-muted-foreground mt-1">{post.feeling_emoji} feeling {post.feeling}</p>
          )}
        </div>
      )}

      {/* Media */}
      {post.media_urls?.length > 0 && post.content_type !== "text" && (
        <div className="relative">
          <button onClick={() => navigate(`/post/${post.id}`)} className="w-full block">
            {post.content_type === "video" ? (
              <div className="relative w-full aspect-[4/3] bg-black">
                <img
                  src={post.thumbnail_url || post.media_urls[0]}
                  className="w-full h-full object-cover"
                  alt="Video"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-16 h-16 rounded-full bg-black/50 flex items-center justify-center">
                    <div className="w-0 h-0 border-t-[12px] border-t-transparent border-l-[20px] border-l-white border-b-[12px] border-b-transparent ml-1.5" />
                  </div>
                </div>
              </div>
            ) : (
              <div className={cn(
                "grid gap-0.5",
                visibleMedia.length === 1 ? "grid-cols-1" :
                visibleMedia.length === 2 ? "grid-cols-2" : "grid-cols-3"
              )}>
                {visibleMedia.map((url, i) => (
                  <div key={i} className={cn(
                    "relative overflow-hidden bg-muted",
                    visibleMedia.length === 1 ? "aspect-[4/3]" : "aspect-square"
                  )}>
                    <img src={url} className="w-full h-full object-cover" alt="" />
                    {i === 2 && post.media_urls.length > 3 && !showAllMedia && (
                      <button
                        onClick={e => { e.stopPropagation(); setShowAllMedia(true); }}
                        className="absolute inset-0 bg-black/55 flex items-center justify-center"
                      >
                        <span className="text-white text-2xl font-bold">+{post.media_urls.length - 3}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </button>
          {/* Views */}
          <div className="absolute bottom-2 right-2 bg-black/50 rounded-full px-2 py-0.5 flex items-center gap-1">
            <Eye size={11} className="text-white" />
            <span className="text-white text-xs">{formatCount(post.views_count)}</span>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="flex items-center justify-between px-3 py-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-1">
          <span className="flex">👍❤️😂</span>
          <span>{formatCount(post.likes_count)} Likes</span>
        </div>
        <div className="flex items-center gap-3">
          <span><Eye size={12} className="inline mr-0.5" />{formatCount(post.views_count)}</span>
          <button onClick={() => navigate(`/post/${post.id}`)}>{post.comments_count} Comments</button>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center border-t border-border px-1">
        <div className="relative flex-1">
          <button
            className={cn("flex items-center justify-center gap-1.5 w-full py-2.5 text-sm font-medium transition-colors", post.is_liked ? "text-primary" : "text-muted-foreground")}
            onClick={() => handleLike(post.my_reaction || "like")}
            onContextMenu={e => { e.preventDefault(); setShowReactions(true); }}
          >
            <Heart size={18} className={post.is_liked ? "fill-current" : ""} />
            Like
          </button>
          <AnimatePresence>
            {showReactions && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.8, y: 10 }}
                className="absolute bottom-12 left-0 bg-card border border-border rounded-2xl shadow-xl p-2 flex gap-1 z-10"
              >
                {REACTIONS.map(r => (
                  <button key={r.key} onClick={() => handleLike(r.key)} className="text-2xl p-1 hover:scale-125 transition-transform active:scale-150">
                    {r.emoji}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <button
          className="flex items-center justify-center gap-1.5 flex-1 py-2.5 text-sm font-medium text-muted-foreground"
          onClick={() => navigate(`/post/${post.id}`)}
        >
          <MessageCircle size={18} />
          Comment
        </button>

        <button
          className={cn("flex items-center justify-center gap-1.5 flex-1 py-2.5 text-sm font-medium", post.is_saved ? "text-primary" : "text-muted-foreground")}
          onClick={handleSave}
        >
          <Bookmark size={18} className={post.is_saved ? "fill-current" : ""} />
          Save
        </button>
      </div>
    </motion.div>
  );
}
