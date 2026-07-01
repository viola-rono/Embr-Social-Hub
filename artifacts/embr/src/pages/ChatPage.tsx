import { useEffect, useState, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, Send, Phone, Video } from "lucide-react";
import { formatTimeAgo, cn } from "@/lib/utils";

interface Message {
  id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

export default function ChatPage() {
  const { userId } = useParams();
  const [, navigate] = useLocation();
  const { user, profile } = useAuth();
  const [otherUser, setOtherUser] = useState<any>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [convId, setConvId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user || !userId) return;
    const load = async () => {
      // Load other user profile
      const { data: otherProfile } = await supabase.from("profiles").select("*").eq("id", userId).single();
      setOtherUser(otherProfile);

      // Find or create conversation
      const { data: existing } = await supabase
        .from("conversations")
        .select("id")
        .or(`and(user1_id.eq.${user.id},user2_id.eq.${userId}),and(user1_id.eq.${userId},user2_id.eq.${user.id})`)
        .maybeSingle();

      let cid = existing?.id;
      if (!cid) {
        const { data: created } = await supabase
          .from("conversations")
          .insert({ user1_id: user.id, user2_id: userId })
          .select("id")
          .single();
        cid = created?.id;
      }
      setConvId(cid || null);

      if (cid) {
        const { data: msgs } = await supabase
          .from("messages")
          .select("*")
          .eq("conversation_id", cid)
          .order("created_at");
        setMessages(msgs || []);
      }
      setLoading(false);
    };
    load();
  }, [user, userId]);

  // Real-time messages
  useEffect(() => {
    if (!convId) return;
    const channel = supabase
      .channel(`messages:${convId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${convId}` },
        payload => setMessages(prev => [...prev, payload.new as Message])
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [convId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    if (!text.trim() || !user || !convId) return;
    const content = text.trim();
    setText("");
    // Optimistic
    const tempMsg: Message = { id: `temp-${Date.now()}`, sender_id: user.id, content, is_read: false, created_at: new Date().toISOString() };
    setMessages(prev => [...prev, tempMsg]);

    const { data: msg } = await supabase
      .from("messages")
      .insert({ conversation_id: convId, sender_id: user.id, content })
      .select()
      .single();

    if (msg) {
      setMessages(prev => prev.map(m => m.id === tempMsg.id ? msg : m));
      // Update conversation last_message
      await supabase.from("conversations").update({ last_message: content, updated_at: new Date().toISOString() }).eq("id", convId);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Header */}
      <div className="embr-gradient px-4 pt-12 pb-4 flex items-center gap-3 flex-shrink-0">
        <button onClick={() => navigate("/inbox")} className="text-white"><ArrowLeft size={22} /></button>
        <div className="flex items-center gap-3 flex-1">
          <div className="w-10 h-10 rounded-full overflow-hidden bg-white/30">
            {otherUser?.avatar_url
              ? <img src={otherUser.avatar_url} className="w-full h-full object-cover" alt="" />
              : <div className="w-full h-full flex items-center justify-center">
                  <span className="text-white font-bold">{(otherUser?.display_name || "?")[0]}</span>
                </div>
            }
          </div>
          <div>
            <p className="text-white font-semibold text-sm">{otherUser?.display_name || "..."}</p>
            <p className="text-white/60 text-xs">@{otherUser?.username}</p>
          </div>
        </div>
        <div className="flex gap-3 text-white">
          <Phone size={20} />
          <Video size={20} />
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-2">
        {loading && <div className="flex justify-center py-8"><div className="w-8 h-8 embr-gradient rounded-full animate-pulse" /></div>}

        {messages.map((msg, i) => {
          const isMine = msg.sender_id === user?.id;
          const showTime = i === 0 || new Date(messages[i - 1].created_at).getMinutes() !== new Date(msg.created_at).getMinutes();
          return (
            <div key={msg.id}>
              {showTime && (
                <p className="text-xs text-muted-foreground text-center my-2">{formatTimeAgo(msg.created_at)}</p>
              )}
              <div className={cn("flex", isMine ? "justify-end" : "justify-start")}>
                {!isMine && (
                  <div className="w-8 h-8 rounded-full overflow-hidden bg-muted mr-2 flex-shrink-0 self-end">
                    {otherUser?.avatar_url
                      ? <img src={otherUser.avatar_url} className="w-full h-full object-cover" alt="" />
                      : <div className="w-full h-full embr-gradient flex items-center justify-center">
                          <span className="text-white text-xs font-bold">{(otherUser?.display_name || "?")[0]}</span>
                        </div>
                    }
                  </div>
                )}
                <div className={cn(
                  "max-w-[75%] px-4 py-2.5 rounded-2xl text-sm",
                  isMine ? "embr-gradient text-white rounded-br-sm" : "bg-card border border-border text-foreground rounded-bl-sm"
                )}>
                  {msg.content}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="flex-shrink-0 px-4 py-3 bg-card border-t border-border flex items-center gap-2">
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleSend()}
          placeholder="Message..."
          className="flex-1 bg-muted rounded-full px-4 py-2.5 text-sm focus:outline-none text-foreground placeholder:text-muted-foreground"
        />
        <button
          onClick={handleSend}
          disabled={!text.trim()}
          className="w-10 h-10 rounded-full embr-gradient flex items-center justify-center disabled:opacity-40 flex-shrink-0"
        >
          <Send size={16} className="text-white" />
        </button>
      </div>
    </div>
  );
}
