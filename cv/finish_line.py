"""
Virtual Finish Line & Crossing Detection Engine.
Detects TOP -> BOTTOM finish line crossings using bottom-center coordinates.
Implements sub-frame linear timestamp interpolation and state debouncing.
"""

import time
import config


class FinishLineState:
    BEFORE_LINE = "BEFORE_LINE"
    APPROACHING = "APPROACHING"
    CROSSED = "CROSSED"
    WAIT_CLEAR = "WAIT_CLEAR"


class VirtualFinishLine:
    def __init__(self, position_ratio=None, debounce_sec=None):
        """
        Initializes Virtual Finish Line crossing detector.
        
        :param position_ratio: Ratio from top edge of frame (e.g., 0.90)
        :param debounce_sec: Time in seconds before allowing next crossing trigger
        """
        self.position_ratio = position_ratio or config.FINISH_LINE_POSITION
        self.debounce_sec = debounce_sec or config.CROSSING_DEBOUNCE_SEC
        
        self.frame_height = 0
        self.frame_width = 0
        self.line_y = 0

        # Track state storage: track_id -> dict of tracking history & crossing state
        # {
        #    "last_bottom_y": float,
        #    "last_timestamp": float,
        #    "state": FinishLineState,
        #    "last_crossing_time": float
        # }
        self.track_states = {}

    def update_dimensions(self, width, height):
        """Updates frame dimensions and dynamically calculates finish line y-coordinate."""
        self.frame_width = width
        self.frame_height = height
        self.line_y = int(round(height * self.position_ratio))

    def update_position_ratio(self, new_ratio):
        """
        Dynamically adjusts finish line position ratio (e.g. 0.70 - 0.95).
        """
        self.position_ratio = max(0.10, min(0.95, new_ratio))
        if self.frame_height > 0:
            self.line_y = int(round(self.frame_height * self.position_ratio))
        return self.position_ratio, self.line_y

    def process_vehicle(self, track_id, bottom_center, current_timestamp):
        """
        Processes vehicle position update and checks for finish line crossing.
        
        :param track_id: Track ID integer
        :param bottom_center: (center_x, bottom_y) tuple
        :param current_timestamp: Current frame timestamp
        :return: (is_crossing_event, interpolated_timestamp)
                 is_crossing_event (bool): True if vehicle crossed finish line top->bottom
                 interpolated_timestamp (float): High precision interpolated crossing time
        """
        if self.line_y == 0:
            return False, current_timestamp

        center_x, curr_bottom_y = bottom_center

        if track_id not in self.track_states:
            self.track_states[track_id] = {
                "last_bottom_y": curr_bottom_y,
                "last_timestamp": current_timestamp,
                "state": FinishLineState.BEFORE_LINE if curr_bottom_y < self.line_y else FinishLineState.WAIT_CLEAR,
                "last_crossing_time": None
            }
            return False, current_timestamp

        t_state = self.track_states[track_id]
        prev_bottom_y = t_state["last_bottom_y"]
        prev_timestamp = t_state["last_timestamp"]
        state = t_state["state"]
        last_crossing_time = t_state["last_crossing_time"]

        is_crossing = False
        interpolated_time = current_timestamp

        # ----------------------------------------------------
        # 1. CROSSING EVENT DETECTION (TOP -> BOTTOM)
        # ----------------------------------------------------
        # Condition: Previous bottom_y was ABOVE finish line, Current bottom_y is AT or BELOW finish line
        if prev_bottom_y < self.line_y and curr_bottom_y >= self.line_y:
            
            # Check debouncing window to avoid duplicate triggers
            if last_crossing_time is None or (current_timestamp - last_crossing_time) >= self.debounce_sec:
                if state in [FinishLineState.BEFORE_LINE, FinishLineState.APPROACHING]:
                    is_crossing = True
                    t_state["state"] = FinishLineState.CROSSED
                    t_state["last_crossing_time"] = current_timestamp
                    
                    # Calculate sub-frame interpolated crossing timestamp
                    if curr_bottom_y != prev_bottom_y:
                        fraction = (self.line_y - prev_bottom_y) / (curr_bottom_y - prev_bottom_y)
                        interpolated_time = prev_timestamp + fraction * (current_timestamp - prev_timestamp)
                    else:
                        interpolated_time = current_timestamp

        # ----------------------------------------------------
        # 2. STATE TRANSITION & DEBOUNCE CLEARING
        # ----------------------------------------------------
        if curr_bottom_y < self.line_y - 20:
            # Vehicle has moved well above the line
            t_state["state"] = FinishLineState.BEFORE_LINE
        elif curr_bottom_y >= self.line_y + config.CROSSING_CLEARANCE_PX:
            # Vehicle has cleared the line moving downward
            t_state["state"] = FinishLineState.WAIT_CLEAR
        elif state == FinishLineState.BEFORE_LINE and curr_bottom_y >= (self.line_y - 40):
            # Vehicle is approaching the finish line
            t_state["state"] = FinishLineState.APPROACHING

        # Update last known position
        t_state["last_bottom_y"] = curr_bottom_y
        t_state["last_timestamp"] = current_timestamp

        return is_crossing, interpolated_time

    def cleanup_old_tracks(self, active_track_ids):
        """Removes tracking states for tracks no longer active."""
        stale_ids = [tid for tid in self.track_states if tid not in active_track_ids]
        for tid in stale_ids:
            self.track_states.pop(tid, None)
