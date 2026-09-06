import {
  PIECES,
  type PieceState,
  placementCode,
  rotatePlacementCode,
} from "@/lib/puzzle";

const HEADER_BYTES = 16;
const MAGIC = "TGR1";
const FORMAT_VERSION = 1;
const PIECE_COUNT = 11;
const BITS_PER_PLACEMENT = 10;
const RECORD_BYTES = 14;

export interface SolutionDatabase {
  readonly canonicalCount: number;
  readonly codes: Uint16Array;
}

export interface MatchReference {
  readonly solutionIndex: number;
  readonly rotationTurns: number;
}

export interface MatchSummary {
  readonly orientedCount: number;
  readonly first: MatchReference | null;
}

export async function loadSolutionDatabase(url = "/solutions.tgr"): Promise<SolutionDatabase> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load ${url}: HTTP ${response.status} ${response.statusText}`);
  }
  return parseSolutionDatabase(await response.arrayBuffer());
}

export function parseSolutionDatabase(buffer: ArrayBuffer): SolutionDatabase {
  if (buffer.byteLength < HEADER_BYTES) {
    throw new Error(`Solution database is ${buffer.byteLength} bytes; expected a 16-byte header`);
  }

  const view = new DataView(buffer);
  const magic = String.fromCharCode(...new Uint8Array(buffer, 0, 4));
  const version = view.getUint16(4, true);
  const pieceCount = view.getUint8(6);
  const bitsPerPlacement = view.getUint8(7);
  const canonicalCount = view.getUint32(8, true);
  const recordBytes = view.getUint16(12, true);

  if (magic !== MAGIC) throw new Error(`Invalid solution database magic: ${JSON.stringify(magic)}`);
  if (version !== FORMAT_VERSION) throw new Error(`Unsupported solution database version: ${version}`);
  if (pieceCount !== PIECE_COUNT) throw new Error(`Database has ${pieceCount} pieces; expected ${PIECE_COUNT}`);
  if (bitsPerPlacement !== BITS_PER_PLACEMENT) {
    throw new Error(`Database uses ${bitsPerPlacement}-bit placements; expected ${BITS_PER_PLACEMENT}`);
  }
  if (recordBytes !== RECORD_BYTES) throw new Error(`Database record is ${recordBytes} bytes; expected ${RECORD_BYTES}`);

  const expectedBytes = HEADER_BYTES + canonicalCount * recordBytes;
  if (buffer.byteLength !== expectedBytes) {
    throw new Error(`Solution database is ${buffer.byteLength} bytes; header declares ${expectedBytes}`);
  }

  const packed = new Uint8Array(buffer, HEADER_BYTES);
  const codes = new Uint16Array(canonicalCount * pieceCount);
  for (let solutionIndex = 0; solutionIndex < canonicalCount; solutionIndex += 1) {
    const recordOffset = solutionIndex * RECORD_BYTES;
    for (let pieceIndex = 0; pieceIndex < pieceCount; pieceIndex += 1) {
      const bitOffset = pieceIndex * BITS_PER_PLACEMENT;
      const byteOffset = recordOffset + Math.floor(bitOffset / 8);
      const window =
        packed[byteOffset] |
        ((packed[byteOffset + 1] ?? 0) << 8) |
        ((packed[byteOffset + 2] ?? 0) << 16);
      codes[solutionIndex * pieceCount + pieceIndex] =
        (window >> (bitOffset % 8)) & 0x3ff;
    }
  }

  return { canonicalCount, codes };
}

function stateCode(state: PieceState): number | null {
  return state.anchorIndex === null
    ? null
    : placementCode(state.orientationIndex, state.anchorIndex);
}

export function findMatchSummary(
  database: SolutionDatabase,
  states: readonly PieceState[],
): MatchSummary {
  if (states.length !== PIECE_COUNT) {
    throw new Error(`Received ${states.length} piece states; expected ${PIECE_COUNT}`);
  }

  const constraints = states.map(stateCode);
  let orientedCount = 0;
  let first: MatchReference | null = null;

  for (let solutionIndex = 0; solutionIndex < database.canonicalCount; solutionIndex += 1) {
    const offset = solutionIndex * PIECE_COUNT;
    for (let rotationTurns = 0; rotationTurns < 6; rotationTurns += 1) {
      let matches = true;
      for (let pieceIndex = 0; pieceIndex < 9; pieceIndex += 1) {
        const constraint = constraints[pieceIndex];
        if (constraint === null) continue;
        const solutionCode = rotatePlacementCode(
          pieceIndex,
          database.codes[offset + pieceIndex],
          rotationTurns,
        );
        if (constraint !== solutionCode) {
          matches = false;
          break;
        }
      }
      if (!matches) continue;

      const firstYellow = constraints[9];
      const secondYellow = constraints[10];
      if (firstYellow !== null || secondYellow !== null) {
        const solutionYellowA = rotatePlacementCode(9, database.codes[offset + 9], rotationTurns);
        const solutionYellowB = rotatePlacementCode(10, database.codes[offset + 10], rotationTurns);
        if (
          firstYellow !== null &&
          secondYellow !== null &&
          !(
            (firstYellow === solutionYellowA && secondYellow === solutionYellowB) ||
            (firstYellow === solutionYellowB && secondYellow === solutionYellowA)
          )
        ) {
          matches = false;
        } else if (
          firstYellow !== null &&
          secondYellow === null &&
          firstYellow !== solutionYellowA &&
          firstYellow !== solutionYellowB
        ) {
          matches = false;
        } else if (
          secondYellow !== null &&
          firstYellow === null &&
          secondYellow !== solutionYellowA &&
          secondYellow !== solutionYellowB
        ) {
          matches = false;
        }
      }

      if (matches) {
        orientedCount += 1;
        first ??= { solutionIndex, rotationTurns };
      }
    }
  }
  return { orientedCount, first };
}

export function getOrientedSolutionCodes(
  database: SolutionDatabase,
  reference: MatchReference,
  states: readonly PieceState[],
): readonly number[] {
  if (reference.solutionIndex < 0 || reference.solutionIndex >= database.canonicalCount) {
    throw new Error(`Solution index ${reference.solutionIndex} is out of range`);
  }
  const offset = reference.solutionIndex * PIECE_COUNT;
  const codes = PIECES.map((_, pieceIndex) =>
    rotatePlacementCode(
      pieceIndex,
      database.codes[offset + pieceIndex],
      reference.rotationTurns,
    ),
  );

  const yellowA = stateCode(states[9]);
  const yellowB = stateCode(states[10]);
  if (yellowA !== null && yellowA === codes[10]) {
    [codes[9], codes[10]] = [codes[10], codes[9]];
  } else if (yellowB !== null && yellowB === codes[9]) {
    [codes[9], codes[10]] = [codes[10], codes[9]];
  }
  return codes;
}
