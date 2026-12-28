export type ChildPhotoErrorCode = 'TYPE' | 'SIZE' | 'READ' | 'PROCESS';

export class ChildPhotoError extends Error {
  code: ChildPhotoErrorCode;

  constructor(code: ChildPhotoErrorCode) {
    super(code);
    this.name = 'ChildPhotoError';
    this.code = code;
  }
}

export const CHILD_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
export const MAX_CHILD_PHOTO_BYTES = 5 * 1024 * 1024;
export const CHILD_PHOTO_PIXEL_SIZE = 512;
export const MAX_CHILD_PHOTO_DATA_URL_LENGTH = 800_000;

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Validates a candidate photo before it is decoded. Returns an error code or undefined. */
export function validateChildPhotoFile(file: { type: string; size: number }): ChildPhotoErrorCode | undefined {
  if (!ALLOWED_TYPES.has(file.type)) return 'TYPE';
  if (file.size <= 0 || file.size > MAX_CHILD_PHOTO_BYTES) return 'SIZE';
  return undefined;
}

/** Validates a stored/imported photo data URL. */
export function isValidChildPhotoDataUrl(value: string): boolean {
  return (
    value.length <= MAX_CHILD_PHOTO_DATA_URL_LENGTH &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new ChildPhotoError('PROCESS'));
    image.src = src;
  });
}

/**
 * Reads, centre-crops and downscales a photo to a square JPEG data URL so profiles stay
 * lightweight in IndexedDB and JSON backups.
 */
export async function fileToChildPhotoDataUrl(file: File): Promise<string> {
  const validation = validateChildPhotoFile(file);
  if (validation) throw new ChildPhotoError(validation);

  let objectUrl: string | undefined;
  try {
    objectUrl = URL.createObjectURL(file);
  } catch {
    throw new ChildPhotoError('READ');
  }

  try {
    const image = await loadImage(objectUrl);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) throw new ChildPhotoError('PROCESS');

    const side = Math.min(width, height);
    const sourceX = (width - side) / 2;
    const sourceY = (height - side) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = CHILD_PHOTO_PIXEL_SIZE;
    canvas.height = CHILD_PHOTO_PIXEL_SIZE;
    const context = canvas.getContext('2d');
    if (!context) throw new ChildPhotoError('PROCESS');
    context.drawImage(
      image,
      sourceX,
      sourceY,
      side,
      side,
      0,
      0,
      CHILD_PHOTO_PIXEL_SIZE,
      CHILD_PHOTO_PIXEL_SIZE,
    );
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    if (!isValidChildPhotoDataUrl(dataUrl)) throw new ChildPhotoError('PROCESS');
    return dataUrl;
  } catch (error) {
    if (error instanceof ChildPhotoError) throw error;
    throw new ChildPhotoError('PROCESS');
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}
