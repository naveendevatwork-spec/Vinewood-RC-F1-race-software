"""
Central Race Engine orchestrating YOLO11n 5-Class Detection + ByteTrack Tracking,
Identity Smoothing, Virtual Finish Line Crossing, and Race State Updates.
"""

import config
from tracker import VehicleTracker
from identity_manager import IdentityManager
from finish_line import VirtualFinishLine
from data_interface import SharedRaceData


class RaceEngine:
    def __init__(self, yolo_path=None):
        """Initializes all computer vision pipeline components using YOLO11n."""
        print("[RaceEngine] Initializing Vinewood RC F1 YOLO11n Pipeline...")

        # 1. Unified 5-Class Detector + ByteTrack Tracker
        self.tracker = VehicleTracker(model_path=yolo_path)

        # Resolve active classes from loaded model if available
        model_names = list(self.tracker.model.names.values()) if hasattr(self.tracker.model, "names") else config.CAR_CLASSES
        self.classes = model_names or config.CAR_CLASSES

        # 2. Identity Manager (Track ID -> Smoothed 5-Class Car Identity)
        self.identity_manager = IdentityManager(known_classes=self.classes)

        # 3. Virtual Finish Line Crossing Engine
        self.finish_line = VirtualFinishLine(
            position_ratio=config.FINISH_LINE_POSITION,
            debounce_sec=config.CROSSING_DEBOUNCE_SEC,
        )

        # 4. Structured Race Data Layer
        self.race_data = SharedRaceData(car_classes=self.classes)

        # Per-car-identity cooldown timestamp (prevents duplicate laps if ByteTrack ID switches near line)
        self.last_cross_by_identity = {}
        self.frame_counter = 0

    def process_frame(self, frame, timestamp):
        """
        Processes a single camera frame through the YOLO11n + ByteTrack pipeline.
        """
        if frame is None:
            return None

        h, w = frame.shape[:2]
        self.finish_line.update_dimensions(w, h)
        self.frame_counter += 1

        # STEP 1: DETECT, CLASSIFY & TRACK ALL CARS IN ONE PASS
        tracked_vehicles = self.tracker.track(frame)
        active_track_ids = [v["track_id"] for v in tracked_vehicles]

        annotated_tracks = []

        for vehicle in tracked_vehicles:
            track_id = vehicle["track_id"]
            bbox = vehicle["bbox"]
            conf = vehicle["confidence"]
            pred_class = vehicle["label"]
            bottom_center = vehicle["bottom_center"]

            # STEP 2: TEMPORAL IDENTITY SMOOTHING
            identity, id_conf = self.identity_manager.register_or_update(
                track_id, pred_class, conf
            )

            # STEP 3: CHECK VIRTUAL FINISH LINE CROSSING
            is_crossing, crossed_timestamp = self.finish_line.process_vehicle(
                track_id, bottom_center, timestamp
            )

            if is_crossing:
                if identity == "UNKNOWN":
                    identity = pred_class if pred_class in self.classes else self.classes[0]
                    id_conf = conf

                last_id_cross = self.last_cross_by_identity.get(identity, -1e9)
                if (crossed_timestamp - last_id_cross) < config.CROSSING_DEBOUNCE_SEC:
                    print(
                        f"[DEBOUNCE] Ignored crossing for {identity} "
                        f"({crossed_timestamp - last_id_cross:.1f}s < {config.CROSSING_DEBOUNCE_SEC}s)"
                    )
                else:
                    self.last_cross_by_identity[identity] = crossed_timestamp
                    print(
                        f"\n[EVENT] Finish Line Crossed! Track #{track_id} "
                        f"({identity}, conf={id_conf*100:.1f}%) at t={crossed_timestamp:.3f}s"
                    )
                    lap_event = self.race_data.record_lap_completion(
                        vehicle_id=identity,
                        track_id=track_id,
                        crossing_timestamp=crossed_timestamp,
                        classification_confidence=id_conf,
                    )
                    print(
                        f"  LAP RECORDED: {identity} | Lap #{lap_event['lap']} | "
                        f"Time: {lap_event['lap_time']:.2f}s\n"
                    )

            annotated_tracks.append({
                "track_id": track_id,
                "bbox": bbox,
                "confidence": conf,
                "bottom_center": bottom_center,
                "identity": identity,
                "identity_confidence": id_conf,
                "is_crossing": is_crossing,
            })

        # Periodic cleanup of stale track states
        if self.frame_counter % 30 == 0:
            self.finish_line.cleanup_old_tracks(active_track_ids)

        return {
            "timestamp": timestamp,
            "finish_line_y": self.finish_line.line_y,
            "finish_line_ratio": self.finish_line.position_ratio,
            "yolo_conf": self.tracker.conf_threshold,
            "tracks": annotated_tracks,
            "race_data": self.race_data.get_race_data(),
        }

    def set_finish_line_position(self, new_ratio):
        """Adjusts finish line ratio dynamically."""
        return self.finish_line.update_position_ratio(new_ratio)

    def set_yolo_confidence(self, new_conf):
        """Adjusts YOLO confidence threshold dynamically."""
        return self.tracker.set_confidence(new_conf)

    def reset_race(self):
        """Resets race counts and data storage."""
        self.race_data.reset_race()
        self.identity_manager = IdentityManager(known_classes=self.classes)
        self.last_cross_by_identity.clear()
