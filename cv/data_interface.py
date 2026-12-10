"""
Thread-safe Structured Race Data Storage and Interface Layer.
Maintains race state, lap timings, car standings, and event logs in memory.
Exposes clean getters for external web app / REST API / WebSocket integration.
"""

import time
import threading
import config


class SharedRaceData:
    def __init__(self, car_classes=None):
        """
        Initializes race storage for all recognized RC F1 cars.
        """
        self.lock = threading.Lock()
        self.car_classes = car_classes or config.CAR_CLASSES
        self.race_start_timestamp = time.time()
        
        self.cars = {}
        self.latest_event = None
        self.lap_events_history = []
        
        self.reset_race()

    def reset_race(self):
        """Resets all car lap counts, timings, and standings to initial state."""
        with self.lock:
            self.race_start_timestamp = time.time()
            self.cars = {
                car_id: {
                    "vehicle_id": car_id,
                    "display_name": config.CAR_DISPLAY_NAMES.get(car_id, car_id),
                    "track_id": None,
                    "lap": 0,
                    "last_lap_time": 0.0,
                    "best_lap_time": 0.0,
                    "total_time": 0.0,
                    "classification_confidence": 0.0,
                    "last_crossing_timestamp": None,
                    "lap_history": []
                }
                for car_id in self.car_classes
            }
            self.latest_event = None
            self.lap_events_history = []
            print("[SharedRaceData] Race data reset successfully.")

    def record_lap_completion(self, vehicle_id, track_id, crossing_timestamp, classification_confidence):
        """
        Updates race state when a vehicle completes a lap.
        
        :param vehicle_id: Car identity string (e.g. 'f1-red')
        :param track_id: Active track ID
        :param crossing_timestamp: Interpolated finish line crossing timestamp
        :param classification_confidence: MobileNet confidence float
        :return: event dict
        """
        with self.lock:
            if vehicle_id not in self.cars:
                # Register new car dynamically if not in predefined list
                self.cars[vehicle_id] = {
                    "vehicle_id": vehicle_id,
                    "display_name": config.CAR_DISPLAY_NAMES.get(vehicle_id, vehicle_id),
                    "track_id": track_id,
                    "lap": 0,
                    "last_lap_time": 0.0,
                    "best_lap_time": 0.0,
                    "total_time": 0.0,
                    "classification_confidence": classification_confidence,
                    "last_crossing_timestamp": None,
                    "lap_history": []
                }

            car = self.cars[vehicle_id]
            car["track_id"] = track_id
            car["classification_confidence"] = classification_confidence
            
            new_lap_num = car["lap"] + 1
            last_crossing = car["last_crossing_timestamp"]

            if last_crossing is None:
                # First crossing: lap 1 starts from race start or first line cross
                lap_time = round(crossing_timestamp - self.race_start_timestamp, 3)
            else:
                lap_time = round(crossing_timestamp - last_crossing, 3)

            # Ensure valid non-negative lap time
            lap_time = max(0.001, lap_time)

            car["lap"] = new_lap_num
            car["last_lap_time"] = lap_time
            car["last_crossing_timestamp"] = crossing_timestamp
            car["lap_history"].append(lap_time)

            # Update best lap time
            if car["best_lap_time"] == 0.0 or lap_time < car["best_lap_time"]:
                car["best_lap_time"] = lap_time

            # Update total cumulative time
            car["total_time"] = round(sum(car["lap_history"]), 3)

            # Construct structured lap event payload
            event = {
                "event": "lap_completed",
                "vehicle": vehicle_id,
                "display_name": car["display_name"],
                "track_id": track_id,
                "lap": new_lap_num,
                "lap_time": lap_time,
                "total_time": car["total_time"],
                "best_lap": car["best_lap_time"],
                "confidence": classification_confidence,
                "timestamp": round(crossing_timestamp, 3)
            }

            self.latest_event = event
            self.lap_events_history.append(event)
            return event

    def get_race_data(self):
        """
        Returns full structured dictionary of complete race state.
        Suitable for serializing to JSON for REST API / WebSocket.
        """
        with self.lock:
            # Sort cars by lap count descending, then total time ascending
            sorted_cars = dict(
                sorted(
                    self.cars.items(),
                    key=lambda item: (-item[1]["lap"], item[1]["total_time"] if item[1]["total_time"] > 0 else 999999)
                )
            )
            return {
                "race_start_timestamp": round(self.race_start_timestamp, 3),
                "cars": sorted_cars,
                "latest_event": self.latest_event,
                "total_events": len(self.lap_events_history)
            }

    def get_car_data(self, vehicle_id):
        """Returns structured data for a specific car identity."""
        with self.lock:
            return self.cars.get(vehicle_id, None)

    def get_latest_lap_event(self):
        """Returns the most recent lap crossing event dictionary."""
        with self.lock:
            return self.latest_event
