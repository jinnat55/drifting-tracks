import type { Answer, PublicScene, Species } from './engine';

export type BoardRow = { name: string; score: number; avatar?: string | null };
// Share of readers (percent) who named each trail's animal wrongly; null until enough readers.
export type Fooled = { readers: number; wrong: number[] };

export type InitResponse = {
  type: 'init';
  username: string;
  seed: string;
  scene: PublicScene;
  options: Species[];
  played: null | { score: number; speciesCorrect: number; orderCorrect: boolean; answer: Answer };
  streak: number;
  top: BoardRow[];
  fooled: Fooled | null;
  tutorialSeen: boolean;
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
  top: BoardRow[];
  fooled: Fooled | null;
  flair: string | null;
};

export type ErrorResponse = { status: 'error'; message: string };
