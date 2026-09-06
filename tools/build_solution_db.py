"""Build the compact Hexfold solution database from Alf-Labs generator output."""

from __future__ import annotations

import os
import re
import struct
import tempfile
from dataclasses import dataclass
from pathlib import Path

MAGIC = b"TGR1"
FORMAT_VERSION = 1
PIECE_COUNT = 11
BITS_PER_PLACEMENT = 10
RECORD_BYTES = 14
HEADER = struct.Struct("<4sHBBIHH")

VALID_CELLS: tuple[tuple[int, int, int], ...] = (
    (0, 0, 0),
    (0, 0, 1),
    (0, 1, 0),
    (0, 1, 1),
    (0, 2, 0),
    (0, 2, 1),
    (0, 3, 0),
    (1, 0, 0),
    (1, 0, 1),
    (1, 1, 0),
    (1, 1, 1),
    (1, 2, 0),
    (1, 2, 1),
    (1, 3, 0),
    (1, 3, 1),
    (1, 4, 0),
    (2, 0, 0),
    (2, 0, 1),
    (2, 1, 0),
    (2, 1, 1),
    (2, 2, 0),
    (2, 2, 1),
    (2, 3, 0),
    (2, 3, 1),
    (2, 4, 0),
    (2, 4, 1),
    (2, 5, 0),
    (3, 0, 1),
    (3, 1, 0),
    (3, 1, 1),
    (3, 2, 0),
    (3, 2, 1),
    (3, 3, 0),
    (3, 3, 1),
    (3, 4, 0),
    (3, 4, 1),
    (3, 5, 0),
    (3, 5, 1),
    (4, 1, 1),
    (4, 2, 0),
    (4, 2, 1),
    (4, 3, 0),
    (4, 3, 1),
    (4, 4, 0),
    (4, 4, 1),
    (4, 5, 0),
    (4, 5, 1),
    (5, 2, 1),
    (5, 3, 0),
    (5, 3, 1),
    (5, 4, 0),
    (5, 4, 1),
    (5, 5, 0),
    (5, 5, 1),
)

PIECE_ORIENTATIONS: tuple[tuple[tuple[str, int], ...], ...] = (
    (("HR", 0),),
    tuple((variant, angle) for variant in ("i1", "i2") for angle in range(0, 180, 60)),
    tuple((variant, angle) for variant in ("W1", "W2") for angle in range(0, 360, 60)),
    tuple((variant, angle) for variant in ("P1", "P2") for angle in range(0, 360, 60)),
    tuple(("VB", angle) for angle in range(0, 360, 60)),
    tuple((variant, angle) for variant in ("J1", "J2") for angle in range(0, 360, 60)),
    tuple((variant, angle) for variant in ("L1", "L2") for angle in range(0, 360, 60)),
    (("TW", 0),),
    tuple(("TO", angle) for angle in range(0, 360, 60)),
    tuple(("TY", angle) for angle in range(0, 360, 60)),
    tuple(("TY", angle) for angle in range(0, 360, 60)),
)

SOLUTION_LINE = re.compile(r"^@@\s+\[\d+]\s+SIG\s+\S+\s+(.+?)\s*(?:#.*)?$")
PLACEMENT = re.compile(r"^([A-Za-z0-9]{2})@(\d+):(\d+)x(\d+)x([01])$")


@dataclass(frozen=True)
class BuildSummary:
    source_records: int
    unique_solutions: int
    output_bytes: int


def encode_placements(placements: tuple[int, ...]) -> bytes:
    """Pack eleven 10-bit placement codes into a fixed 14-byte record."""
    if len(placements) != PIECE_COUNT:
        raise ValueError(f"Expected {PIECE_COUNT} placements, received {len(placements)}")

    accumulator = 0
    bit_count = 0
    packed = bytearray()
    for placement in placements:
        if not 0 <= placement < 1 << BITS_PER_PLACEMENT:
            raise ValueError(f"Placement code {placement} does not fit in 10 bits")
        accumulator |= placement << bit_count
        bit_count += BITS_PER_PLACEMENT
        while bit_count >= 8:
            packed.append(accumulator & 0xFF)
            accumulator >>= 8
            bit_count -= 8

    if bit_count:
        packed.append(accumulator & 0xFF)
    if len(packed) != RECORD_BYTES:
        raise RuntimeError(f"Packed record is {len(packed)} bytes, expected {RECORD_BYTES}")
    return bytes(packed)


def parse_solution_line(line: str, line_number: int) -> tuple[int, ...] | None:
    """Parse one generator line; non-solution lines return ``None``."""
    match = SOLUTION_LINE.match(line.strip())
    if match is None:
        if line.lstrip().startswith("@@ ["):
            raise ValueError(f"Malformed solution record on line {line_number}")
        return None

    by_name: dict[str, list[tuple[int, tuple[int, int, int]]]] = {}
    for raw_placement in match.group(1).split(","):
        placement_match = PLACEMENT.match(raw_placement.strip())
        if placement_match is None:
            raise ValueError(f"Malformed placement {raw_placement!r} on line {line_number}")
        name, angle_text, y_text, r_text, g_text = placement_match.groups()
        angle = int(angle_text)
        cell = (int(y_text), int(r_text), int(g_text))
        by_name.setdefault(name, []).append((angle, cell))

    actual_count = sum(len(values) for values in by_name.values())
    if actual_count != PIECE_COUNT:
        raise ValueError(
            f"Line {line_number} has {actual_count} placements, expected {PIECE_COUNT}"
        )

    anchor_indices = {cell: index for index, cell in enumerate(VALID_CELLS)}
    result: list[int] = []
    for piece_index, orientations in enumerate(PIECE_ORIENTATIONS):
        allowed_names = {name for name, _ in orientations}
        candidates = [
            (name, angle, cell) for name in allowed_names for angle, cell in by_name.get(name, [])
        ]
        expected = 2 if piece_index in (9, 10) else 1
        if piece_index == 10:
            continue
        if len(candidates) != expected:
            label = "TY" if expected == 2 else "/".join(sorted(allowed_names))
            raise ValueError(
                f"Line {line_number} has {len(candidates)} {label} placements, expected {expected}"
            )

        encoded_candidates: list[int] = []
        for name, angle, cell in candidates:
            try:
                orientation_index = orientations.index((name, angle))
            except ValueError as error:
                raise ValueError(
                    f"Unsupported orientation {name}@{angle} on line {line_number}"
                ) from error
            try:
                anchor_index = anchor_indices[cell]
            except KeyError as error:
                raise ValueError(f"Invalid anchor {cell} on line {line_number}") from error
            encoded_candidates.append((orientation_index << 6) | anchor_index)

        result.extend(sorted(encoded_candidates))

    if len(result) != PIECE_COUNT:
        raise RuntimeError(f"Internal slot mapping produced {len(result)} placements")

    return tuple(result)


def build_solution_database(source_path: Path, target_path: Path) -> BuildSummary:
    """Validate, deduplicate, pack, and atomically write the solution database."""
    if not source_path.is_file():
        raise FileNotFoundError(f"Generator source does not exist: {source_path}")

    unique_records: set[tuple[int, ...]] = set()
    ordered_records: list[tuple[int, ...]] = []
    source_records = 0
    with source_path.open(encoding="utf-8") as source:
        for line_number, line in enumerate(source, start=1):
            record = parse_solution_line(line, line_number)
            if record is None:
                continue
            source_records += 1
            if record in unique_records:
                continue
            unique_records.add(record)
            ordered_records.append(record)

    if source_records == 0:
        raise ValueError(f"No solution records found in {source_path}")

    target_path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            dir=target_path.parent,
            prefix=f".{target_path.name}.",
            delete=False,
        ) as output:
            temporary_path = Path(output.name)
            output.write(
                HEADER.pack(
                    MAGIC,
                    FORMAT_VERSION,
                    PIECE_COUNT,
                    BITS_PER_PLACEMENT,
                    len(ordered_records),
                    RECORD_BYTES,
                    0,
                )
            )
            for record in ordered_records:
                output.write(encode_placements(record))
            output.flush()
            os.fsync(output.fileno())
        temporary_path.chmod(0o644)
        temporary_path.replace(target_path)
    finally:
        if temporary_path is not None and temporary_path.exists():
            temporary_path.unlink()

    output_bytes = target_path.stat().st_size
    expected_bytes = HEADER.size + len(ordered_records) * RECORD_BYTES
    if output_bytes != expected_bytes:
        raise RuntimeError(
            f"Wrote {output_bytes} bytes to {target_path}, expected {expected_bytes}"
        )
    return BuildSummary(source_records, len(ordered_records), output_bytes)


def main() -> None:
    project_root = Path(__file__).resolve().parents[1]
    summary = build_solution_database(
        project_root / "data" / "generator.txt",
        project_root / "public" / "solutions.tgr",
    )
    print(
        f"Packed {summary.unique_solutions:,} unique solutions from "
        f"{summary.source_records:,} records into {summary.output_bytes:,} bytes."
    )


if __name__ == "__main__":
    main()
