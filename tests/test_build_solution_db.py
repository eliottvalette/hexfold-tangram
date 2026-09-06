from __future__ import annotations

import struct
import tempfile
import unittest
from pathlib import Path

from tools.build_solution_db import (
    HEADER,
    MAGIC,
    build_solution_database,
    encode_placements,
    parse_solution_line,
)

SOLUTION_A = (
    "@@ [1] SIG sample "
    "HR@0:0x0x0,i1@0:0x0x1,W1@0:0x1x0,P1@0:0x1x1,VB@0:0x2x0,"
    "J1@0:0x2x1,L1@0:0x3x0,TW@0:1x0x0,TO@0:1x0x1,"
    "TY@0:1x1x0,TY@60:1x1x1"
)
SOLUTION_A_SWAPPED = SOLUTION_A.replace("TY@0:1x1x0,TY@60:1x1x1", "TY@60:1x1x1,TY@0:1x1x0")


class BuildSolutionDatabaseTests(unittest.TestCase):
    def test_pack_uses_fourteen_bytes(self) -> None:
        self.assertEqual(len(encode_placements(tuple(range(11)))), 14)

    def test_swapped_identical_yellow_pieces_have_one_identity(self) -> None:
        first = parse_solution_line(SOLUTION_A, 1)
        second = parse_solution_line(SOLUTION_A_SWAPPED, 2)
        self.assertEqual(first, second)

    def test_builder_deduplicates_and_writes_header(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "generator.txt"
            target = root / "solutions.tgr"
            source.write_text(f"{SOLUTION_A}\n{SOLUTION_A_SWAPPED}\n", encoding="utf-8")

            summary = build_solution_database(source, target)

            self.assertEqual(summary.source_records, 2)
            self.assertEqual(summary.unique_solutions, 1)
            magic, version, pieces, bits, count, record_bytes, _ = HEADER.unpack(
                target.read_bytes()[: HEADER.size]
            )
            self.assertEqual(magic, MAGIC)
            self.assertEqual((version, pieces, bits, count, record_bytes), (1, 11, 10, 1, 14))

    def test_malformed_solution_record_is_rejected(self) -> None:
        with self.assertRaisesRegex(ValueError, "Malformed solution record on line 7"):
            parse_solution_line("@@ [7] broken", 7)

    def test_header_size_is_stable(self) -> None:
        self.assertEqual(struct.calcsize("<4sHBBIHH"), 16)


if __name__ == "__main__":
    unittest.main()
