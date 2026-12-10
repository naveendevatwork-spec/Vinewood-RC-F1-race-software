"""
OpenCV Debug UI Renderer for RC F1 Computer Vision System.
Creates a composite canvas with an unobstructed Video View on the Left
and an Isolated F1 Telemetry & Standings Dashboard Panel on the Right.
"""

import time
import cv2
import numpy as np
import config


class OpenCVDebugUI:
    def __init__(self, window_name=None, sidebar_width=380):
        """
        Initializes OpenCV GUI debug window renderer.
        :param sidebar_width: Width in pixels of the dedicated right dashboard sidebar
        """
        self.window_name = window_name or config.WINDOW_NAME
        self.sidebar_width = sidebar_width
        self.last_frame_time = time.time()
        self.fps = 0.0
        self.banner_event = None
        self.banner_end_time = 0.0

    def draw(self, frame, pipeline_result):
        """
        Draws debug overlay on video and attaches an isolated right sidebar dashboard.
        
        :param frame: Full frame BGR image (np.ndarray)
        :param pipeline_result: Output dict from RaceEngine.process_frame()
        :return: Composite BGR frame image (Video on Left + Sidebar on Right)
        """
        if frame is None or pipeline_result is None:
            return frame

        cam_h, cam_w = frame.shape[:2]

        # Calculate live FPS
        now = time.time()
        dt = now - self.last_frame_time
        if dt > 0:
            self.fps = 0.9 * self.fps + 0.1 * (1.0 / dt)
        self.last_frame_time = now

        finish_line_y = pipeline_result.get("finish_line_y", int(cam_h * config.FINISH_LINE_POSITION))
        finish_line_ratio = pipeline_result.get("finish_line_ratio", config.FINISH_LINE_POSITION)
        yolo_conf = pipeline_result.get("yolo_conf", config.YOLO_CONFIDENCE)
        tracks = pipeline_result.get("tracks", [])
        race_data = pipeline_result.get("race_data", {})

        # Check for new lap event to display alert
        latest_event = race_data.get("latest_event")
        if latest_event and (self.banner_event is None or latest_event.get("timestamp") != self.banner_event.get("timestamp")):
            self.banner_event = latest_event
            self.banner_end_time = now + config.ALERT_BANNER_DURATION_SEC

        # Create annotated video canvas
        video_canvas = frame.copy()

        # ----------------------------------------------------
        # 1. DRAW VIRTUAL FINISH LINE (Text: "FINISH LINE" ONLY)
        # ----------------------------------------------------
        # Glowing line effect across video frame
        cv2.line(video_canvas, (0, finish_line_y), (cam_w, finish_line_y), (0, 0, 200), 1, cv2.LINE_AA) # Outer dark red
        cv2.line(video_canvas, (0, finish_line_y), (cam_w, finish_line_y), (0, 255, 255), 2, cv2.LINE_AA) # Bright Yellow line
        
        # Clean Finish Line label badge: "FINISH LINE" ONLY
        badge_text = " FINISH LINE "
        (tw, th), _ = cv2.getTextSize(badge_text, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
        text_y = max(th + 5, finish_line_y - 8)
        
        # Label background box
        cv2.rectangle(video_canvas, (10, text_y - th - 4), (10 + tw + 6, text_y + 4), (0, 0, 0), -1)
        cv2.rectangle(video_canvas, (10, text_y - th - 4), (10 + tw + 6, text_y + 4), (0, 255, 255), 1)
        cv2.putText(video_canvas, badge_text, (13, text_y),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 255, 255), 1, cv2.LINE_AA)

        # ----------------------------------------------------
        # 2. DRAW VEHICLE BOUNDING BOXES & TRACK DATA
        # ----------------------------------------------------
        for trk in tracks:
            bbox = trk["bbox"]
            track_id = trk["track_id"]
            identity = trk["identity"]
            id_conf = trk["identity_confidence"]
            det_conf = trk.get("confidence", id_conf)

            x1, y1, x2, y2 = [int(round(v)) for v in bbox]
            center_x, bottom_y = trk["bottom_center"]

            # Color for vehicle identity
            box_color = config.CAR_COLORS_BGR.get(identity, (0, 255, 0))

            # Bounding box
            cv2.rectangle(video_canvas, (x1, y1), (x2, y2), box_color, 2, cv2.LINE_AA)

            # Bottom-center tracking point
            cv2.circle(video_canvas, (int(center_x), int(bottom_y)), 5, (0, 255, 255), -1, cv2.LINE_AA)

            # Label string
            disp_name = config.CAR_DISPLAY_NAMES.get(identity, identity)
            label_text = f"#{track_id} {disp_name}"
            if id_conf > 0:
                label_text += f" ({int(id_conf*100)}%)"

            sub_text = f"YOLO11n Conf:{int(det_conf*100)}%"

            (tw1, th1), _ = cv2.getTextSize(label_text, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
            (tw2, th2), _ = cv2.getTextSize(sub_text, cv2.FONT_HERSHEY_SIMPLEX, 0.38, 1)
            
            lbl_w = max(tw1, tw2) + 12
            lbl_h = th1 + th2 + 14

            lbl_y1 = max(0, y1 - lbl_h)
            lbl_y2 = y1

            cv2.rectangle(video_canvas, (x1, lbl_y1), (x1 + lbl_w, lbl_y2), (20, 20, 20), -1)
            cv2.rectangle(video_canvas, (x1, lbl_y1), (x1 + lbl_w, lbl_y2), box_color, 1)

            cv2.putText(video_canvas, label_text, (x1 + 6, lbl_y1 + th1 + 4),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1, cv2.LINE_AA)
            cv2.putText(video_canvas, sub_text, (x1 + 6, lbl_y1 + th1 + th2 + 8),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.38, (200, 200, 200), 1, cv2.LINE_AA)

        # ----------------------------------------------------
        # 3. CREATE COMPOSITE CANVAS (VIDEO + SIDEBAR)
        # ----------------------------------------------------
        total_w = cam_w + self.sidebar_width
        composite = np.zeros((cam_h, total_w, 3), dtype=np.uint8)

        # Place video on Left Side
        composite[0:cam_h, 0:cam_w] = video_canvas

        # Render Right Sidebar Dashboard
        self._render_sidebar(composite[0:cam_h, cam_w:total_w], race_data, yolo_conf, finish_line_ratio, now)

        return composite

    def _render_sidebar(self, sidebar_area, race_data, yolo_conf, line_ratio, now):
        """Renders isolated F1 standings dashboard panel in the right sidebar."""
        sb_h, sb_w = sidebar_area.shape[:2]

        # Dark sleek background (RGB: 18, 18, 22)
        sidebar_area[:] = (22, 18, 18)

        # Outer left vertical divider line (Golden / Yellow accent)
        cv2.line(sidebar_area, (0, 0), (0, sb_h), (0, 215, 255), 2, cv2.LINE_AA)

        # ----------------------------------------------------
        # SECTION 1: HEADER BANNER
        # ----------------------------------------------------
        cv2.rectangle(sidebar_area, (10, 10), (sb_w - 10, 48), (35, 30, 30), -1)
        cv2.rectangle(sidebar_area, (10, 10), (sb_w - 10, 48), (0, 215, 255), 1)
        cv2.putText(sidebar_area, "RC F1 RACE CONTROL", (22, 35),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 215, 255), 2, cv2.LINE_AA)

        # ----------------------------------------------------
        # SECTION 2: SYSTEM TELEMETRY CARD
        # ----------------------------------------------------
        card1_y1, card1_y2 = 56, 115
        cv2.rectangle(sidebar_area, (10, card1_y1), (sb_w - 10, card1_y2), (28, 24, 24), -1)
        cv2.rectangle(sidebar_area, (10, card1_y1), (sb_w - 10, card1_y2), (60, 50, 50), 1)

        cv2.putText(sidebar_area, f"FPS: {self.fps:.1f}", (20, card1_y1 + 22),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 255, 0), 1, cv2.LINE_AA)
        cv2.putText(sidebar_area, f"YOLO Conf: {int(yolo_conf*100)}%", (170, card1_y1 + 22),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 200, 0), 1, cv2.LINE_AA)

        cv2.putText(sidebar_area, f"Video: {sb_w}x{sb_h}", (20, card1_y1 + 45),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.42, (180, 180, 180), 1, cv2.LINE_AA)
        cv2.putText(sidebar_area, f"Line Pos: {int(line_ratio*100)}%", (170, card1_y1 + 45),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.42, (180, 180, 180), 1, cv2.LINE_AA)

        # ----------------------------------------------------
        # SECTION 3: LIVE F1 STANDINGS TABLE
        # ----------------------------------------------------
        card2_y1 = 125
        card2_h = 240
        card2_y2 = min(sb_h - 10, card2_y1 + card2_h)
        
        cv2.rectangle(sidebar_area, (10, card2_y1), (sb_w - 10, card2_y2), (28, 24, 24), -1)
        cv2.rectangle(sidebar_area, (10, card2_y1), (sb_w - 10, card2_y2), (0, 215, 255), 1)

        cv2.putText(sidebar_area, "LIVE STANDINGS", (20, card2_y1 + 24),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 215, 255), 1, cv2.LINE_AA)

        cols_header = "CAR           LAP   LAST LAP    TOTAL"
        cv2.putText(sidebar_area, cols_header, (20, card2_y1 + 44),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.38, (160, 160, 160), 1, cv2.LINE_AA)

        cv2.line(sidebar_area, (15, card2_y1 + 50), (sb_w - 15, card2_y1 + 50), (50, 45, 45), 1)

        cars = race_data.get("cars", {})
        row_y = card2_y1 + 72

        for car_id, car_info in cars.items():
            if row_y > card2_y2 - 15:
                break

            disp = car_info.get("display_name", car_id)[:10]
            lap = car_info.get("lap", 0)
            last_t = car_info.get("last_lap_time", 0.0)
            tot_t = car_info.get("total_time", 0.0)
            color = config.CAR_COLORS_BGR.get(car_id, (255, 255, 255))

            # Car color badge circle
            cv2.circle(sidebar_area, (25, row_y - 4), 5, color, -1, cv2.LINE_AA)

            row_str = f"{disp:<10}   {lap:^3}   {last_t:>6.2f}s  {tot_t:>7.2f}s"
            cv2.putText(sidebar_area, row_str, (36, row_y),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.40, (255, 255, 255), 1, cv2.LINE_AA)

            row_y += 30

        # ----------------------------------------------------
        # SECTION 4: RECENT LAP EVENT POP-UP CARD
        # ----------------------------------------------------
        if self.banner_event and now < self.banner_end_time:
            evt_y1 = card2_y2 + 10
            evt_y2 = min(sb_h - 10, evt_y1 + 80)
            if evt_y2 - evt_y1 > 40:
                cv2.rectangle(sidebar_area, (10, evt_y1), (sb_w - 10, evt_y2), (0, 90, 200), -1) # F1 Red/Orange
                cv2.rectangle(sidebar_area, (10, evt_y1), (sb_w - 10, evt_y2), (0, 255, 255), 2)

                veh_name = self.banner_event.get("display_name", self.banner_event.get("vehicle", "CAR"))
                lap_num = self.banner_event.get("lap", 1)
                lap_t = self.banner_event.get("lap_time", 0.0)

                cv2.putText(sidebar_area, f"LAP {lap_num} COMPLETED!", (20, evt_y1 + 26),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 2, cv2.LINE_AA)
                cv2.putText(sidebar_area, f"{veh_name} — {lap_t:.2f}s", (20, evt_y1 + 52),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.48, (255, 255, 200), 1, cv2.LINE_AA)
