import { describe, expect, it } from 'vitest';

import {
  CHILD_PHOTO_PIXEL_SIZE,
  isValidChildPhotoDataUrl,
  validateChildPhotoFile,
} from '@/utils/image';

describe('child photo validation', () => {
  it('accepts supported image types up to 5 MB', () => {
    expect(validateChildPhotoFile({ type: 'image/jpeg', size: 1024 })).toBeUndefined();
    expect(validateChildPhotoFile({ type: 'image/png', size: 1024 })).toBeUndefined();
    expect(validateChildPhotoFile({ type: 'image/webp', size: 1024 })).toBeUndefined();
    expect(CHILD_PHOTO_PIXEL_SIZE).toBe(512);
  });

  it('rejects unsupported types, empty files and oversized files', () => {
    expect(validateChildPhotoFile({ type: 'image/gif', size: 1024 })).toBe('TYPE');
    expect(validateChildPhotoFile({ type: 'application/pdf', size: 1024 })).toBe('TYPE');
    expect(validateChildPhotoFile({ type: 'image/jpeg', size: 0 })).toBe('SIZE');
    expect(validateChildPhotoFile({ type: 'image/jpeg', size: 5 * 1024 * 1024 + 1 })).toBe('SIZE');
  });

  it('accepts only bounded base64 image data URLs', () => {
    expect(isValidChildPhotoDataUrl('data:image/jpeg;base64,/9j/4AAQ==')).toBe(true);
    expect(isValidChildPhotoDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isValidChildPhotoDataUrl('https://example.com/photo.jpg')).toBe(false);
    expect(isValidChildPhotoDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isValidChildPhotoDataUrl(`data:image/jpeg;base64,${'A'.repeat(800_001)}`)).toBe(false);
  });
});
