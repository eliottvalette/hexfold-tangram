"use client";

import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  BOARD_CENTER,
  BOARD_RADIUS,
  BOARD_VIEWBOX,
  PIECES,
  VALID_CELLS,
  cellCentroid,
  cellKey,
  cellPoints,
  cellsForPlacement,
  createInitialPieceStates,
  decodePlacementCode,
  flippedOrientationIndex,
  nearestAnchorIndex,
  nextOrientationIndex,
  placementCode,
  type Cell,
  type PieceState,
} from "@/lib/puzzle";
import {
  findMatchSummary,
  getOrientedSolutionCodes,
  loadSolutionDatabase,
  type SolutionDatabase,
} from "@/lib/solution-db";

interface DragState {
  readonly pieceIndex: number;
  readonly x: number;
  readonly y: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

const numberFormat = new Intl.NumberFormat("en-US");

function RotateIcon({ direction = "right" }: { readonly direction?: "left" | "right" }) {
  return <span aria-hidden="true" className={direction === "left" ? "icon-flip-x" : undefined}>↻</span>;
}

function FlipIcon() {
  return <span aria-hidden="true">⇄</span>;
}

function SparkIcon() {
  return <span aria-hidden="true">✦</span>;
}

function pieceCenter(cells: readonly Cell[]): { readonly x: number; readonly y: number } {
  const centers = cells.map(cellCentroid);
  return {
    x: centers.reduce((total, point) => total + point.x, 0) / centers.length,
    y: centers.reduce((total, point) => total + point.y, 0) / centers.length,
  };
}

function isInsideBoard(x: number, y: number): boolean {
  const dx = Math.abs(x - BOARD_CENTER.x);
  const dy = Math.abs(y - BOARD_CENTER.y);
  return dx <= BOARD_RADIUS && dy <= Math.sqrt(3) * BOARD_RADIUS / 2 &&
    Math.sqrt(3) * dx + dy <= Math.sqrt(3) * BOARD_RADIUS;
}

function MiniPiece({ pieceIndex, orientationIndex }: {
  readonly pieceIndex: number;
  readonly orientationIndex: number;
}) {
  const definition = PIECES[pieceIndex];
  const cells = definition.orientations[orientationIndex].cells.map(
    ([y, r, g]) => [y + 3, r + 3, g] as Cell,
  );
  const pointPairs = cells.flatMap((cell) =>
    cellPoints(cell).split(" ").map((point) => point.split(",").map(Number)),
  );
  const xValues = pointPairs.map(([x]) => x);
  const yValues = pointPairs.map(([, y]) => y);
  const minX = Math.min(...xValues) - 8;
  const maxX = Math.max(...xValues) + 8;
  const minY = Math.min(...yValues) - 8;
  const maxY = Math.max(...yValues) + 8;

  return (
    <svg
      aria-hidden="true"
      className="mini-piece"
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
    >
      {cells.map((cell) => (
        <polygon
          fill={definition.color}
          key={cellKey(cell)}
          points={cellPoints(cell)}
          stroke="rgba(40, 37, 31, 0.45)"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

export function TangramWorkbench() {
  const [states, setStates] = useState<readonly PieceState[]>(createInitialPieceStates);
  const [database, setDatabase] = useState<SolutionDatabase | null>(null);
  const [databaseError, setDatabaseError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [notice, setNotice] = useState("Select a piece, then drag it onto the board.");
  const boardRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let active = true;
    loadSolutionDatabase()
      .then((loaded) => {
        if (active) setDatabase(loaded);
      })
      .catch((error: unknown) => {
        if (active) {
          setDatabaseError(error instanceof Error ? error.message : String(error));
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const matchSummary = useMemo(
    () => (database ? findMatchSummary(database, states) : null),
    [database, states],
  );
  const placedCount = states.filter((state) => state.anchorIndex !== null).length;
  const occupiedCells = useMemo(() => {
    const result = new Map<string, number>();
    states.forEach((state, pieceIndex) => {
      if (state.anchorIndex === null) return;
      const cells = cellsForPlacement(
        pieceIndex,
        placementCode(state.orientationIndex, state.anchorIndex),
      );
      cells?.forEach((cell) => result.set(cellKey(cell), pieceIndex));
    });
    return result;
  }, [states]);

  const clientToSvg = useCallback((clientX: number, clientY: number) => {
    const svg = boardRef.current;
    if (!svg) return null;
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const transformed = point.matrixTransform(matrix.inverse());
    return { x: transformed.x, y: transformed.y };
  }, []);

  const validatePlacement = useCallback((pieceIndex: number, code: number): string | null => {
    const cells = cellsForPlacement(pieceIndex, code);
    if (!cells) return "That orientation does not fit at this anchor.";
    for (const cell of cells) {
      const occupant = occupiedCells.get(cellKey(cell));
      if (occupant !== undefined && occupant !== pieceIndex) {
        return `That placement overlaps ${PIECES[occupant].label}.`;
      }
    }
    return null;
  }, [occupiedCells]);

  const placePiece = useCallback((pieceIndex: number, anchorIndex: number) => {
    const state = states[pieceIndex];
    const code = placementCode(state.orientationIndex, anchorIndex);
    const error = validatePlacement(pieceIndex, code);
    if (error) {
      setNotice(error);
      return false;
    }
    setStates((current) => current.map((item, index) =>
      index === pieceIndex ? { ...item, anchorIndex } : item,
    ));
    setSelectedIndex(pieceIndex);
    setNotice(`${PIECES[pieceIndex].label} placed. Checking completions…`);
    return true;
  }, [states, validatePlacement]);

  useEffect(() => {
    if (!drag) return;

    const handleMove = (event: PointerEvent) => {
      const point = clientToSvg(event.clientX, event.clientY);
      if (!point) return;
      setDrag((current) => current ? {
        ...current,
        x: point.x - current.offsetX,
        y: point.y - current.offsetY,
      } : null);
    };

    const handleUp = (event: PointerEvent) => {
      const point = clientToSvg(event.clientX, event.clientY);
      if (!point) {
        setNotice("The board position could not be read. The piece was not moved.");
        setDrag(null);
        return;
      }
      const dropX = point.x - drag.offsetX;
      const dropY = point.y - drag.offsetY;
      if (isInsideBoard(dropX, dropY)) {
        placePiece(drag.pieceIndex, nearestAnchorIndex(dropX, dropY));
      } else if (states[drag.pieceIndex].anchorIndex !== null) {
        setStates((current) => current.map((item, index) =>
          index === drag.pieceIndex ? { ...item, anchorIndex: null } : item,
        ));
        setNotice(`${PIECES[drag.pieceIndex].label} returned to the tray.`);
      } else {
        setNotice(`${PIECES[drag.pieceIndex].label} remains in the tray.`);
      }
      setDrag(null);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp, { once: true });
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [clientToSvg, drag, placePiece, states]);

  const beginDrag = (
    event: ReactPointerEvent,
    pieceIndex: number,
    source: "board" | "tray",
  ) => {
    if (event.button !== 0) return;
    event.preventDefault();
    setSelectedIndex(pieceIndex);
    const point = clientToSvg(event.clientX, event.clientY);
    if (!point) {
      setNotice("The board position could not be read. Dragging did not start.");
      return;
    }
    const anchorIndex = states[pieceIndex].anchorIndex;
    const anchor = anchorIndex === null ? null : cellCentroid(VALID_CELLS[anchorIndex]);
    setDrag({
      pieceIndex,
      x: source === "board" && anchor ? anchor.x : point.x,
      y: source === "board" && anchor ? anchor.y : point.y,
      offsetX: source === "board" && anchor ? point.x - anchor.x : 0,
      offsetY: source === "board" && anchor ? point.y - anchor.y : 0,
    });
  };

  const updateOrientation = (nextIndex: number, action: string) => {
    const currentState = states[selectedIndex];
    if (currentState.anchorIndex === null) {
      setStates((current) => current.map((state, index) =>
        index === selectedIndex ? { ...state, orientationIndex: nextIndex } : state,
      ));
      setNotice(`${PIECES[selectedIndex].label} ${action} in the tray.`);
      return;
    }

    const currentCells = cellsForPlacement(
      selectedIndex,
      placementCode(currentState.orientationIndex, currentState.anchorIndex),
    );
    if (!currentCells) {
      setNotice(`Current ${PIECES[selectedIndex].label} placement is invalid.`);
      return;
    }
    const currentCenter = pieceCenter(currentCells);
    const candidates = VALID_CELLS.flatMap((_, anchorIndex) => {
      const code = placementCode(nextIndex, anchorIndex);
      const error = validatePlacement(selectedIndex, code);
      const cells = error ? null : cellsForPlacement(selectedIndex, code);
      if (!cells) return [];
      const center = pieceCenter(cells);
      return [{ anchorIndex, distance: (center.x - currentCenter.x) ** 2 + (center.y - currentCenter.y) ** 2 }];
    }).sort((a, b) => a.distance - b.distance);
    const nearest = candidates[0];
    if (!nearest) {
      setNotice(`${PIECES[selectedIndex].label} cannot be ${action} without colliding.`);
      return;
    }
    setStates((current) => current.map((state, index) =>
      index === selectedIndex
        ? { orientationIndex: nextIndex, anchorIndex: nearest.anchorIndex }
        : state,
    ));
    setNotice(`${PIECES[selectedIndex].label} ${action}.`);
  };

  const rotate = (direction: 1 | -1) => {
    updateOrientation(
      nextOrientationIndex(selectedIndex, states[selectedIndex].orientationIndex, direction),
      direction === 1 ? "rotated clockwise" : "rotated counterclockwise",
    );
  };

  const flip = () => {
    const nextIndex = flippedOrientationIndex(selectedIndex, states[selectedIndex].orientationIndex);
    if (nextIndex === null) {
      setNotice(`${PIECES[selectedIndex].label} has no distinct flipped orientation.`);
      return;
    }
    updateOrientation(nextIndex, "flipped");
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key.toLowerCase() === "r") rotate(event.shiftKey ? -1 : 1);
      if (event.key.toLowerCase() === "f") flip();
      if (event.key === "Delete" || event.key === "Backspace") {
        setStates((current) => current.map((state, index) =>
          index === selectedIndex ? { ...state, anchorIndex: null } : state,
        ));
        setNotice(`${PIECES[selectedIndex].label} returned to the tray.`);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const fillFromFirstMatch = (onlyOne: boolean) => {
    if (!database || !matchSummary?.first) {
      setNotice("No compatible completion is available for this layout.");
      return;
    }
    const codes = getOrientedSolutionCodes(database, matchSummary.first, states);
    const targetIndex = onlyOne
      ? states.findIndex((state) => state.anchorIndex === null)
      : -1;
    if (onlyOne && targetIndex < 0) {
      setNotice("All eleven pieces are already on the board.");
      return;
    }
    setStates((current) => current.map((state, pieceIndex) => {
      if (onlyOne && pieceIndex !== targetIndex) return state;
      const decoded = decodePlacementCode(codes[pieceIndex]);
      return decoded;
    }));
    if (onlyOne) setSelectedIndex(targetIndex);
    setNotice(onlyOne ? `Placed ${PIECES[targetIndex].label} as a hint.` : "Loaded one compatible solution.");
  };

  const loadStarter = () => {
    if (!database) {
      setNotice("The solution database is still loading.");
      return;
    }
    const emptyStates = createInitialPieceStates();
    const emptySummary = findMatchSummary(database, emptyStates);
    if (!emptySummary.first) {
      setNotice("The solution database contains no solutions.");
      return;
    }
    const codes = getOrientedSolutionCodes(database, emptySummary.first, emptyStates);
    setStates(emptyStates.map((state, pieceIndex) => {
      if (pieceIndex !== 0 && pieceIndex !== 5) return state;
      return decodePlacementCode(codes[pieceIndex]);
    }));
    setSelectedIndex(5);
    setNotice("Loaded a two-piece starting layout.");
  };

  const reset = () => {
    setStates(createInitialPieceStates());
    setSelectedIndex(0);
    setNotice("Board cleared. All pieces returned to the tray.");
  };

  const selectBoardAnchor = (anchorIndex: number) => {
    placePiece(selectedIndex, anchorIndex);
  };

  const dragPreview = useMemo(() => {
    if (!drag || !isInsideBoard(drag.x, drag.y)) return null;
    const anchorIndex = nearestAnchorIndex(drag.x, drag.y);
    const state = states[drag.pieceIndex];
    const code = placementCode(state.orientationIndex, anchorIndex);
    const cells = cellsForPlacement(drag.pieceIndex, code);
    return cells ? { cells, isValid: validatePlacement(drag.pieceIndex, code) === null } : null;
  }, [drag, states, validatePlacement]);

  const matchLabel = databaseError
    ? "Unavailable"
    : matchSummary
      ? numberFormat.format(matchSummary.orientedCount)
      : "Loading…";
  const selectedPiece = PIECES[selectedIndex];
  const selectedState = states[selectedIndex];
  const selectedOrientation = selectedPiece.orientations[selectedState.orientationIndex];

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Hexfold home">
          <svg className="brand-mark" viewBox="0 0 34 34" aria-hidden="true">
            <path d="M17 2 30 9.5v15L17 32 4 24.5v-15Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="m17 2 0 30M4 9.5l26 15M30 9.5 4 24.5" stroke="currentColor" strokeWidth="1.1" opacity=".55" />
          </svg>
          <span>Hexfold</span>
        </a>
        <div className="header-note">11 pieces · 54 triangles · every completion</div>
        <a className="source-link" href="https://github.com/alf-labs/tangram" target="_blank" rel="noreferrer">
          Solution source <span aria-hidden="true">↗</span>
        </a>
      </header>

      <section className="intro" id="top">
        <div>
          <p className="eyebrow">A triangular-lattice workbench</p>
          <h1>Find what still fits.</h1>
        </div>
        <p className="intro-copy">
          Build any valid partial layout. Hexfold checks it against every known solution as you work,
          including rotations and flipped pieces.
        </p>
      </section>

      <div className="workspace-grid">
        <section className="board-card" aria-labelledby="board-heading">
          <div className="card-heading">
            <div>
              <p className="section-kicker">Build surface</p>
              <h2 id="board-heading">Your hexagon</h2>
            </div>
            <div className="board-actions">
              <button className="text-button" type="button" onClick={loadStarter}>Try a start</button>
              <button className="text-button" type="button" onClick={reset}>Clear board</button>
            </div>
          </div>

          <div className="board-wrap">
            <svg
              ref={boardRef}
              className="board"
              viewBox={BOARD_VIEWBOX}
              role="group"
              aria-label="Hexagonal tangram board"
            >
              <defs>
                <filter id="piece-shadow" x="-20%" y="-20%" width="140%" height="150%">
                  <feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#2b251d" floodOpacity=".18" />
                </filter>
              </defs>
              <polygon
                className="board-bed"
                points="231,86.6 489,86.6 618,310 489,533.4 231,533.4 102,310"
              />
              {VALID_CELLS.map((cell, anchorIndex) => (
                <polygon
                  aria-label={`Place selected piece at grid cell ${anchorIndex + 1}`}
                  className="grid-cell"
                  key={cellKey(cell)}
                  onClick={() => selectBoardAnchor(anchorIndex)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      selectBoardAnchor(anchorIndex);
                    }
                  }}
                  points={cellPoints(cell)}
                  role="button"
                  tabIndex={0}
                />
              ))}
              {states.map((state, pieceIndex) => {
                if (state.anchorIndex === null || drag?.pieceIndex === pieceIndex) return null;
                const cells = cellsForPlacement(
                  pieceIndex,
                  placementCode(state.orientationIndex, state.anchorIndex),
                );
                if (!cells) return null;
                const center = pieceCenter(cells);
                const definition = PIECES[pieceIndex];
                return (
                  <g
                    aria-label={`${definition.label}, placed`}
                    className={selectedIndex === pieceIndex ? "placed-piece selected" : "placed-piece"}
                    filter="url(#piece-shadow)"
                    key={definition.id}
                    onPointerDown={(event) => beginDrag(event, pieceIndex, "board")}
                    role="button"
                    tabIndex={0}
                  >
                    {cells.map((cell) => (
                      <polygon key={cellKey(cell)} points={cellPoints(cell)} fill={definition.color} />
                    ))}
                    <text x={center.x} y={center.y} fill={definition.ink}>{definition.mark}</text>
                  </g>
                );
              })}
              {dragPreview && (
                <g className={dragPreview.isValid ? "drag-preview valid" : "drag-preview invalid"}>
                  {dragPreview.cells.map((cell) => (
                    <polygon key={cellKey(cell)} points={cellPoints(cell)} />
                  ))}
                </g>
              )}
            </svg>
            <div className="board-caption">
              <span><i className="status-dot" /> Drop pieces on the triangular grid</span>
              <span>{placedCount}/11 placed</span>
            </div>
          </div>
        </section>

        <aside className="sidebar">
          <section className={matchSummary?.orientedCount === 0 ? "match-card no-match" : "match-card"}>
            <div className="match-topline">
              <span className="section-kicker">Compatible completions</span>
              <span className="live-pill"><i /> Live</span>
            </div>
            <div className="match-number">{matchLabel}</div>
            <p>
              {databaseError
                ? databaseError
                : matchSummary?.orientedCount === 0
                  ? "No known solution extends this exact layout. Move or rotate a piece."
                  : "Board-oriented solutions remain for the pieces currently placed."}
            </p>
            <div className="match-meta">
              <span>{database ? numberFormat.format(database.canonicalCount) : "84,696"} canonical</span>
              <span>6 board rotations</span>
            </div>
          </section>

          <section className="control-card" aria-labelledby="selection-heading">
            <div className="selection-summary">
              <div className="color-chip" style={{ background: selectedPiece.color }}>{selectedPiece.mark}</div>
              <div>
                <p className="section-kicker">Selected piece</p>
                <h2 id="selection-heading">{selectedPiece.label}</h2>
                <span>{selectedOrientation.variant} · {selectedOrientation.angle}°</span>
              </div>
            </div>
            <div className="control-row">
              <button className="tool-button" type="button" onClick={() => rotate(-1)}>
                <RotateIcon direction="left" /> <span>Rotate left</span>
              </button>
              <button className="tool-button" type="button" onClick={() => rotate(1)}>
                <RotateIcon /> <span>Rotate right</span>
              </button>
              <button
                className="tool-button"
                disabled={selectedPiece.variants.length < 2}
                type="button"
                onClick={flip}
              >
                <FlipIcon /> <span>Flip</span>
              </button>
            </div>
            <p className="shortcut-note">Shortcuts: R rotate · Shift R reverse · F flip · Delete return</p>
          </section>

          <section className="completion-card">
            <div>
              <p className="section-kicker">Need a nudge?</p>
              <h2>Continue this layout</h2>
            </div>
            <div className="completion-actions">
              <button
                className="secondary-button"
                disabled={!matchSummary?.first || placedCount === 11}
                type="button"
                onClick={() => fillFromFirstMatch(true)}
              >
                <SparkIcon /> Place one hint
              </button>
              <button
                className="primary-button"
                disabled={!matchSummary?.first}
                type="button"
                onClick={() => fillFromFirstMatch(false)}
              >
                Show a solution
              </button>
            </div>
          </section>
        </aside>
      </div>

      <section className="tray-card" aria-labelledby="tray-heading">
        <div className="tray-heading">
          <div>
            <p className="section-kicker">Piece tray</p>
            <h2 id="tray-heading">Drag, rotate, flip</h2>
          </div>
          <p>Chiral pieces have two faces. Select one and use Flip to turn it over.</p>
        </div>
        <div className="piece-grid">
          {PIECES.map((definition, pieceIndex) => {
            const state = states[pieceIndex];
            const isPlaced = state.anchorIndex !== null;
            return (
              <button
                aria-pressed={selectedIndex === pieceIndex}
                className={`piece-tile${selectedIndex === pieceIndex ? " active" : ""}${isPlaced ? " placed" : ""}`}
                key={definition.id}
                onClick={() => setSelectedIndex(pieceIndex)}
                onPointerDown={(event) => beginDrag(event, pieceIndex, "tray")}
                type="button"
              >
                <span className="piece-visual">
                  <MiniPiece pieceIndex={pieceIndex} orientationIndex={state.orientationIndex} />
                  {isPlaced && <span className="placed-badge">On board</span>}
                </span>
                <span className="piece-name">{definition.label}</span>
                <span className="piece-detail">
                  {definition.orientations[state.orientationIndex].variant} · {definition.orientations[state.orientationIndex].angle}°
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="notice" role="status" aria-live="polite">
        <i /> {notice}
      </div>
      <footer>
        <span>Hexfold Tangram</span>
        <span>Exact cover, packed small.</span>
      </footer>
    </main>
  );
}
