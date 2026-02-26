import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Chess, Move } from 'chess.js';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Settings as SettingsIcon, 
  History, 
  RotateCcw, 
  Trophy, 
  User, 
  Wifi, 
  Smartphone,
  ChevronLeft,
  Share2,
  Clock,
  Play,
  Pause,
  Undo2,
  Lightbulb,
  Bluetooth,
  Signal,
  X
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { cn } from './utils/cn';
import { THEMES, TIMER_PRESETS } from './constants';
import { GameRecord, ThemeType, AppSettings, DifficultyType, UserStats } from './types';
import { getBestMove } from './services/aiService';

// --- Components ---

const PieceIcon = ({ type, color }: { type: string; color: string }) => {
  const baseUrl = "https://upload.wikimedia.org/wikipedia/commons";
  const pieces: Record<string, string> = {
    wP: `${baseUrl}/4/45/Chess_plt45.svg`,
    wN: `${baseUrl}/7/70/Chess_nlt45.svg`,
    wB: `${baseUrl}/b/b1/Chess_blt45.svg`,
    wR: `${baseUrl}/7/72/Chess_rlt45.svg`,
    wQ: `${baseUrl}/1/15/Chess_qlt45.svg`,
    wK: `${baseUrl}/4/42/Chess_klt45.svg`,
    bP: `${baseUrl}/c/c7/Chess_pdt45.svg`,
    bN: `${baseUrl}/e/ef/Chess_ndt45.svg`,
    bB: `${baseUrl}/9/98/Chess_bdt45.svg`,
    bR: `${baseUrl}/f/ff/Chess_rdt45.svg`,
    bQ: `${baseUrl}/4/47/Chess_qdt45.svg`,
    bK: `${baseUrl}/f/f0/Chess_kdt45.svg`,
  };
  return <img src={pieces[color + type.toUpperCase()]} alt={color + type} className="w-full h-full p-1 pointer-events-none" />;
};

export default function App() {
  const [screen, setScreen] = useState<'home' | 'game' | 'settings' | 'history'>('home');
  const [gameMode, setGameMode] = useState<'local' | 'online' | 'ai'>('local');
  const [game, setGame] = useState(new Chess());
  const [settings, setSettings] = useState<AppSettings>({
    theme: 'white',
    difficulty: 'medium',
    showLegalMoves: true,
    lastMoveHighlight: true,
    timerPreset: 10,
  });
  const [history, setHistory] = useState<GameRecord[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalMoves, setLegalMoves] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [timers, setTimers] = useState({ w: 600, b: 600 });
  const [isTimerActive, setIsTimerActive] = useState(false);
  const [onlineColor, setOnlineColor] = useState<'w' | 'b' | null>(null);
  const [promotionSquare, setPromotionSquare] = useState<{ from: string; to: string } | null>(null);
  const [hintMove, setHintMove] = useState<{ from: string; to: string } | null>(null);
  const [stats, setStats] = useState<UserStats>({ wins: 0, losses: 0, draws: 0, xp: 0, level: 1 });
  const [showNearby, setShowNearby] = useState(false);
  const [nearbyPlayers, setNearbyPlayers] = useState<{ id: string; name: string }[]>([]);
  const socketRef = useRef<Socket | null>(null);

  // --- Effects ---

  useEffect(() => {
    const loadData = async () => {
      try {
        const settingsRes = await fetch('/api/settings');
        if (settingsRes.ok) {
          const data = await settingsRes.json();
          if (data.theme) setSettings(prev => ({ ...prev, ...data }));
        }

        const gamesRes = await fetch('/api/games');
        if (gamesRes.ok) {
          const data = await gamesRes.json();
          setHistory(data);
        }

        const statsRes = await fetch('/api/stats');
        if (statsRes.ok) {
          const data = await statsRes.json();
          setStats(data);
        }
      } catch (error) {
        console.error('Failed to load initial data:', error);
      }
    };
    loadData();
  }, []);

  useEffect(() => {
    let interval: any;
    if (isTimerActive && !game.isGameOver()) {
      interval = setInterval(() => {
        setTimers(prev => {
          const turn = game.turn();
          return {
            ...prev,
            [turn]: Math.max(0, prev[turn] - 1)
          };
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isTimerActive, game]);

  useEffect(() => {
    if (gameMode === 'ai' && game.turn() === 'b' && !game.isGameOver()) {
      const timer = setTimeout(() => {
        const move = getBestMove(game, settings.difficulty);
        if (move) {
          makeMove(move);
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [game, gameMode, settings.difficulty]);

  // --- Game Logic ---

  const makeMove = useCallback((move: any) => {
    try {
      const result = game.move(move);
      if (result) {
        setGame(new Chess(game.fen()));
        setLastMove({ from: result.from, to: result.to });
        setSelectedSquare(null);
        setLegalMoves([]);
        setIsTimerActive(true);
        setPromotionSquare(null);

        if (gameMode === 'online' && socketRef.current) {
          socketRef.current.emit('move', { roomId: 'default', move });
        }

        if (game.isGameOver()) {
          setIsTimerActive(false);
          saveGame();
        }
        return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  }, [game, gameMode]);

  const saveGame = async () => {
    const isWin = game.isCheckmate() && game.turn() === 'b'; // Assuming user is white
    const isLoss = game.isCheckmate() && game.turn() === 'w';
    const resultType = isWin ? 'win' : isLoss ? 'loss' : 'draw';

    const record: GameRecord = {
      id: Math.random().toString(36).substr(2, 9),
      fen: game.fen(),
      pgn: game.pgn(),
      white: 'You',
      black: gameMode === 'ai' ? `AI (${settings.difficulty})` : 'Player 2',
      result: game.isCheckmate() ? (game.turn() === 'w' ? '0-1' : '1-0') : '1/2-1/2',
      timestamp: Date.now(),
      mode: gameMode
    };

    await fetch('/api/games', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record)
    });

    const statsRes = await fetch('/api/stats/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ result: resultType })
    });
    const newStats = await statsRes.json();
    setStats(newStats);
    
    setHistory(prev => [record, ...prev]);
  };

  const undoMove = () => {
    if (gameMode === 'online') return;
    
    game.undo();
    if (gameMode === 'ai' && game.turn() === 'b') {
      game.undo(); // Undo AI move as well
    }
    setGame(new Chess(game.fen()));
    setLastMove(null);
    setHintMove(null);
    setIsTimerActive(false);
  };

  const showHint = () => {
    if (gameMode === 'online') return;
    const move = getBestMove(game, 'hard') as Move;
    if (move) {
      setHintMove({ from: move.from, to: move.to });
      setTimeout(() => setHintMove(null), 2000);
    }
  };

  const onSquareClick = (square: string) => {
    if (game.isGameOver()) return;
    if (gameMode === 'online' && onlineColor !== game.turn()) return;

    if (selectedSquare === square) {
      setSelectedSquare(null);
      setLegalMoves([]);
      return;
    }

    const piece = game.get(square as any);
    if (piece && piece.color === game.turn()) {
      setSelectedSquare(square);
      const moves = game.moves({ square: square as any, verbose: true });
      setLegalMoves(moves.map(m => m.to));
    } else if (selectedSquare) {
      // Check for promotion
      const piece = game.get(selectedSquare as any);
      const isPromotion = piece?.type === 'p' && (square[1] === '8' || square[1] === '1');
      
      if (isPromotion) {
        setPromotionSquare({ from: selectedSquare, to: square });
      } else {
        const move = { from: selectedSquare, to: square, promotion: 'q' };
        makeMove(move);
      }
    }
  };

  const startLocalGame = () => {
    const newGame = new Chess();
    setGame(newGame);
    setTimers({ w: settings.timerPreset * 60, b: settings.timerPreset * 60 });
    setLastMove(null);
    setGameMode('local');
    setScreen('game');
    setIsTimerActive(false);
  };

  const startOnlineGame = (roomId: string = 'default') => {
    const newGame = new Chess();
    setGame(newGame);
    setTimers({ w: settings.timerPreset * 60, b: settings.timerPreset * 60 });
    setGameMode('online');
    setScreen('game');
    setShowNearby(false);
    
    try {
      socketRef.current = io({
        reconnectionAttempts: 5,
        timeout: 10000,
      });

      socketRef.current.on('connect_error', (err) => {
        console.error('Socket connection error:', err);
        // Fallback or notify user
      });

      socketRef.current.emit('join-room', roomId);
      socketRef.current.on('assigned-color', setOnlineColor);
      socketRef.current.on('move', (move) => {
        game.move(move);
        setGame(new Chess(game.fen()));
        setLastMove({ from: move.from, to: move.to });
      });
    } catch (error) {
      console.error('Failed to initialize socket:', error);
    }
  };

  const scanNearby = () => {
    setShowNearby(true);
    setNearbyPlayers([]);
    // Simulate scanning
    setTimeout(() => {
      setNearbyPlayers([
        { id: 'room-123', name: 'Grandmaster_X (Nearby)' },
        { id: 'room-456', name: 'ChessLover99 (Nearby)' }
      ]);
    }, 1500);
  };

  const startAiGame = () => {
    const newGame = new Chess();
    setGame(newGame);
    setTimers({ w: settings.timerPreset * 60, b: settings.timerPreset * 60 });
    setLastMove(null);
    setGameMode('ai');
    setScreen('game');
    setIsTimerActive(false);
  };

  // --- UI Helpers ---

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const theme = THEMES[settings.theme];

  // --- Render Screens ---

  if (screen === 'home') {
    return (
      <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col items-center justify-center p-6 font-sans relative overflow-hidden">
        {/* Decorative Background Elements */}
        <div className="absolute top-[-10%] left-[-10%] w-[40%] aspect-square bg-zinc-900/20 rounded-full blur-3xl" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] aspect-square bg-zinc-900/20 rounded-full blur-3xl" />
        
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="text-center mb-12 relative z-10"
        >
          <motion.div 
            animate={{ 
              rotateY: [0, 360],
              scale: [1, 1.1, 1]
            }}
            transition={{ 
              duration: 4, 
              repeat: Infinity,
              ease: "easeInOut"
            }}
            className="w-28 h-28 bg-white rounded-3xl mx-auto mb-6 flex items-center justify-center shadow-[0_0_50px_rgba(255,255,255,0.1)]"
          >
            <Trophy className="w-14 h-14 text-black" />
          </motion.div>
          
          <motion.h1 
            className="text-5xl font-black tracking-tighter mb-2 bg-clip-text text-transparent bg-gradient-to-b from-white to-zinc-500"
            initial={{ letterSpacing: "0.2em", opacity: 0 }}
            animate={{ letterSpacing: "-0.02em", opacity: 1 }}
            transition={{ duration: 1, delay: 0.2 }}
          >
            LOCALCHESS PRO
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8 }}
            className="text-zinc-500 font-medium uppercase tracking-[0.3em] text-[10px]"
          >
            The Grandmaster Experience
          </motion.p>
        </motion.div>

        <div className="w-full max-w-sm space-y-4">
          <button 
            onClick={startLocalGame}
            className="w-full bg-white text-black py-4 rounded-2xl font-semibold flex items-center justify-center gap-3 hover:bg-zinc-200 transition-colors"
          >
            <Smartphone className="w-5 h-5" /> Play Local
          </button>
          <button 
            onClick={startAiGame}
            className="w-full bg-zinc-800 text-white py-4 rounded-2xl font-semibold flex items-center justify-center gap-3 hover:bg-zinc-700 transition-colors"
          >
            <Trophy className="w-5 h-5" /> Play AI
          </button>
          <button 
            onClick={startOnlineGame}
            className="w-full bg-zinc-800 text-white py-4 rounded-2xl font-semibold flex items-center justify-center gap-3 hover:bg-zinc-700 transition-colors"
          >
            <Wifi className="w-5 h-5" /> Play Online
          </button>
          
          <button 
            onClick={scanNearby}
            className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-semibold flex items-center justify-center gap-3 hover:bg-indigo-500 transition-colors shadow-[0_0_30px_rgba(79,70,229,0.3)]"
          >
            <Bluetooth className="w-5 h-5" /> Connect Nearby
          </button>
          <div className="grid grid-cols-2 gap-4">
            <button 
              onClick={() => setScreen('history')}
              className="bg-zinc-900 py-4 rounded-2xl flex flex-col items-center gap-2 hover:bg-zinc-800 transition-colors"
            >
              <History className="w-5 h-5" />
              <span className="text-xs uppercase tracking-widest font-bold">History</span>
            </button>
            <button 
              onClick={() => setScreen('settings')}
              className="bg-zinc-900 py-4 rounded-2xl flex flex-col items-center gap-2 hover:bg-zinc-800 transition-colors"
            >
              <SettingsIcon className="w-5 h-5" />
              <span className="text-xs uppercase tracking-widest font-bold">Settings</span>
            </button>
          </div>
        </div>

        {/* Nearby Players Modal */}
        <AnimatePresence>
          {showNearby && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/90 backdrop-blur-xl z-50 flex items-center justify-center p-6"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="bg-zinc-900 w-full max-w-sm rounded-3xl overflow-hidden border border-zinc-800 shadow-2xl"
              >
                <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
                  <div>
                    <h3 className="text-xl font-black tracking-tighter">Nearby Players</h3>
                    <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold">Scanning via BT & Wi-Fi...</p>
                  </div>
                  <button onClick={() => setShowNearby(false)} className="p-2 hover:bg-zinc-800 rounded-full">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="p-4 max-h-[300px] overflow-y-auto">
                  {nearbyPlayers.length === 0 ? (
                    <div className="py-12 flex flex-col items-center gap-4">
                      <div className="w-12 h-12 border-4 border-white/10 border-t-white rounded-full animate-spin" />
                      <span className="text-xs text-zinc-500 font-bold uppercase tracking-widest">Searching...</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {nearbyPlayers.map(player => (
                        <button
                          key={player.id}
                          onClick={() => {
                            startOnlineGame(player.id);
                            setShowNearby(false);
                          }}
                          className="w-full p-4 bg-zinc-800/50 hover:bg-zinc-800 rounded-2xl flex items-center justify-between group transition-all"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center">
                              <Signal className="w-5 h-5" />
                            </div>
                            <div className="text-left">
                              <div className="font-bold text-sm">{player.name}</div>
                              <div className="text-[10px] text-zinc-500 font-bold uppercase">Ready to play</div>
                            </div>
                          </div>
                          <ChevronLeft className="w-4 h-4 text-zinc-600 group-hover:text-white rotate-180 transition-all" />
                        </button>
                      ))}
                    </div>
                  )
                  }
                </div>
                
                <div className="p-6 bg-zinc-950/50 text-center">
                  <p className="text-[10px] text-zinc-600 font-medium leading-relaxed">
                    Ensure Bluetooth and Wi-Fi are enabled to discover players in your immediate vicinity.
                  </p>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  if (screen === 'settings') {
    return (
      <div className="min-h-screen bg-[#121212] text-white p-6">
        <div className="flex items-center gap-4 mb-8">
          <button onClick={() => setScreen('home')} className="p-2 hover:bg-zinc-800 rounded-full">
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h2 className="text-2xl font-bold">Settings</h2>
        </div>

        <div className="space-y-8">
          <section>
            <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-widest mb-4">Board Theme</h3>
            <div className="grid grid-cols-2 gap-4">
              {(Object.keys(THEMES) as ThemeType[]).map(t => (
                <button
                  key={t}
                  onClick={() => {
                    const newSettings = { ...settings, theme: t };
                    setSettings(newSettings);
                    fetch('/api/settings', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ key: 'theme', value: t })
                    });
                  }}
                  className={cn(
                    "p-4 rounded-2xl border-2 transition-all",
                    settings.theme === t ? "border-white bg-zinc-800" : "border-transparent bg-zinc-900"
                  )}
                >
                  <div className="flex gap-1 mb-2">
                    <div className={cn("w-4 h-4 rounded", THEMES[t].dark)} />
                    <div className={cn("w-4 h-4 rounded", THEMES[t].light)} />
                  </div>
                  <span className="capitalize text-sm">{t}</span>
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-widest mb-4">Timer Preset</h3>
            <div className="flex flex-wrap gap-2">
              {TIMER_PRESETS.map(p => (
                <button
                  key={p.value}
                  onClick={() => setSettings({ ...settings, timerPreset: p.value })}
                  className={cn(
                    "px-4 py-2 rounded-full text-sm font-medium transition-all",
                    settings.timerPreset === p.value ? "bg-white text-black" : "bg-zinc-900 text-zinc-400"
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-widest mb-4">AI Difficulty</h3>
            <div className="flex flex-wrap gap-2">
              {(['easy', 'medium', 'hard'] as DifficultyType[]).map(d => (
                <button
                  key={d}
                  onClick={() => setSettings({ ...settings, difficulty: d })}
                  className={cn(
                    "px-4 py-2 rounded-full text-sm font-medium transition-all capitalize",
                    settings.difficulty === d ? "bg-white text-black" : "bg-zinc-900 text-zinc-400"
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-zinc-900 rounded-2xl">
              <span>Show Legal Moves</span>
              <input 
                type="checkbox" 
                checked={settings.showLegalMoves} 
                onChange={e => setSettings({ ...settings, showLegalMoves: e.target.checked })}
                className="w-5 h-5 rounded"
              />
            </div>
            <div className="flex items-center justify-between p-4 bg-zinc-900 rounded-2xl">
              <span>Highlight Last Move</span>
              <input 
                type="checkbox" 
                checked={settings.lastMoveHighlight} 
                onChange={e => setSettings({ ...settings, lastMoveHighlight: e.target.checked })}
                className="w-5 h-5 rounded"
              />
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (screen === 'history') {
    return (
      <div className="min-h-screen bg-[#121212] text-white p-6">
        <div className="flex items-center gap-4 mb-8">
          <button onClick={() => setScreen('home')} className="p-2 hover:bg-zinc-800 rounded-full">
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h2 className="text-2xl font-bold">Game History</h2>
        </div>

        <div className="space-y-4">
          {history.length === 0 ? (
            <div className="text-center py-12 text-zinc-500">No games played yet.</div>
          ) : (
            history.map(record => (
              <div key={record.id} className="bg-zinc-900 p-4 rounded-2xl flex items-center justify-between">
                <div>
                  <div className="font-bold mb-1">{record.white} vs {record.black}</div>
                  <div className="text-xs text-zinc-500">
                    {new Date(record.timestamp).toLocaleDateString()} • {record.mode}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-white">{record.result}</div>
                  <button className="text-zinc-500 hover:text-white">
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // --- Game Screen ---
  const board = [];
  const rows = ['8', '7', '6', '5', '4', '3', '2', '1'];
  const cols = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const square = cols[c] + rows[r];
      const isDark = (r + c) % 2 === 1;
      const piece = game.get(square as any);
      const isSelected = selectedSquare === square;
      const isLegal = legalMoves.includes(square);
      const isLastMove = settings.lastMoveHighlight && (lastMove?.from === square || lastMove?.to === square);
      const isCheck = game.inCheck() && piece?.type === 'k' && piece?.color === game.turn();
      const isHint = hintMove?.from === square || hintMove?.to === square;

      board.push(
        <div
          key={square}
          onClick={() => onSquareClick(square)}
          className={cn(
            "relative w-full aspect-square flex items-center justify-center cursor-pointer",
            isDark ? theme.dark : theme.light,
            isSelected && theme.highlight,
            isLastMove && theme.lastMove,
            isCheck && theme.check,
            isHint && "bg-emerald-400/40 animate-pulse"
          )}
        >
          {piece && <PieceIcon type={piece.type} color={piece.color} />}
          {isLegal && (
            <div className={cn(
              "absolute rounded-full",
              piece ? "w-full h-full border-4 border-black/10" : "w-3 h-3 bg-black/10"
            )} />
          )}
          {/* Coordinates */}
          {c === 0 && <span className="absolute top-0.5 left-0.5 text-[8px] opacity-30 font-bold">{rows[r]}</span>}
          {r === 7 && <span className="absolute bottom-0.5 right-0.5 text-[8px] opacity-30 font-bold">{cols[c]}</span>}
        </div>
      );
    }
  }

  return (
    <div className="min-h-screen bg-[#000] text-white flex flex-col font-sans">
      {/* Header */}
      <div className="p-4 flex items-center justify-between bg-zinc-900/50 backdrop-blur-md">
        <button onClick={() => setScreen('home')} className="p-2 hover:bg-zinc-800 rounded-full">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div className="flex items-center gap-2">
          <div className={cn("w-2 h-2 rounded-full", gameMode === 'online' ? "bg-emerald-500" : "bg-zinc-500")} />
          <span className="text-xs font-bold uppercase tracking-widest">{gameMode} Mode</span>
        </div>
        <button onClick={() => setScreen('settings')} className="p-2 hover:bg-zinc-800 rounded-full">
          <SettingsIcon className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-4 gap-6">
        {/* Opponent Info */}
        <div className="w-full max-w-md flex items-center justify-between px-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-zinc-800 rounded-full flex items-center justify-center">
              <User className="w-5 h-5 text-zinc-500" />
            </div>
            <div>
              <div className="text-sm font-bold">Opponent</div>
              <div className="text-[10px] text-zinc-500 uppercase font-bold">Black</div>
            </div>
          </div>
          <div className={cn(
            "px-4 py-2 rounded-xl font-mono text-xl font-bold transition-all",
            game.turn() === 'b' ? "bg-white text-black scale-110" : "bg-zinc-900 text-zinc-500"
          )}>
            {formatTime(timers.b)}
          </div>
        </div>

        {/* Board */}
        <div className="w-full max-w-md aspect-square grid grid-cols-8 rounded-lg overflow-hidden shadow-2xl border-4 border-zinc-800 relative">
          {board}
          
          {/* Promotion Dialog */}
          <AnimatePresence>
            {promotionSquare && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-20"
              >
                <div className="bg-zinc-900 p-4 rounded-2xl flex gap-4 shadow-2xl border border-zinc-800">
                  {['q', 'r', 'b', 'n'].map(p => (
                    <button 
                      key={p}
                      onClick={() => makeMove({ ...promotionSquare, promotion: p })}
                      className="w-16 h-16 bg-zinc-800 rounded-xl hover:bg-zinc-700 transition-colors"
                    >
                      <PieceIcon type={p} color={game.turn()} />
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Move History Panel */}
        <div className="w-full max-w-md bg-zinc-900/50 rounded-2xl p-4 h-24 overflow-y-auto scrollbar-hide">
          <div className="flex flex-wrap gap-2">
            {game.history().map((move, i) => (
              <span key={i} className={cn(
                "px-2 py-1 rounded text-xs font-mono",
                i % 2 === 0 ? "bg-white/10 text-white" : "bg-black/20 text-zinc-400"
              )}>
                {Math.floor(i / 2) + 1}. {move}
              </span>
            ))}
          </div>
        </div>

        {/* Player Info */}
        <div className="w-full max-w-md flex items-center justify-between px-2">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center shadow-lg">
                <User className="w-6 h-6 text-black" />
              </div>
              <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-indigo-600 rounded-lg flex items-center justify-center text-[10px] font-black border-2 border-black shadow-xl">
                {stats.level}
              </div>
            </div>
            <div>
              <div className="text-sm font-bold flex items-center gap-2">
                You
                <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest">White</span>
              </div>
              <div className="text-[10px] text-zinc-500 font-bold uppercase tracking-tighter">
                {stats.wins}W - {stats.losses}L • {stats.xp}/{stats.level * 500} XP
              </div>
            </div>
          </div>
          <div className={cn(
            "px-4 py-2 rounded-xl font-mono text-xl font-bold transition-all",
            game.turn() === 'w' ? "bg-white text-black scale-110 shadow-[0_0_20px_rgba(255,255,255,0.2)]" : "bg-zinc-900 text-zinc-500"
          )}>
            {formatTime(timers.w)}
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setIsTimerActive(!isTimerActive)}
            className="w-14 h-14 bg-zinc-800 rounded-full flex items-center justify-center hover:bg-zinc-700 transition-colors shadow-lg"
          >
            {isTimerActive ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
          </button>
          
          {gameMode !== 'online' && (
            <>
              <button 
                onClick={undoMove}
                className="w-14 h-14 bg-zinc-900 border border-zinc-800 rounded-full flex items-center justify-center hover:bg-zinc-800 transition-colors shadow-lg"
                title="Undo Move"
              >
                <Undo2 className="w-6 h-6 text-zinc-400" />
              </button>
              <button 
                onClick={showHint}
                className="w-14 h-14 bg-zinc-900 border border-zinc-800 rounded-full flex items-center justify-center hover:bg-zinc-800 transition-colors shadow-lg"
                title="Get Hint"
              >
                <Lightbulb className="w-6 h-6 text-amber-400" />
              </button>
            </>
          )}

          <button 
            onClick={() => {
              if (confirm('Reset game?')) {
                setGame(new Chess());
                setTimers({ w: settings.timerPreset * 60, b: settings.timerPreset * 60 });
                setLastMove(null);
                setHintMove(null);
                setIsTimerActive(false);
              }
            }}
            className="w-14 h-14 bg-zinc-900 border border-zinc-800 rounded-full flex items-center justify-center hover:bg-zinc-800 transition-colors shadow-lg"
          >
            <RotateCcw className="w-6 h-6 text-zinc-400" />
          </button>
        </div>
      </div>

      {/* Game Over Modal */}
      <AnimatePresence>
        {game.isGameOver() && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 z-50"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-zinc-900 w-full max-w-sm p-8 rounded-3xl text-center border border-zinc-800"
            >
              <Trophy className="w-16 h-16 text-yellow-500 mx-auto mb-4" />
              <h2 className="text-3xl font-bold mb-2">Game Over</h2>
              <p className="text-zinc-400 mb-8">
                {game.isCheckmate() ? `Checkmate! ${game.turn() === 'w' ? 'Black' : 'White'} wins.` : 'Draw!'}
              </p>
              <button 
                onClick={() => setScreen('home')}
                className="w-full bg-white text-black py-4 rounded-2xl font-bold"
              >
                Back to Menu
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Nearby Players Modal */}
      <AnimatePresence>
        {showNearby && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/90 backdrop-blur-xl flex items-center justify-center p-6 z-[100]"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-zinc-900 w-full max-w-sm p-8 rounded-3xl border border-zinc-800 relative overflow-hidden"
            >
              <button 
                onClick={() => setShowNearby(false)}
                className="absolute top-4 right-4 p-2 hover:bg-zinc-800 rounded-full"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="text-center mb-8">
                <div className="w-20 h-20 bg-indigo-600/20 rounded-full flex items-center justify-center mx-auto mb-4 relative">
                  <Bluetooth className="w-10 h-10 text-indigo-500 animate-pulse" />
                  <motion.div 
                    animate={{ scale: [1, 1.5, 1], opacity: [0.5, 0, 0.5] }}
                    transition={{ duration: 2, repeat: Infinity }}
                    className="absolute inset-0 border-2 border-indigo-500 rounded-full"
                  />
                </div>
                <h2 className="text-2xl font-black">Nearby Discovery</h2>
                <p className="text-zinc-500 text-sm">Scanning via BT & Wi-Fi...</p>
              </div>

              <div className="space-y-3">
                {nearbyPlayers.length === 0 ? (
                  <div className="text-center py-8">
                    <div className="animate-spin w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full mx-auto mb-2" />
                    <span className="text-xs text-zinc-600 uppercase font-bold tracking-widest">Searching...</span>
                  </div>
                ) : (
                  nearbyPlayers.map(player => (
                    <button
                      key={player.id}
                      onClick={() => startOnlineGame(player.id)}
                      className="w-full bg-zinc-800 p-4 rounded-2xl flex items-center justify-between hover:bg-zinc-700 transition-all group"
                    >
                      <div className="flex items-center gap-3">
                        <Signal className="w-4 h-4 text-indigo-500" />
                        <span className="font-bold">{player.name}</span>
                      </div>
                      <ChevronLeft className="w-4 h-4 rotate-180 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </button>
                  ))
                )}
              </div>

              <p className="mt-8 text-[10px] text-zinc-600 text-center uppercase tracking-widest leading-relaxed">
                Ensure both devices have Bluetooth and Wi-Fi enabled for optimal discovery.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
