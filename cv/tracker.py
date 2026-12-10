"""
Vehicle Tracker module utilizing ByteTrack (via Ultralytics tracking engine).
Maintains temporary Track IDs across frames for each active vehicle.
"""

from ultralytics import YOLO
import config


class VehicleTracker:
    def __init__(self, model_path=None, conf_threshold=None, tracker_type=None):
        """
        Initializes tracker with trained YOLO model and ByteTrack configuration.
        """
        self.model_path = model_path or config.YOLO_MODEL_PATH
        self.conf_threshold = conf_threshold or config.YOLO_CONFIDENCE
        self.tracker_type = tracker_type or config.TRACKER_TYPE
        
        print(f"[VehicleTracker] Initializing tracker '{self.tracker_type}' using model: {self.model_path}")
        self.model = YOLO(self.model_path)

    def track(self, frame):
        """
        Runs detection and tracking on the complete camera frame.
        
        :param frame: Full resolution BGR frame image
        :return: list of tracked vehicle dicts:
                 [
                     {
                         "track_id": int,
                         "bbox": [x1, y1, x2, y2],
                         "confidence": float,
                         "center": (center_x, center_y),
                         "bottom_center": (center_x, bottom_y),
                         "class_id": int,
                         "label": str
                     },
                     ...
                 ]
        """
        if frame is None:
            return []

        # Run tracking with persistent state
        results = self.model.track(
            frame,
            persist=True,
            conf=self.conf_threshold,
            imgsz=config.YOLO_IMG_SIZE,
            tracker=self.tracker_type,
            verbose=False
        )

        tracked_objects = []
        if len(results) > 0 and results[0].boxes is not None and len(results[0].boxes) > 0:
            boxes = results[0].boxes
            
            # Check if tracker assigned track IDs
            track_ids = boxes.id.cpu().numpy() if boxes.id is not None else None
            
            for idx, box in enumerate(boxes):
                xyxy = box.xyxy[0].cpu().numpy()
                x1, y1, x2, y2 = float(xyxy[0]), float(xyxy[1]), float(xyxy[2]), float(xyxy[3])
                
                width = x2 - x1
                height = y2 - y1
                area = width * height

                # Filter out small false positive background noise (e.g. laptop keys/buttons)
                if width < config.MIN_BBOX_WIDTH or height < config.MIN_BBOX_HEIGHT or area < config.MIN_BBOX_AREA:
                    continue

                conf = float(box.conf[0].cpu().item())
                cls_id = int(box.cls[0].cpu().item())
                label = self.model.names.get(cls_id, "rc-f1-car")
                
                # Assign numeric track_id if available, fallback to index
                if track_ids is not None:
                    track_id = int(track_ids[idx])
                else:
                    track_id = idx + 1

                center_x = (x1 + x2) / 2.0
                center_y = (y1 + y2) / 2.0
                bottom_y = y2

                tracked_objects.append({
                    "track_id": track_id,
                    "bbox": [x1, y1, x2, y2],
                    "confidence": conf,
                    "center": (center_x, center_y),
                    "bottom_center": (center_x, bottom_y),
                    "class_id": cls_id,
                    "label": label
                })

        return tracked_objects

    def set_confidence(self, conf):
        """Dynamically adjusts YOLO detection confidence threshold."""
        self.conf_threshold = max(0.10, min(0.95, conf))
        return self.conf_threshold
