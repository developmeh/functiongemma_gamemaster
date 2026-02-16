import { GameState, EntityType, Direction } from "./types";
import * as State from "./state";

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    name: string;
    type: string;
    description: string;
    enum?: string[];
  }[];
}

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: "spawn_entity",
    description: "Spawn a new entity in the game world at the specified position",
    parameters: [
      { name: "type", type: "string", description: "The type of entity to spawn", enum: ["goblin", "skeleton", "chest", "trap", "npc", "tree", "rock"] },
      { name: "x", type: "number", description: "X coordinate (0-9)" },
      { name: "y", type: "number", description: "Y coordinate (0-9, 0 is north)" },
    ],
  },
  {
    name: "remove_entity",
    description: "Remove an entity from the game world",
    parameters: [
      { name: "id", type: "string", description: "The ID of the entity to remove" },
    ],
  },
  {
    name: "move_entity",
    description: "Move an entity in a direction",
    parameters: [
      { name: "id", type: "string", description: "The ID of the entity to move (use 'player' for the player)" },
      { name: "direction", type: "string", description: "Direction to move", enum: ["north", "south", "east", "west"] },
      { name: "steps", type: "number", description: "Number of steps to move (default 1)" },
    ],
  },
  {
    name: "get_world_state",
    description: "Get a description of all entities and their positions in the world",
    parameters: [],
  },
  {
    name: "get_distance",
    description: "Get the distance between two entities",
    parameters: [
      { name: "id1", type: "string", description: "First entity ID" },
      { name: "id2", type: "string", description: "Second entity ID" },
    ],
  },
  {
    name: "check_collision",
    description: "Check what entities are at the same position as the given entity",
    parameters: [
      { name: "id", type: "string", description: "Entity ID to check collisions for" },
    ],
  },
  {
    name: "damage",
    description: "Deal damage to an entity. If HP reaches 0, the entity is removed (except player)",
    parameters: [
      { name: "id", type: "string", description: "Entity ID to damage" },
      { name: "amount", type: "number", description: "Amount of damage to deal" },
    ],
  },
  {
    name: "give_item",
    description: "Give an item to an entity's inventory",
    parameters: [
      { name: "entity_id", type: "string", description: "Entity ID to give the item to" },
      { name: "item", type: "string", description: "Name of the item to give" },
    ],
  },
  {
    name: "narrate",
    description: "Display narrative text to the player describing what happens",
    parameters: [
      { name: "text", type: "string", description: "The narrative text to display" },
    ],
  },
];

export function formatToolsForPrompt(): string {
  return TOOL_DEFINITIONS.map((tool) => {
    const params = tool.parameters.length > 0
      ? tool.parameters.map((p) => {
          const enumStr = p.enum ? ` (one of: ${p.enum.join(", ")})` : "";
          return `    - ${p.name}: ${p.type}${enumStr} - ${p.description}`;
        }).join("\n")
      : "    (no parameters)";
    return `${tool.name}: ${tool.description}\n  Parameters:\n${params}`;
  }).join("\n\n");
}

export function executeTool(
  state: GameState,
  toolName: string,
  args: Record<string, unknown>
): { success: boolean; result: string } {
  try {
    switch (toolName) {
      case "spawn_entity": {
        const result = State.spawnEntity(
          state,
          args.type as EntityType,
          args.x as number,
          args.y as number
        );
        return { success: result.success, result: JSON.stringify(result) };
      }
      case "remove_entity": {
        const result = State.removeEntity(state, args.id as string);
        return { success: result.success, result: JSON.stringify(result) };
      }
      case "move_entity": {
        const result = State.moveEntity(
          state,
          args.id as string,
          args.direction as Direction,
          (args.steps as number) || 1
        );
        return { success: result.success, result: JSON.stringify(result) };
      }
      case "get_world_state": {
        const worldState = State.getWorldState(state);
        return { success: true, result: worldState };
      }
      case "get_distance": {
        const result = State.getDistance(state, args.id1 as string, args.id2 as string);
        return { success: result.success, result: JSON.stringify(result) };
      }
      case "check_collision": {
        const result = State.checkCollision(state, args.id as string);
        return { success: result.success, result: JSON.stringify(result) };
      }
      case "damage": {
        const result = State.damage(state, args.id as string, args.amount as number);
        return { success: result.success, result: JSON.stringify(result) };
      }
      case "give_item": {
        const result = State.giveItem(state, args.entity_id as string, args.item as string);
        return { success: result.success, result: JSON.stringify(result) };
      }
      case "narrate": {
        const result = State.narrate(state, args.text as string);
        return { success: result.success, result: JSON.stringify(result) };
      }
      default:
        return { success: false, result: `Unknown tool: ${toolName}` };
    }
  } catch (e) {
    return { success: false, result: `Error executing ${toolName}: ${e}` };
  }
}
