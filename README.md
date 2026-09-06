# Hexfold Tangram

An interactive solver for the 11-piece hexagonal tangram. Drag pieces onto the triangular grid, rotate or flip them, and see how many complete solutions can extend the current layout.

## Development

```bash
npm install
npm run dev
```

Quality checks:

```bash
npm run lint
npm run typecheck
npm run build
npm run lint:py
python -m unittest discover -s tests
```

The UI fetches `public/solutions.tgr`, a 10-bit packed database of 84,696 solutions normalized by global board rotation. Matching considers all six board rotations, so every physical orientation is supported.

## Regenerating the solution database

Download the upstream `web/public/generator.txt` into `data/generator.txt`, then run:

```bash
python tools/build_solution_db.py
```

The builder validates every piece, orientation, anchor, and record before atomically replacing `public/solutions.tgr`. It does not silently skip malformed solution lines.

## Data attribution

Piece geometry and the solution corpus are derived from [Alf-Labs/tangram](https://github.com/alf-labs/tangram), copyright 2025 Alf-Labs, under the MIT License. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
