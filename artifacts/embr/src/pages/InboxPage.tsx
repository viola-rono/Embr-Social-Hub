import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import BottomNav from "@/components/layout/BottomNav";
import { ArrowLeft, Search, Edit } from "lucide-react";
import { formatTimeAgo, cn } from "@/lib/utils";

interface Conversation {
  id: string;
  other_user: { id: string; username: string; display_name: string; avatar_url: string | null };
  last_message: string | null;
  unread_count: number;
  updated_at: string;
}

export default function InboxPage() {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const { data } = await supabase
        .from("conversations")
        .select(`
          id, last_message, updated_at,
          user1_id, user2_id, unread_count_user1, unread_count_user2,
          user1:user1_id(id, username, display_name, avatar_url),
          user2:user2_id(id, username, display_name, avatar_url)
        `)
        .or(`user1_id.eq.${user.id},user2_id.eq.${user.id}`)
        .order("updated_at", { ascending: false });

      if (data) {
        const convs: Conversation[] = data.map((c: any) => {
          const isUser1 = c.user1_id === user.id;
          const other = isUser1 ? c.user2 : c.user1;
          const unread = isUser1 ? c.unread_count_user1 : c.unread_count_user2;
          return { id: c.id, other_user: other, last_message: c.last_message, unread_count: unread, updated_at: c.updated_at };
        });
        setConversations(convs);
      }
      setLoading(false);
    };
    load();
  }, [user]);

  const filtered = q
    ? conversations.filter(c =>
        c.other_user.display_name.toLowerCase().includes(q.toLowerCase()) ||
        c.other_user.username.toLowerCase().includes(q.toLowerCase())
      )
    : conversations;

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="embr-gradient px-4 pt-12 pb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate(-1 as any)} className="text-white"><ArrowLeft size={22} /></button>
            <h1 className="text-white font-bold text-xl">Messages</h1>
          </div>
          <button onClick={() => navigate("/explore")} className="text-white"><Edit size={20} /></button>
        </div>
        <div className="flex items-center gap-2 bg-white/20 rounded-full px-4 py-2">
          <Search size={16} className="text-white/70" />
          <input
            placeholder="Search messages..."
            value={q}
            onChange={e => setQ(e.target.value)}
            className="flex-1 bg-transparent text-white placeholder:text-white/60 text-sm focus:outline-none"
          />
        </div>
      </div>

      <div className="divide-y divide-border">
        {loading && Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3 animate-pulse">
            <div className="w-14 h-14 rounded-full bg-muted" />
            <div className="flex-1">
              <div className="h-3.5 w-28 bg-muted rounded mb-2" />
              <div className="h-2.5 w-40 bg-muted rounded" />
            </div>
          </div>
        ))}

        {!loading && filtered.length === 0 && (
          <div className="text-center py-16 text-muted-foreground">
            <p className="text-4xl mb-3">💬</p>
            <p className="font-semibold">No messages yet</p>
            <p className="text-sm mt-1">Find someone to chat with</p>
            <button onClick={() => navigate("/explore")} className="mt-4 px-6 py-2 embr-gradient text-white rounded-full font-semibold text-sm">
              Explore People
            </button>
          </div>
        )}

        {filtered.map(conv => (
          <button
            key={conv.id}
            onClick={() => navigate(`/inbox/${conv.other_user.id}`)}
            className="flex items-center gap-3 px-4 py-3 w-full text-left hover:bg-muted/50 transition-colors"
          >
            <div className="relative">
              <div className="w-14 h-14 rounded-full overflow-hidden bg-muted">
                {conv.other_user.avatar_url
                  ? <img src={conv.other_user.avatar_url} className="w-full h-full object-cover" alt="" />
                  : <div className="w-full h-full embr-gradient flex items-center justify-center">
                      <span className="text-white text-xl font-bold">{conv.other_user.display_name[0]}</span>
                    </div>
                }
              </div>
              <div className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-green-400 border-2 border-card" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-0.5">
                <p className={cn("font-semibold text-sm", conv.unread_count > 0 ? "text-foreground" : "text-muted-foreground")}>{conv.other_user.display_name}</p>
                <p className="text-xs text-muted-foreground flex-shrink-0">{formatTimeAgo(conv.updated_at)}</p>
              </div>
              <div className="flex items-center justify-between">
                <p className={cn("text-sm truncate", conv.unread_count > 0 ? "font-medium text-foreground" : "text-muted-foreground")}>
                  {conv.last_message || "Start a conversation"}
                </p>
                {conv.unread_count > 0 && (
                  <span className="ml-2 min-w-[20px] h-5 rounded-full embr-gradient text-white text-xs font-bold flex items-center justify-center px-1.5">
                    {conv.unread_count}
                  </span>
                )}
              </div>
            </div>
          </button>
        ))}
      </div>

      <BottomNav />
    </div>
  );
}
