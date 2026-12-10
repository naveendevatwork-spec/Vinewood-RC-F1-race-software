"""
Camera handler for live camera feed (webcam / Iriun Webcam) or video file source.
Uses threaded frame buffer acquisition to ensure maximum FPS without I/O blocking.
"""

import time
import threading
import cv2


def resolve_camera_source(source):
    """
    Resolves camera source string (e.g. "Iriun Webcam") or integer index to valid OpenCV VideoCapture source/index.
    Explicitly targets Iriun Webcam and avoids DroidCam.
    """
    # If source is a string video file path or URL
    if isinstance(source, str) and (source.endswith(('.mp4', '.avi', '.mkv', '.mov', '.flv')) or '://' in source):
        return source, cv2.CAP_ANY

    # Attempt device name matching via DirectShow filter graph (pygrabber)
    try:
        from pygrabber.dshow_graph import FilterGraph
        devices = FilterGraph().get_input_devices()
        print(f"[Camera] Available video input devices: {devices}")

        # 1. First priority: look for Iriun Webcam in device list
        for idx, dev_name in enumerate(devices):
            if "iriun" in dev_name.lower():
                print(f"[Camera] Target device 'Iriun Webcam' found at index {idx} ('{dev_name}')")
                return idx, cv2.CAP_DSHOW

        # 2. If source is an index pointing to DroidCam, bypass DroidCam and pick non-DroidCam index
        if isinstance(source, int) and 0 <= source < len(devices):
            dev_name = devices[source]
            if "droidcam" in dev_name.lower():
                print(f"[Camera] Requested index {source} is DroidCam ('{dev_name}'). Bypassing DroidCam...")
                for idx, alt_name in enumerate(devices):
                    if "droidcam" not in alt_name.lower():
                        print(f"[Camera] Selected alternative camera '{alt_name}' at index {idx}")
                        return idx, cv2.CAP_DSHOW
    except Exception as e:
        print(f"[Camera] DirectShow device scan note: {e}")

    # Fallbacks:
    if isinstance(source, str) and "iriun" in source.lower():
        return 1, cv2.CAP_DSHOW

    return source, cv2.CAP_DSHOW if isinstance(source, int) else cv2.CAP_ANY


class Camera:
    def __init__(self, source=0, use_thread=True):
        """
        Initialize video capture targeting Iriun Webcam or video source.
        :param source: integer (camera index e.g., 1) or string (e.g., "Iriun Webcam", file path, stream URL)
        :param use_thread: Enable threaded background frame reader for maximum FPS
        """
        resolved_source, api_preference = resolve_camera_source(source)
        self.source = resolved_source
        self.cap = None

        if isinstance(resolved_source, int):
            self.cap = cv2.VideoCapture(resolved_source, api_preference)
            if not self.cap.isOpened() and api_preference != cv2.CAP_ANY:
                self.cap = cv2.VideoCapture(resolved_source, cv2.CAP_ANY)
        else:
            self.cap = cv2.VideoCapture(resolved_source)

        if self.cap is None or not self.cap.isOpened():
            raise RuntimeError(f"ERROR: Could not open video source '{source}' (resolved: {resolved_source}). Please verify your Iriun Webcam app is active.")

        self.width = int(self.cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        self.height = int(self.cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        
        # Read initial sample frame
        ret, sample_frame = self.cap.read()
        if ret and sample_frame is not None:
            self.height, self.width = sample_frame.shape[:2]

        self.latest_frame = sample_frame
        self.latest_timestamp = time.time()
        self.latest_ret = ret
        self.frame_count = 0
        self.use_thread = use_thread
        self.running = True

        if self.use_thread:
            self.thread = threading.Thread(target=self._update_loop, daemon=True)
            self.thread.start()

    def _update_loop(self):
        """Background thread continuously pulling latest frames from camera buffer."""
        while self.running and self.cap.isOpened():
            ret, frame = self.cap.read()
            ts = time.time()
            if ret and frame is not None:
                self.latest_frame = frame
                self.latest_timestamp = ts
                self.latest_ret = True
                self.height, self.width = frame.shape[:2]
                self.frame_count += 1
            else:
                self.latest_ret = False
                time.sleep(0.005)

    def read(self):
        """
        Reads the latest frame from the camera stream.
        :return: (ret, frame, timestamp)
        """
        if self.use_thread:
            return self.latest_ret, self.latest_frame, self.latest_timestamp
        else:
            timestamp = time.time()
            ret, frame = self.cap.read()
            if ret and frame is not None:
                self.height, self.width = frame.shape[:2]
                self.frame_count += 1
                return True, frame, timestamp
            return False, None, timestamp

    def get_dimensions(self):
        """Returns current frame (width, height)"""
        return self.width, self.height

    def is_opened(self):
        """Returns True if video source is active"""
        return self.cap.isOpened()

    def release(self):
        """Releases camera hardware and stops thread."""
        self.running = False
        if self.cap is not None:
            self.cap.release()
