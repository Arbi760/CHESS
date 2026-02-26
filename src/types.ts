export interface GameRecord {
  id: string;
  fen: string;
  pgn: string;
  white: string;
  black: string;
  result: string;
  timestamp: number;
  mode: 'local' | 'online' | 'ai';
}

export interface Move {
  from: string;
  to: string;
  promotion?: string;
}

export type ThemeType = 'black' | 'blue' | 'white' | 'material';
export type DifficultyType = 'easy' | 'medium' | 'hard';

export interface AppSettings {
  theme: ThemeType;
  difficulty: DifficultyType;
  showLegalMoves: boolean;
  lastMoveHighlight: boolean;
  timerPreset: number; // in minutes
}

export interface UserStats {
  wins: number;
  losses: number;
  draws: number;
  xp: number;
  level: number;
}

export interface UserStats {
  wins: number;
  losses: number;
  draws: number;
  xp: number;
  level: number;
}
