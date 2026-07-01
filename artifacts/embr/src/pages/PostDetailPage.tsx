import { useEffect, useState, useRef } from "react";
import { useLocation, useParams } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, Heart, Send, Smile, MoreHorizontal, ChevronDown } from "lucide-react";
import { formatTimeAgo, formatCount, cn } from "@/lib/utils";
import { toast } from "sonner";
import PostCard from "@/components/post/PostCard";
import BottomNav from "@/components/layout/BottomNav";

interface Comment {
  id: string;
  user_id: string;
  content: string;
  likes_count: number;
  replies_count: number;
  is_liked?: boolean;
  created_at: string;
  parent_comment_id: string | null;
  profiles?: { id: string; username: string; display_name: string; avatar_url: string | null };
}

export default function PostDetailPage() {
  const { id } = useParams();
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const [post, setPost] = useState<any>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [replies, setReplies] = useState<Record<string, Comment[]>>({});
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());
  const [newComment, setNewComment] = useState("");
  const [replyTo, setReplyTo] = useState<{ id: string; username: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      const { data: postData } = await supabase
        .from("posts")
        .select("*, profiles(id, username, display_name, avatar_url, is_verified)")
        .eq("id", id)
        .single();
      if (postData && user) {
        const [{ data: likes }, { data: saves }] = await Promise.all([
          supabase.from("post_likes").select("reaction").eq("post_id", id).eq("user_id", user.id).maybeSingle(),
          supabase.from("post_saves").select("id").eq("post_id", id).eq("user_id", user.id).maybeSingle(),
        ]);
        setPost({ ...postData, is_liked: !!likes, my_reaction: likes?.reaction || null, is_saved: !!saves });
        // Record view
        supabase.from("post_views").insert({ post_id: id, user_id: user.id });
      }
      // Load top-level comments
      const { data: commentsData } = await supabase
        .from("comments")
        .select("*, profiles(id, username, display_name, avatar_url)")
        .eq("post_id", id)
        .is("parent_comment_id", null)
        .order("created_at", { ascending: false });

      if (commentsData && user) {
        const commentIds = commentsData.map(c => c.id);
        const { data: likedComments } = await supabase
          .from("comment_likes")
          .select("comment_id")
          .eq("user_id", user.id)
          .in("comment_id", commentIds);
        const likedSet = new Set(likedComments?.map(l => l.comment_id) || []);
        setComments(commentsData.map(c => ({ ...c, is_liked: likedSet.has(c.id) })));
      }
      setLoading(false);
    };
    load();
  }, [id, user]);

  const loadReplies = async (commentId: string) => {
    if (replies[commentId]) {
      setExpandedReplies(prev => {
        const next = new Set(prev);
        next.has(commentId) ? next.delete(commentId) : next.add(commentId);
        return next;
      });
      return;
    }
    const { data } = await supabase
      .from("comments")
      .select("*, profiles(id, username, display_name, avatar_url)")
      .eq("parent_comment_id", commentId)
      .order("created_at");
    if (data) {
      setReplies(prev => ({ ...prev, [commentId]: data }));
      setExpandedReplies(prev => new Set([...prev, commentId]));
    }
  };

  const handleSubmit = async () => {
    if (!newComment.trim() || !user) return;
    const content = newComment.trim();
    setNewComment("");
    const payload: any = { post_id: id, user_id: user.id, content };
    if (replyTo) payload.parent_comment_id = replyTo.id;
    const { data, error } = await supabase
      .from("comments")
      .insert(payload)
      .select("*, profiles(id, username, display_name, avatar_url)")
      .single();
    if (error) { toast.error("Failed to post"); return; }
    if (replyTo) {
      setReplies(prev => ({ ...prev, [replyTo.id]: [...(prev[replyTo.id] || []), data] }));
      setExpandedReplies(prev => new Set([...prev, replyTo.id]));
    } else {
      setComments(prev => [{ ...data, is_liked: false }, ...prev]);
    }
    setReplyTo(null);
  };

  const handleLikeComment = async (comment: Comment) => {
    if (!user) return;
    const was = comment.is_liked;
    setComments(prev => prev.map(c => c.id === comment.id ? { ...c, is_liked: !was, likes_count: was ? c.likes_count - 1 : c.likes_count + 1 } : c));
    if (was) await supabase.from("comment_likes").delete().eq("comment_id", comment.id).eq("user_id", user.id);
    else await supabase.from("comment_likes").insert({ comment_id: comment.id, user_id: user.id });
  };

  return (
    <div className="min-h-screen bg-background flex flex-col pb-32">
      {/* Header */}
      <div className="embr-gradient px-4 pt-12 pb-4 flex items-center gap-3">
        <button onClick={() => navigate(-1 as any)} className="text-white">
          <ArrowLeft size={22} />
        </button>
        <h2 className="text-white font-bold text-lg">Post</h2>
      </div>

      {post && (
        <div className="px-3 pt-3">
          <PostCard
            post={post}
            onDelete={() => navigate("/")}
          />
        </div>
      )}

      {/* Comments */}
      <div className="flex-1 px-3">
        <h3 className="font-semibold text-sm mb-3 text-muted-foreground">
          {comments.length} Comments
        </h3>

        {loading && !post && Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex gap-3 mb-4 animate-pulse">
            <div className="w-9 h-9 rounded-full bg-muted flex-shrink-0" />
            <div className="flex-1">
              <div className="h-3 w-24 bg-muted rounded mb-1.5" />
              <div className="h-3 w-full bg-muted rounded" />
            </div>
          </div>
        ))}

        {comments.map(comment => (
          <div key={comment.id} className="mb-4">
            <CommentRow
              comment={comment}
              onLike={() => handleLikeComment(comment)}
              onReply={() => { setReplyTo({ id: comment.id, username: comment.profiles?.username || "" }); inputRef.current?.focus(); }}
            />
            {/* Replies */}
            {comment.replies_count > 0 && (
              <button
                onClick={() => loadReplies(comment.id)}
                className="ml-12 text-primary text-xs font-semibold flex items-center gap-1 mt-1"
              >
                <ChevronDown size={14} className={cn(expandedReplies.has(comment.id) ? "rotate-180" : "")} />
                {expandedReplies.has(comment.id) ? "Hide" : `View ${comment.replies_count}`} {comment.replies_count === 1 ? "reply" : "replies"}
              </button>
            )}
            {expandedReplies.has(comment.id) && (replies[comment.id] || []).map(reply => (
              <div key={reply.id} className="ml-10 mt-2">
                <CommentRow comment={reply} onLike={() => {}} onReply={() => { setReplyTo({ id: comment.id, username: reply.profiles?.username || "" }); inputRef.current?.focus(); }} />
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Comment Input */}
      <div className="fixed bottom-16 left-0 right-0 bg-card border-t border-border px-4 py-3 z-30">
        {replyTo && (
          <div className="flex items-center justify-between mb-2 text-xs text-muted-foreground">
            <span>Replying to <span className="text-primary font-semibold">@{replyTo.username}</span></span>
            <button onClick={() => setReplyTo(null)} className="text-muted-foreground">✕</button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={newComment}
            onChange={e => setNewComment(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSubmit()}
            placeholder="Add a comment..."
            className="flex-1 bg-muted rounded-full px-4 py-2.5 text-sm focus:outline-none text-foreground placeholder:text-muted-foreground"
          />
          <button onClick={() => toast("Emoji picker coming soon")} className="text-muted-foreground">
            <Smile size={22} />
          </button>
          <button
            onClick={handleSubmit}
            disabled={!newComment.trim()}
            className="w-9 h-9 rounded-full embr-gradient flex items-center justify-center disabled:opacity-40"
          >
            <Send size={15} className="text-white" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground mt-1 text-center">Max 2MB per media file</p>
      </div>
    </div>
  );
}

function CommentRow({ comment, onLike, onReply }: { comment: Comment; onLike: () => void; onReply: () => void }) {
  const p = comment.profiles;
  return (
    <div className="flex gap-3">
      <div className="w-9 h-9 rounded-full overflow-hidden bg-muted flex-shrink-0">
        {p?.avatar_url
          ? <img src={p.avatar_url} className="w-full h-full object-cover" alt="" />
          : <div className="w-full h-full embr-gradient flex items-center justify-center">
              <span className="text-white text-sm font-bold">{(p?.display_name || "U")[0]}</span>
            </div>
        }
      </div>
      <div className="flex-1">
        <div className="bg-muted rounded-2xl px-3 py-2">
          <p className="font-semibold text-xs mb-0.5">{p?.display_name}</p>
          <p className="text-sm">{comment.content}</p>
        </div>
        <div className="flex items-center gap-4 mt-1 px-1">
          <span className="text-xs text-muted-foreground">{formatTimeAgo(comment.created_at)}</span>
          <button onClick={onLike} className={cn("text-xs font-semibold", comment.is_liked ? "text-primary" : "text-muted-foreground")}>Like</button>
          <button onClick={onReply} className="text-xs font-semibold text-muted-foreground">Reply</button>
        </div>
      </div>
      <button onClick={onLike} className="flex flex-col items-center gap-0.5 self-start pt-2">
        <Heart size={14} className={comment.is_liked ? "text-primary fill-current" : "text-muted-foreground"} />
        {comment.likes_count > 0 && <span className="text-xs text-muted-foreground">{comment.likes_count}</span>}
      </button>
    </div>
  );
}
