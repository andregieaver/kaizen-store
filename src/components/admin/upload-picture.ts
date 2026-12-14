/**
 * The upload of one picture from the browser (D213), apart from the buttons that offer it (`image-upload.tsx`, which brings the media
 * library, the picture maker and Canva): a part that only uploads, like the quick product form (D941), loads this alone.
 */
export type Upload = (data: FormData) => Promise<{ ok: true; url: string; thumbnailUrl?: string } | { ok: false; problem: string }>;

/** `thumbnailUrl` is the 480 px copy's address, where the upload said it (a product's picture keeps it, D941's quick form). */
export type Uploaded = { url: string; width: number; height: number; thumbnailUrl?: string };

/** What compressing saved (D213): the file's size as chosen and as uploaded. */
export type Saving = { before: number; after: number };

/**
 * Compresses a picture in the browser (1600 px, with an 800 px copy for a picture wider than that and a 480 px thumbnail; the
 * smallest that still looks the same, AVIF where it is clearly smaller, D213) and uploads it; also used for a background video's
 * first picture. The compressing code is loaded when a picture is chosen, not with the screen.
 */
export async function uploadPicture(
  upload: Upload,
  file: File,
): Promise<{ ok: true; image: Uploaded; saving: Saving } | { ok: false; problem: string }> {
  const { compressPicture, extensionOf, mediumCopy } = await import("@/lib/image-compress");
  const [image, thumbnail] = await Promise.all([compressPicture(file, 1600, { avif: true }), compressPicture(file, 480)]);
  const medium = await mediumCopy(file, image);
  const data = new FormData();
  data.set("image", new File([image.blob], `picture.${extensionOf(image.type)}`, { type: image.type }));
  // Its name as it was on the owner's computer, for the media library (D88).
  data.set("name", file.name);
  data.set("thumbnail", new File([thumbnail.blob], `picture-480.${extensionOf(thumbnail.type)}`, { type: thumbnail.type }));
  if (medium) data.set("medium", new File([medium.blob], `picture-800.${extensionOf(medium.type)}`, { type: medium.type }));
  // Compressed until it was as small as it could be while it looked the same (D213).
  data.set("compressed", "1");
  const outcome = await upload(data);
  if (!outcome.ok) return outcome;
  return {
    ok: true,
    image: { url: outcome.url, width: image.width, height: image.height, ...(outcome.thumbnailUrl ? { thumbnailUrl: outcome.thumbnailUrl } : {}) },
    saving: { before: file.size, after: image.blob.size },
  };
}
