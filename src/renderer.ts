import { GameState } from "./types";

export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cellSize: number;

  constructor(canvas: HTMLCanvasElement, cellSize: number = 48) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.cellSize = cellSize;
  }

  resize(state: GameState) {
    this.canvas.width = state.gridWidth * this.cellSize;
    this.canvas.height = state.gridHeight * this.cellSize;
  }

  render(state: GameState) {
    const { ctx, cellSize } = this;
    const { gridWidth, gridHeight, entities } = state;

    // Clear
    ctx.fillStyle = "#2d5a27";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Draw grid
    ctx.strokeStyle = "#1e3d1a";
    ctx.lineWidth = 1;
    for (let x = 0; x <= gridWidth; x++) {
      ctx.beginPath();
      ctx.moveTo(x * cellSize, 0);
      ctx.lineTo(x * cellSize, gridHeight * cellSize);
      ctx.stroke();
    }
    for (let y = 0; y <= gridHeight; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * cellSize);
      ctx.lineTo(gridWidth * cellSize, y * cellSize);
      ctx.stroke();
    }

    // Draw entities
    ctx.font = `${cellSize * 0.7}px serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const entity of entities.values()) {
      const px = entity.x * cellSize + cellSize / 2;
      const py = entity.y * cellSize + cellSize / 2;

      // Draw emoji
      ctx.fillText(entity.emoji, px, py);

      // Draw HP bar for entities with HP > 1
      if (entity.maxHp > 1) {
        const barWidth = cellSize * 0.8;
        const barHeight = 4;
        const barX = entity.x * cellSize + (cellSize - barWidth) / 2;
        const barY = entity.y * cellSize + cellSize - 8;
        const hpRatio = entity.hp / entity.maxHp;

        // Background
        ctx.fillStyle = "#333";
        ctx.fillRect(barX, barY, barWidth, barHeight);

        // HP
        ctx.fillStyle = hpRatio > 0.5 ? "#4a4" : hpRatio > 0.25 ? "#aa4" : "#a44";
        ctx.fillRect(barX, barY, barWidth * hpRatio, barHeight);
      }
    }
  }
}
