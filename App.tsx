
import React, { useState, useEffect, useRef } from 'react';
import { User, Playlist, Track, SearchResult } from './types';
import Navbar from './components/Navbar';
import { analyzeMusicQuery } from './services/geminiService';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<'home' | 'login' | 'detail' | 'admin'>('home');
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [playbackProgress, setPlaybackProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState("0:00");
  const [totalDuration, setTotalDuration] = useState("0:00");
  const [volume, setVolume] = useState(70);
  const [toast, setToast] = useState<{message: string, type: 'success' | 'error' | 'info'} | null>(null);
  const [rememberMe, setRememberMe] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'typing' | 'saving' | 'saved'>('idle');
  const [importing, setImporting] = useState(false);

  const [editTitle, setEditTitle] = useState('');
  const [editCover, setEditCover] = useState('');

  const playerRef = useRef<any>(null);
  const sortableRef = useRef<any>(null);
  const tableBodyRef = useRef<HTMLTableSectionElement>(null);
  const isPlayerReady = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds)) return "0:00";
    const min = Math.floor(seconds / 60);
    const sec = Math.floor(seconds % 60);
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  const initPlayer = () => {
    if (playerRef.current || !(window as any).YT || !(window as any).YT.Player) return;
    try {
      playerRef.current = new (window as any).YT.Player('yt-engine', {
        height: '0',
        width: '0',
        playerVars: { 
          'autoplay': 0, 
          'controls': 0, 
          'disablekb': 1,
          'enablejsapi': 1,
          'origin': window.location.origin,
          'rel': 0,
          'modestbranding': 1
        },
        events: {
          'onReady': (e: any) => {
            isPlayerReady.current = true;
            e.target.setVolume(volume);
          },
          'onStateChange': (e: any) => {
            const state = (window as any).YT.PlayerState;
            if (e.data === state.PLAYING) {
              setIsPlaying(true);
              setIsBuffering(false);
            } else if (e.data === state.BUFFERING) {
              setIsBuffering(true);
            } else if (e.data === state.PAUSED) {
              setIsPlaying(false);
              setIsBuffering(false);
            } else if (e.data === state.ENDED) {
              handleSkipForward();
            }
          },
          'onError': (e: any) => {
             let msg = "Playback restricted.";
             if (e.data === 150 || e.data === 101) msg = "Video playback forbidden on this domain.";
             else if (e.data === 2) msg = "Invalid Video ID provided.";
             showToast(msg, "error");
          }
        }
      });
    } catch (err) {
      console.error("Failed to initialize YT player", err);
    }
  };

  useEffect(() => {
    const savedUser = localStorage.getItem('leeplay_user') || sessionStorage.getItem('leeplay_user');
    if (savedUser) setUser(JSON.parse(savedUser));

    const savedPlaylists = localStorage.getItem('leeplay_playlists');
    if (savedPlaylists) {
      setPlaylists(JSON.parse(savedPlaylists));
    } else {
      const initial = [{ 
        id: 1, 
        title: "Main Archive", 
        description: "Your primary high-fidelity music storage.", 
        cover_url: "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?q=80&w=1000", 
        is_deleted: false, 
        created_at: new Date().toISOString() 
      }];
      setPlaylists(initial);
      localStorage.setItem('leeplay_playlists', JSON.stringify(initial));
    }

    const savedTracks = localStorage.getItem('leeplay_tracks');
    if (savedTracks) setTracks(JSON.parse(savedTracks));

    (window as any).onYouTubeIframeAPIReady = () => initPlayer();

    if (!(window as any).YT) {
      const tag = document.createElement('script');
      tag.src = "https://www.youtube.com/iframe_api";
      tag.onerror = () => showToast("Media engine load failed.", "error");
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag.parentNode?.insertBefore(tag, firstScriptTag);
    } else if ((window as any).YT.Player) {
      initPlayer();
    }

    const timer = setInterval(() => {
      if (playerRef.current && isPlayerReady.current && playerRef.current.getCurrentTime) {
        try {
          const curr = playerRef.current.getCurrentTime();
          const dur = playerRef.current.getDuration();
          if (dur > 0) {
            setPlaybackProgress((curr / dur) * 100);
            setCurrentTime(formatTime(curr));
            setTotalDuration(formatTime(dur));
          }
        } catch (e) {}
      }
    }, 500);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isEditMode || !selectedPlaylist) return;
    if (editTitle === selectedPlaylist.title && editCover === selectedPlaylist.cover_url) {
      setSaveStatus('idle');
      return;
    }
    setSaveStatus('typing');
    const timer = setTimeout(() => {
      setSaveStatus('saving');
      const updated = playlists.map(p => 
        p.id === selectedPlaylist.id ? { ...p, title: editTitle, cover_url: editCover } : p
      );
      setPlaylists(updated);
      setSelectedPlaylist(prev => prev ? { ...prev, title: editTitle, cover_url: editCover } : null);
      localStorage.setItem('leeplay_playlists', JSON.stringify(updated));
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2000);
    }, 3000);
    return () => clearTimeout(timer);
  }, [editTitle, editCover, isEditMode]);

  useEffect(() => {
    if (view === 'detail' && tableBodyRef.current && (window as any).Sortable) {
      sortableRef.current = (window as any).Sortable.create(tableBodyRef.current, {
        animation: 150,
        handle: ".drag-handle",
        ghostClass: "sortable-ghost",
        onEnd: (evt: any) => {
          const { oldIndex, newIndex } = evt;
          if (oldIndex === newIndex) return;
          setTracks(prevTracks => {
            const playlistTracks = prevTracks.filter(t => t.playlist_id === selectedPlaylist?.id);
            const otherTracks = prevTracks.filter(t => t.playlist_id !== selectedPlaylist?.id);
            const newOrder = [...playlistTracks];
            const [movedItem] = newOrder.splice(oldIndex, 1);
            newOrder.splice(newIndex, 0, movedItem);
            const finalTracks = [...otherTracks, ...newOrder];
            localStorage.setItem('leeplay_tracks', JSON.stringify(finalTracks));
            return finalTracks;
          });
        }
      });
    }
    return () => sortableRef.current?.destroy();
  }, [view, selectedPlaylist, tracks.length]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    showToast("Initializing data stream...", "info");

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const content = event.target?.result as string;
        let importedTracks: Partial<Track>[] = [];

        if (file.name.endsWith('.json')) {
          const data = JSON.parse(content);
          importedTracks = Array.isArray(data) ? data : (data.tracks || []);
        } else if (file.name.endsWith('.m3u')) {
          const lines = content.split('\n');
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].startsWith('#EXTINF:')) {
              const info = lines[i].split(',')[1];
              const nextLine = lines[i+1]?.trim();
              if (nextLine && !nextLine.startsWith('#')) {
                importedTracks.push({ title: info || 'Unknown Title', video_id: nextLine.split('v=')[1] || nextLine });
              }
            }
          }
        }

        if (importedTracks.length === 0) throw new Error("No valid records found.");

        const newPlaylist: Playlist = {
          id: Date.now(),
          title: `Imported: ${file.name.split('.')[0]}`,
          description: `Bulk integrated from ${file.name}`,
          cover_url: "https://images.unsplash.com/photo-1459749411177-042180ce673c?q=80&w=1000",
          is_deleted: false,
          created_at: new Date().toISOString()
        };

        const finalTracks: Track[] = importedTracks.map((it, idx) => ({
          id: Date.now() + idx,
          playlist_id: newPlaylist.id,
          title: it.title || 'Untitled Asset',
          artist: it.artist || 'Legacy Entity',
          album_art: it.album_art || "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?q=80&w=200",
          video_id: it.video_id,
          created_at: new Date().toISOString()
        }));

        const updatedPlaylists = [...playlists, newPlaylist];
        const updatedTracks = [...tracks, ...finalTracks];

        setPlaylists(updatedPlaylists);
        setTracks(updatedTracks);
        localStorage.setItem('leeplay_playlists', JSON.stringify(updatedPlaylists));
        localStorage.setItem('leeplay_tracks', JSON.stringify(updatedTracks));

        showToast(`Successfully integrated ${finalTracks.length} assets.`);
        setView('home');
      } catch (err) {
        showToast("Asset parsing failure.", "error");
      } finally {
        setImporting(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const playTrack = (track: Track) => {
    setCurrentTrack(track);
    if (playerRef.current && isPlayerReady.current && track.video_id) {
      try {
        playerRef.current.loadVideoById(track.video_id);
        playerRef.current.setVolume(volume);
        playerRef.current.unMute();
        playerRef.current.playVideo();
        setIsPlaying(true);
        showToast(`Now Streaming: ${track.title}`);
      } catch (e) {
        showToast("Player control error.", "error");
      }
    } else {
      showToast("Media resource pending player init.", "error");
      initPlayer();
    }
  };

  const togglePlayback = () => {
    if (!playerRef.current || !isPlayerReady.current) return;
    try {
      const state = playerRef.current.getPlayerState();
      if (state === 1) {
        playerRef.current.pauseVideo();
      } else {
        playerRef.current.playVideo();
      }
    } catch (e) {}
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!playerRef.current || !isPlayerReady.current) return;
    const percent = parseFloat(e.target.value);
    const duration = playerRef.current.getDuration();
    if (duration > 0) {
      const targetTime = (percent / 100) * duration;
      playerRef.current.seekTo(targetTime, true);
    }
  };

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>, videoId?: string) => {
    const target = e.currentTarget;
    if (!videoId) {
       target.src = "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?q=80&w=200";
       return;
    }
    const fallbacks = [
      `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
      `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`,
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
      `https://i.ytimg.com/vi/${videoId}/default.jpg`
    ];
    const currentSrc = target.src;
    let currentIdx = -1;
    for (let i = 0; i < fallbacks.length; i++) {
      if (currentSrc.includes(fallbacks[i].split('/').pop() || "")) {
        currentIdx = i;
        break;
      }
    }
    if (currentIdx < fallbacks.length - 1) {
      target.src = fallbacks[currentIdx + 1];
    } else if (!target.src.includes('unsplash')) {
      target.src = "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?q=80&w=200";
    }
  };

  const handleAISearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    setSearchResults([]);
    try {
      const results = await analyzeMusicQuery(searchQuery);
      if (results && results.length > 0) {
        setSearchResults(results);
      } else {
        showToast("No matches found.", "error");
      }
    } catch (error: any) {
      let errorMessage = "Search service failure.";
      if (error?.message?.toLowerCase().includes("api key")) errorMessage = "Invalid Gemini API Key.";
      showToast(errorMessage, "error");
    } finally {
      setIsSearching(false);
    }
  };

  const addTrack = (item: SearchResult) => {
    if (!selectedPlaylist) return showToast("Target archive missing.", "error");
    const newTrack: Track = {
      id: Date.now(),
      playlist_id: selectedPlaylist.id,
      title: item.title,
      artist: item.artist,
      album_art: item.album_art,
      video_id: item.video_id,
      created_at: new Date().toISOString()
    };
    const updated = [...tracks, newTrack];
    setTracks(updated);
    localStorage.setItem('leeplay_tracks', JSON.stringify(updated));
    showToast("Track integrated.");
  };

  const deleteTrack = (id: number) => {
    const updated = tracks.filter(t => t.id !== id);
    setTracks(updated);
    localStorage.setItem('leeplay_tracks', JSON.stringify(updated));
    showToast("Track purged.");
  };

  const handleSkipForward = () => {
    if (!selectedPlaylist) return;
    const plTracks = tracks.filter(t => t.playlist_id === selectedPlaylist.id);
    if (plTracks.length === 0) return;
    const idx = plTracks.findIndex(t => t.id === currentTrack?.id);
    const next = plTracks[(idx + 1) % plTracks.length];
    if (next) playTrack(next);
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    completeLogin('admin@leeplay.com', true);
  };

  const handleOAuthLogin = (provider: 'google' | 'github') => {
    showToast(`Initiating ${provider} authentication...`, "info");
    setTimeout(() => {
      completeLogin(`${provider}_user@leeplay.com`, false);
    }, 1200);
  };

  const completeLogin = (email: string, isAdmin: boolean) => {
    const newUser: User = { 
      id: `${isAdmin ? 'admin' : 'user'}-` + Date.now(), 
      email: email, 
      is_admin: isAdmin 
    };
    setUser(newUser);
    if (rememberMe) {
      localStorage.setItem('leeplay_user', JSON.stringify(newUser));
      sessionStorage.removeItem('leeplay_user');
    } else {
      sessionStorage.setItem('leeplay_user', JSON.stringify(newUser));
      localStorage.removeItem('leeplay_user');
    }
    setView('home');
    showToast(`Welcome back, ${email.split('@')[0]}.`);
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('leeplay_user');
    sessionStorage.removeItem('leeplay_user');
    setView('home');
    showToast("Session terminated.");
  };

  return (
    <div className="min-h-screen pb-40">
      <Navbar user={user} onLogout={handleLogout} onNavigate={(v: any) => setView(v)} />

      {toast && (
        <div className={`fixed top-24 left-1/2 -translate-x-1/2 z-[300] px-8 py-4 rounded-2xl shadow-2xl animate-in slide-in-from-top-4 flex items-center gap-3 font-bold border transition-all ${
          toast.type === 'success' ? 'bg-indigo-600 border-indigo-500 text-white' : 
          toast.type === 'error' ? 'bg-red-600 border-red-500 text-white shadow-red-500/20' : 
          'bg-zinc-800 border-zinc-700 text-zinc-100'
        }`}>
          <i className={`fas ${toast.type === 'success' ? 'fa-bolt' : toast.type === 'error' ? 'fa-triangle-exclamation' : 'fa-info-circle'}`}></i> {toast.message}
        </div>
      )}

      {importing && (
        <div className="fixed inset-0 z-[400] bg-black/80 backdrop-blur-md flex flex-col items-center justify-center">
          <div className="bg-indigo-600 w-20 h-20 rounded-[2rem] flex items-center justify-center mb-8 shadow-[0_0_50px_rgba(79,70,229,0.4)] animate-pulse">
            <i className="fas fa-file-import text-white text-3xl"></i>
          </div>
          <h2 className="text-3xl font-black uppercase italic tracking-tighter text-white">Integrating Archive</h2>
          <p className="text-zinc-500 text-sm mt-4 font-mono">Synchronizing metadata layers...</p>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-6">
        {view === 'home' && (
          <div className="py-10 animate-in fade-in duration-700">
            <div className="flex justify-between items-center mb-12">
              <h2 className="text-4xl font-black tracking-tighter uppercase italic text-zinc-100">Your Archive</h2>
              <div className="flex gap-4">
                <input type="file" ref={fileInputRef} onChange={handleImportFile} accept=".json,.m3u" className="hidden" />
                <button onClick={() => fileInputRef.current?.click()} className="glass px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:text-indigo-400 transition-all flex items-center gap-2">
                  <i className="fas fa-file-import"></i> Import Data
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
              {playlists.map(pl => (
                <div key={pl.id} onClick={() => { setSelectedPlaylist(pl); setEditTitle(pl.title); setEditCover(pl.cover_url); setView('detail'); }} className="glass p-6 rounded-[2.5rem] cursor-pointer group card-hover relative overflow-hidden">
                  <div className="relative aspect-square mb-6 overflow-hidden rounded-[2rem] shadow-2xl shine-container">
                    <img src={pl.cover_url} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" onError={(e) => handleImageError(e)} />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all backdrop-blur-[2px]">
                      <i className="fas fa-play text-4xl text-white transform scale-50 group-hover:scale-100 transition-transform duration-500"></i>
                    </div>
                  </div>
                  <h3 className="text-2xl font-black truncate text-zinc-100 uppercase tracking-tighter group-hover:text-indigo-400 transition-colors">{pl.title}</h3>
                  <p className="text-zinc-500 text-sm mt-2 font-medium italic">{pl.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {view === 'detail' && selectedPlaylist && (
          <div className="py-10 animate-in fade-in slide-in-from-bottom-5 duration-500">
            <div className="flex flex-col md:flex-row gap-16 items-center mb-16">
              <div className="relative shine-container">
                <img src={isEditMode ? editCover : selectedPlaylist.cover_url} className="w-80 h-80 rounded-[3rem] object-cover shadow-[0_30px_60px_rgba(0,0,0,0.6)] border border-white/10" onError={(e) => handleImageError(e)} />
                {!isEditMode && (
                   <div className="absolute -bottom-4 -right-4 bg-indigo-600 w-16 h-16 rounded-3xl flex items-center justify-center shadow-2xl border-4 border-[#09090b]">
                     <i className={`fas ${isBuffering ? 'fa-spinner fa-spin' : 'fa-compact-disc animate-spin-slow'} text-white text-2xl`}></i>
                  </div>
                )}
              </div>
              <div className="flex-1 w-full">
                {isEditMode ? (
                  <div className="space-y-6 max-w-xl animate-in slide-in-from-left-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-black uppercase tracking-[0.4em] text-indigo-500">Edit Mode Active</span>
                      <div className="flex items-center gap-2">
                        {saveStatus === 'typing' && <span className="text-[10px] text-zinc-500 animate-pulse uppercase font-black tracking-widest">Awaiting changes...</span>}
                        {saveStatus === 'saving' && <span className="text-[10px] text-indigo-400 flex items-center gap-2 uppercase font-black tracking-widest"><i className="fas fa-sync fa-spin"></i> Saving</span>}
                        {saveStatus === 'saved' && <span className="text-[10px] text-green-500 flex items-center gap-2 uppercase font-black tracking-widest"><i className="fas fa-check"></i> Changes Persisted</span>}
                      </div>
                    </div>
                    <input type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full bg-zinc-900 border border-zinc-800 p-5 rounded-2xl text-2xl font-black outline-none focus:border-indigo-500 transition-all text-white" placeholder="Collection Title" />
                    <input type="text" value={editCover} onChange={(e) => setEditCover(e.target.value)} className="w-full bg-zinc-900 border border-zinc-800 p-4 rounded-xl text-sm font-mono outline-none focus:border-indigo-500 transition-all text-white" placeholder="Cover Asset URL" />
                    <button onClick={() => setIsEditMode(false)} className="glass text-zinc-400 px-10 py-4 rounded-2xl font-black text-sm uppercase hover:text-white transition-colors">Finish Editing</button>
                  </div>
                ) : (
                  <>
                    <span className="text-xs font-black uppercase tracking-[0.4em] text-indigo-500 mb-4 block">Archive Record</span>
                    <h1 className="text-8xl font-black mb-6 tracking-tighter text-zinc-100 uppercase italic leading-tight">{selectedPlaylist.title}</h1>
                    <div className="flex gap-6 mt-12">
                      <button onClick={() => setIsEditMode(true)} className="glass px-8 py-4 rounded-full text-xs font-black uppercase tracking-widest hover:border-indigo-500/50 transition-all flex items-center gap-3">
                        <i className="fas fa-edit"></i> Edit Identity
                      </button>
                      <button onClick={() => setView('admin')} className="bg-indigo-600 px-8 py-4 rounded-full text-xs font-black uppercase tracking-widest shadow-lg shadow-indigo-500/30 flex items-center gap-3">
                        <i className="fas fa-plus"></i> Integrate Assets
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="glass rounded-[3rem] overflow-hidden border border-white/5 shadow-2xl">
              <table className="w-full text-left">
                <thead className="bg-white/5 border-b border-zinc-800 text-[10px] uppercase tracking-[0.3em] text-zinc-500 font-black">
                  <tr>
                    <th className="p-10 w-24 text-center">ID</th>
                    <th className="p-10">Asset Title</th>
                    <th className="p-10">Entity</th>
                    <th className="p-10 text-right">Command</th>
                  </tr>
                </thead>
                <tbody ref={tableBodyRef} className="divide-y divide-zinc-800/40">
                  {tracks.filter(t => t.playlist_id === selectedPlaylist.id).map((t, i) => (
                    <tr key={t.id} onClick={() => playTrack(t)} className={`track-row group cursor-pointer ${currentTrack?.id === t.id ? 'playing-row' : ''}`}>
                      <td className="p-10 text-center font-mono text-zinc-600 text-lg">
                        <div className="flex items-center gap-2">
                          <i className="fas fa-grip-vertical drag-handle text-zinc-800 cursor-grab active:cursor-grabbing hover:text-indigo-500 transition-colors mr-2"></i>
                          {String(i + 1).padStart(2, '0')}
                        </div>
                      </td>
                      <td className="p-10">
                        <div className="flex items-center gap-6">
                          <img src={`https://i.ytimg.com/vi/${t.video_id}/maxresdefault.jpg`} className="w-16 h-16 rounded-2xl object-cover shadow-xl border border-white/5 group-hover:scale-110 transition-transform" onError={(e) => handleImageError(e, t.video_id)} />
                          <span className={`font-black text-xl tracking-tight transition-colors ${currentTrack?.id === t.id ? 'text-indigo-400' : 'text-zinc-100 group-hover:text-indigo-400'}`}>{t.title}</span>
                        </div>
                      </td>
                      <td className="p-10 text-zinc-400 font-bold italic tracking-tight text-lg uppercase">{t.artist}</td>
                      <td className="p-10 text-right">
                        <button onClick={(e) => { e.stopPropagation(); deleteTrack(t.id); }} className="text-zinc-700 hover:text-red-500 transition-all p-3 bg-zinc-900/50 rounded-xl">
                          <i className="fas fa-trash-alt"></i>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {view === 'admin' && (
          <div className="py-10 animate-in fade-in duration-700">
            <h1 className="text-6xl font-black mb-16 tracking-tighter italic uppercase text-zinc-100 flex items-center gap-4">
              <i className="fas fa-satellite-dish text-indigo-500"></i> Asset Selection
            </h1>
            <div className="flex gap-4 mb-16">
              <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && handleAISearch()} className="flex-1 bg-zinc-900 border border-zinc-800 p-7 rounded-[2.5rem] outline-none focus:border-indigo-500 text-2xl font-black tracking-tight transition-all uppercase text-white" placeholder="Search Entity..." />
              <button onClick={handleAISearch} disabled={isSearching} className="bg-white text-black px-16 rounded-[2.5rem] font-black text-xl hover:bg-zinc-200 transition-all shadow-2xl disabled:opacity-50">
                {isSearching ? <i className="fas fa-circle-notch fa-spin"></i> : "FETCH DATA"}
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {searchResults.map((res, i) => (
                <div key={i} className="glass p-8 rounded-[3rem] flex flex-col gap-6 group hover:border-indigo-500 transition-all shadow-2xl bg-zinc-900/30 overflow-hidden relative">
                  <div className="flex items-center gap-8">
                    <div className="relative flex-shrink-0">
                      <img src={`https://i.ytimg.com/vi/${res.video_id}/maxresdefault.jpg`} className="w-32 h-32 rounded-3xl object-cover shadow-2xl border border-white/10 group-hover:scale-105 transition-transform" onError={(e) => handleImageError(e, res.video_id)} />
                      <div className="absolute -top-3 -left-3 bg-gradient-to-br from-indigo-500 to-purple-600 text-white px-3 py-1 rounded-2xl flex items-center justify-center font-black text-xs shadow-xl ring-2 ring-[#09090b]">
                        {Math.round(res.analysis_score)}% MATCH
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-2xl font-black truncate text-zinc-100 tracking-tight leading-tight uppercase italic">{res.title}</h4>
                      <p className="text-indigo-400 font-black uppercase text-xs tracking-widest mt-2 opacity-80">{res.artist}</p>
                      <div className="flex items-center gap-4 mt-6">
                        <a href={res.spotify_url} target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-[#1DB954] transition-colors text-xl"><i className="fab fa-spotify"></i></a>
                        <a href={res.melon_url} target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-[#00CD3C] transition-colors text-xl font-bold"><span className="text-sm">M</span></a>
                      </div>
                    </div>
                    <button onClick={() => addTrack(res)} className="bg-indigo-600 text-white w-16 h-16 rounded-3xl flex items-center justify-center hover:bg-white hover:text-black hover:scale-110 active:scale-95 transition-all shadow-2xl">
                      <i className="fas fa-plus text-xl"></i>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {view === 'login' && (
          <div className="max-w-xl mx-auto mt-24 p-16 glass rounded-[4rem] border-zinc-800 shadow-2xl animate-in zoom-in-95 duration-500">
            <div className="text-center mb-12">
               <div className="bg-indigo-600 w-24 h-24 rounded-[2rem] flex items-center justify-center mx-auto mb-8 shadow-2xl shadow-indigo-500/30">
                 <i className="fas fa-lock text-white text-5xl"></i>
               </div>
               <h2 className="text-5xl font-black tracking-tighter italic uppercase text-zinc-100">Unlock Core</h2>
            </div>
            <div className="grid grid-cols-2 gap-4 mb-10">
              <button onClick={() => handleOAuthLogin('google')} className="flex items-center justify-center gap-3 bg-white hover:bg-zinc-200 text-black py-4 rounded-2xl font-black text-sm uppercase transition-all shadow-xl"><i className="fab fa-google text-red-500"></i> Google</button>
              <button onClick={() => handleOAuthLogin('github')} className="flex items-center justify-center gap-3 bg-[#24292e] hover:bg-[#2f363d] text-white py-4 rounded-2xl font-black text-sm uppercase transition-all shadow-xl border border-white/5"><i className="fab fa-github"></i> GitHub</button>
            </div>
            <div className="flex items-center gap-4 mb-10">
              <div className="h-px flex-1 bg-zinc-800"></div>
              <span className="text-[10px] font-black uppercase text-zinc-600 tracking-widest">Or Secure Login</span>
              <div className="h-px flex-1 bg-zinc-800"></div>
            </div>
            <form onSubmit={handleLogin} className="space-y-8">
              <input type="email" required placeholder="Authorized ID" className="w-full bg-zinc-900 border border-zinc-800 p-6 rounded-[2rem] outline-none focus:border-indigo-500 font-black text-xl transition-all text-white" />
              <input type="password" required placeholder="Security Key" className="w-full bg-zinc-900 border border-zinc-800 p-6 rounded-[2rem] outline-none focus:border-indigo-500 font-black text-xl transition-all text-white" />
              <button type="submit" className="w-full bg-white text-black py-7 rounded-[2.5rem] font-black text-2xl uppercase italic tracking-tighter hover:bg-zinc-200 transition-all shadow-2xl">Unlock Interface</button>
            </form>
          </div>
        )}
      </main>

      <footer className="fixed bottom-0 left-0 right-0 glass border-t border-white/5 p-8 z-[200] backdrop-blur-[32px]">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-12">
          <div className="flex items-center gap-6 w-1/3">
            <div className="w-24 h-24 bg-zinc-900 rounded-[1.5rem] overflow-hidden shadow-2xl border border-white/5 flex-shrink-0 relative group shine-container">
              {currentTrack ? (
                <img src={`https://i.ytimg.com/vi/${currentTrack.video_id}/maxresdefault.jpg`} className="w-full h-full object-cover animate-in fade-in zoom-in-95 duration-500" onError={(e) => handleImageError(e, currentTrack.video_id)} />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <i className="fas fa-compact-disc text-3xl text-zinc-800 animate-spin-slow"></i>
                </div>
              )}
            </div>
            <div className="overflow-hidden min-w-0">
              <h4 className="font-black text-zinc-100 text-2xl truncate tracking-tight leading-tight uppercase italic">{currentTrack?.title || "STANDBY"}</h4>
              <p className="text-indigo-500 text-xs font-black tracking-[0.3em] uppercase mt-2 opacity-80">{currentTrack?.artist || "NO SIGNAL"}</p>
            </div>
          </div>
          <div className="flex flex-col items-center gap-5 flex-1">
            <div className="flex items-center gap-12">
              <button onClick={() => playerRef.current?.seekTo(Math.max(0, playerRef.current.getCurrentTime() - 10))} className="text-zinc-600 hover:text-white transition-all transform hover:scale-125"><i className="fas fa-backward-step text-2xl"></i></button>
              <button onClick={togglePlayback} className="bg-white text-black w-20 h-20 rounded-full flex items-center justify-center hover:scale-110 active:scale-90 transition-all shadow-[0_0_50px_rgba(255,255,255,0.2)] relative">
                <i className={`fas ${isPlaying ? 'fa-pause' : 'fa-play'} text-3xl ${!isPlaying ? 'pl-1' : ''}`}></i>
                {isBuffering && <i className="fas fa-circle-notch fa-spin absolute -top-1 -right-1 text-indigo-400 text-sm"></i>}
              </button>
              <button onClick={handleSkipForward} className="text-zinc-600 hover:text-white transition-all transform hover:scale-125"><i className="fas fa-forward-step text-2xl"></i></button>
            </div>
            <div className="w-full flex items-center gap-6">
              <span className="text-[10px] font-black font-mono text-zinc-600 w-12 text-right tracking-tighter">{currentTime}</span>
              <div className="h-1.5 flex-1 bg-zinc-900/50 rounded-full overflow-hidden relative group">
                <input type="range" min="0" max="100" step="0.1" value={playbackProgress} onChange={handleSeek} className="absolute inset-0 w-full h-full opacity-0 z-10 cursor-pointer" />
                <div className="h-full bg-indigo-600 transition-all duration-300 shadow-[0_0_20px_rgba(79,70,229,0.8)] relative" style={{ width: `${playbackProgress}%` }}>
                   <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full shadow-xl scale-0 group-hover:scale-100 transition-transform"></div>
                </div>
              </div>
              <span className="text-[10px] font-black font-mono text-zinc-600 w-12 tracking-tighter">{totalDuration}</span>
            </div>
          </div>
          <div className="w-1/3 flex justify-end items-center gap-6">
             <div className="flex items-center gap-4 bg-zinc-900/50 px-6 py-4 rounded-3xl border border-white/5">
                <i className={`fas ${volume === 0 ? 'fa-volume-mute' : volume < 50 ? 'fa-volume-low' : 'fa-volume-high'} text-zinc-500 text-xs`}></i>
                <input type="range" min="0" max="100" value={volume} onChange={(e) => { 
                  const v = parseInt(e.target.value);
                  setVolume(v); 
                  if(playerRef.current && isPlayerReady.current) {
                    playerRef.current.setVolume(v); 
                    if (v > 0) playerRef.current.unMute();
                  }
                }} className="w-32 accent-indigo-600 bg-zinc-800 rounded-full h-1 appearance-none cursor-pointer" />
             </div>
          </div>
        </div>
        <div id="yt-engine" className="fixed -top-[9999px] -left-[9999px] pointer-events-none invisible"></div>
      </footer>
    </div>
  );
};

export default App;
