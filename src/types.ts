export interface Entity {
  id: string;
  type: EntityType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  emoji: string;
  inventory: string[];
  hostile: boolean;
}

export type EntityType =
  | "player"
  | "goblin"
  | "skeleton"
  | "dragon"
  | "chest"
  | "trap"
  | "npc"
  | "tree"
  | "rock";

export const ENTITY_CONFIG: Record<EntityType, { emoji: string; hp: number; hostile: boolean }> = {
  player:   { emoji: "🧙", hp: 100, hostile: false },
  goblin:   { emoji: "👺", hp: 30,  hostile: true },
  skeleton: { emoji: "💀", hp: 20,  hostile: true },
  dragon:   { emoji: "🐉", hp: 150, hostile: true },
  chest:    { emoji: "📦", hp: 1,   hostile: false },
  trap:     { emoji: "🕳️", hp: 1,   hostile: false },
  npc:      { emoji: "🧑", hp: 50,  hostile: false },
  tree:     { emoji: "🌲", hp: 1,   hostile: false },
  rock:     { emoji: "🪨", hp: 1,   hostile: false },
};

export interface GameState {
  entities: Map<string, Entity>;
  player: Entity;
  turn: number;
  gridWidth: number;
  gridHeight: number;
  log: string[];
}

export type Direction = "north" | "south" | "east" | "west";

export interface ToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
}
