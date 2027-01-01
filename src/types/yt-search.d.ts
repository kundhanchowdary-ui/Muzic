declare module 'yt-search' {
  export interface VideoSearchResult {
    videoId: string;
    title: string;
    seconds: number;
    thumbnail: string;
    author?: { name?: string };
  }

  export interface PlaylistSearchResult {
    title: string;
    videos: {
      videoId: string;
      title: string;
      thumbnail: string;
      duration?: { seconds?: number };
      author?: { name?: string };
    }[];
  }

  function search(query: string): Promise<{ videos: VideoSearchResult[] }>;
  function search(opts: { listId: string }): Promise<PlaylistSearchResult>;
  export default search;
}
