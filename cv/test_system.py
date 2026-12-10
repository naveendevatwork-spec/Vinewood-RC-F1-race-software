"""
Verification script to test all YOLO11n pipeline components without live camera input.
Validates model loading, multi-car 5-class detection, identity smoothing,
virtual finish line crossing interpolation, and race data logging.
"""

import glob
import os
import time
import cv2
import config
from race_engine import RaceEngine


def run_unit_tests():
    print("=" * 60)
    print("RUNNING END-TO-END YOLO11n CV PIPELINE VERIFICATION")
    print("=" * 60)

    print("\n1. Initializing RaceEngine with YOLO11n...")
    engine = RaceEngine(yolo_path=config.YOLO_MODEL_PATH)
    print(f"   Engine initialized! Classes: {engine.classes}")
    assert set(engine.classes) == set(config.CAR_CLASSES), (
        f"Class mismatch: {engine.classes} vs {config.CAR_CLASSES}"
    )

    print("\n2. Testing real multi-car detection on test dataset image...")
    test_imgs = sorted(glob.glob(os.path.join(str(config.PROJECT_ROOT), "dataset", "test", "images", "*")))
    assert test_imgs, "No test images found to verify inference"
    sample_img = cv2.imread(test_imgs[0])
    assert sample_img is not None, f"Failed to read {test_imgs[0]}"

    t0 = time.time()
    result = engine.process_frame(sample_img, t0)
    tracks = result["tracks"]
    print(f"   Sample image: {os.path.basename(test_imgs[0])} -> detected {len(tracks)} cars:")
    for trk in tracks:
        print(f"     Track #{trk['track_id']}: {trk['identity']} (conf={trk['confidence']:.2f})")
    assert len(tracks) >= 1, "Expected at least 1 detected car in test image"

    print("\n3. Testing IdentityManager smoothing...")
    smoothed, sm_conf = engine.identity_manager.register_or_update(99, "f1_cyan", 0.88)
    assert smoothed == "f1_cyan" and sm_conf > 0.8

    print("\n4. Testing Virtual Finish Line Crossing & Timestamp Interpolation...")
    h, w = 720, 1280
    engine.finish_line.update_dimensions(w, h)
    line_y = engine.finish_line.line_y
    print(f"   Frame dimensions: {w}x{h}, Finish line y={line_y}")

    t1 = t0 + 1.0
    crossed1, _ = engine.finish_line.process_vehicle(
        track_id=1, bottom_center=(550, line_y - 30), current_timestamp=t1
    )
    assert not crossed1, "Should not trigger crossing when bottom_y < line_y"

    t2 = t1 + 0.033
    crossed2, interp_t = engine.finish_line.process_vehicle(
        track_id=1, bottom_center=(550, line_y + 30), current_timestamp=t2
    )
    assert crossed2, "Should trigger crossing event when moving past line"
    assert t1 <= interp_t <= t2, "Interpolated timestamp must be between t_prev and t_curr"
    print(f"   Crossing Triggered! Interpolated t={interp_t:.4f}s")

    print("\n5. Testing Shared Race Data Interface...")
    engine.race_data.record_lap_completion("f1_red", 1, interp_t, 0.95)
    race_data = engine.race_data.get_race_data()
    red_car = race_data["cars"]["f1_red"]
    assert red_car["lap"] == 1
    assert red_car["last_lap_time"] > 0
    print(f"   Recorded lap for f1_red: Lap #{red_car['lap']}, time={red_car['last_lap_time']:.3f}s")

    print("\n" + "=" * 60)
    print("ALL UNIT TESTS PASSED SUCCESSFULLY! YOLO11n PIPELINE IS READY.")
    print("=" * 60)


if __name__ == "__main__":
    run_unit_tests()
