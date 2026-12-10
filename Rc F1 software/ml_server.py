import os
import time
import json
import base64
import queue
import threading
from pathlib import Path
from collections import Counter, deque
from urllib.parse import urlparse, parse_qs
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

import numpy as np
import cv2
import torch
from ultralytics import YOLO

# ----------------------------------------------------
# Paths & Model Settings
# ----------------------------------------------------
PROJECT_ROOT = Path(__file__).resolve().parent.parent
YOLO_WEIGHTS_PATH = PROJECT_ROOT / "models" / "best.pt"


def resolve_replays_dir():
    """Use VINEWOOD_DATA_DIR (when installed in Program Files) or fall back to workspace/LocalAppData."""
    data_dir_env = os.environ.get("VINEWOOD_DATA_DIR", "").strip()
    if data_dir_env:
        target = Path(data_dir_env) / "replays"
        target.mkdir(parents=True, exist_ok=True)
        return target

    candidate = PROJECT_ROOT / "replays"
    try:
        candidate.mkdir(parents=True, exist_ok=True)
        probe = candidate / ".write_probe"
        probe.touch()
        probe.unlink(missing_ok=True)
        return candidate
    except OSError:
        local_app = os.environ.get("LOCALAPPDATA") or str(Path.home())
        fallback = Path(local_app) / "Vinewood F1 Race" / "replays"
        fallback.mkdir(parents=True, exist_ok=True)
        return fallback


REPLAYS_DIR = resolve_replays_dir()
PORT = 5000
YOLO_CONFIDENCE = 0.22
YOLO_IOU = 0.50

USE_CUDA = torch.cuda.is_available()
DEVICE = 0 if USE_CUDA else "cpu"
# Use 640 on GPU for maximum accuracy; 480 on CPU-only PCs for ~23+ FPS real-time tracking
YOLO_IMG_SIZE = 640 if USE_CUDA else 480

if not USE_CUDA:
    cpu_threads = max(2, (os.cpu_count() or 4) // 2)
    torch.set_num_threads(cpu_threads)

COLOR_MAP = {
    "f1_black": "BLACK",
    "f1_blue": "BLUE",
    "f1_cyan": "CYAN",
    "f1_red": "RED",
    "f1_white": "WHITE",
}

COLOR_BGR = {
    "BLACK": (45, 45, 45),
    "BLUE": (246, 130, 59),
    "CYAN": (255, 229, 0),
    "RED": (0, 6, 225),
    "WHITE": (250, 248, 248),
}

HEX_TO_COLOR_KEY = {
    "#E10600": "RED",
    "#3B82F6": "BLUE",
    "#00E5FF": "CYAN",
    "#1C1C1C": "BLACK",
    "#F8FAFC": "WHITE",
}


def resolve_color_key(val):
    if not val:
        return "UNKNOWN"
    u = str(val).strip().upper()
    if u in HEX_TO_COLOR_KEY:
        return HEX_TO_COLOR_KEY[u]
    if u.startswith("F1_"):
        return u[3:]
    if u.startswith("F1-"):
        return u[3:]
    return u


if not YOLO_WEIGHTS_PATH.exists():
    raise FileNotFoundError(f"[ML Server] YOLO11n weights not found at: {YOLO_WEIGHTS_PATH}")

print(f"[ML Server] Loading YOLO11n 5-class model from {YOLO_WEIGHTS_PATH}...")
yolo_model = YOLO(str(YOLO_WEIGHTS_PATH))
CLASSES = list(yolo_model.names.values())
yolo_model.predict(np.zeros((YOLO_IMG_SIZE, YOLO_IMG_SIZE, 3), dtype=np.uint8), imgsz=YOLO_IMG_SIZE, device=DEVICE, verbose=False)
print(f"[ML Server] YOLO11n ready | device={'CUDA GPU' if USE_CUDA else 'CPU'} | imgsz={YOLO_IMG_SIZE} | classes={CLASSES}")


# ----------------------------------------------------
# Geometry & Crossing Helpers
# ----------------------------------------------------
def get_reference_point(bbox, ref_point_str):
    x, y, w, h = bbox["x"], bbox["y"], bbox["width"], bbox["height"]
    rx, ry = x + w / 2.0, y + h / 2.0

    if ref_point_str == "Top Left": rx, ry = x, y
    elif ref_point_str == "Top Center": rx, ry = x + w / 2.0, y
    elif ref_point_str == "Top Right": rx, ry = x + w, y
    elif ref_point_str == "Center Left": rx, ry = x, y + h / 2.0
    elif ref_point_str == "Center": rx, ry = x + w / 2.0, y + h / 2.0
    elif ref_point_str == "Center Right": rx, ry = x + w, y + h / 2.0
    elif ref_point_str == "Bottom Left": rx, ry = x, y + h
    elif ref_point_str == "Bottom Center": rx, ry = x + w / 2.0, y + h
    elif ref_point_str == "Bottom Right": rx, ry = x + w, y + h

    return {"x": max(0.0, min(1.0, rx)), "y": max(0.0, min(1.0, ry))}


def check_line_crossing_with_fraction(prev_pt, curr_pt, line, direction):
    """
    Checks exact 2D line segment intersection between car trajectory (prev_pt -> curr_pt)
    and finish line (p1 -> p2) with directional validation.
    Returns (crossed: bool, t_fraction: float in [0, 1]).
    """
    if not prev_pt or not curr_pt or not line:
        return False, 1.0

    p1 = line.get("p1")
    p2 = line.get("p2")
    if not p1 or not p2:
        return False, 1.0

    dx_car = curr_pt["x"] - prev_pt["x"]
    dy_car = curr_pt["y"] - prev_pt["y"]
    min_motion = 0.002

    if direction == "RIGHT_TO_LEFT" and dx_car >= -min_motion:
        return False, 1.0
    if direction == "LEFT_TO_RIGHT" and dx_car <= min_motion:
        return False, 1.0
    if direction == "TOP_TO_BOTTOM" and dy_car <= min_motion:
        return False, 1.0
    if direction == "BOTTOM_TO_TOP" and dy_car >= -min_motion:
        return False, 1.0

    # Segment intersection parameters:
    # prev + t*(curr - prev) = p1 + u*(p2 - p1)
    dx_line = p2["x"] - p1["x"]
    dy_line = p2["y"] - p1["y"]
    denom = dx_car * dy_line - dy_car * dx_line
    if abs(denom) < 1e-8:
        return False, 1.0

    qx = p1["x"] - prev_pt["x"]
    qy = p1["y"] - prev_pt["y"]
    t = (qx * dy_line - qy * dx_line) / denom
    u = (qx * dy_car - qy * dx_car) / denom

    if 0.0 <= t <= 1.0 and -0.08 <= u <= 1.08:
        return True, t

    return False, 1.0


def check_exit_crossing(vehicle_state, line, direction):
    """
    Guard for fast cars that were approaching just before the line and exited
    the camera edge on the very next frame before being re-detected past the line.
    """
    if not line or not vehicle_state.curr_pos or not vehicle_state.prev_pos:
        return False

    p1 = line.get("p1")
    p2 = line.get("p2")
    if not p1 or not p2:
        return False

    curr = vehicle_state.curr_pos
    prev = vehicle_state.prev_pos
    dx = curr["x"] - prev["x"]
    dy = curr["y"] - prev["y"]
    mid_line_y = (p1["y"] + p2["y"]) / 2.0
    mid_line_x = (p1["x"] + p2["x"]) / 2.0

    if direction == "TOP_TO_BOTTOM" and dy > 0.015 and (mid_line_y - 0.18) <= curr["y"] <= mid_line_y:
        if curr["y"] + dy >= mid_line_y:
            return True
    elif direction == "BOTTOM_TO_TOP" and dy < -0.015 and mid_line_y <= curr["y"] <= (mid_line_y + 0.18):
        if curr["y"] + dy <= mid_line_y:
            return True
    elif direction == "LEFT_TO_RIGHT" and dx > 0.015 and (mid_line_x - 0.18) <= curr["x"] <= mid_line_x:
        if curr["x"] + dx >= mid_line_x:
            return True
    elif direction == "RIGHT_TO_LEFT" and dx < -0.015 and mid_line_x <= curr["x"] <= (mid_line_x + 0.18):
        if curr["x"] + dx <= mid_line_x:
            return True

    return False


# ----------------------------------------------------
# Tracked Vehicle State
# ----------------------------------------------------
class VehicleState:
    def __init__(self, track_id):
        self.track_id = track_id
        self.class_history = []
        self.smoothed_class = "UNKNOWN"
        self.smoothed_color = "RED"
        self.prev_pos = None
        self.curr_pos = None
        self.prev_ts_ms = 0.0
        self.last_seen_ms = 0.0
        self.last_cross_ms = 0.0
        self.missed_frames = 0
        self.last_conf = 0.0
        self.bbox = None


# ----------------------------------------------------
# Camera Enumeration
# ----------------------------------------------------
def list_available_cameras():
    devices = []
    com_initialized = False
    try:
        import ctypes
        ctypes.windll.ole32.CoInitialize(None)
        com_initialized = True
    except Exception:
        pass

    try:
        from pygrabber.dshow_graph import FilterGraph
        names = FilterGraph().get_input_devices()
        for idx, name in enumerate(names):
            devices.append({"index": idx, "name": name})
        if devices:
            return devices
    except Exception:
        pass
    finally:
        if com_initialized:
            try:
                import ctypes
                ctypes.windll.ole32.CoUninitialize()
            except Exception:
                pass

    for idx in range(4):
        if engine.camera_running and idx == engine.device_index:
            devices.append({"index": idx, "name": engine.device_name or f"Camera {idx}"})
            continue
        cap = cv2.VideoCapture(idx, cv2.CAP_DSHOW)
        if cap.isOpened():
            devices.append({"index": idx, "name": f"Camera {idx}"})
            cap.release()
    return devices


# ----------------------------------------------------
# Buffered Video-Stream Pipeline Engine
# ----------------------------------------------------
class VideoStreamRaceEngine:
    def __init__(self):
        self.lock = threading.Lock()
        self.frame_cond = threading.Condition()

        # Config synced from React UI
        self.track_config = {
            "virtualLine": {"p1": {"x": 0.10, "y": 0.78}, "p2": {"x": 0.90, "y": 0.78}},
            "direction": "TOP_TO_BOTTOM",
            "referencePoint": "Bottom Center",
        }
        self.min_cooldown_sec = 10.0
        self.race_state = "READY"
        self.color_to_driver = {}  # "RED" -> "Naveen"
        self.display_config = {"showBoxes": True, "showTrackId": True, "showNames": True}

        # Camera state
        self.cap = None
        self.camera_running = False
        self.camera_status = "Disconnected"
        self.device_index = 0
        self.device_name = ""
        self.target_width = 1280
        self.target_height = 720
        self.target_fps = 60
        self.actual_width = 0
        self.actual_height = 0
        self.actual_fps = 0.0
        self.actual_fourcc = ""
        self.actual_backend = ""
        self.cam_fps_measured = 0.0

        # Buffered frame queue (capture -> inference worker)
        # Stores (frame_bgr, capture_timestamp_ms)
        self.frame_queue = queue.Queue(maxsize=90)
        self.capture_thread = None
        self.worker_thread = None

        # Lightweight rolling buffer & non-blocking background replay writer (single fixed camera)
        # Stores (capture_ms, jpeg_bytes, width, height, frame_summary)
        self.rolling_buffer = deque(maxlen=480)
        self.replay_save_queue = queue.Queue(maxsize=12)
        self.replay_writer_running = True
        self.replay_writer_thread = threading.Thread(target=self._replay_writer_loop, daemon=True)
        self.replay_writer_thread.start()
        self.replay_clips = self._load_existing_replays()
        self.pending_replay_job = None
        self.last_replay_trigger_ms = 0.0
        self.recent_crossing_events = deque(maxlen=20)
        self.close_pack_streak = 0

        # Tracking & lap state
        self.vehicle_memory = {}
        self.last_cross_by_class = {}
        self.pending_crossings = []
        self.latest_vehicles = []

        # Telemetry & output JPEG
        self.latest_jpeg = None
        self.frame_seq = 0
        self.ai_fps = 0.0
        self.inference_ms = 0.0
        self.queue_delay_ms = 0.0

    def _load_existing_replays(self):
        clips = []
        try:
            json_files = sorted(REPLAYS_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
            for jf in json_files[:30]:
                try:
                    meta = json.loads(jf.read_text(encoding="utf-8"))
                    vid_name = meta.get("filename")
                    if vid_name and (REPLAYS_DIR / vid_name).exists():
                        clips.append(meta)
                except Exception:
                    continue
        except Exception:
            pass
        return clips

    def update_config(self, payload):
        with self.lock:
            if "trackConfig" in payload and payload["trackConfig"]:
                self.track_config = payload["trackConfig"]
            if "minCooldownSec" in payload and payload["minCooldownSec"] is not None:
                self.min_cooldown_sec = float(payload["minCooldownSec"])
            if "raceState" in payload and payload["raceState"]:
                new_state = payload["raceState"]
                if new_state != self.race_state and new_state in ("READY", "STARTING", "LIGHTS_ON"):
                    self.pending_crossings.clear()
                self.race_state = new_state
            if "displayConfig" in payload and payload["displayConfig"]:
                self.display_config.update(payload["displayConfig"])
            if "participants" in payload and isinstance(payload["participants"], list):
                mapping = {}
                for p in payload["participants"]:
                    ckey = resolve_color_key(p.get("vehicleColor"))
                    if ckey != "UNKNOWN" and p.get("driverName"):
                        mapping[ckey] = str(p["driverName"]).strip()
                self.color_to_driver = mapping

    def reset_race_state(self):
        with self.lock:
            self.vehicle_memory.clear()
            self.last_cross_by_class.clear()
            self.pending_crossings.clear()
            self.recent_crossing_events.clear()
            self.close_pack_streak = 0
            self.pending_replay_job = None
            yolo_model.predictor = None  # Reset ByteTrack track IDs cleanly on new race

    def _open_and_probe(self, backend, backend_name, width, height, fps):
        cap = cv2.VideoCapture(self.device_index, backend)
        if not cap.isOpened():
            return None, None

        # Set MJPG before AND after resolution/FPS so DirectShow does not revert to YUY2 (10 FPS USB2 bottleneck)
        mjpg = cv2.VideoWriter_fourcc(*"MJPG")
        cap.set(cv2.CAP_PROP_FOURCC, mjpg)
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 2)
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
        cap.set(cv2.CAP_PROP_FPS, fps)
        cap.set(cv2.CAP_PROP_FOURCC, mjpg)

        # Warmup & measure true frame cadence over 6 frames
        first_frame = None
        timestamps = []
        for _ in range(8):
            ret, frm = cap.read()
            if ret and frm is not None:
                if first_frame is None:
                    first_frame = frm
                timestamps.append(time.perf_counter())

        if first_frame is None:
            cap.release()
            return None, None

        fourcc_int = int(cap.get(cv2.CAP_PROP_FOURCC))
        fourcc_str = "".join(chr((fourcc_int >> (8 * i)) & 0xFF) for i in range(4)).strip()
        measured_fps = 0.0
        if len(timestamps) >= 4:
            span = timestamps[-1] - timestamps[2]
            if span > 0:
                measured_fps = (len(timestamps) - 3) / span

        reported_fps = cap.get(cv2.CAP_PROP_FPS) or float(fps)
        fh, fw = first_frame.shape[:2]
        info = {
            "first_frame": first_frame,
            "width": fw,
            "height": fh,
            "reported_fps": reported_fps if reported_fps > 0 else float(fps),
            "measured_fps": round(measured_fps, 1),
            "fourcc": fourcc_str or "AUTO",
            "backend": backend_name,
        }
        return cap, info

    def start_camera(self, device_index=0, device_name="", width=1280, height=720, fps=60):
        self.stop_camera()

        with self.lock:
            self.camera_status = "Initializing"
            self.device_index = int(device_index)
            self.device_name = device_name or f"Camera {device_index}"
            self.target_width = int(width)
            self.target_height = int(height)
            self.target_fps = int(fps)

        # Try DirectShow first; if stuck in low-FPS YUY2 (< 20 FPS), compare Media Foundation (MSMF)
        cap, info = self._open_and_probe(cv2.CAP_DSHOW, "DSHOW", self.target_width, self.target_height, self.target_fps)
        if cap is None or (self.target_fps >= 25 and info["measured_fps"] < 20.0):
            cap_msmf, info_msmf = self._open_and_probe(cv2.CAP_MSMF, "MSMF", self.target_width, self.target_height, self.target_fps)
            if cap_msmf is not None:
                if cap is None or info_msmf["measured_fps"] > info["measured_fps"]:
                    if cap is not None:
                        cap.release()
                    cap, info = cap_msmf, info_msmf
                else:
                    cap_msmf.release()

        if cap is None or info is None:
            cap, info = self._open_and_probe(cv2.CAP_ANY, "ANY", self.target_width, self.target_height, self.target_fps)

        if cap is None or info is None:
            with self.lock:
                self.camera_status = "Error"
            return False, "Failed to open camera or read video frames (close other apps using the camera)"

        fw, fh = info["width"], info["height"]
        reported_fps = info["reported_fps"]
        first_frame = info["first_frame"]

        with self.lock:
            self.cap = cap
            self.actual_width = fw
            self.actual_height = fh
            self.actual_fps = round(reported_fps, 1)
            self.actual_fourcc = info["fourcc"]
            self.actual_backend = info["backend"]
            self.cam_fps_measured = info["measured_fps"]
            self.camera_status = "Connected"
            self.camera_running = True
            self.vehicle_memory.clear()
            self.last_cross_by_class.clear()
            self.pending_crossings.clear()
            while not self.frame_queue.empty():
                try:
                    self.frame_queue.get_nowait()
                except queue.Empty:
                    break
            self.frame_queue.put((first_frame, time.time() * 1000.0))

        self.capture_thread = threading.Thread(target=self._capture_loop, daemon=True)
        self.worker_thread = threading.Thread(target=self._worker_loop, daemon=True)
        self.capture_thread.start()
        self.worker_thread.start()

        print(
            f"[ML Server] Camera started: {self.device_name} | {fw}x{fh} | "
            f"measured={info['measured_fps']} FPS (prop={reported_fps:.1f}) | "
            f"fourcc={info['fourcc']} | backend={info['backend']}"
        )
        return True, "ok"

    def stop_camera(self):
        with self.lock:
            self.camera_running = False
            cap = self.cap
            self.cap = None
            self.camera_status = "Disconnected"

        if self.capture_thread and self.capture_thread.is_alive():
            self.capture_thread.join(timeout=1.5)
        if self.worker_thread and self.worker_thread.is_alive():
            self.worker_thread.join(timeout=1.5)
        if cap is not None:
            cap.release()

        with self.lock:
            while not self.frame_queue.empty():
                try:
                    self.frame_queue.get_nowait()
                except queue.Empty:
                    break
            self.latest_vehicles = []
            self.ai_fps = 0.0
            self.cam_fps_measured = 0.0
            self.queue_delay_ms = 0.0

    def _capture_loop(self):
        last_ts = time.perf_counter()
        ema_fps = 0.0
        while self.camera_running:
            cap = self.cap
            if cap is None or not cap.isOpened():
                time.sleep(0.02)
                continue

            ret, frame = cap.read()
            capture_ms = time.time() * 1000.0
            if not ret or frame is None:
                time.sleep(0.005)
                continue

            now_perf = time.perf_counter()
            dt = now_perf - last_ts
            last_ts = now_perf
            if dt > 0:
                inst = 1.0 / dt
                ema_fps = inst if ema_fps == 0 else (ema_fps * 0.9 + inst * 0.1)
                self.cam_fps_measured = round(ema_fps, 1)

            # Bounded FIFO queue: only discard oldest if buffer exceeds 90 frames (~1.5-3s)
            if self.frame_queue.full():
                try:
                    self.frame_queue.get_nowait()
                except queue.Empty:
                    pass
            self.frame_queue.put((frame, capture_ms))

    def _worker_loop(self):
        last_done = time.perf_counter()
        ema_ai_fps = 0.0

        while self.camera_running:
            try:
                frame, capture_ms = self.frame_queue.get(timeout=0.1)
            except queue.Empty:
                continue

            t0 = time.perf_counter()
            annotated, vehicles, crossings = self._process_single_frame(frame, capture_ms)
            dt_infer = (time.perf_counter() - t0) * 1000.0

            ok, jpg = cv2.imencode(".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 82])
            now_perf = time.perf_counter()
            loop_dt = now_perf - last_done
            last_done = now_perf
            if loop_dt > 0:
                inst_ai = 1.0 / loop_dt
                ema_ai_fps = inst_ai if ema_ai_fps == 0 else (ema_ai_fps * 0.85 + inst_ai * 0.15)

            delay_ms = max(0.0, (time.time() * 1000.0) - capture_ms)

            with self.lock:
                self.inference_ms = round(dt_infer, 1)
                self.ai_fps = round(ema_ai_fps, 1)
                self.queue_delay_ms = round(delay_ms, 0)
                self.latest_vehicles = vehicles
                if crossings:
                    self.pending_crossings.extend(crossings)
                if ok:
                    jpg_bytes = jpg.tobytes()
                    self.latest_jpeg = jpg_bytes
                    self.frame_seq += 1
                    fh_buf, fw_buf = annotated.shape[:2]
                    self.rolling_buffer.append((
                        capture_ms,
                        jpg_bytes,
                        fw_buf,
                        fh_buf,
                        [
                            {
                                "driverName": v["driverName"],
                                "colorClassification": v["colorClassification"],
                            }
                            for v in vehicles
                        ],
                    ))
                    self._evaluate_and_collect_replay(capture_ms, vehicles, crossings)

            with self.frame_cond:
                self.frame_cond.notify_all()

    def _point_to_line_distance(self, pt, line):
        if not pt or not line:
            return 1.0
        p1 = line.get("p1")
        p2 = line.get("p2")
        if not p1 or not p2:
            return 1.0
        x0, y0 = pt["x"], pt["y"]
        x1, y1 = p1["x"], p1["y"]
        x2, y2 = p2["x"], p2["y"]
        dx = x2 - x1
        dy = y2 - y1
        seg_len_sq = dx * dx + dy * dy
        if seg_len_sq < 1e-8:
            return ((x0 - x1) ** 2 + (y0 - y1) ** 2) ** 0.5
        t = max(0.0, min(1.0, ((x0 - x1) * dx + (y0 - y1) * dy) / seg_len_sq))
        proj_x = x1 + t * dx
        proj_y = y1 + t * dy
        return ((x0 - proj_x) ** 2 + (y0 - proj_y) ** 2) ** 0.5

    def _evaluate_and_collect_replay(self, capture_ms, vehicles, crossings):
        # Record real line crossings for multi-car proximity checks
        for cr in crossings:
            color = cr.get("colorClassification", "UNKNOWN")
            driver = self.color_to_driver.get(color, color)
            self.recent_crossing_events.append((cr.get("timestampMs", capture_ms), color, driver))

        # Finalize any pending post-roll replay job once enough post-event frames exist
        if self.pending_replay_job is not None:
            if capture_ms >= self.pending_replay_job["endTsMs"]:
                job = self.pending_replay_job
                self.pending_replay_job = None
                self._enqueue_replay_from_buffer(job)
            return

        # Only trigger automatic battle/multi-car replays while actively racing (real events only)
        if self.race_state not in ("RACING", "LIGHTS_OUT"):
            self.close_pack_streak = 0
            return

        if (capture_ms - self.last_replay_trigger_ms) < 12000.0:
            return

        # Check 1: Multiple distinct cars crossed the finish line within 3.5 seconds
        recent_multi = [
            ev for ev in self.recent_crossing_events
            if (capture_ms - ev[0]) <= 3500.0
        ]
        distinct_cross_colors = []
        for _, col, drv in recent_multi:
            if col not in [c[0] for c in distinct_cross_colors]:
                distinct_cross_colors.append((col, drv))

        if len(distinct_cross_colors) >= 2:
            self.last_replay_trigger_ms = capture_ms
            self.pending_replay_job = {
                "eventType": "MULTI_CAR_CROSSING",
                "reason": "Close Finish-Line Battle",
                "triggerTsMs": capture_ms,
                "startTsMs": capture_ms - 4000.0,
                "endTsMs": capture_ms + 2000.0,
                "participants": [
                    {"color": col, "driverName": drv} for col, drv in distinct_cross_colors
                ],
            }
            print(f"[ML Server] Replay scheduled (MULTI_CAR_CROSSING): {[d for _, d in distinct_cross_colors]}")
            return

        # Check 2: Two or more tracked vehicles close together near zone / in camera view
        if len(vehicles) >= 2:
            virtual_line = self.track_config.get("virtualLine")
            near_or_close = False
            zone_cars = [
                v for v in vehicles
                if self._point_to_line_distance(v.get("referencePointCoord"), virtual_line) <= 0.18
            ]
            if len(zone_cars) >= 2:
                near_or_close = True
            else:
                # Pairwise proximity between visible racing cars
                for i in range(len(vehicles)):
                    for j in range(i + 1, len(vehicles)):
                        p1 = vehicles[i].get("referencePointCoord")
                        p2 = vehicles[j].get("referencePointCoord")
                        if p1 and p2:
                            dist = ((p1["x"] - p2["x"]) ** 2 + (p1["y"] - p2["y"]) ** 2) ** 0.5
                            if dist <= 0.28 and vehicles[i]["colorClassification"] != vehicles[j]["colorClassification"]:
                                near_or_close = True
                                break
                    if near_or_close:
                        break

            if near_or_close:
                self.close_pack_streak += 1
            else:
                self.close_pack_streak = 0

            if self.close_pack_streak >= 4:
                self.close_pack_streak = 0
                self.last_replay_trigger_ms = capture_ms
                seen_cols = {}
                for v in vehicles:
                    col = v.get("colorClassification", "UNKNOWN")
                    if col not in seen_cols:
                        seen_cols[col] = v.get("driverName", col)
                self.pending_replay_job = {
                    "eventType": "CLOSE_PACK_BATTLE",
                    "reason": "Close Track Pack Action",
                    "triggerTsMs": capture_ms,
                    "startTsMs": capture_ms - 3500.0,
                    "endTsMs": capture_ms + 2200.0,
                    "participants": [
                        {"color": col, "driverName": drv} for col, drv in seen_cols.items()
                    ],
                }
                print(f"[ML Server] Replay scheduled (CLOSE_PACK_BATTLE): {list(seen_cols.values())}")
        else:
            self.close_pack_streak = 0

    def _enqueue_replay_from_buffer(self, job):
        start_ts = job["startTsMs"]
        end_ts = job["endTsMs"]
        selected = [
            item for item in self.rolling_buffer
            if start_ts <= item[0] <= end_ts
        ]
        if len(selected) < 8:
            selected = list(self.rolling_buffer)[-min(len(self.rolling_buffer), 90):]
        if len(selected) < 4:
            return False, "Insufficient buffered frames"

        clip_id = f"replay_{int(job['triggerTsMs'])}"
        try:
            self.replay_save_queue.put_nowait((clip_id, job, selected))
            return True, clip_id
        except queue.Full:
            return False, "Replay encoder queue full"

    def trigger_manual_replay(self, duration_sec=5.5, event_type="MANUAL_REPLAY"):
        with self.lock:
            if len(self.rolling_buffer) < 4:
                if self.replay_clips:
                    return True, self.replay_clips[0]["id"], self.replay_clips[0]
                return False, "Start camera first to capture actual fixed-camera footage for replay.", None

            now_ms = self.rolling_buffer[-1][0]
            dur_ms = max(2000.0, min(12000.0, float(duration_sec) * 1000.0))
            seen_cols = {}
            for _, _, _, _, vsumm in list(self.rolling_buffer)[-45:]:
                for item in vsumm:
                    col = item.get("colorClassification", "UNKNOWN")
                    if col not in seen_cols:
                        seen_cols[col] = item.get("driverName", col)

            job = {
                "eventType": event_type,
                "reason": "Operator Replay Capture" if event_type == "MANUAL_REPLAY" else "Fixed-Camera Replay Test",
                "triggerTsMs": now_ms,
                "startTsMs": now_ms - dur_ms,
                "endTsMs": now_ms,
                "participants": [
                    {"color": col, "driverName": drv} for col, drv in seen_cols.items()
                ],
            }
            ok, clip_id = self._enqueue_replay_from_buffer(job)
            return ok, clip_id, None

    def _replay_writer_loop(self):
        while self.replay_writer_running:
            try:
                clip_id, job, frames_data = self.replay_save_queue.get(timeout=0.4)
            except queue.Empty:
                continue

            try:
                if len(frames_data) < 2:
                    continue
                t_start = frames_data[0][0]
                t_end = frames_data[-1][0]
                duration_sec = max(1.0, (t_end - t_start) / 1000.0)
                fps = max(8.0, min(60.0, len(frames_data) / duration_sec))
                fw, fh = frames_data[0][2], frames_data[0][3]

                filename = f"{clip_id}.mp4"
                out_path = REPLAYS_DIR / filename
                fourcc = cv2.VideoWriter_fourcc(*"mp4v")
                writer = cv2.VideoWriter(str(out_path), fourcc, fps, (fw, fh))
                if not writer.isOpened():
                    continue

                written = 0
                for _, jpg_bytes, _, _, _ in frames_data:
                    arr = np.frombuffer(jpg_bytes, dtype=np.uint8)
                    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
                    if img is not None:
                        if img.shape[1] != fw or img.shape[0] != fh:
                            img = cv2.resize(img, (fw, fh))
                        writer.write(img)
                        written += 1
                writer.release()

                if written < 2 or not out_path.exists():
                    continue

                meta = {
                    "id": clip_id,
                    "filename": filename,
                    "createdAtMs": int(job["triggerTsMs"]),
                    "eventType": job["eventType"],
                    "reason": job["reason"],
                    "participants": job.get("participants", []),
                    "durationSec": round(duration_sec, 2),
                    "fps": round(fps, 1),
                    "frameCount": written,
                    "width": fw,
                    "height": fh,
                }
                meta_path = REPLAYS_DIR / f"{clip_id}.json"
                meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")

                with self.lock:
                    self.replay_clips.insert(0, meta)
                    self.replay_clips = self.replay_clips[:30]

                print(f"[ML Server] Saved replay clip {filename} ({written} frames, {duration_sec:.1f}s @ {fps:.1f} FPS)")
            except Exception as exc:
                print(f"[ML Server] Replay writer error: {exc}")

    def get_replay_clip_by_id(self, clip_id):
        with self.lock:
            for c in self.replay_clips:
                if c["id"] == clip_id:
                    return dict(c)
        return None

    def _process_single_frame(self, frame, capture_ms):
        with self.lock:
            track_config = dict(self.track_config)
            min_cooldown_sec = self.min_cooldown_sec
            color_to_driver = dict(self.color_to_driver)
            disp_cfg = dict(self.display_config)
            allow_crossings = self.race_state in ("RACING", "LIGHTS_OUT")

        h, w = frame.shape[:2]
        results = yolo_model.track(
            frame,
            persist=True,
            conf=YOLO_CONFIDENCE,
            iou=YOLO_IOU,
            imgsz=YOLO_IMG_SIZE,
            tracker="bytetrack.yaml",
            device=DEVICE,
            verbose=False,
        )

        active_vehicles = []
        lap_crossings = []
        seen_track_ids = set()

        virtual_line = track_config.get("virtualLine")
        direction = track_config.get("direction", "TOP_TO_BOTTOM")
        ref_point_name = track_config.get("referencePoint", "Bottom Center")
        cooldown_ms = min_cooldown_sec * 1000.0

        if results and len(results) > 0:
            boxes_obj = results[0].boxes
            if boxes_obj is not None and len(boxes_obj) > 0:
                boxes = boxes_obj.xyxy.cpu().numpy()
                confs = boxes_obj.conf.cpu().numpy()
                clss = boxes_obj.cls.cpu().numpy()
                ids = boxes_obj.id.cpu().numpy() if boxes_obj.id is not None else None

                for i, box in enumerate(boxes):
                    xmin, ymin, xmax, ymax = box
                    conf = float(confs[i])
                    cls_id = int(clss[i])
                    raw_class = yolo_model.names.get(cls_id, "unknown")
                    track_id = int(ids[i]) if ids is not None else (i + 1)
                    seen_track_ids.add(track_id)

                    norm_box = {
                        "x": float(xmin / w),
                        "y": float(ymin / h),
                        "width": float((xmax - xmin) / w),
                        "height": float((ymax - ymin) / h),
                        "confidence": round(conf, 2),
                    }

                    if track_id not in self.vehicle_memory:
                        self.vehicle_memory[track_id] = VehicleState(track_id)

                    vs = self.vehicle_memory[track_id]
                    vs.missed_frames = 0
                    vs.last_conf = conf
                    vs.bbox = norm_box
                    vs.class_history.append((raw_class, conf))
                    if len(vs.class_history) > 7:
                        vs.class_history.pop(0)

                    votes = Counter()
                    for cname, cconf in vs.class_history:
                        votes[cname] += cconf
                    vs.smoothed_class = votes.most_common(1)[0][0]
                    vs.smoothed_color = COLOR_MAP.get(vs.smoothed_class, "RED")

                    curr_ref = get_reference_point(norm_box, ref_point_name)
                    if vs.curr_pos is None:
                        vs.prev_pos = curr_ref
                        vs.prev_ts_ms = capture_ms
                    else:
                        vs.prev_pos = vs.curr_pos
                        vs.prev_ts_ms = vs.last_seen_ms

                    vs.curr_pos = curr_ref
                    vs.last_seen_ms = capture_ms

                    crossed, frac = check_line_crossing_with_fraction(vs.prev_pos, vs.curr_pos, virtual_line, direction)
                    if crossed and allow_crossings:
                        cross_ts = vs.prev_ts_ms + frac * (capture_ms - vs.prev_ts_ms)
                        last_cls_cross = self.last_cross_by_class.get(vs.smoothed_class, 0.0)
                        if (cross_ts - vs.last_cross_ms) > cooldown_ms and (cross_ts - last_cls_cross) > cooldown_ms:
                            vs.last_cross_ms = cross_ts
                            self.last_cross_by_class[vs.smoothed_class] = cross_ts
                            lap_crossings.append({
                                "trackId": track_id,
                                "className": vs.smoothed_class,
                                "colorClassification": vs.smoothed_color,
                                "timestampMs": cross_ts,
                            })
                            print(f"[ML Server] VALID CROSSING: Track #{track_id} ({vs.smoothed_color}) @ t={cross_ts:.0f}")

                    driver_name = color_to_driver.get(vs.smoothed_color, "UNASSIGNED")
                    active_vehicles.append({
                        "trackId": track_id,
                        "bbox": norm_box,
                        "referencePointCoord": curr_ref,
                        "className": vs.smoothed_class,
                        "colorClassification": vs.smoothed_color,
                        "driverName": driver_name,
                        "confidence": round(conf, 2),
                        "lastSeenMs": capture_ms,
                    })

        # Check recently disappeared tracks for fast edge-exit crossings
        stale_ids = []
        for tid, vs in self.vehicle_memory.items():
            if tid not in seen_track_ids:
                vs.missed_frames += 1
                if allow_crossings and vs.missed_frames == 2 and check_exit_crossing(vs, virtual_line, direction):
                    last_cls_cross = self.last_cross_by_class.get(vs.smoothed_class, 0.0)
                    if (capture_ms - vs.last_cross_ms) > cooldown_ms and (capture_ms - last_cls_cross) > cooldown_ms:
                        vs.last_cross_ms = capture_ms
                        self.last_cross_by_class[vs.smoothed_class] = capture_ms
                        lap_crossings.append({
                            "trackId": tid,
                            "className": vs.smoothed_class,
                            "colorClassification": vs.smoothed_color,
                            "timestampMs": capture_ms,
                        })
                        print(f"[ML Server] EXIT-GUARD CROSSING: Track #{tid} ({vs.smoothed_color})")
                if (capture_ms - vs.last_seen_ms) > 4000:
                    stale_ids.append(tid)

        for tid in stale_ids:
            del self.vehicle_memory[tid]

        # Draw synced bounding boxes + Driver Name (top) + Color (below) directly on frame
        annotated = frame.copy()
        if disp_cfg.get("showBoxes", True):
            for v in active_vehicles:
                bx = int(v["bbox"]["x"] * w)
                by = int(v["bbox"]["y"] * h)
                bw = int(v["bbox"]["width"] * w)
                bh = int(v["bbox"]["height"] * h)
                ckey = v["colorClassification"]
                bgr = COLOR_BGR.get(ckey, (0, 6, 225))
                is_light = ckey in ("WHITE", "CYAN")
                fg = (15, 15, 20) if is_light else (255, 255, 255)

                cv2.rectangle(annotated, (bx, by), (bx + bw, by + bh), bgr, 2, cv2.LINE_AA)

                rx = int(v["referencePointCoord"]["x"] * w)
                ry = int(v["referencePointCoord"]["y"] * h)
                cv2.circle(annotated, (rx, ry), 4, (0, 220, 255), -1, cv2.LINE_AA)

                if disp_cfg.get("showNames", True):
                    name_line = (v["driverName"] or "UNASSIGNED").upper()
                    color_line = f"{ckey} {int(v['confidence'] * 100)}%"
                    (nw, nh), _ = cv2.getTextSize(name_line, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 2)
                    (cw, ch), _ = cv2.getTextSize(color_line, cv2.FONT_HERSHEY_SIMPLEX, 0.44, 1)
                    lbl_w = max(bw, nw + 14, cw + 14)
                    lbl_h = nh + ch + 16
                    ly = by - lbl_h if (by - lbl_h) >= 0 else by

                    cv2.rectangle(annotated, (bx, ly), (bx + lbl_w, ly + lbl_h), bgr, -1)
                    cv2.putText(annotated, name_line, (bx + 7, ly + nh + 5), cv2.FONT_HERSHEY_SIMPLEX, 0.55, fg, 2, cv2.LINE_AA)
                    cv2.putText(annotated, color_line, (bx + 7, ly + nh + ch + 11), cv2.FONT_HERSHEY_SIMPLEX, 0.44, fg, 1, cv2.LINE_AA)

                if disp_cfg.get("showTrackId", True):
                    tid_txt = f"#{v['trackId']:02d}"
                    cv2.rectangle(annotated, (bx + bw - 36, by + bh - 18), (bx + bw, by + bh), (0, 0, 0), -1)
                    cv2.putText(annotated, tid_txt, (bx + bw - 33, by + bh - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (255, 255, 255), 1, cv2.LINE_AA)

        return annotated, active_vehicles, lap_crossings

    def get_state_snapshot(self):
        with self.lock:
            crossings = list(self.pending_crossings)
            self.pending_crossings.clear()
            return {
                "cameraStatus": self.camera_status,
                "deviceIndex": self.device_index,
                "deviceName": self.device_name,
                "actualResolution": f"{self.actual_width}x{self.actual_height}" if self.actual_width else "",
                "actualWidth": self.actual_width,
                "actualHeight": self.actual_height,
                "actualFps": self.actual_fps,
                "actualFourcc": self.actual_fourcc,
                "actualBackend": self.actual_backend,
                "camFps": self.cam_fps_measured,
                "aiFps": self.ai_fps,
                "inferenceMs": self.inference_ms,
                "queueDepth": self.frame_queue.qsize(),
                "queueDelayMs": self.queue_delay_ms,
                "computeDevice": "CUDA GPU" if USE_CUDA else "CPU",
                "imgsz": YOLO_IMG_SIZE,
                "raceState": self.race_state,
                "replayCount": len(self.replay_clips),
                "latestReplay": dict(self.replay_clips[0]) if self.replay_clips else None,
                "vehicles": list(self.latest_vehicles),
                "lapCrossings": crossings,
            }


engine = VideoStreamRaceEngine()


# ----------------------------------------------------
# HTTP Handler (MJPEG Stream + Config + Legacy Endpoints)
# ----------------------------------------------------
class MLRequestHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        pass

    def _send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Track-Config, X-Min-Cooldown")

    def _send_json(self, status_code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(200)
        self._send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        parsed_url = urlparse(self.path)
        path = parsed_url.path
        qs = parse_qs(parsed_url.query)

        if path == "/health":
            self._send_json(200, {
                "status": "ok",
                "yolo": True,
                "model": "yolo11n",
                "cuda": USE_CUDA,
                "computeDevice": "CUDA GPU" if USE_CUDA else "CPU",
                "classes": CLASSES,
                "cameraStatus": engine.camera_status,
                "replaysDir": str(REPLAYS_DIR),
            })
        elif path == "/cameras":
            self._send_json(200, {"cameras": list_available_cameras()})
        elif path == "/poll_state":
            self._send_json(200, engine.get_state_snapshot())
        elif path == "/replays":
            with engine.lock:
                clips = [dict(c) for c in engine.replay_clips]
            self._send_json(200, {"clips": clips, "replaysDir": str(REPLAYS_DIR)})
        elif path.startswith("/replays/stream/"):
            clip_id = path.rsplit("/", 1)[-1]
            meta = engine.get_replay_clip_by_id(clip_id)
            if not meta:
                self._send_json(404, {"error": "Replay clip not found"})
                return
            vid_path = REPLAYS_DIR / meta["filename"]
            if not vid_path.exists():
                self._send_json(404, {"error": "Replay video file missing"})
                return

            max_dur = float(qs.get("duration", [meta.get("durationSec", 6.0)])[0])
            self.send_response(200)
            self._send_cors_headers()
            self.send_header("Cache-Control", "no-cache, private")
            self.send_header("Pragma", "no-cache")
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=frame")
            self.end_headers()

            cap = cv2.VideoCapture(str(vid_path))
            if not cap.isOpened():
                return
            fps = max(8.0, float(meta.get("fps") or 25.0))
            frame_interval = 1.0 / fps
            t_play_start = time.perf_counter()
            try:
                while (time.perf_counter() - t_play_start) < max_dur + 0.5:
                    ret, frm = cap.read()
                    if not ret or frm is None:
                        # Loop back to start cleanly if configured replay duration exceeds clip length
                        cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                        ret, frm = cap.read()
                        if not ret or frm is None:
                            break
                    ok, jpg = cv2.imencode(".jpg", frm, [int(cv2.IMWRITE_JPEG_QUALITY), 84])
                    if ok:
                        jb = jpg.tobytes()
                        header = (
                            b"--frame\r\n"
                            b"Content-Type: image/jpeg\r\n"
                            + f"Content-Length: {len(jb)}\r\n\r\n".encode("ascii")
                        )
                        self.wfile.write(header + jb + b"\r\n")
                        self.wfile.flush()
                    time.sleep(frame_interval)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
                pass
            finally:
                cap.release()
        elif path.startswith("/replays/file/"):
            clip_id = path.rsplit("/", 1)[-1]
            meta = engine.get_replay_clip_by_id(clip_id)
            if not meta:
                self._send_json(404, {"error": "Replay clip not found"})
                return
            vid_path = REPLAYS_DIR / meta["filename"]
            if not vid_path.exists():
                self._send_json(404, {"error": "Replay video file missing"})
                return
            data = vid_path.read_bytes()
            self.send_response(200)
            self._send_cors_headers()
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        elif path == "/latest_frame":
            jpg = engine.latest_jpeg
            if jpg is None:
                self.send_response(204)
                self._send_cors_headers()
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            self.send_response(200)
            self._send_cors_headers()
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Content-Length", str(len(jpg)))
            self.end_headers()
            self.wfile.write(jpg)
        elif path == "/video_feed":
            self.send_response(200)
            self._send_cors_headers()
            self.send_header("Cache-Control", "no-cache, private")
            self.send_header("Pragma", "no-cache")
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=frame")
            self.end_headers()

            last_seq = -1
            try:
                while True:
                    with engine.frame_cond:
                        engine.frame_cond.wait_for(lambda: engine.frame_seq != last_seq or not engine.camera_running, timeout=0.5)
                    if not engine.camera_running:
                        break
                    jpg = engine.latest_jpeg
                    cur_seq = engine.frame_seq
                    if jpg is None or cur_seq == last_seq:
                        continue
                    last_seq = cur_seq
                    header = (
                        b"--frame\r\n"
                        b"Content-Type: image/jpeg\r\n"
                        + f"Content-Length: {len(jpg)}\r\n\r\n".encode("ascii")
                    )
                    self.wfile.write(header + jpg + b"\r\n")
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
                pass
        else:
            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()

    def do_POST(self):
        path = self.path.split("?")[0]
        content_length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(content_length) if content_length > 0 else b""

        if path == "/reset_race":
            engine.reset_race_state()
            self._send_json(200, {"status": "reset"})
            return

        if path == "/sync_config":
            try:
                payload = json.loads(body.decode("utf-8")) if body else {}
                engine.update_config(payload)
                self._send_json(200, {"status": "ok"})
            except Exception as err:
                self._send_json(400, {"error": str(err)})
            return

        if path == "/camera/start":
            try:
                payload = json.loads(body.decode("utf-8")) if body else {}
                res_str = payload.get("resolution", "1280x720")
                rw, rh = [int(x) for x in res_str.split("x")]
                ok, msg = engine.start_camera(
                    device_index=payload.get("deviceIndex", 0),
                    device_name=payload.get("deviceName", ""),
                    width=rw,
                    height=rh,
                    fps=payload.get("fps", 60),
                )
                if ok:
                    self._send_json(200, engine.get_state_snapshot())
                else:
                    self._send_json(500, {"error": msg})
            except Exception as err:
                self._send_json(500, {"error": str(err)})
            return

        if path == "/camera/stop":
            engine.stop_camera()
            self._send_json(200, {"status": "stopped"})
            return

        if path == "/replays/trigger":
            try:
                payload = json.loads(body.decode("utf-8")) if body else {}
                duration_sec = float(payload.get("durationSec", 5.5))
                event_type = payload.get("eventType", "MANUAL_REPLAY")
                ok, info, existing_meta = engine.trigger_manual_replay(duration_sec=duration_sec, event_type=event_type)
                if not ok:
                    self._send_json(409, {"ok": False, "error": info})
                else:
                    # Wait briefly (up to 1.2s) if newly queued so clip metadata is immediately returned
                    clip_meta = existing_meta or engine.get_replay_clip_by_id(info)
                    if clip_meta is None:
                        for _ in range(12):
                            time.sleep(0.1)
                            clip_meta = engine.get_replay_clip_by_id(info)
                            if clip_meta is not None:
                                break
                    self._send_json(200, {"ok": True, "clipId": info, "clip": clip_meta})
            except Exception as err:
                self._send_json(500, {"ok": False, "error": str(err)})
            return

        # Legacy single-frame endpoint kept for standalone HTTP testing
        if path in ("/process_frame", "/process_frame_raw"):
            try:
                t_start = time.perf_counter()
                if path == "/process_frame_raw":
                    track_config = json.loads(self.headers.get("X-Track-Config", "{}") or "{}")
                    min_cooldown_sec = float(self.headers.get("X-Min-Cooldown", "10.0") or "10.0")
                    np_arr = np.frombuffer(body, np.uint8)
                else:
                    data = json.loads(body.decode("utf-8"))
                    img_data_uri = data.get("image", "")
                    track_config = data.get("trackConfig", {})
                    min_cooldown_sec = float(data.get("minCooldownSec", 10.0))
                    if "," in img_data_uri:
                        img_data_uri = img_data_uri.split(",", 1)[1]
                    np_arr = np.frombuffer(base64.b64decode(img_data_uri), np.uint8)

                frame = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
                if frame is None:
                    raise ValueError("Failed to decode image frame")

                engine.update_config({"trackConfig": track_config, "minCooldownSec": min_cooldown_sec})
                _, vehicles, crossings = engine._process_single_frame(frame, time.time() * 1000.0)
                self._send_json(200, {
                    "vehicles": vehicles,
                    "lapCrossings": crossings,
                    "inferenceMs": round((time.perf_counter() - t_start) * 1000.0, 1),
                })
            except Exception as err:
                self._send_json(500, {"error": str(err)})
            return

        self.send_response(404)
        self.send_header("Content-Length", "0")
        self.end_headers()


class QuietThreadingHTTPServer(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        import sys
        exc = sys.exc_info()[1]
        if isinstance(exc, (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError)):
            return
        super().handle_error(request, client_address)


def run_server():
    server = QuietThreadingHTTPServer(("127.0.0.1", PORT), MLRequestHandler)
    print(f"[ML Server] Listening on http://127.0.0.1:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("[ML Server] Shutting down...")
        engine.stop_camera()
        server.server_close()


if __name__ == "__main__":
    run_server()
