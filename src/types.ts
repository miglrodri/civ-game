// Types for Board.tsx
export type Building = {
  type: 'main' | 'house';
  row: number;
  col: number;
};

export type Unit = {
  type: 'peasant';
  row: number;
  col: number;
  state: 'idle' | 'moving' | 'gathering' | 'returning' | 'delivering';
  path?: { row: number; col: number }[];
  progress?: number;
  carrying?: 'water' | 'wood' | 'ore' | null;
  loopTarget?: { row: number; col: number; terrain: string };
};

export interface BoardProps {
  rows: number;
  cols: number;
  blockSize?: number;
  minZoom?: number;
  maxZoom?: number;
}
