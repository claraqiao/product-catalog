"""Preview or test catalog photo replacements against a local SQLite copy."""
import argparse
import base64
import hashlib
import io
import json
import re
import sqlite3
from pathlib import Path

from PIL import Image, ImageOps

WIDTH = 480
FORMATS = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}
PHOTO_KEY = re.compile(r"(?:private/originals|public/(?:display|thumb))/[0-9]+/[A-Za-z0-9._-]+")


def replacements(paths):
    seen = set()
    for path in paths:
        batch = json.loads(path.read_text())
        if batch.get("format") != "catalog-v12-d1-photo-batch" or batch.get("version") != 1:
            raise ValueError(f"Unsupported photo backup: {path}")
        for row in batch["images"]:
            key = row["key"]
            if not PHOTO_KEY.fullmatch(key) or key in seen:
                raise ValueError(f"Invalid or duplicate photo key: {key}")
            seen.add(key)
            original = base64.b64decode(row["data"], validate=True)
            if len(original) != row["size"] or hashlib.sha256(original).hexdigest() != row["sha256"]:
                raise ValueError(f"Backup integrity check failed: {key}")
            content_type = row["type"]
            with Image.open(io.BytesIO(original)) as source:
                if source.format != FORMATS[content_type]:
                    raise ValueError(f"File format mismatch: {key}")
                if getattr(source, "n_frames", 1) != 1:
                    continue
                upright = ImageOps.exif_transpose(source)
                if upright.width <= WIDTH:
                    continue
                height = max(1, round(upright.height * WIDTH / upright.width))
                resized = upright.resize((WIDTH, height), Image.Resampling.LANCZOS)
                output = io.BytesIO()
                if source.format == "JPEG":
                    resized = resized.convert("RGB")
                resized.save(output, source.format, quality=82, optimize=True)
                smaller = output.getvalue()
                with Image.open(io.BytesIO(smaller)) as check:
                    check.load()
                    if check.size != (WIDTH, height) or check.format != source.format:
                        raise ValueError(f"Invalid resized image: {key}")
                if len(smaller) < len(original):
                    yield key, content_type, original, smaller


def update_local_copy(path, changes, restore=False):
    # Compare complete bytes to avoid overwriting a concurrently changed image.
    with sqlite3.connect(path.resolve().as_uri() + "?mode=rw", uri=True) as db:
        for key, content_type, original, smaller in changes:
            old, new = (smaller, original) if restore else (original, smaller)
            count = db.execute(
                """UPDATE trial_image_objects SET data=?, size_bytes=?
                   WHERE object_key=? AND content_type=? AND size_bytes=? AND data=?""",
                (new, len(new), key, content_type, len(old), old),
            ).rowcount
            if count != 1:
                raise ValueError(f"Photo missing or changed: {key}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("backup", type=Path, nargs="+")
    parser.add_argument("--local-copy", type=Path, help="An existing isolated SQLite database")
    parser.add_argument("--restore", action="store_true")
    args = parser.parse_args()
    if args.restore and not args.local_copy:
        parser.error("--restore requires --local-copy")
    changes = list(replacements(args.backup))
    print(json.dumps({
        "changed_files": len(changes),
        "bytes_before": sum(len(old) for _, _, old, _ in changes),
        "bytes_after": sum(len(new) for _, _, _, new in changes),
    }))
    if args.local_copy:
        update_local_copy(args.local_copy, changes, args.restore)


if __name__ == "__main__":
    main()
