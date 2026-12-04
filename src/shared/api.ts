import type { Answer, PublicScene, Species } from './engine';

export type InitResponse = {
  type: 'init';
  username: string;
  seed: string;
  scene: PublicScene;
  options: Species[];
  played: null | { score: number; speciesCorrect: number; orderCorrect: boolean; answer: Answer };
  streak: number;
  top: { name: string; score: number }[];
};

export type GuessRequest = { species: Species[]; order: number[] };

export type GuessResponse = {
  type: 'guess';
  score: number;
  speciesCorrect: number;
  orderCorrect: boolean;
  answer: Answer;
  streak: number;
  rank: number | null;
  top: { name: string; score: number }[];
};

export type ErrorResponse = { status: 'error'; message: string };
