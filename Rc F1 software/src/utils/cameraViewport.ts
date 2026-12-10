export interface VideoRect {
  left: number;   // Pixel offset of visible video left edge relative to outer canvas
  top: number;    // Pixel offset of visible video top edge relative to outer canvas
  width: number;  // Pixel width of visible video feed inside canvas
  height: number; // Pixel height of visible video feed inside canvas
}

export interface RenderBounds {
  renderedWidth: number;
  renderedHeight: number;
  offsetX: number;
  offsetY: number;
  elementWidth: number;
  elementHeight: number;
}

/**
 * Detects the actual displayed video sub-rectangle (left, top, width, height) inside any canvas container.
 * Uses native stream resolution (videoWidth / videoHeight or MediaStream track settings).
 * Preserves the camera's exact original aspect ratio with zero stretching or distortion.
 */
export interface StreamDimensions {
  width: number;
  height: number;
}

export function getDisplayedVideoRect(
  video: HTMLVideoElement | HTMLImageElement | null,
  canvas: HTMLCanvasElement | null,
  cameraStream?: MediaStream | null,
  streamDims?: StreamDimensions | null
): VideoRect {
  if (!canvas) {
    return { left: 0, top: 0, width: 0, height: 0 };
  }

  const canvasWidth = canvas.clientWidth;
  const canvasHeight = canvas.clientHeight;

  if (!canvasWidth || !canvasHeight) {
    return { left: 0, top: 0, width: 0, height: 0 };
  }

  // Determine intrinsic aspect ratio of the video/MJPEG stream
  let streamWidth = 0;
  let streamHeight = 0;

  if (video && 'videoWidth' in video && video.videoWidth > 0 && video.videoHeight > 0) {
    streamWidth = video.videoWidth;
    streamHeight = video.videoHeight;
  } else if (video && 'naturalWidth' in video && video.naturalWidth > 0 && video.naturalHeight > 0) {
    streamWidth = video.naturalWidth;
    streamHeight = video.naturalHeight;
  } else if (streamDims && streamDims.width > 0 && streamDims.height > 0) {
    streamWidth = streamDims.width;
    streamHeight = streamDims.height;
  } else if (cameraStream) {
    const track = cameraStream.getVideoTracks()[0];
    if (track) {
      const settings = track.getSettings();
      if (settings.width && settings.height && settings.height > 0) {
        streamWidth = settings.width;
        streamHeight = settings.height;
      }
    }
  }

  // Fallback to 16:9 if stream metadata is not available yet
  if (!streamWidth || !streamHeight) {
    streamWidth = 16;
    streamHeight = 9;
  }

  const videoAspect = streamWidth / streamHeight;
  const canvasAspect = canvasWidth / canvasHeight;

  let width = canvasWidth;
  let height = canvasHeight;
  let left = 0;
  let top = 0;

  if (canvasAspect > videoAspect) {
    // Canvas container is wider than video stream -> Pillarboxed (black bars left & right)
    height = canvasHeight;
    width = canvasHeight * videoAspect;
    left = (canvasWidth - width) / 2;
    top = 0;
  } else {
    // Canvas container is taller than video stream -> Letterboxed (black bars top & bottom)
    width = canvasWidth;
    height = canvasWidth / videoAspect;
    left = 0;
    top = (canvasHeight - height) / 2;
  }

  return { left, top, width, height };
}

/**
 * Legacy compatibility wrapper matching getDisplayedVideoRect.
 */
export function getRenderedVideoBounds(
  video: HTMLVideoElement | HTMLImageElement | null,
  containerWidth: number,
  containerHeight: number,
  cameraStream?: MediaStream | null,
  streamDims?: StreamDimensions | null
): RenderBounds {
  const dummyCanvas = { clientWidth: containerWidth, clientHeight: containerHeight } as HTMLCanvasElement;
  const rect = getDisplayedVideoRect(video, dummyCanvas, cameraStream, streamDims);
  return {
    renderedWidth: rect.width,
    renderedHeight: rect.height,
    offsetX: rect.left,
    offsetY: rect.top,
    elementWidth: containerWidth,
    elementHeight: containerHeight,
  };
}

/**
 * Transforms normalized video coordinates (0..1, 0..1) relative to the visible video image
 * into canvas pixel coordinates (x, y).
 */
export function normalizedToCanvasCoords(
  normX: number,
  normY: number,
  bounds: RenderBounds | VideoRect
): { x: number; y: number } {
  const clampedX = Math.max(0, Math.min(1, normX));
  const clampedY = Math.max(0, Math.min(1, normY));

  const left = 'left' in bounds ? bounds.left : bounds.offsetX;
  const top = 'top' in bounds ? bounds.top : bounds.offsetY;
  const width = 'width' in bounds ? bounds.width : bounds.renderedWidth;
  const height = 'height' in bounds ? bounds.height : bounds.renderedHeight;

  return {
    x: left + clampedX * width,
    y: top + clampedY * height,
  };
}

/**
 * Transforms canvas mouse click pixel coordinates (clientX, clientY)
 * into normalized coordinates (0..1, 0..1) strictly clamped to the visible video image frame.
 */
export function canvasToNormalizedCoords(
  clientX: number,
  clientY: number,
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement | HTMLImageElement | null,
  cameraStream?: MediaStream | null,
  streamDims?: StreamDimensions | null
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return { x: 0, y: 0 };

  const videoRect = getDisplayedVideoRect(video, canvas, cameraStream, streamDims);
  if (!videoRect.width || !videoRect.height) return { x: 0, y: 0 };

  const mouseX = clientX - rect.left;
  const mouseY = clientY - rect.top;

  const normX = (mouseX - videoRect.left) / videoRect.width;
  const normY = (mouseY - videoRect.top) / videoRect.height;

  // Strictly clamp BOTH X and Y dragging to [0, 1] relative to the actual video boundary!
  return {
    x: Math.max(0, Math.min(1, normX)),
    y: Math.max(0, Math.min(1, normY)),
  };
}
