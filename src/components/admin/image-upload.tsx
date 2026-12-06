"use client";

import { useState } from "react";

import { savingWords } from "@/lib/image-quality";

import { EditInCanvaButton } from "./canva-field";
import { LibraryButton } from "./media-picker";
import { MakePictureButton, RemoveBackgroundButton, type CurrentPicture } from "./picture-maker";
import { useAdminText } from "@/components/admin/admin-text";
import { fillWords } from "@/lib/admin-fill";

import { uploadPicture, type Upload, type Uploaded } from "./upload-picture";

export { uploadPicture, type Saving, type Upload, type Uploaded } from "./upload-picture";

/**
 * Chooses a picture, shrinks it in the browser (1600 px, with an 800 px copy
 * and a 480 px thumbnail) and uploads it, as product and page pictures are. In the page
 * builder it also makes one by prompt (D283, `PictureMakerProvider`): the
 * made picture comes with its alt text as the second argument; `current` is
 * the picture the field has, which making again starts from and *Remove
 * background* (D413, `PictureEditorProvider`) works on, and `make` false
 * leaves making out where a made picture does not belong (a brand's logo).
 */
export function ImageUploadButton({
  upload,
  label,
  onUploaded,
  current,
  make = true,
}: {
  upload: Upload | null;
  label: string;
  onUploaded: (image: Uploaded, made?: { alt: string }) => void;
  current?: CurrentPicture | null;
  make?: boolean;
}) {
  const ui = useAdminText("common").ui;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const choose = async (file: File | undefined) => {
    if (!file || !upload) return;
    setBusy(true);
    setProblem(null);
    setSaved(null);
    try {
      const outcome = await uploadPicture(upload, file);
      if (outcome.ok) {
        onUploaded(outcome.image);
        setSaved(savingWords(outcome.saving.before, outcome.saving.after, ui.saved));
      } else setProblem(outcome.problem);
    } catch {
      setProblem(fillWords(ui.unreadable, { name: file.name }));
    } finally {
      setBusy(false);
    }
  };

  // A library to choose from (D88) works without uploads being set up, and so does making a picture (D283).
  const library = (
    <>
      <LibraryButton onPicked={(picture) => onUploaded({ url: picture.url, width: picture.width, height: picture.height })} />
      {make && (
        <MakePictureButton
          current={current}
          onMade={(picture) => onUploaded({ url: picture.url, width: picture.width, height: picture.height }, { alt: picture.alt })}
        />
      )}
      {/* The field's picture with its background taken away by the site's AI (D413); its description stays as it was. */}
      <RemoveBackgroundButton current={current} onEdited={(picture) => onUploaded({ url: picture.url, width: picture.width, height: picture.height })} />
      {/* The field's picture edited in the person's own Canva (D898 C2), the edited copy taking its place. */}
      <EditInCanvaButton current={current} onEdited={(picture) => onUploaded({ url: picture.url, width: picture.width, height: picture.height })} />
    </>
  );
  if (!upload) return <div className="flex flex-col gap-2"><p className="text-sm text-muted">{ui.uploadsOff}</p><div className="flex flex-wrap gap-2">{library}</div></div>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
      <label className="w-fit cursor-pointer rounded-md border border-line px-3 py-2 text-sm focus-within:outline-2">
        {busy ? ui.compressingUploading : label}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/avif"
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            void choose(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>
      {library}
      </div>
      {saved && (
        <p role="status" className="text-xs text-muted">
          {saved}, and it looks the same.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-sm text-danger-text">
          {problem}
        </p>
      )}
    </div>
  );
}
