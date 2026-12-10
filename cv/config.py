"""
Central Configuration for Vinewood RC F1 Race Computer Vision System.
Uses the unified 5-class YOLO11n detection + classification model.
"""

from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent

# ============================================================
# MODEL PATHS
# ============================================================
DEFAULT_YOLO_PATH = PROJECT_ROOT / "models" / "best.pt"
FALLBACK_YOLO_PATH = PROJECT_ROOT / "runs" / "vinewood_f1_yolo11n" / "weights" / "best.pt"


def get_yolo_model_path() -> str:
    if DEFAULT_YOLO_PATH.exists():
        return str(DEFAULT_YOLO_PATH)
    if FALLBACK_YOLO_PATH.exists():
        return str(FALLBACK_YOLO_PATH)
    return str(DEFAULT_YOLO_PATH)


YOLO_MODEL_PATH = get_yolo_model_path()


# ============================================================
# CAMERA CONFIGURATION
# ============================================================
CAMERA_SOURCE = "Iriun Webcam"  # "Iriun Webcam", camera index int, or video path e.g. "race.mp4"
FRAME_WIDTH = None
FRAME_HEIGHT = None


# ============================================================
# DETECTOR & TRACKER CONFIGURATION (YOLO11n + ByteTrack)
# ============================================================
YOLO_CONFIDENCE = 0.35
YOLO_IMG_SIZE = 640
DETECTION_INTERVAL = 1
TRACKER_TYPE = "bytetrack.yaml"
TRACK_MAX_AGE = 5.0

# Size filtering to eliminate tiny false-positive background noise
MIN_BBOX_WIDTH = 20
MIN_BBOX_HEIGHT = 20
MIN_BBOX_AREA = 400


# ============================================================
# FINISH LINE CONFIGURATION
# ============================================================
FINISH_LINE_POSITION = 0.80
CROSSING_CLEARANCE_PX = 30
CROSSING_DEBOUNCE_SEC = 10.0


# ============================================================
# VEHICLE IDENTITY CLASSES (5-Class YOLO11n Output)
# ============================================================
CLASSIFICATION_CONFIDENCE_THRESHOLD = 0.35

CAR_CLASSES = [
    "f1_black",
    "f1_blue",
    "f1_cyan",
    "f1_red",
    "f1_white",
]

# Color palettes for UI visualization (BGR format for OpenCV)
CAR_COLORS_BGR = {
    "f1_black": (60, 60, 60),
    "f1_blue": (235, 100, 20),
    "f1_cyan": (220, 220, 0),
    "f1_red": (30, 30, 240),
    "f1_white": (240, 240, 240),
}

# Display names for UI
CAR_DISPLAY_NAMES = {
    "f1_black": "BLACK #1",
    "f1_blue": "BLUE #2",
    "f1_cyan": "CYAN #3",
    "f1_red": "RED #4",
    "f1_white": "WHITE #5",
}


# ============================================================
# OPENCV DEBUG UI CONFIGURATION
# ============================================================
WINDOW_NAME = "Vinewood RC F1 Race CV System (YOLO11n)"
SHOW_HUD_TABLE = True
HUD_FONT_SCALE = 0.5
ALERT_BANNER_DURATION_SEC = 3.0
