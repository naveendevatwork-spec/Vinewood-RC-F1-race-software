"""
YOLO26n Object Detector for RC F1 Cars.
Runs detection on the COMPLETE camera frame (no ROI applied).
Extracts bounding boxes, confidence scores, center points, and bottom-center coordinates.
"""

from ultralytics import YOLO
import config


class YOLOObjectDetector:
    def __init__(self, model_path=None, conf_threshold=None, img_size=None):
        """
        Loads the trained YOLO26n detection model.
        """
        self.model_path = model_path or config.YOLO_MODEL_PATH
        self.conf_threshold = conf_threshold or config.YOLO_CONFIDENCE
        self.img_size = img_size or config.YOLO_IMG_SIZE
        
        print(f"[YOLODetector] Loading YOLO model from: {self.model_path}")
        self.model = YOLO(self.model_path)
        print(f"[YOLODetector] Loaded successfully. Classes: {self.model.names}")

    def detect(self, frame):
        """
        Runs YOLO object detection on the complete camera frame.
        
        :param frame: Full resolution BGR frame image
        :return: list of detection dicts:
                 [
                     {
                         "bbox": [x1, y1, x2, y2],
                         "confidence": float,
                         "class_id": int,
                         "label": str,
                         "center": (center_x, center_y),
                         "bottom_center": (center_x, bottom_y)
                     },
                     ...
                 ]
        """
        if frame is None:
            return []

        # Run inference on complete frame
        results = self.model(
            frame,
            conf=self.conf_threshold,
            imgsz=self.img_size,
            verbose=False
        )

        detections = []
        if len(results) > 0 and len(results[0].boxes) > 0:
            boxes = results[0].boxes
            for box in boxes:
                xyxy = box.xyxy[0].cpu().numpy()
                x1, y1, x2, y2 = float(xyxy[0]), float(xyxy[1]), float(xyxy[2]), float(xyxy[3])
                conf = float(box.conf[0].cpu().item())
                cls_id = int(box.cls[0].cpu().item())
                label = self.model.names.get(cls_id, "rc-f1-car")

                center_x = (x1 + x2) / 2.0
                center_y = (y1 + y2) / 2.0
                bottom_y = y2

                detections.append({
                    "bbox": [x1, y1, x2, y2],
                    "confidence": conf,
                    "class_id": cls_id,
                    "label": label,
                    "center": (center_x, center_y),
                    "bottom_center": (center_x, bottom_y)
                })

        return detections
