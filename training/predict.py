"""
Inference & latency benchmarking script for the Vinewood F1 YOLO11n model.
Supports image folders, individual images, video files, and live camera streams.
"""

import argparse
import time
from collections import Counter
from pathlib import Path
import cv2
import torch
from ultralytics import YOLO


PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_MODEL = PROJECT_ROOT / "models" / "best.pt"
DEFAULT_SOURCE = PROJECT_ROOT / "dataset" / "test" / "images"


def run_image_benchmark(model: YOLO, source: Path, conf: float, imgsz: int, half: bool, save: bool):
    image_paths = sorted(
        p for p in (source.glob("*") if source.is_dir() else [source])
        if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
    )
    if not image_paths:
        raise FileNotFoundError(f"No images found at: {source}")

    device = 0 if torch.cuda.is_available() else "cpu"
    use_half = half and torch.cuda.is_available()

    # Warmup pass
    sample = cv2.imread(str(image_paths[0]))
    if sample is not None:
        kwargs = {"imgsz": imgsz, "conf": conf, "device": device, "verbose": False}
        if use_half:
            kwargs["half"] = True
        model(sample, **kwargs)

    latencies_ms = []
    class_counts = Counter()
    confs = []
    multi_car_frames = 0
    zero_det_frames = 0

    save_dir = PROJECT_ROOT / "runs" / "predict_benchmark"
    if save:
        save_dir.mkdir(parents=True, exist_ok=True)

    for img_path in image_paths:
        frame = cv2.imread(str(img_path))
        if frame is None:
            continue

        t0 = time.perf_counter()
        kwargs = {"imgsz": imgsz, "conf": conf, "device": device, "verbose": False}
        if use_half:
            kwargs["half"] = True
        results = model(frame, **kwargs)
        if torch.cuda.is_available():
            torch.cuda.synchronize()
        dt_ms = (time.perf_counter() - t0) * 1000.0
        latencies_ms.append(dt_ms)

        boxes = results[0].boxes
        n_det = len(boxes) if boxes is not None else 0
        if n_det == 0:
            zero_det_frames += 1
        elif n_det > 1:
            multi_car_frames += 1

        if boxes is not None:
            for box in boxes:
                cid = int(box.cls[0].item())
                c_score = float(box.conf[0].item())
                class_counts[model.names.get(cid, str(cid))] += 1
                confs.append(c_score)

        if save:
            annotated = results[0].plot()
            cv2.imwrite(str(save_dir / img_path.name), annotated)

    avg_ms = sum(latencies_ms) / len(latencies_ms)
    fps = 1000.0 / avg_ms if avg_ms > 0 else 0.0
    avg_conf = sum(confs) / len(confs) if confs else 0.0

    print("\n=== Inference Benchmark Summary ===")
    print(f"Images evaluated       : {len(latencies_ms)}")
    print(f"Device / FP16          : {device} / half={use_half}")
    print(f"Avg latency            : {avg_ms:.2f} ms (min={min(latencies_ms):.2f} ms, max={max(latencies_ms):.2f} ms)")
    print(f"Throughput             : {fps:.1f} FPS")
    print(f"Total detections       : {len(confs)} (avg conf={avg_conf:.3f})")
    print(f"Multi-car frames       : {multi_car_frames}/{len(latencies_ms)}")
    print(f"Zero-detection frames  : {zero_det_frames}/{len(latencies_ms)}")
    print(f"Detections per class   : {dict(sorted(class_counts.items()))}")
    if save:
        print(f"Annotated outputs saved: {save_dir}")


def run_stream(model: YOLO, source: str, conf: float, imgsz: int, half: bool, show: bool):
    cap_source = int(source) if source.isdigit() else source
    cap = cv2.VideoCapture(cap_source)
    if not cap.isOpened():
        raise RuntimeError(f"Could not open video/camera source: {source}")

    device = 0 if torch.cuda.is_available() else "cpu"
    use_half = half and torch.cuda.is_available()

    latencies_ms = []
    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                break

            t0 = time.perf_counter()
            kwargs = {
                "persist": True, "imgsz": imgsz, "conf": conf,
                "tracker": "bytetrack.yaml", "device": device, "verbose": False
            }
            if use_half:
                kwargs["half"] = True
            results = model.track(frame, **kwargs)
            if torch.cuda.is_available():
                torch.cuda.synchronize()
            dt_ms = (time.perf_counter() - t0) * 1000.0
            latencies_ms.append(dt_ms)

            if show:
                annotated = results[0].plot()
                fps = 1000.0 / dt_ms if dt_ms > 0 else 0.0
                cv2.putText(annotated, f"FPS: {fps:.1f} ({dt_ms:.1f}ms)", (15, 35),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 255, 0), 2)
                cv2.imshow("Vinewood F1 YOLO11n Inference", annotated)
                if cv2.waitKey(1) & 0xFF == ord("q"):
                    break
    finally:
        cap.release()
        if show:
            cv2.destroyAllWindows()

    if latencies_ms:
        avg_ms = sum(latencies_ms) / len(latencies_ms)
        print(f"Processed {len(latencies_ms)} frames | Avg latency={avg_ms:.2f} ms | FPS={1000.0/avg_ms:.1f}")


def main():
    parser = argparse.ArgumentParser(description="Run inference with trained Vinewood F1 YOLO11n model")
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    parser.add_argument("--source", default=str(DEFAULT_SOURCE))
    parser.add_argument("--conf", type=float, default=0.35)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--half", action="store_true", help="Use FP16 inference on CUDA")
    parser.add_argument("--save", action="store_true", help="Save annotated images")
    parser.add_argument("--show", action="store_true", help="Show live window for video/webcam")
    args = parser.parse_args()

    if not args.model.exists():
        raise FileNotFoundError(f"Model weights not found: {args.model}")

    model = YOLO(str(args.model))
    src_path = Path(args.source)
    if src_path.exists() and (src_path.is_dir() or src_path.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}):
        run_image_benchmark(model, src_path, args.conf, args.imgsz, args.half, args.save)
    else:
        run_stream(model, args.source, args.conf, args.imgsz, args.half, args.show)


if __name__ == "__main__":
    main()
