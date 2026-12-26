# /// script
# dependencies = ["numpy>=2", "pyarrow"]
# ///
"""Run once with uv run scripts/bounds.py path/to/av_sft_shuf.full.parquet."""

import hashlib
import sys
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq

ROWS, DIMENSIONS = 247255, 3584
SHA256 = "ff01f0d9a826eb25695da03060179b43f11e40d48b699b694359da449aac428e"


def bounds(source):
    with source.open("rb") as file:
        if hashlib.file_digest(file, "sha256").hexdigest() != SHA256:
            raise ValueError("Expected the exact av_sft_shuf.full.parquet in SPEC.md")

    data = pq.ParquetFile(source)
    if data.metadata.num_rows != ROWS:
        raise ValueError("Unexpected row count")
    # Contiguous dimensions allow in-place percentile selection on CPU.
    values = np.empty((DIMENSIONS, ROWS), dtype=np.float32)
    offset = 0
    for batch in data.iter_batches(batch_size=4096, columns=["activation_vector"]):
        column = batch.column(0)
        if not np.all(column.value_lengths().to_numpy() == DIMENSIONS):
            raise ValueError("Incomplete activation vector")
        end = offset + len(column)
        values[:, offset:end] = column.flatten().to_numpy().reshape(-1, DIMENSIONS).T
        offset = end
    if offset != ROWS:
        raise ValueError("Incomplete dataset")

    result = np.percentile(values, [1, 99], axis=1, overwrite_input=True).astype("<f4")
    if not np.isfinite(result).all() or not np.all(result[0] < result[1]):
        raise ValueError("Invalid bounds")
    return result


if __name__ == "__main__":
    bounds(Path(sys.argv[1])).tofile(Path(__file__).resolve().parents[1] / "interface/bounds.bin")
