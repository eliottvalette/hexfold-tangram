export type Cell = readonly [y: number, r: number, g: 0 | 1];

export interface Orientation {
  readonly variant: string;
  readonly angle: number;
  readonly cells: readonly Cell[];
}

export interface PieceDefinition {
  readonly id: string;
  readonly label: string;
  readonly mark: string;
  readonly color: string;
  readonly ink: string;
  readonly variants: readonly string[];
  readonly maxAngle: number;
  readonly orientations: readonly Orientation[];
}

export interface PieceState {
  readonly orientationIndex: number;
  readonly anchorIndex: number | null;
}

export const VALID_CELLS: readonly Cell[] = [
  [0, 0, 0], [0, 0, 1], [0, 1, 0], [0, 1, 1], [0, 2, 0], [0, 2, 1], [0, 3, 0],
  [1, 0, 0], [1, 0, 1], [1, 1, 0], [1, 1, 1], [1, 2, 0], [1, 2, 1], [1, 3, 0], [1, 3, 1], [1, 4, 0],
  [2, 0, 0], [2, 0, 1], [2, 1, 0], [2, 1, 1], [2, 2, 0], [2, 2, 1], [2, 3, 0], [2, 3, 1], [2, 4, 0], [2, 4, 1], [2, 5, 0],
  [3, 0, 1], [3, 1, 0], [3, 1, 1], [3, 2, 0], [3, 2, 1], [3, 3, 0], [3, 3, 1], [3, 4, 0], [3, 4, 1], [3, 5, 0], [3, 5, 1],
  [4, 1, 1], [4, 2, 0], [4, 2, 1], [4, 3, 0], [4, 3, 1], [4, 4, 0], [4, 4, 1], [4, 5, 0], [4, 5, 1],
  [5, 2, 1], [5, 3, 0], [5, 3, 1], [5, 4, 0], [5, 4, 1], [5, 5, 0], [5, 5, 1],
] as const;

const ROTATION_SOURCES: readonly Cell[] = [
  [0, 2, 1], [0, 3, 0], [1, 3, 1], [1, 4, 0], [2, 4, 1], [2, 5, 0], [3, 5, 1],
  [0, 1, 1], [0, 2, 0], [1, 2, 1], [1, 3, 0], [2, 3, 1], [2, 4, 0], [3, 4, 1], [3, 5, 0], [4, 5, 1],
  [0, 0, 1], [0, 1, 0], [1, 1, 1], [1, 2, 0], [2, 2, 1], [2, 3, 0], [3, 3, 1], [3, 4, 0], [4, 4, 1], [4, 5, 0], [5, 5, 1],
  [0, 0, 0], [1, 0, 1], [1, 1, 0], [2, 1, 1], [2, 2, 0], [3, 2, 1], [3, 3, 0], [4, 3, 1], [4, 4, 0], [5, 4, 1], [5, 5, 0],
  [1, 0, 0], [2, 0, 1], [2, 1, 0], [3, 1, 1], [3, 2, 0], [4, 2, 1], [4, 3, 0], [5, 3, 1], [5, 4, 0],
  [2, 0, 0], [3, 0, 1], [3, 1, 0], [4, 1, 1], [4, 2, 0], [5, 2, 1], [5, 3, 0],
] as const;

const BASE_VARIANTS: Readonly<Record<string, readonly Cell[]>> = {
  HR: [[0, 0, 0], [0, 0, 1], [0, 1, 0], [1, 1, 1], [1, 1, 0], [1, 0, 1]],
  i1: [[0, -1, 0], [0, -1, 1], [0, 0, 0], [0, 0, 1], [0, 1, 0], [0, 1, 1]],
  i2: [[0, -1, 1], [0, 0, 0], [0, 0, 1], [0, 1, 0], [0, 1, 1], [0, 2, 0]],
  W1: [[1, 1, 0], [1, 0, 1], [1, 0, 0], [0, 0, 0], [0, 0, 1], [0, 1, 0]],
  W2: [[0, 0, 0], [0, 0, 1], [0, 1, 0], [1, 2, 0], [1, 1, 1], [1, 1, 0]],
  P1: [[0, 0, 1], [0, 1, 0], [0, 1, 1], [0, 2, 0], [0, 2, 1], [1, 2, 1]],
  P2: [[1, 1, 1], [0, 0, 1], [0, 1, 0], [0, 1, 1], [0, 2, 0], [0, 2, 1]],
  VB: [[1, 0, 0], [1, 0, 1], [0, 0, 0], [0, 0, 1], [0, 1, 0], [0, 1, 1]],
  J1: [[0, 0, 1], [0, 1, 0], [0, 1, 1], [0, 2, 0], [1, 2, 1], [1, 2, 0]],
  J2: [[1, 1, 0], [1, 0, 1], [0, 0, 0], [0, 0, 1], [0, 1, 0], [0, 1, 1]],
  L1: [[0, 0, 0], [0, 0, 1], [0, 1, 0], [0, 1, 1], [0, 2, 0], [1, 2, 1]],
  L2: [[1, 0, 1], [0, 0, 0], [0, 0, 1], [0, 1, 0], [0, 1, 1], [0, 2, 0]],
  TW: [[0, 0, 0], [0, 0, 1], [0, 1, 0]],
  TO: [[0, 0, 0], [0, 0, 1], [0, 1, 0]],
  TY: [[0, 0, 0], [0, 0, 1], [0, 1, 0]],
};

export const BOARD_CENTER = { x: 360, y: 310 } as const;
export const BOARD_RADIUS = 258;
export const UNIT = BOARD_RADIUS / 3;
export const BOARD_VIEWBOX = "0 0 720 620";

const validCellKeys = new Set(VALID_CELLS.map(cellKey));
const rotationMap = new Map(
  ROTATION_SOURCES.map((source, index) => [cellKey(source), VALID_CELLS[index]]),
);
const orientationCellCache = new Map<string, readonly Cell[]>();

function createOrientations(variants: readonly string[], maxAngle: number): readonly Orientation[] {
  return variants.flatMap((variant) =>
    Array.from({ length: maxAngle / 60 + 1 }, (_, index) => {
      const angle = index * 60;
      return { variant, angle, cells: getOrientationCells(variant, angle) };
    }),
  );
}

function piece(
  definition: Omit<PieceDefinition, "orientations">,
): PieceDefinition {
  return {
    ...definition,
    orientations: createOrientations(definition.variants, definition.maxAngle),
  };
}

export const PIECES: readonly PieceDefinition[] = [
  piece({ id: "hex", label: "Hexagon", mark: "H", color: "#d8583d", ink: "#fffaf2", variants: ["HR"], maxAngle: 0 }),
  piece({ id: "i", label: "Long i", mark: "I", color: "#d8583d", ink: "#fffaf2", variants: ["i1", "i2"], maxAngle: 120 }),
  piece({ id: "w", label: "W", mark: "W", color: "#3f4443", ink: "#fffaf2", variants: ["W1", "W2"], maxAngle: 300 }),
  piece({ id: "p", label: "P", mark: "P", color: "#d8583d", ink: "#fffaf2", variants: ["P1", "P2"], maxAngle: 300 }),
  piece({ id: "vb", label: "VB", mark: "V", color: "#3f4443", ink: "#fffaf2", variants: ["VB"], maxAngle: 300 }),
  piece({ id: "j", label: "J", mark: "J", color: "#eb7843", ink: "#34251d", variants: ["J1", "J2"], maxAngle: 300 }),
  piece({ id: "l", label: "L", mark: "L", color: "#e5b54b", ink: "#342b18", variants: ["L1", "L2"], maxAngle: 300 }),
  piece({ id: "t-white", label: "Trapezoid · ivory", mark: "T", color: "#eadfcf", ink: "#554d43", variants: ["TW"], maxAngle: 300 }),
  piece({ id: "t-orange", label: "Trapezoid · orange", mark: "T", color: "#eb7843", ink: "#34251d", variants: ["TO"], maxAngle: 300 }),
  piece({ id: "t-yellow-1", label: "Trapezoid · yellow 1", mark: "T", color: "#e5b54b", ink: "#342b18", variants: ["TY"], maxAngle: 300 }),
  piece({ id: "t-yellow-2", label: "Trapezoid · yellow 2", mark: "T", color: "#e5b54b", ink: "#342b18", variants: ["TY"], maxAngle: 300 }),
] as const;

export function createInitialPieceStates(): readonly PieceState[] {
  return PIECES.map(() => ({ orientationIndex: 0, anchorIndex: null }));
}

export function cellKey(cell: Cell): string {
  return `${cell[0]},${cell[1]},${cell[2]}`;
}

export function getOrientationCells(variant: string, angle: number): readonly Cell[] {
  const cacheKey = `${variant}@${angle}`;
  const cached = orientationCellCache.get(cacheKey);
  if (cached) return cached;

  const base = BASE_VARIANTS[variant];
  if (!base) throw new Error(`Unknown piece variant: ${variant}`);
  if (angle % 60 !== 0 || angle < 0 || angle > 300) {
    throw new Error(`Unsupported angle ${angle} for ${variant}`);
  }

  let rotated = base.map((cell) => [...cell] as Cell);
  for (let turn = 0; turn < angle / 60; turn += 1) {
    rotated = rotated.map(rotateRelativeCellOnce);
  }
  const [originY, originR] = rotated[0];
  const recentered = rotated.map(
    ([y, r, g]) => [y - originY, r - originR, g] as Cell,
  );
  orientationCellCache.set(cacheKey, recentered);
  return recentered;
}

function rotateRelativeCellOnce(cell: Cell): Cell {
  const absolute: Cell = [cell[0] + 3, cell[1] + 3, cell[2]];
  const destination = rotationMap.get(cellKey(absolute));
  if (!destination) {
    throw new Error(`Cannot rotate out-of-domain cell ${cellKey(cell)}`);
  }
  return [destination[0] - 3, destination[1] - 3, destination[2]];
}

export function rotateAbsoluteCell(cell: Cell, turns: number): Cell {
  let result = cell;
  for (let turn = 0; turn < ((turns % 6) + 6) % 6; turn += 1) {
    const next = rotationMap.get(cellKey(result));
    if (!next) throw new Error(`Cannot rotate invalid board cell ${cellKey(result)}`);
    result = next;
  }
  return result;
}

export function placementCode(orientationIndex: number, anchorIndex: number): number {
  return (orientationIndex << 6) | anchorIndex;
}

export function decodePlacementCode(code: number): {
  readonly orientationIndex: number;
  readonly anchorIndex: number;
} {
  return { orientationIndex: code >> 6, anchorIndex: code & 63 };
}

export function cellsForPlacement(pieceIndex: number, code: number): readonly Cell[] | null {
  const definition = PIECES[pieceIndex];
  const { orientationIndex, anchorIndex } = decodePlacementCode(code);
  const orientation = definition?.orientations[orientationIndex];
  const anchor = VALID_CELLS[anchorIndex];
  if (!definition || !orientation || !anchor || anchor[2] !== orientation.cells[0][2]) {
    return null;
  }

  const cells = orientation.cells.map(
    ([y, r, g]) => [y + anchor[0], r + anchor[1], g] as Cell,
  );
  return cells.every((cell) => validCellKeys.has(cellKey(cell))) ? cells : null;
}

export function cellPoints(cell: Cell): string {
  const [yValue, rValue, g] = cell;
  const y = yValue - 3;
  const r = rValue - 3;
  const p0 = pointYR(y, r);
  const p1 = pointYR(y + 1, r);
  const p2 = pointYR(y + 1, r + 1);
  const p3 = pointYR(y, r + 1);
  const points = g === 0 ? [p0, p1, p2] : [p0, p2, p3];
  return points.map(([x, py]) => `${x.toFixed(2)},${py.toFixed(2)}`).join(" ");
}

export function cellCentroid(cell: Cell): { readonly x: number; readonly y: number } {
  const coordinates = cellPoints(cell)
    .split(" ")
    .map((point) => point.split(",").map(Number));
  return {
    x: coordinates.reduce((sum, [x]) => sum + x, 0) / 3,
    y: coordinates.reduce((sum, [, y]) => sum + y, 0) / 3,
  };
}

function pointYR(y: number, r: number): readonly [number, number] {
  const rX = UNIT;
  const yX = rX * Math.cos((Math.PI * 2) / 3);
  const yY = rX * Math.sin((Math.PI * 2) / 3);
  return [BOARD_CENTER.x + r * rX + y * yX, BOARD_CENTER.y + y * yY];
}

export function placementSignature(cells: readonly Cell[]): string {
  return cells.map(cellKey).sort().join("|");
}

const placementLookups = PIECES.map((definition, pieceIndex) => {
  const lookup = new Map<string, number>();
  definition.orientations.forEach((_, orientationIndex) => {
    VALID_CELLS.forEach((_, anchorIndex) => {
      const code = placementCode(orientationIndex, anchorIndex);
      const cells = cellsForPlacement(pieceIndex, code);
      if (cells) lookup.set(placementSignature(cells), code);
    });
  });
  return lookup;
});

const rotationCodeCache = new Map<string, number>();

export function rotatePlacementCode(pieceIndex: number, code: number, turns: number): number {
  const normalizedTurns = ((turns % 6) + 6) % 6;
  if (normalizedTurns === 0) return code;
  const cacheKey = `${pieceIndex}:${code}:${normalizedTurns}`;
  const cached = rotationCodeCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const cells = cellsForPlacement(pieceIndex, code);
  if (!cells) throw new Error(`Invalid placement code ${code} for ${PIECES[pieceIndex]?.id}`);
  const rotated = cells.map((cell) => rotateAbsoluteCell(cell, normalizedTurns));
  const transformed = placementLookups[pieceIndex].get(placementSignature(rotated));
  if (transformed === undefined) {
    throw new Error(`No rotated placement for ${PIECES[pieceIndex].id}, code ${code}`);
  }
  rotationCodeCache.set(cacheKey, transformed);
  return transformed;
}

export function nextOrientationIndex(
  pieceIndex: number,
  currentIndex: number,
  direction: 1 | -1,
): number {
  const definition = PIECES[pieceIndex];
  const current = definition.orientations[currentIndex];
  const angleCount = definition.maxAngle / 60 + 1;
  const variantIndex = definition.variants.indexOf(current.variant);
  const angleIndex = current.angle / 60;
  const nextAngleIndex = (angleIndex + direction + angleCount) % angleCount;
  return variantIndex * angleCount + nextAngleIndex;
}

export function flippedOrientationIndex(pieceIndex: number, currentIndex: number): number | null {
  const definition = PIECES[pieceIndex];
  if (definition.variants.length < 2) return null;
  const current = definition.orientations[currentIndex];
  const angleCount = definition.maxAngle / 60 + 1;
  const variantIndex = definition.variants.indexOf(current.variant);
  const nextVariantIndex = (variantIndex + 1) % definition.variants.length;
  return nextVariantIndex * angleCount + current.angle / 60;
}

export function nearestAnchorIndex(x: number, y: number): number {
  let nearestIndex = 0;
  let nearestDistance = Number.POSITIVE_INFINITY;
  VALID_CELLS.forEach((cell, index) => {
    const centroid = cellCentroid(cell);
    const distance = (centroid.x - x) ** 2 + (centroid.y - y) ** 2;
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });
  return nearestIndex;
}
