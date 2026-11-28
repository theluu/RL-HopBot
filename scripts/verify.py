"""Exit 0 only if the trained model clears every level robustly and smoothly."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from play import main  # noqa: E402

if __name__ == "__main__":
    sys.exit(0 if main(["--all", *sys.argv[1:]]) else 1)
