import { Chess } from 'chess.js';

export const THEMES = {
  black: {
    dark: 'bg-[#4B4847]',
    light: 'bg-[#E8E2D6]',
    highlight: 'bg-yellow-400/50',
    lastMove: 'bg-blue-400/40',
    check: 'bg-red-500/60',
  },
  blue: {
    dark: 'bg-[#7092BE]',
    light: 'bg-[#D1E1F0]',
    highlight: 'bg-yellow-400/50',
    lastMove: 'bg-indigo-400/40',
    check: 'bg-red-500/60',
  },
  white: {
    dark: 'bg-[#B58863]',
    light: 'bg-[#F0D9B5]',
    highlight: 'bg-yellow-400/50',
    lastMove: 'bg-blue-400/40',
    check: 'bg-red-500/60',
  },
  material: {
    dark: 'bg-[#2D3436]',
    light: 'bg-[#DFE6E9]',
    highlight: 'bg-emerald-400/50',
    lastMove: 'bg-amber-400/40',
    check: 'bg-rose-500/60',
  }
};

export const TIMER_PRESETS = [
  { label: 'Blitz (3m)', value: 3 },
  { label: 'Rapid (10m)', value: 10 },
  { label: 'Classic (30m)', value: 30 },
];
