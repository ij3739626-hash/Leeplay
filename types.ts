
export interface User {
  id: string;
  email: string;
  is_admin: boolean;
}

export interface Playlist {
  id: number;
  title: string;
  description: string;
  cover_url: string;
  is_deleted: boolean;
  created_at: string;
}

export interface Track {
  id: number;
  playlist_id: number;
  title: string;
  artist: string;
  album_art: string;
  youtube_url?: string;
  video_id?: string;
  created_at: string;
}

export interface SearchResult {
  title: string;
  artist: string;
  album_art: string;
  video_id: string;
  analysis_score: number;
  spotify_url: string;
  melon_url: string;
}
