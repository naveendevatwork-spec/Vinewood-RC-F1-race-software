"""
Identity Manager for mapping temporary ByteTrack IDs to permanent RC F1 Car Identities.
Uses rolling temporal voting over YOLO11n class predictions per track ID.
"""

from collections import Counter, deque
import config


class IdentityManager:
    def __init__(self, known_classes=None, window_size=7):
        """
        Initializes track ID to vehicle identity mappings.
        """
        self.known_classes = list(known_classes or config.CAR_CLASSES)
        self.window_size = window_size

        # Track ID -> { "identity": str, "confidence": float, "confirmed": bool, "history": deque }
        self.track_identities = {}

        # Vehicle Identity -> active track_id
        self.car_to_track = {cls_name: None for cls_name in self.known_classes}

    def register_or_update(self, track_id, identity, confidence):
        """
        Updates identity association for a given track ID using rolling majority vote.
        """
        if identity not in self.known_classes:
            return "UNKNOWN", 0.0

        info = self.track_identities.get(track_id)
        if info is None:
            info = {
                "identity": identity,
                "confidence": float(confidence),
                "confirmed": confidence >= config.CLASSIFICATION_CONFIDENCE_THRESHOLD,
                "history": deque(maxlen=self.window_size),
            }
            self.track_identities[track_id] = info

        info["history"].append((identity, float(confidence)))

        # Confidence-weighted voting over the rolling window
        weighted_scores = Counter()
        for cls_name, conf in info["history"]:
            weighted_scores[cls_name] += conf

        smoothed_identity, total_score = weighted_scores.most_common(1)[0]
        matching_confs = [c for cls_name, c in info["history"] if cls_name == smoothed_identity]
        avg_conf = sum(matching_confs) / len(matching_confs)

        info["identity"] = smoothed_identity
        info["confidence"] = avg_conf
        info["confirmed"] = avg_conf >= config.CLASSIFICATION_CONFIDENCE_THRESHOLD
        self.car_to_track[smoothed_identity] = track_id

        return smoothed_identity, avg_conf

    def get_identity(self, track_id):
        """Retrieves smoothed identity and confidence for a track ID."""
        info = self.track_identities.get(track_id)
        if info:
            return info["identity"], info["confidence"]
        return "UNKNOWN", 0.0

    def is_confirmed(self, track_id):
        """Returns True if track_id has been confidently classified."""
        info = self.track_identities.get(track_id)
        return bool(info and info["confirmed"])

    def reset_track(self, track_id):
        """Clears track mapping if track is lost."""
        info = self.track_identities.pop(track_id, None)
        if info:
            identity = info["identity"]
            if self.car_to_track.get(identity) == track_id:
                self.car_to_track[identity] = None
