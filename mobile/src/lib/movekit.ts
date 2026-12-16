// MoveKit 3D exercise animations (https://movekit.com).
// These are MoveKit's watermarked preview clips, licensed for development, staging and evaluation only.
// Before real users see the app: buy the clips, upload them with the same names (<slug>/video.mp4, <slug>/poster-thumb.webp)
// to your own storage, and point MOVEKIT_MEDIA_BASE there. Nothing else needs to change.
export const MOVEKIT_MEDIA_BASE = "https://previews.movekit.com/exercises";

export const movekitVideo = (slug: string) => `${MOVEKIT_MEDIA_BASE}/${slug}/video.mp4`;
export const movekitPoster = (slug: string) => `${MOVEKIT_MEDIA_BASE}/${slug}/poster-thumb.webp`;
