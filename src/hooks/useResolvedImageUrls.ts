import { useEffect, useMemo, useState } from 'react';
import { IMAGE_URL_SCHEME, getImage } from '../utils/imageStore';

const IMAGE_ID_REGEX = /zerobox-img:\/\/([A-Za-z0-9_-]+)/g;
export type ImageUrlMap = ReadonlyMap<string, string | null>;

/**
 * Resolves `zerobox-img://` ids in Markdown to object URLs. Every URL created for an id set is
 * revoked when the set changes or the component unmounts.
 */
export function useResolvedImageUrls(content: string, profileId: string): ImageUrlMap {
  const idsKey = useMemo(() => {
    if (!content.includes(IMAGE_URL_SCHEME)) return '';
    return Array.from(new Set(Array.from(content.matchAll(IMAGE_ID_REGEX), (m) => m[1]))).sort().join(',');
  }, [content]);
  const [urls, setUrls] = useState<ImageUrlMap>(() => new Map());

  useEffect(() => {
    if (!idsKey) {
      setUrls((prev) => (prev.size === 0 ? prev : new Map()));
      return;
    }
    let cancelled = false;
    const created: string[] = [];
    (async () => {
      const next = new Map<string, string | null>();
      for (const id of idsKey.split(',')) {
        try {
          const blob = await getImage(profileId, id);
          if (cancelled) return;
          if (blob) {
            const url = URL.createObjectURL(blob);
            created.push(url);
            next.set(id, url);
          } else {
            next.set(id, null);
          }
        } catch {
          if (cancelled) return;
          next.set(id, null);
        }
      }
      if (!cancelled) setUrls(next);
    })();
    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [idsKey, profileId]);

  return urls;
}
