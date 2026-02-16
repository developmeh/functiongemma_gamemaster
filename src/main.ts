import "./style.css";
import { createInitialState } from "./state";
import { Renderer } from "./renderer";
import { loadModel, isModelLoaded, runAgentLoop, AgentTurn, setDebugCallback } from "./gemma";
import { GameState } from "./types";

let state: GameState;
let renderer: Renderer;

// DOM elements
const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
const chatLog = document.getElementById("chat-log") as HTMLDivElement;
const inputForm = document.getElementById("input-form") as HTMLFormElement;
const inputField = document.getElementById("player-input") as HTMLInputElement;
const loadingOverlay = document.getElementById("loading-overlay") as HTMLDivElement;
const loadingText = document.getElementById("loading-text") as HTMLSpanElement;
const loadingProgress = document.getElementById("loading-progress") as HTMLDivElement;
const debugLog = document.getElementById("debug-log") as HTMLDivElement;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}

function addDebugEntry(type: "prompt" | "response", content: string) {
  if (!debugLog) return;

  const entry = document.createElement("div");
  entry.className = `debug-entry ${type}`;
  entry.innerHTML = `
    <div class="debug-label">${type === "prompt" ? "→ Input" : "← Output"}</div>
    <div class="debug-content">${escapeHtml(content)}</div>
  `;
  debugLog.appendChild(entry);
  debugLog.scrollTop = debugLog.scrollHeight;

  // Keep only last 10 entries
  while (debugLog.children.length > 10) {
    debugLog.removeChild(debugLog.firstChild!);
  }
}

function addMessage(content: string, type: "player" | "gm" | "system" | "tool") {
  const div = document.createElement("div");
  div.className = `message message-${type}`;
  div.textContent = content;
  chatLog.appendChild(div);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function renderGame() {
  renderer.render(state);
}

async function handlePlayerInput(message: string) {
  if (!isModelLoaded()) {
    addMessage("Model is still loading, please wait...", "system");
    return;
  }

  addMessage(message, "player");
  inputField.disabled = true;

  try {
    await runAgentLoop(state, message, (turn: AgentTurn) => {
      if (turn.type === "function_call") {
        addMessage(`> ${turn.content}`, "tool");
        renderGame();
      } else if (turn.type === "narration") {
        addMessage(turn.content, "gm");
      }
    });

    state.turn++;
    renderGame();
  } catch (e) {
    addMessage(`Error: ${e}`, "system");
    console.error(e);
  }

  inputField.disabled = false;
  inputField.focus();
}

async function init() {
  // Set up debug logging
  setDebugCallback(addDebugEntry);

  // Initialize game state
  state = createInitialState();

  // Initialize renderer
  renderer = new Renderer(canvas);
  renderer.resize(state);
  renderGame();

  // Set up input handling
  inputForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const message = inputField.value.trim();
    if (message) {
      inputField.value = "";
      handlePlayerInput(message);
    }
  });

  // Keyboard controls for movement (arrow keys or WASD)
  document.addEventListener("keydown", (e) => {
    // Don't capture keys when typing in input
    if (document.activeElement === inputField) return;
    if (!isModelLoaded()) return;

    const keyMap: Record<string, string> = {
      ArrowUp: "north", ArrowDown: "south", ArrowLeft: "west", ArrowRight: "east",
      w: "north", s: "south", a: "west", d: "east",
      W: "north", S: "south", A: "west", D: "east",
    };

    const direction = keyMap[e.key];
    if (direction) {
      e.preventDefault();
      handlePlayerInput(`go ${direction}`);
    }

    // Spacebar to attack
    if (e.key === " " || e.key === "e" || e.key === "E") {
      e.preventDefault();
      handlePlayerInput("attack");
    }

    // L to look around
    if (e.key === "l" || e.key === "L") {
      e.preventDefault();
      handlePlayerInput("look around");
    }
  });

  // Load the model
  addMessage("Loading FunctionGemma model...", "system");

  try {
    await loadModel((status, progress) => {
      loadingText.textContent = status;
      if (progress !== undefined) {
        loadingProgress.style.width = `${progress}%`;
      }
    });

    loadingOverlay.style.display = "none";
    addMessage("Controls: WASD/Arrows=move, Space/E=attack, L=look", "system");
    addMessage("You find yourself in a forest clearing. What do you do?", "gm");
    inputField.focus();
  } catch (e) {
    loadingText.textContent = `Failed to load model: ${e}`;
    addMessage(`Failed to load model: ${e}`, "system");
    console.error(e);
  }
}

init();
