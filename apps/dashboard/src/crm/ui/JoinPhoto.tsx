/**
 * R-950: the photo of her face a person chose to add on the gym's join-online page, round, beside the name on the
 * "Joined online" request (supabase 0148: only this gym's owner or staff, only that request, only for 30 days after
 * she sent it). No photo, an older server, no internet, the demo gym: nothing shows, and nothing is said.
 */
import { useEffect, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { call } from '../shop/api';
import { color } from './kit';

/** A small JPEG as the server keeps it (base64, no "data:" prefix); anything else is not shown. */
export function joinPhotoSrc(answer: unknown): string | null {
  const photo = answer && typeof answer === 'object' ? (answer as { photo?: unknown }).photo : null;
  if (typeof photo !== 'string' || photo.length < 100 || photo.length > 80000 || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo)) return null;
  return `data:image/jpeg;base64,${photo}`;
}

/**
 * F453: whether the join photo may become the add-member form's photo. Only while the form has no photo and the
 * desk has not taken or removed one, so a late answer never replaces the desk's own photo. PURE.
 */
export function joinPhotoTakes(formHasPhoto: boolean, deskTouchedRow: boolean): boolean {
  return !formHasPhoto && !deskTouchedRow;
}

/** F453: the join photo (a `joinPhotoSrc` address) as the JPEG the desk save sends. */
export function joinPhotoBlob(src: string): Blob {
  const b64 = src.slice(src.indexOf(',') + 1);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: 'image/jpeg' });
}

export function JoinPhoto({ enquiryId, size = 44 }: { enquiryId: string; size?: number }) {
  const { session } = useAuth();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    setSrc(null);
    if (!key || !enquiryId) return;
    let live = true;
    call<unknown>('owner_join_photo', { p_key: key, p_enquiry: enquiryId })
      .then((a) => {
        if (live) setSrc(joinPhotoSrc(a));
      })
      .catch((e: unknown) => {
        // Quiet on screen (a photo is extra), logged for us: an older server (no 0148) or no internet.
        console.warn('[join-photo] not shown', e instanceof Error ? e.message : e);
      });
    return () => {
      live = false;
    };
  }, [key, enquiryId]);
  if (!src) return null;
  return (
    <img
      data-testid="join-photo"
      src={src}
      alt="Photo added when joining online"
      width={size}
      height={size}
      style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flex: 'none', border: `1px solid ${color.border}` }}
    />
  );
}
