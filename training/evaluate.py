"""
Evaluation script for the trained Vinewood F1 YOLO11n model.
Computes Precision, Recall, mAP50, mAP50-95, per-class metrics, and confusion matrix
on validation and test splits.
"""

import argparse
from pathlib import Path
import torch
from ultralytics import YOLO


PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_MODEL = PROJECT_ROOT / "models" / "best.pt"
DEFAULT_DATA = PROJECT_ROOT / "dataset" / "data.yaml"
DEFAULT_RUNS = PROJECT_ROOT / "runs"


def evaluate_split(model: YOLO, data_yaml: Path, split: str, imgsz: int, batch: int):
    device = 0 if torch.cuda.is_available() else "cpu"
    print(f"\n=== Evaluating split: '{split}' ===")
    metrics = model.val(
        data=str(data_yaml),
        split=split,
        imgsz=imgsz,
        batch=batch,
        device=device,
        project=str(DEFAULT_RUNS),
        name=f"eval_{split}",
        exist_ok=True,
        plots=True,
    )

    box = metrics.box
    print(f"Overall ({split}):")
    print(f"  Precision (mp): {box.mp:.4f}")
    print(f"  Recall    (mr): {box.mr:.4f}")
    print(f"  mAP50         : {box.map50:.4f}")
    print(f"  mAP50-95      : {box.map:.4f}")

    print(f"\nPer-Class Metrics ({split}):")
    for idx, cls_name in model.names.items():
        p, r, ap50, ap = box.class_result(idx)
        print(f"  [{idx}] {cls_name:<12} | P={p:.4f} | R={r:.4f} | mAP50={ap50:.4f} | mAP50-95={ap:.4f}")

    return metrics


def main():
    parser = argparse.ArgumentParser(description="Evaluate Vinewood F1 YOLO11n model")
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA)
    parser.add_argument("--split", choices=["val", "test", "both"], default="both")
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=8)
    args = parser.parse_args()

    if not args.model.exists():
        raise FileNotFoundError(f"Model weights not found: {args.model}")

    model = YOLO(str(args.model))
    if args.split in ("val", "both"):
        evaluate_split(model, args.data, "val", args.imgsz, args.batch)
    if args.split in ("test", "both"):
        evaluate_split(model, args.data, "test", args.imgsz, args.batch)


if __name__ == "__main__":
    main()
