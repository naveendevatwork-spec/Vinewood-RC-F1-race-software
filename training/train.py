"""
Training pipeline for Vinewood RC F1 5-class YOLO11n object detection model.
Automatically handles CUDA OOM by stepping down batch size (8 -> 4 -> 2)
and copies the resulting best/last weights to models/.
"""

import argparse
import shutil
from pathlib import Path
import torch
from ultralytics import YOLO


PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA = PROJECT_ROOT / "dataset" / "data.yaml"
DEFAULT_RUNS = PROJECT_ROOT / "runs"
DEFAULT_MODELS_DIR = PROJECT_ROOT / "models"
DEFAULT_RUN_NAME = "vinewood_f1_yolo11n"


def train_model(
    data_yaml: Path = DEFAULT_DATA,
    epochs: int = 100,
    imgsz: int = 640,
    batch: int = 8,
    workers: int = 4,
    patience: int = 20,
    device: str | int = 0,
    project: Path = DEFAULT_RUNS,
    name: str = DEFAULT_RUN_NAME,
    resume: bool = False,
):
    """Train YOLO11n with automatic batch-size fallback on CUDA OOM."""
    if not data_yaml.exists():
        raise FileNotFoundError(f"Dataset config not found: {data_yaml}")

    use_device = device if torch.cuda.is_available() else "cpu"
    last_ckpt = project / name / "weights" / "last.pt"

    if resume and last_ckpt.exists():
        print(f"[Train] Resuming YOLO11n training from checkpoint: {last_ckpt}")
        model = YOLO(str(last_ckpt))
        results = model.train(resume=True)
    else:
        batch_candidates = [batch]
        for fallback in (4, 2, 1):
            if fallback < batch and fallback not in batch_candidates:
                batch_candidates.append(fallback)

        last_error = None
        results = None

        for current_batch in batch_candidates:
            try:
                print(
                    f"[Train] Starting YOLO11n training | epochs={epochs}, imgsz={imgsz}, "
                    f"batch={current_batch}, workers={workers}, patience={patience}, device={use_device}"
                )
                model = YOLO("yolo11n.pt")
                results = model.train(
                    data=str(data_yaml),
                    epochs=epochs,
                    imgsz=imgsz,
                    batch=current_batch,
                    device=use_device,
                    workers=workers,
                    patience=patience,
                    project=str(project),
                    name=name,
                    exist_ok=True,
                    amp=True,
                    plots=True,
                )
                break
            except RuntimeError as exc:
                if "out of memory" in str(exc).lower() and torch.cuda.is_available():
                    print(f"[Train] CUDA OOM at batch={current_batch}. Clearing cache and retrying...")
                    torch.cuda.empty_cache()
                    last_error = exc
                    continue
                raise
        else:
            raise RuntimeError(f"Training failed for all batch sizes {batch_candidates}") from last_error

    run_weights_dir = project / name / "weights"
    best_src = run_weights_dir / "best.pt"
    last_src = run_weights_dir / "last.pt"

    DEFAULT_MODELS_DIR.mkdir(parents=True, exist_ok=True)
    if best_src.exists():
        shutil.copy2(best_src, DEFAULT_MODELS_DIR / "best.pt")
        print(f"[Train] Saved best model -> {DEFAULT_MODELS_DIR / 'best.pt'}")
    if last_src.exists():
        shutil.copy2(last_src, DEFAULT_MODELS_DIR / "last.pt")
        print(f"[Train] Saved last model -> {DEFAULT_MODELS_DIR / 'last.pt'}")

    return results


def parse_args():
    parser = argparse.ArgumentParser(description="Train YOLO11n on Vinewood RC F1 dataset")
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA)
    parser.add_argument("--epochs", type=int, default=100)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=8)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--patience", type=int, default=20)
    parser.add_argument("--device", default=0)
    parser.add_argument("--name", default=DEFAULT_RUN_NAME)
    parser.add_argument("--resume", action="store_true", help="Resume from last.pt checkpoint")
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    train_model(
        data_yaml=args.data,
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        workers=args.workers,
        patience=args.patience,
        device=args.device,
        name=args.name,
        resume=args.resume,
    )
