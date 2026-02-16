import { AutoTokenizer, AutoModelForCausalLM } from "@huggingface/transformers";
import { executeTool } from "./tools";
import { GameState } from "./types";
import { getWorldState } from "./state";

const MODEL_ID = "onnx-community/functiongemma-270m-it-ONNX";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let tokenizer: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let model: any = null;

export type LoadingCallback = (status: string, progress?: number) => void;

export async function loadModel(onProgress?: LoadingCallback): Promise<void> {
  onProgress?.("Loading tokenizer...");
  tokenizer = await AutoTokenizer.from_pretrained(MODEL_ID);

  onProgress?.("Loading model (this may take a moment)...");
  model = await AutoModelForCausalLM.from_pretrained(MODEL_ID, {
    dtype: "q4" as const,
    progress_callback: (progress: { progress?: number; status?: string }) => {
      if (progress.progress !== undefined) {
        onProgress?.(`Loading model... ${Math.round(progress.progress)}%`, progress.progress);
      }
    },
  });

  onProgress?.("Model ready!");
}

export function isModelLoaded(): boolean {
  return tokenizer !== null && model !== null;
}

// Debug logging callback
let debugCallback: ((type: "prompt" | "response", content: string) => void) | null = null;

export function setDebugCallback(cb: (type: "prompt" | "response", content: string) => void) {
  debugCallback = cb;
}

function logDebug(type: "prompt" | "response", content: string) {
  console.log(`[${type}]`, content);
  debugCallback?.(type, content);
}

// Build the prompt for FunctionGemma with few-shot examples
function buildToolPrompt(state: GameState, userMessage: string): string {
  // Find hostile entities for attack examples
  const hostiles = Array.from(state.entities.values())
    .filter(e => e.hostile && e.id !== "player")
    .map(e => e.id);
  const targetId = hostiles[0] || "enemy-1";

  return `Game master function caller. Player at (${state.player.x}, ${state.player.y}).

Example 1:
Player: a goblin appears
Output: spawn_entity(type="goblin", x=5, y=2)

Example 2:
Player: go north
Output: move_entity(id="player", direction="north", steps=1)

Example 3:
Player: attack
Output: damage(id="${targetId}", amount=15)

Example 4:
Player: a dragon emerges from the east
Output: spawn_entity(type="dragon", x=8, y=5)

Example 5:
Player: move west
Output: move_entity(id="player", direction="west", steps=1)

Player: ${userMessage}
Output:`;
}

// Parse function call from model output
function parseFunctionCall(text: string): { name: string; args: Record<string, unknown> } | null {
  // Match: function_name(args) or function_name()
  const match = text.match(/(\w+)\s*\(([^)]*)\)/);
  if (!match) return null;

  const [, name, argsStr] = match;
  const args: Record<string, unknown> = {};

  if (argsStr.trim()) {
    // Parse key=value, key="value", key=123
    const argRegex = /(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\d+(?:\.\d+)?)|(\w+))/g;
    let argMatch;
    while ((argMatch = argRegex.exec(argsStr)) !== null) {
      const key = argMatch[1];
      const value = argMatch[2] ?? argMatch[3] ??
                   (argMatch[4] ? Number(argMatch[4]) : argMatch[5]);
      args[key] = value;
    }
  }

  return { name, args };
}

// Generate function call using FunctionGemma
async function generateFunctionCall(state: GameState, userMessage: string): Promise<string> {
  if (!tokenizer || !model) {
    return "narrate(text=\"The model is not loaded.\")";
  }

  const prompt = buildToolPrompt(state, userMessage);
  logDebug("prompt", prompt);

  const inputs = tokenizer(prompt, { return_tensor: true });
  const outputs = await model.generate({
    ...inputs,
    max_new_tokens: 50,
    do_sample: false,  // greedy decoding for consistency
  });

  const inputLength = inputs.input_ids.dims[1];
  const outputIds = Array.from(outputs.data as BigInt64Array).map(Number);
  const newTokenIds = outputIds.slice(inputLength);

  const generated = tokenizer.decode(newTokenIds, { skip_special_tokens: true }).trim();
  logDebug("response", generated);

  return generated;
}

export interface AgentTurn {
  type: "function_call" | "narration" | "error";
  content: string;
  result?: string;
}

export async function runAgentLoop(
  state: GameState,
  userMessage: string,
  onTurn?: (turn: AgentTurn) => void,
  maxCalls: number = 5
): Promise<string[]> {
  if (!tokenizer || !model) {
    throw new Error("Model not loaded");
  }

  const narrations: string[] = [];

  for (let i = 0; i < maxCalls; i++) {
    // Get function call from FunctionGemma
    const rawOutput = await generateFunctionCall(state, userMessage);

    // Parse the function call
    const funcCall = parseFunctionCall(rawOutput);

    if (!funcCall) {
      onTurn?.({ type: "error", content: `Could not parse: ${rawOutput}` });
      // Try to use raw output as narration
      if (rawOutput.length > 5) {
        narrations.push(rawOutput);
        onTurn?.({ type: "narration", content: rawOutput });
      }
      break;
    }

    onTurn?.({ type: "function_call", content: `${funcCall.name}(${JSON.stringify(funcCall.args)})` });

    // Execute the function
    const { success, result } = executeTool(state, funcCall.name, funcCall.args);
    console.log("Tool result:", funcCall.name, success, result);

    // If it's a narration, we're done
    if (funcCall.name === "narrate" && funcCall.args.text) {
      const text = String(funcCall.args.text);
      narrations.push(text);
      onTurn?.({ type: "narration", content: text });
      break;
    }

    // For action functions (spawn, move, damage), execute once and stop
    // The model loops forever if we keep asking for narration
    if (["spawn_entity", "move_entity", "damage"].includes(funcCall.name)) {
      if (success) {
        // Generate a simple narration ourselves
        const actionNarrations: Record<string, string> = {
          spawn_entity: `A ${funcCall.args.type} appears!`,
          move_entity: `${funcCall.args.id} moves ${funcCall.args.direction}.`,
          damage: `${funcCall.args.id} takes ${funcCall.args.amount} damage!`,
        };
        const narration = actionNarrations[funcCall.name] || "Something happens...";
        narrations.push(narration);
        onTurn?.({ type: "narration", content: narration });
      } else {
        onTurn?.({ type: "error", content: `Failed: ${result}` });
      }
      break;
    }
  }

  // Enemy turn - hostiles attack if adjacent to player
  for (const entity of state.entities.values()) {
    if (entity.hostile && entity.id !== "player") {
      const dist = Math.abs(entity.x - state.player.x) + Math.abs(entity.y - state.player.y);

      if (dist <= 1) {
        const damage = Math.floor(Math.random() * 15) + 5;
        onTurn?.({ type: "function_call", content: `damage("player", ${damage}) [${entity.type} attacks!]` });
        executeTool(state, "damage", { id: "player", amount: damage });

        const narration = `The ${entity.type} strikes you for ${damage} damage! (HP: ${state.player.hp}/${state.player.maxHp})`;
        onTurn?.({ type: "narration", content: narration });
        narrations.push(narration);
      } else if (dist <= 4) {
        let dx = 0, dy = 0;
        if (state.player.x > entity.x) dx = 1;
        else if (state.player.x < entity.x) dx = -1;
        if (state.player.y > entity.y) dy = 1;
        else if (state.player.y < entity.y) dy = -1;

        const dir = dx !== 0 ? (dx > 0 ? "east" : "west") : (dy > 0 ? "south" : "north");
        executeTool(state, "move_entity", { id: entity.id, direction: dir, steps: 1 });
        onTurn?.({ type: "function_call", content: `[${entity.type} approaches]` });
      }
    }
  }

  if (state.player.hp <= 0) {
    onTurn?.({ type: "narration", content: "💀 You have fallen! The adventure ends..." });
    narrations.push("Game Over");
  }

  state.turn++;
  return narrations;
}
