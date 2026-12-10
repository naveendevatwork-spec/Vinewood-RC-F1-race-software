"""
Main Entry Point for Vinewood RC F1 Race Computer Vision System.
Executes continuous camera processing, 5-class YOLO11n detection & classification,
ByteTrack tracking, sub-frame finish line timing, and OpenCV UI visualization.
"""

import sys
import time
import json
import cv2
import config
from camera import Camera
from race_engine import RaceEngine
from ui import OpenCVDebugUI


def main():
    print("=" * 65)
    print("      VINEWOOD RC F1 RACE TIMING & LAP COUNTING CV SYSTEM")
    print("=" * 65)
    
    # 1. Initialize Camera
    print(f"[Main] Connecting to camera source: {config.CAMERA_SOURCE}")
    try:
        camera = Camera(source=config.CAMERA_SOURCE)
        w, h = camera.get_dimensions()
        print(f"[Main] Camera connected successfully! Resolution: {w}x{h}")
    except Exception as e:
        print(f"[Main] ERROR: Failed to open camera source: {e}")
        print("Please verify your webcam / Iriun Webcam is connected and active.")
        sys.exit(1)

    # 2. Initialize Computer Vision Race Engine (YOLO11n 5-class)
    try:
        engine = RaceEngine(yolo_path=config.YOLO_MODEL_PATH)
    except Exception as e:
        print(f"[Main] ERROR initializing Race Engine: {e}")
        sys.exit(1)

    # 3. Initialize OpenCV Debug UI
    ui = OpenCVDebugUI(window_name=config.WINDOW_NAME)

    print("\nSystem running!")
    print("Controls:")
    print("  'q' - Quit application")
    print("  'r' - Reset race standings and lap timing")
    print("  'w' / '+' - Move finish line UP")
    print("  's' / '-' - Move finish line DOWN")
    print("  'c' - Increase YOLO Confidence (+0.05)")
    print("  'x' - Decrease YOLO Confidence (-0.05)")
    print("  'p' - Print current structured race data (JSON)")
    print("-" * 65 + "\n")

    try:
        while True:
            # Acquire camera frame and high precision timestamp
            ret, frame, timestamp = camera.read()

            if not ret or frame is None:
                print("[Main] WARNING: Frame capture failed or stream ended.")
                time.sleep(0.01)
                continue

            # Process frame through full CV pipeline
            pipeline_result = engine.process_frame(frame, timestamp)

            # Render debug UI overlay on frame
            annotated_frame = ui.draw(frame, pipeline_result)

            # Display frame in OpenCV window
            cv2.imshow(config.WINDOW_NAME, annotated_frame)

            # Handle user keyboard input
            key = cv2.waitKey(1) & 0xFF
            if key == ord('q'):
                print("[Main] User requested quit.")
                break
            elif key == ord('r'):
                engine.reset_race()
                print("[Main] Race state reset.")
            elif key in [ord('w'), ord('+')]:
                curr_ratio = engine.finish_line.position_ratio
                new_ratio, new_y = engine.set_finish_line_position(curr_ratio - 0.02)
                print(f"[Main] Finish line moved UP: {int(new_ratio*100)}% (y={new_y})")
            elif key in [ord('s'), ord('-')]:
                curr_ratio = engine.finish_line.position_ratio
                new_ratio, new_y = engine.set_finish_line_position(curr_ratio + 0.02)
                print(f"[Main] Finish line moved DOWN: {int(new_ratio*100)}% (y={new_y})")
            elif key == ord('c'):
                curr_conf = engine.tracker.conf_threshold
                new_conf = engine.set_yolo_confidence(curr_conf + 0.05)
                print(f"[Main] YOLO Confidence increased: {int(new_conf*100)}%")
            elif key == ord('x'):
                curr_conf = engine.tracker.conf_threshold
                new_conf = engine.set_yolo_confidence(curr_conf - 0.05)
                print(f"[Main] YOLO Confidence decreased: {int(new_conf*100)}%")
            elif key == ord('p'):
                race_json = json.dumps(engine.race_data.get_race_data(), indent=2)
                print("\n--- CURRENT SHARED RACE DATA ---")
                print(race_json)
                print("--------------------------------\n")

    except KeyboardInterrupt:
        print("[Main] Keyboard interrupt received.")
    finally:
        camera.release()
        cv2.destroyAllWindows()
        print("[Main] Application shutdown cleanly.")


if __name__ == "__main__":
    main()
