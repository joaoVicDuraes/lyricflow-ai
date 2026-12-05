import {useCallback, useEffect, useRef, useState} from 'react';
import {
  loadProfile,
  recordTrackScore,
  recordTrailStage,
  recordXp,
  saveProfile,
  type LessonGrade,
  type Track,
  type TrailStage,
  type UserProfile
} from '@lyricflow/shared';
import {createPlayer, finishLogin, isConnected, logout, type SpotifyController} from './lib/spotify.js';
import {Header} from './components/Header.js';
import {ConnectScreen} from './components/ConnectScreen.js';
import {HubScreen} from './components/HubScreen.js';
import {LessonScreen} from './components/LessonScreen.js';

type Screen = 'loading' | 'connect' | 'hub' | 'lesson';

export function App() {
  const [screen, setScreen] = useState<Screen>('loading');
  const [authError, setAuthError] = useState('');
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [selectedTrack, setSelectedTrack] = useState<Track | null>(null);
  const [selectedStage, setSelectedStage] = useState<TrailStage | null>(null);

  const playerRef = useRef<SpotifyController | null>(null);
  const connectingRef = useRef(false);
  const disposedRef = useRef(false);
  const playerGenerationRef = useRef(0);
  const [player, setPlayer] = useState<SpotifyController | null>(null);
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
      if (isConnected()) {
        setAuthError('');
        setScreen('hub');
      } else {
        setScreen('connect');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      playerGenerationRef.current += 1;
      connectingRef.current = false;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, []);

  const ensurePlayer = useCallback(() => {
    if (disposedRef.current || playerRef.current || connectingRef.current) return;
    const generation = ++playerGenerationRef.current;
    connectingRef.current = true;
    setPlayerStatus('Conectando o player do Spotify…');
    createPlayer({
      onPosition: (secs, isPlaying, pos, dur) => {
        if (disposedRef.current || playerGenerationRef.current !== generation) return;
        setSeconds(secs);
        setPlaying(isPlaying);
        setPositionMs(pos);
        setDurationMs(dur);
      },
      onStatus: text => {
        if (disposedRef.current || playerGenerationRef.current !== generation) return;
        setPlayerStatus(text);
      },
      onReady: ready => {
        if (disposedRef.current || playerGenerationRef.current !== generation) return;
        if (ready && !playerRef.current) return;
        setPlayerReady(ready);
        if (ready) setPlayerStatus('');
      },
      onPlaying: isPlaying => {
        if (disposedRef.current || playerGenerationRef.current !== generation) return;
        setPlaying(isPlaying);
      }
    })
      .then(controller => {
        if (disposedRef.current || playerGenerationRef.current !== generation) {
          controller.destroy();
          return;
        }
        playerRef.current = controller;
        setPlayer(controller);
        setPlayerReady(controller.ready);
        if (controller.ready) setPlayerStatus('');
      })
      .catch(error => {
        if (disposedRef.current || playerGenerationRef.current !== generation) return;
        setPlayer(null);
        setPlayerReady(false);
        setPlayerStatus(`Player indisponível: ${error instanceof Error ? error.message : String(error)}`);
      })
      .finally(() => {
        if (playerGenerationRef.current === generation) {
          connectingRef.current = false;
        }
      });
  }, []);

  const handleUpdateProfile = useCallback((updater: (prev: UserProfile) => UserProfile) => {
    setProfile(prev => {
      const next = updater(prev);
      saveProfile(next);
      return next;
    });
  }, []);

  const handleAwardXp = useCallback((amount: number) => {
    handleUpdateProfile(prev => recordXp(prev, amount));
  }, [handleUpdateProfile]);

  const handleRecordScore = useCallback((track: Track, grade: LessonGrade, trailStage: TrailStage | null) => {
    setProfile(prev => {
      let next = recordTrackScore(prev, track.id, grade, {
        title: track.title,
        artist: track.artist,
        cover: track.cover,
        uri: track.uri,
        album: track.album,
        duration: track.duration
      });
      if (trailStage) {
        next = recordTrailStage(next, trailStage.id, grade);
      }
      saveProfile(next);
      return next;
    });
  }, []);

  const handleSelectTrack = useCallback((track: Track, stage?: TrailStage) => {
    setSelectedTrack(track);
    setSelectedStage(stage || null);
    setSeconds(-1);
    setPositionMs(0);
    setDurationMs(track.duration * 1000);
    setScreen('lesson');
  }, []);

  const handleBackToHub = useCallback(() => {
    void playerRef.current?.pause().catch(() => {});
    setScreen('hub');
  }, []);

  const handleLogout = useCallback(() => {
    disposedRef.current = true;
    playerGenerationRef.current += 1;
    connectingRef.current = false;
    playerRef.current?.destroy();
    playerRef.current = null;
    setPlayer(null);
    setPlayerReady(false);
    setPlaying(false);
    logout();
  }, []);

  if (screen === 'loading') {
    return <div className="h-full grid place-items-center text-sm font-semibold text-brand-slate">Carregando LyricFlow AI…</div>;
  }

  return (
    <div className="h-full flex flex-col overflow-hidden bg-canvas text-brand-navy">
      <Header
        connected={screen !== 'connect'}
        showBackToHub={screen === 'lesson'}
        profile={profile}
        onBackToHub={handleBackToHub}
        onLogout={handleLogout}
      />

      <main className="flex-1 min-h-0 flex relative">
        {screen === 'connect' && <ConnectScreen initialError={authError} />}
        {screen === 'hub' && <HubScreen profile={profile} onSelectTrack={handleSelectTrack} />}
        {screen === 'lesson' && selectedTrack && (
          <LessonScreen
            track={selectedTrack}
            trailStage={selectedStage}
            profile={profile}
            player={player}
            playerReady={playerReady}
            playing={playing}
            seconds={seconds}
            positionMs={positionMs}
            durationMs={durationMs}
            playerStatus={playerStatus}
            onEnsurePlayer={ensurePlayer}
            onAwardXp={handleAwardXp}
            onRecordScore={handleRecordScore}
            onUpdateProfile={handleUpdateProfile}
            onBackToHub={handleBackToHub}
          />
        )}
      </main>
    </div>
  );
}
