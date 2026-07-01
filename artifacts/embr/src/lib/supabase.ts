import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Missing Supabase environment variables");
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string;
          bio: string | null;
          avatar_url: string | null;
          location: string | null;
          website: string | null;
          is_verified: boolean;
          is_private: boolean;
          posts_count: number;
          followers_count: number;
          following_count: number;
          created_at: string;
        };
      };
      posts: {
        Row: {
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
          song_preview_url: string | null;
          hashtags: string[];
          tagged_user_ids: string[];
          theme: string | null;
          theme_color: string | null;
          visibility: "public" | "followers" | "private";
          likes_count: number;
          comments_count: number;
          views_count: number;
          saves_count: number;
          shares_count: number;
          is_reshare: boolean;
          original_post_id: string | null;
          created_at: string;
        };
      };
    };
  };
};
