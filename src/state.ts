import { Entity, EntityType, GameState, ENTITY_CONFIG, Direction, ToolResult } from "./types";

let idCounter = 0;
const generateId = (type: EntityType) => `${type}-${++idCounter}`;

export function createInitialState(): GameState {
  const player: Entity = {
    id: "player",
    type: "player",
    x: 5,
    y: 5,
    hp: 100,
    maxHp: 100,
    emoji: "🧙",
    inventory: [],
    hostile: false,
  };

  const entities = new Map<string, Entity>();
  entities.set(player.id, player);

  // Add some initial scenery
  const trees = [
    { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 8, y: 2 },
    { x: 0, y: 7 }, { x: 9, y: 8 }, { x: 3, y: 9 },
  ];

  for (const pos of trees) {
    const id = generateId("tree");
    entities.set(id, {
      id,
      type: "tree",
      ...pos,
      hp: 1,
      maxHp: 1,
      emoji: "🌲",
      inventory: [],
      hostile: false,
    });
  }

  return {
    entities,
    player,
    turn: 0,
    gridWidth: 10,
    gridHeight: 10,
    log: ["The adventure begins..."],
  };
}

export function spawnEntity(
  state: GameState,
  type: EntityType,
  x: number,
  y: number
): ToolResult {
  if (x < 0 || x >= state.gridWidth || y < 0 || y >= state.gridHeight) {
    return { success: false, error: `Position (${x}, ${y}) is out of bounds` };
  }

  const config = ENTITY_CONFIG[type];
  if (!config) {
    return { success: false, error: `Unknown entity type: ${type}` };
  }

  const id = generateId(type);
  const entity: Entity = {
    id,
    type,
    x,
    y,
    hp: config.hp,
    maxHp: config.hp,
    emoji: config.emoji,
    inventory: [],
    hostile: config.hostile,
  };

  state.entities.set(id, entity);
  return { success: true, data: { id, type, x, y } };
}

export function removeEntity(state: GameState, id: string): ToolResult {
  if (id === "player") {
    return { success: false, error: "Cannot remove the player" };
  }
  if (!state.entities.has(id)) {
    return { success: false, error: `Entity ${id} not found` };
  }
  state.entities.delete(id);
  return { success: true, data: { removed: id } };
}

export function moveEntity(
  state: GameState,
  id: string,
  direction: Direction,
  steps: number = 1
): ToolResult {
  const entity = state.entities.get(id);
  if (!entity) {
    return { success: false, error: `Entity ${id} not found` };
  }

  let dx = 0, dy = 0;
  switch (direction) {
    case "north": dy = -steps; break;
    case "south": dy = steps; break;
    case "east":  dx = steps; break;
    case "west":  dx = -steps; break;
  }

  const newX = Math.max(0, Math.min(state.gridWidth - 1, entity.x + dx));
  const newY = Math.max(0, Math.min(state.gridHeight - 1, entity.y + dy));

  entity.x = newX;
  entity.y = newY;

  return { success: true, data: { id, x: newX, y: newY, direction, steps } };
}

export function getWorldState(state: GameState): string {
  const lines: string[] = [];
  lines.push(`Turn: ${state.turn}, Grid: ${state.gridWidth}x${state.gridHeight}`);
  lines.push("Entities:");

  for (const entity of state.entities.values()) {
    const hp = entity.maxHp > 1 ? ` (HP: ${entity.hp}/${entity.maxHp})` : "";
    const items = entity.inventory.length > 0 ? ` [${entity.inventory.join(", ")}]` : "";
    lines.push(`  - ${entity.id}: ${entity.emoji} ${entity.type} at (${entity.x}, ${entity.y})${hp}${items}`);
  }

  return lines.join("\n");
}

export function getDistance(state: GameState, id1: string, id2: string): ToolResult {
  const e1 = state.entities.get(id1);
  const e2 = state.entities.get(id2);

  if (!e1) return { success: false, error: `Entity ${id1} not found` };
  if (!e2) return { success: false, error: `Entity ${id2} not found` };

  const distance = Math.abs(e1.x - e2.x) + Math.abs(e1.y - e2.y);
  return { success: true, data: { distance, from: id1, to: id2 } };
}

export function checkCollision(state: GameState, id: string): ToolResult {
  const entity = state.entities.get(id);
  if (!entity) {
    return { success: false, error: `Entity ${id} not found` };
  }

  const collisions: string[] = [];
  for (const other of state.entities.values()) {
    if (other.id !== id && other.x === entity.x && other.y === entity.y) {
      collisions.push(other.id);
    }
  }

  return { success: true, data: { entity: id, collisions } };
}

export function damage(state: GameState, id: string, amount: number): ToolResult {
  const entity = state.entities.get(id);
  if (!entity) {
    return { success: false, error: `Entity ${id} not found` };
  }

  entity.hp = Math.max(0, entity.hp - amount);
  const alive = entity.hp > 0;

  if (!alive && id !== "player") {
    state.entities.delete(id);
  }

  return { success: true, data: { id, damage: amount, hp_remaining: entity.hp, alive } };
}

export function giveItem(state: GameState, entityId: string, item: string): ToolResult {
  const entity = state.entities.get(entityId);
  if (!entity) {
    return { success: false, error: `Entity ${entityId} not found` };
  }

  entity.inventory.push(item);
  return { success: true, data: { entity: entityId, item, inventory: entity.inventory } };
}

export function narrate(state: GameState, text: string): ToolResult {
  state.log.push(text);
  return { success: true, data: { narration: text } };
}
