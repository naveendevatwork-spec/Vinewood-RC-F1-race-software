import type { Point2D, TrackLine, RaceDirection, ReferencePoint } from '../types';

export interface BoundingBox {
  x: number; // Top-left X (0..1)
  y: number; // Top-left Y (0..1)
  width: number; // 0..1
  height: number; // 0..1
  confidence: number;
}

export interface TrackedVehicle {
  trackId: number;
  bbox: BoundingBox;
  referencePointCoord: Point2D;
  className?: string; // 'f1_black', 'f1_blue', 'f1_cyan', 'f1_red', 'f1_white'
  colorClassification?: string; // 'RED', 'BLUE', etc.
  driverName?: string;
  confidence: number;
  lastSeenMs: number;
}

export interface YOLODetectorInterface {
  isLoaded: boolean;
  loadModel(modelPath: string): Promise<boolean>;
  detect(imageFrame: HTMLVideoElement | HTMLCanvasElement): Promise<BoundingBox[]>;
}

export interface VehicleTrackerInterface {
  update(boxes: BoundingBox[]): TrackedVehicle[];
  reset(): void;
}

export interface LineCrossingDetectorInterface {
  checkCrossing(
    previousPos: Point2D,
    currentPos: Point2D,
    line: TrackLine,
    direction: RaceDirection,
    zoneThickness: number
  ): boolean;
}

/**
 * Calculates the coordinate of a reference point relative to a bounding box.
 */
export function calculateReferencePointCoord(bbox: BoundingBox, refPoint: ReferencePoint): Point2D {
  let rx = bbox.x + bbox.width / 2;
  let ry = bbox.y + bbox.height / 2;

  switch (refPoint) {
    case 'Top Left':
      rx = bbox.x; ry = bbox.y; break;
    case 'Top Center':
      rx = bbox.x + bbox.width / 2; ry = bbox.y; break;
    case 'Top Right':
      rx = bbox.x + bbox.width; ry = bbox.y; break;
    case 'Center Left':
      rx = bbox.x; ry = bbox.y + bbox.height / 2; break;
    case 'Center':
      rx = bbox.x + bbox.width / 2; ry = bbox.y + bbox.height / 2; break;
    case 'Center Right':
      rx = bbox.x + bbox.width; ry = bbox.y + bbox.height / 2; break;
    case 'Bottom Left':
      rx = bbox.x; ry = bbox.y + bbox.height; break;
    case 'Bottom Center':
      rx = bbox.x + bbox.width / 2; ry = bbox.y + bbox.height; break;
    case 'Bottom Right':
      rx = bbox.x + bbox.width; ry = bbox.y + bbox.height; break;
  }

  return { x: rx, y: ry };
}

/**
 * Robust geometry calculation for line crossing detection
 */
export function checkLineSegmentIntersection(
  p1: Point2D, p2: Point2D,
  p3: Point2D, p4: Point2D
): boolean {
  const ccw = (a: Point2D, b: Point2D, c: Point2D) => {
    return (c.y - a.y) * (b.x - a.x) > (b.y - a.y) * (c.x - a.x);
  };
  return (ccw(p1, p3, p4) !== ccw(p2, p3, p4)) && (ccw(p1, p2, p3) !== ccw(p1, p2, p4));
}
