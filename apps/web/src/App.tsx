import {useCallback, useEffect, useRef, useState} from 'react';
import {
  loadProfile,
  recordTrackScore,
  recordXp,
  saveProfile,
  type LessonGrade,
  type Track,
  type UserProfile
} from '@lyricflow/shared';
import {createPlayer, finishLogin, isConnected, logout, type SpotifyController} from './lib/spotify.js';
import {Header} from './components/Header.js';
import {ConnectScreen} from './components/ConnectScreen.js';
import {SearchScreen} from './components/SearchScreen.js';
import {LessonScreen} from './components/LessonScreen.js';

type Screen = 'loading' | 'connect' | 'search' | 'lesson';

export function App() {
  const [screen, setScreen] = useState<Screen>('loading');
  const [authError, setAuthError] = useState('');
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [selectedTrack, setSelectedTrack] = useState<Track | null>(null);

  const playerRef = useRef<SpotifyController | null>(null);
  const connectingRef = useRef(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [seconds, setSeconds] = useState(-1);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [playerStatus, setPlayerStatus] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await finishLogin();
      } catch (error) {
        if (active) setAuthError(error instanceof Error ? error.message : 'Erro no login do Spotify.');
      }
      if (!active) return;
      setScreen(isConnected() ? 'search' : 'connect');
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      playerRef.current?.disconnect();
    };
  }, []);

  const ensurePlayer = useCallback(() => {
    if (playerRef.current || connectingRef.current) return;
    connectingRef.current = true;
    setPlayerStatus('Conectando o player do Spotify…');
    createPlayer({
      onPosition: (secs, isPlaying, pos, dur) => {
        setSeconds(secs);
        setPlaying(isPlaying);
        setPositionMs(pos);
        setDurationMs(dur);
      },
      onStatus: text => {
        setPlayerStatus(text);
      },
      onReady: ready => {
        setPlayerReady(ready);
        if (ready) setPlayerStatus('');
      },
      onPlaying: isPlaying => setPlaying(isPlaying)
    })
      .then(controller => {
        playerRef.current = controller;
      })
      .catch(error => {
        setPlayerStatus(`Player indisponível: ${error instanceof Error ? error.message : String(error)}`);
      })
      .finally(() => {
        connectingRef.current = false;
      });
  }, []);

  const handleAwardXp = useCallback((amount: number) => {
    setProfile(prev => {
      const next = recordXp(prev, amount);
      saveProfile(next);
      return next;
    });
  }, []);

  const handleRecordScore = useCallback((trackId: string, grade: LessonGrade) => {
    setProfile(prev => {
      const next = recordTrackScore(prev, trackId, grade);
      saveProfile(next);
      return next;
    });
  }, []);

  const handleSelectTrack = useCallback((track: Track) => {
    setSelectedTrack(track);
    setSeconds(-1);
    setPositionMs(0);
    setDurationMs(track.duration * 1000);
    setScreen('lesson');
  }, []);

  const handleChangeTrack = useCallback(() => {
    void playerRef.current?.pause().catch(() => {});
    setScreen('search');
  }, []);

  const handleLogout = useCallback(() => {
    playerRef.current?.disconnect();
    logout();
  }, []);

  if (screen === 'loading') {
    return <div className="h-full grid place-items-center text-sm text-slate-500">Carregando LyricFlow AI…</div>;
  }

  return (
    <div className="h-full flex flex-col overflow-hidden bg-slate-50 text-slate-900">
      <Header
        connected={screen !== 'connect'}
        showChangeTrack={screen === 'lesson'}
        profile={profile}
        onChangeTrack={handleChangeTrack}
        onLogout={handleLogout}
      />

      <main className="flex-1 min-h-0 flex relative">
        {screen === 'connect' && <ConnectScreen initialError={authError} />}
        {screen === 'search' && <SearchScreen profile={profile} onSelectTrack={handleSelectTrack} />}
        {screen === 'lesson' && selectedTrack && (
          <LessonScreen
            track={selectedTrack}
            player={playerRef.current}
            playerReady={playerReady}
            playing={playing}
            seconds={seconds}
            positionMs={positionMs}
            durationMs={durationMs}
            playerStatus={playerStatus}
            onEnsurePlayer={ensurePlayer}
            onAwardXp={handleAwardXp}
            onRecordScore={handleRecordScore}
            onChangeTrack={handleChangeTrack}
          />
        )}
      </main>
    </div>
  );
}
