"""Measure actual map outputs; no inference or API request is made."""
import argparse
import hashlib
import json
from pathlib import Path

import tiktoken

parser = argparse.ArgumentParser()
parser.add_argument("input", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
document = json.loads(args.input.read_text(encoding="utf-8"))
metrics = []
for encoding_name in ("cl100k_base", "o200k_base"):
    encoding = tiktoken.get_encoding(encoding_name)
    for row in document["rows"]:
        before = len(encoding.encode(row["before"]))
        after = len(encoding.encode(row["after"]))
        if row["scenario"] == "signature-only" and before != after:
            raise ValueError("Healthy control changed")
        metrics.append({
            "language": row["language"],
            "scenario": row["scenario"],
            "encoding": encoding_name,
            "before_tokens": before,
            "after_tokens": after,
            "reduction_percent": 100 * (before - after) / before,
            "output_sha256": hashlib.sha256(row["after"].encode()).hexdigest(),
        })
result = {
    "source_revision": document["sourceRevision"],
    "input_sha256": hashlib.sha256(args.input.read_bytes()).hexdigest(),
    "tiktoken": tiktoken.__version__,
    "metrics": metrics,
    "limitations": document["methodology"],
}
args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
for row in metrics:
    if row["scenario"] == "mixed-whole-file":
        print(f"{row['language']} {row['encoding']}: {row['before_tokens']} -> {row['after_tokens']} ({row['reduction_percent']:.2f}% fewer)")
