"use client";

import { useState } from "react";

import type { AdminLang } from "@/lib/admin-lang";
import type { ShowroomSettingsMessages } from "@/lib/admin-messages/showroom-settings.en";
import type { ShowroomBlock } from "@/lib/page-content";
import type { ShowroomHanging } from "@/lib/showroom-choices";
import { SHOWROOM_CSS } from "@/lib/showroom-css";
import type { ShowroomRoomData } from "@/server/showroom-works";

import { ShowroomArrange } from "../inline-edit/showroom-arrange";
import { SHOWROOM_PANEL_CSS } from "../inline-edit/showroom-panel-css";
import { ShowroomRoom } from "../showroom-room";

const NO_PRICES = {};

/**
 * A showroom's room opened from its settings in the page builder (D1068), to hang its works by hand: the room the site opens, in the
 * look and with the works the settings choose now (`data`, asked of the server as the page would hang them), and over it one panel with
 * the arranging tool the live site's Customise has (`ShowroomArrange`). It sells nothing and links nowhere.
 *
 * Nothing is kept here: *Done*, the room's own Leave and Escape hand the hanging to the settings, which keep it in the page's draft
 * until the page is saved; *Cancel* leaves it as it was. Fetched on the press of *Arrange on the walls*, with Three.js as the room
 * opens, so the builder's own scripts carry none of it.
 */
export function ShowroomArrangeRoom({
  block,
  data,
  words,
  lang,
  onDone,
  onCancel,
  onFailed,
}: {
  block: ShowroomBlock;
  data: ShowroomRoomData;
  words: ShowroomSettingsMessages["hang"];
  lang: AdminLang;
  /** The works as they now hang by hand; null: the room hangs them. */
  onDone: (hang: ShowroomHanging | null) => void;
  onCancel: () => void;
  /** The room could not open here (no 3D in this browser, or its pictures could not be read). */
  onFailed: () => void;
}) {
  const [hang, setHang] = useState<ShowroomHanging | null>(block.hang ?? null);
  return (
    <>
      <style href="kf-showroom" precedence="medium">
        {SHOWROOM_CSS}
      </style>
      <style href="kf-showroom-customise" precedence="medium">
        {SHOWROOM_PANEL_CSS}
      </style>
      <ShowroomRoom
        open
        start={null}
        works={data.works}
        prices={NO_PRICES}
        look={block.look}
        sideCm={block.sideCm}
        hang={block.hang}
        name={data.name}
        line={block.title.trim()}
        words={data.words}
        shop={null}
        facts={null}
        sticker={null}
        track={null}
        edit={null}
        customise={false}
        onShown={() => {}}
        // A room the browser took the graphics memory from was open: what was hung in it is kept.
        onClose={(why) => (why === "no3d" || why === "failed" ? onFailed() : onDone(hang))}
        tool={(scene, onPanel) => (
          <aside ref={onPanel} lang={lang} className="kfsc kfs-glass" aria-label={words.open} data-showroom-panel="" data-showroom-arrange-room="">
            <div className="kfsc-head">
              <h2>{words.open}</h2>
            </div>
            <div className="kfsc-body">
              <ShowroomArrange scene={scene} hang={hang} inGroups={block.look?.hanging === "groups"} words={words} onHang={setHang} />
            </div>
            <div className="kfsc-foot">
              <button type="button" className="kfsc-btn" data-act="cancel" onClick={onCancel}>
                {words.cancel}
              </button>
              <button type="button" className="kfsc-btn" data-main="" data-act="done" onClick={() => onDone(hang)}>
                {words.done}
              </button>
            </div>
          </aside>
        )}
      />
    </>
  );
}
