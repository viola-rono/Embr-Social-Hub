import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

export interface Notification {
  id: string;
  type: "like" | "comment" | "follow" | "mention" | "reply" | "reshare" | "message" | "tag";
  is_read: boolean;
  message: string | null;
  created_at: string;
  actor_id: string | null;
  post_id: string | null;
  comment_id: string | null;
  actor?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
  post?: {
    id: string;
    media_urls: string[];
    thumbnail_url: string | null;
    content_type: string;
  };
}

interface NotificationsContextType {
  unreadCount: number;
  notifications: Notification[];
  loading: boolean;
  fetchNotifications: () => Promise<void>;
  markAllRead: () => Promise<void>;
  markOneRead: (id: string) => Promise<void>;
  clearBadge: () => void;
}

const NotificationsContext = createContext<NotificationsContextType>({
  unreadCount: 0,
  notifications: [],
  loading: false,
  fetchNotifications: async () => {},
  markAllRead: async () => {},
  markOneRead: async () => {},
  clearBadge: () => {},
});

const TYPE_TOAST: Record<string, string> = {
  like: "❤️ liked your post",
  comment: "💬 commented on your post",
  follow: "👤 started following you",
  mention: "📣 mentioned you",
  reply: "↩️ replied to your comment",
  reshare: "🔄 shared your post",
  message: "✉️ sent you a message",
  tag: "🏷️ tagged you in a post",
};

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("notifications")
      .select(`
        id, type, is_read, message, created_at, actor_id, post_id, comment_id,
        actor:actor_id(id, username, display_name, avatar_url),
        post:post_id(id, media_urls, thumbnail_url, content_type)
      `)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(60);
    const notifs = (data || []) as unknown as Notification[];
    setNotifications(notifs);
    setUnreadCount(notifs.filter(n => !n.is_read).length);
    setLoading(false);
  }, [user]);

  const markAllRead = useCallback(async () => {
    if (!user) return;
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    setUnreadCount(0);
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("is_read", false);
  }, [user]);

  const markOneRead = useCallback(async (id: string) => {
    setNotifications(prev =>
      prev.map(n => n.id === id ? { ...n, is_read: true } : n)
    );
    setUnreadCount(prev => Math.max(0, prev - 1));
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
  }, []);

  const clearBadge = useCallback(() => {
    setUnreadCount(0);
  }, []);

  // Initial load
  useEffect(() => {
    if (user) fetchNotifications();
  }, [user, fetchNotifications]);

  // Realtime subscription
  useEffect(() => {
    if (!user) return;

    // Clean up previous channel
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
    }

    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        async (payload) => {
          const newNotif = payload.new as Notification;

          // Fetch actor details
          if (newNotif.actor_id) {
            const { data: actor } = await supabase
              .from("profiles")
              .select("id, username, display_name, avatar_url")
              .eq("id", newNotif.actor_id)
              .single();
            if (actor) newNotif.actor = actor as any;
          }

          // Fetch post if referenced
          if (newNotif.post_id) {
            const { data: post } = await supabase
              .from("posts")
              .select("id, media_urls, thumbnail_url, content_type")
              .eq("id", newNotif.post_id)
              .single();
            if (post) newNotif.post = post as any;
          }

          setNotifications(prev => [newNotif, ...prev]);
          setUnreadCount(prev => prev + 1);

          // Show toast for incoming notification
          const actorName = newNotif.actor?.display_name || "Someone";
          const typeMsg = TYPE_TOAST[newNotif.type] || "interacted with you";
          toast(`${actorName} ${typeMsg}`, {
            duration: 4000,
          });
        }
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [user]);

  return (
    <NotificationsContext.Provider value={{
      unreadCount,
      notifications,
      loading,
      fetchNotifications,
      markAllRead,
      markOneRead,
      clearBadge,
    }}>
      {children}
    </NotificationsContext.Provider>
  );
}

export const useNotifications = () => useContext(NotificationsContext);
