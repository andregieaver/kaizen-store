"use client";

import { useEffect, useEffectEvent, useRef, useState, type ComponentType, type CSSProperties } from "react";

import { fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { ShowroomSettingsMessages } from "@/lib/admin-messages/showroom-settings.en";
import { localInstant } from "@/lib/follow-ups";
import type { ShowroomBlock } from "@/lib/page-content";
import { wallClock } from "@/lib/page-schedules";
import {
  SHOWROOM_AS_IT_COMES,
  SHOWROOM_GLASS,
  SHOWROOM_GLASS_BY_ROOM,
  SHOWROOM_LAMPS,
  SHOWROOM_ONE_ROOM_MAX,
  SHOWROOM_ROOMS,
  STILL_FLOORS,
  STILL_WALLS,
  blindsHang,
  hasCornerWindow,
  hasWindowWall,
  photographedOutside,
  hungAnew,
  withBlinds,
  showroomRoomOf,
  sideChosen,
  startFrom,
  stillOf,
  withGlass,
  type LetGo,
  type ShowroomRoomKey,
} from "@/lib/showroom";
import {
  SHOWROOM_BENCHES,
  SHOWROOM_CANVAS_EDGES,
  SHOWROOM_CEILINGS,
  SHOWROOM_FLOORS,
  SHOWROOM_FRAMES,
  SHOWROOM_HANGINGS,
  SHOWROOM_MOODS,
  SHOWROOM_PASSAGES,
  SHOWROOM_PLAQUES,
  SHOWROOM_ROOFS,
  SHOWROOM_OUTSIDE_USUAL,
  SHOWROOM_OUTSIDES,
  SHOWROOM_SEASONS,
  SHOWROOM_SIDE_CM,
  SHOWROOM_SKYLIGHTS,
  SHOWROOM_SORTS,
  SHOWROOM_STICKER_MAX,
  SHOWROOM_STICKER_RED,
  SHOWROOM_SURFACES,
  SHOWROOM_TEXT_MAX,
  SHOWROOM_TINTS,
  SHOWROOM_WALLS,
  SHOWROOM_WORKS_MAX,
  type ShowroomHangingName,
  type ShowroomLook,
  type ShowroomSort,
} from "@/lib/showroom-choices";
import type { Term } from "@/lib/taxonomy";
import type { ShowroomRoomData } from "@/server/showroom-works";

import { useAdminLang, useAdminText } from "./admin-text";
import { Choices, ColorField, NumberField, TextField } from "./block-fields";
import { Check } from "./check-field";
import { TermChecks } from "./lazy/builder-fields";
import type { GridContext } from "./page-builder";
import { PixelRange } from "./pixel-range";
import type { ShowroomArrangeRoom } from "./showroom-arrange-room";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { Field, Select, TextInput } from "./ui/field";

type Look = ShowroomLook;
type Words = ShowroomSettingsMessages;
type LoadWords = GridContext["showroomWords"];
/** The room being opened to hang the works by hand (D1068), open with what the server read for it, or the note that it could not. */
type Arranging = "opening" | "nothing" | "failed" | { Room: ComponentType<Parameters<typeof ShowroomArrangeRoom>[0]>; data: ShowroomRoomData } | null;

/**
 * The settings' words (`showroom-settings.{en,nb}.ts`), asked of the editor's own words action once per language and page load, when a
 * showroom's settings first open: they ride with no page and no other panel. A refusal or a failure is asked again at the next open.
 */
const asked = new Map<AdminLang, Promise<Words | null>>();
const came = new Map<AdminLang, Words>();

/** The words as already here, so settings drawn on their own (a unit test's `renderToStaticMarkup()`) read them at once. */
export function settleShowroomWords(lang: AdminLang, words: Words): void {
  came.set(lang, words);
}

/** The words; null while they are on their way; false where there are none to read (nothing to ask, a refusal, an editor a showroom cannot be in). */
function useShowroomWords(load: LoadWords): Words | null | false {
  const lang = useAdminLang();
  const [got, setGot] = useState<{ lang: AdminLang; words: Words | null } | null>(null);
  useEffect(() => {
    if (!load || came.has(lang)) return;
    let live = true;
    let ask = asked.get(lang);
    if (!ask) {
      ask = load("showroom").then(
        (answer) => answer?.showroomSettings ?? null,
        () => null,
      );
      asked.set(lang, ask);
      void ask.then((words) => {
        if (words) came.set(lang, words);
        else asked.delete(lang);
      });
    }
    void ask.then((words) => {
      if (live) setGot({ lang, words });
    });
    return () => {
      live = false;
    };
  }, [lang, load]);
  const here = came.get(lang);
  if (here) return here;
  if (!load) return false;
  return got?.lang === lang ? (got.words ?? false) : null;
}

/** A kept moment as a `datetime-local` field shows it, on the store's clock (D786); empty for none. */
function clockText(moment: string | undefined, timeZone: string): string {
  if (!moment || Number.isNaN(Date.parse(moment))) return "";
  const { day, time } = wallClock(moment, timeZone);
  return `${day}T${time}`;
}

/** What a `datetime-local` field holds, read on the store's clock, as the moment that is kept; none for an empty or unfinished one. */
function clockMoment(text: string, timeZone: string): string | undefined {
  const at = localInstant(text, timeZone);
  return at === null ? undefined : new Date(at).toISOString();
}

/**
 * A showroom's settings (D1047). For Homer: which works hang (the store's categories and tags, none for all of them), one of three rooms,
 * and the heading and words on the page. For Lisa, under *Customise*: the order and number of works, when a second room opens, the light,
 * the walls, the ceiling and the floor (each its material, its own colour, its shine and its grain; a mirror its tint), the frames, what a
 * work is seen through, how large a work hangs, each lamp's dimmer and colour, the glow and the camera's lens, the glass in the roof, and
 * the windows on a garden outside with its season and the window wall's blinds (D1069). A key is kept only where it
 * differs from the room as it comes, so a showroom nobody customised stays the three words it started as. On Kaizena Flow's own pages the
 * store and the market are chosen first, as a product grid's are. Under *Selling*: the sticker a sold work gets, on unless switched off,
 * and its words (D1052); and on a store's own pages the times the works can be bought between (D1053), typed on the store's clock, which
 * need a category or a tag chosen: a room of every product would close the whole store. There too, the switch that sells the works by
 * auction and, once on, how bidding works: hidden limits as it comes, or open bidding (D1062).
 *
 * *Arrange on the walls* (D1068) opens the room itself, where each work is dragged to its place and pulled to its size
 * (`showroom-arrange-room.tsx`, fetched on that press); what is hung there is kept in the page's draft with the rest, and *Hang them all
 * evenly again* gives the hanging back to the room. Offered where the room would open: the account has the extension, a store is chosen.
 */
export function ShowroomFields({ block, grid, onChange }: { block: ShowroomBlock; grid: GridContext; onChange: (patch: Partial<ShowroomBlock>) => void }) {
  const w = useShowroomWords(grid.showroomWords);
  const bw = useAdminText("builder");
  // Where there are no words to read (a sandbox, a theme's workspace: a showroom cannot be added there; a refusal) the settings say what it is.
  if (w === false) return <EmptyState compact title={bw.blockNames.showroom}>{bw.emptyBlock.showroom}</EmptyState>;
  if (!w) return null;
  return <Fields key={block.id} block={block} grid={grid} w={w} onChange={onChange} />;
}

/** The places given by hand that the last choice of a hanging let go of (`hungAnew()`), by showroom: its settings may be closed and opened again before the page is saved. */
const LET_GO = new Map<string, LetGo | null>();

function Fields({ block, grid, w, onChange }: { block: ShowroomBlock; grid: GridContext; w: Words; onChange: (patch: Partial<ShowroomBlock>) => void }) {
  const gw = useAdminText("builder").grid;
  const own = grid.owner !== null;
  const store = own ? undefined : grid.stores.find((s) => s.id === block.from?.storeId);
  const storeId = grid.owner ?? block.from?.storeId ?? null;
  const [storeTerms, setStoreTerms] = useState<{ storeId: string; terms: Term[] } | null>(null);
  const loadTerms = useEffectEvent((forStore: string) => {
    void grid.actions.gridTerms(forStore).then((terms) => setStoreTerms({ storeId: forStore, terms }));
  });
  useEffect(() => {
    if (storeId) loadTerms(storeId);
  }, [storeId]);
  const terms = storeId && storeTerms?.storeId === storeId ? storeTerms.terms : [];
  const lang = useAdminLang();
  const [arranging, setArranging] = useState<Arranging>(null);
  const arrange = async () => {
    setArranging("opening");
    try {
      // The builder's grid preview, asked with the showroom itself, answers its room too (`showroomRoomData()`).
      const [made, answer] = await Promise.all([import("./showroom-arrange-room"), grid.actions.gridPreview(block, grid.pageId)]);
      const data = "problem" in answer ? undefined : answer.room;
      // No room: nothing hangs in it (no product with a picture is chosen).
      setArranging(data ? { Room: made.ShowroomArrangeRoom, data } : "nothing");
    } catch {
      setArranging("failed");
    }
  };
  // The room is a modal dialog: once it is gone, the focus goes back to the button that opened it.
  const opener = useRef<HTMLDivElement>(null);
  const roomOpen = arranging !== null && typeof arranging === "object";
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !roomOpen) opener.current?.querySelector("button")?.focus({ preventScroll: true });
    wasOpen.current = roomOpen;
  }, [roomOpen]);

  const look: Look = block.look ?? {};
  const [letGo, setLetGo] = useState(() => LET_GO.get(block.id) ?? null);
  const remember = (places: LetGo | null) => {
    LET_GO.set(block.id, places);
    setLetGo(places);
  };
  // Another way to hang the works, chosen while places given by hand would be lost by it: it waits for an answer.
  const [asked, setAsked] = useState<ShowroomHangingName | null>(null);
  /** A look with no key left is no look: the room as it comes. One that hangs the works another way hangs them all anew. */
  const wear = (next: Look) => {
    const anew = hungAnew(next, { look, hang: block.hang ?? null }, letGo);
    if (anew) remember(anew.letGo);
    setAsked(null);
    onChange({ look: Object.keys(next).length > 0 ? next : undefined, ...(anew ? { hang: anew.hang ?? undefined } : {}) });
  };
  /** Sets keys of the look; one set to undefined goes back to the room's own. */
  const setLook = (patch: Partial<Look>) => {
    const next: Record<string, unknown> = { ...look, ...patch };
    for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
    wear(next as Look);
  };
  const hangAs = (value: ShowroomHangingName) => setLook({ hanging: value === "even" ? undefined : value });
  const room = showroomRoomOf(block.look);
  const zone = own ? grid.timeZone : undefined;
  // The times hold only for a showroom of chosen works (`blockDates()`): until then they are shown but cannot be set.
  const chosenWorks = block.categories.length > 0 || block.tags.length > 0;
  const wrongOrder = block.buyFrom !== undefined && block.buyUntil !== undefined && block.buyUntil <= block.buyFrom;
  const walls = look.walls ?? "chalk";
  const ceiling = look.ceiling ?? "white";
  const floor = look.floor ?? "concrete";
  const wallPaint = STILL_WALLS[walls];
  const ceilingPaint = ceiling === "mirror" ? null : SHOWROOM_AS_IT_COMES.ceilings[ceiling];
  const floorTone = STILL_FLOORS[floor];

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">{own ? w.intro : w.platformIntro}</p>
      {/* A showroom left on a page whose account does not have the extension: the site shows its works as a grid. */}
      {own && grid.showroom !== true && <p className="rounded-md bg-sunken p-3 text-sm text-muted">{w.closed}</p>}

      {!own &&
        (grid.stores.length === 0 ? (
          <p className="text-sm text-muted">{gw.noStore}</p>
        ) : (
          <div className="flex flex-wrap gap-4">
            <Field label={gw.store}>
              {(control) => (
                <Select
                  {...control}
                  value={store?.id ?? ""}
                  onChange={(event) => {
                    const next = grid.stores.find((s) => s.id === event.target.value);
                    // Another store's categories and tags are not this one's.
                    onChange({ from: next?.markets[0] ? { storeId: next.id, market: next.markets[0].code } : undefined, categories: [], tags: [] });
                  }}
                >
                  {!store && <option value="">{gw.chooseStore}</option>}
                  {grid.stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {store && (
              <Field label={gw.market} hint={gw.marketHint}>
                {(control) => (
                  <Select {...control} value={block.from?.market ?? ""} onChange={(event) => onChange({ from: { storeId: store.id, market: event.target.value } })}>
                    {store.markets.map((m) => (
                      <option key={m.code} value={m.code}>
                        {m.code} · {m.currency}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
          </div>
        ))}

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{w.works}</p>
        <p className="text-xs text-muted">{w.worksHint}</p>
        <TermChecks terms={terms} value={{ categories: block.categories, tags: block.tags }} onChange={(ids) => onChange(ids)} />
      </div>

      <Choices
        legend={w.room}
        hint={w.roomHints[room ?? "own"]}
        options={[
          ...(Object.keys(SHOWROOM_ROOMS) as ShowroomRoomKey[]).map((key) => ({ value: key as ShowroomRoomKey | "own", label: w.rooms[key], picture: <RoomSwatch look={SHOWROOM_ROOMS[key]} /> })),
          // A room of the owner's own shows as chosen while it is one; it is made under Customise, never picked here.
          ...(room === null ? [{ value: "own" as const, label: w.rooms.own, picture: <RoomSwatch look={look} /> }] : []),
        ]}
        value={room ?? "own"}
        onChange={(key) => {
          if (key !== "own") wear(startFrom(key, block.look, block.hang));
        }}
      />

      {(own ? grid.showroom === true : store !== undefined) && (
        <div ref={opener} className="flex flex-col gap-2" data-showroom-arrange="">
          <div className="flex flex-wrap items-center gap-2">
            <Button kind="secondary" size="dense" disabled={arranging === "opening"} aria-busy={arranging === "opening" || undefined} onClick={() => void arrange()}>
              {arranging === "opening" ? w.hang.loading : w.hang.open}
            </Button>
            {block.hang && (
              <Button
                kind="quiet"
                size="dense"
                onClick={() => {
                  onChange({ hang: undefined });
                  remember(null);
                  setAsked(null);
                }}
              >
                {block.look?.hanging === "groups" ? w.hang.groups : w.hang.even}
              </Button>
            )}
          </div>
          <p className="text-xs text-muted">{block.hang ? w.hang.byHand : w.hang.openHint}</p>
          {(arranging === "failed" || arranging === "nothing") && (
            <p className="text-xs text-danger-text" role="status">
              {w.hang[arranging]}
            </p>
          )}
          {roomOpen && (
            <arranging.Room
              block={block}
              data={arranging.data}
              words={w.hang}
              lang={lang}
              onDone={(hang) => {
                onChange({ hang: hang ?? undefined });
                if (hang) remember(null);
                setAsked(null);
                setArranging(null);
              }}
              onCancel={() => setArranging(null)}
              onFailed={() => setArranging("failed")}
            />
          )}
        </div>
      )}

      <TextField label={w.title} hint={w.wordsHint} value={block.title} max={SHOWROOM_TEXT_MAX} placeholder={w.titleExample} onChange={(title) => onChange({ title })} />
      <TextField label={w.text} value={block.text} max={SHOWROOM_TEXT_MAX} placeholder={w.textExample} multiline onChange={(text) => onChange({ text })} />
      {/* The same works as a list under the door (D1077): there unless switched off, and always where the room cannot be shown. */}
      <Check label={w.list} hint={w.listHint} checked={block.list !== false} onChange={(on) => onChange({ list: on ? undefined : false })} />

      <details className="group rounded-md border border-line">
        <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">{w.selling}</summary>
        <div className="flex flex-col gap-4 border-t border-line p-3">
          <Check label={w.sticker} hint={w.stickerHint} checked={block.sticker !== false} onChange={(on) => onChange({ sticker: on ? undefined : false })} />
          {block.sticker !== false && (
            <div className="flex flex-wrap items-center gap-3">
              <TextField
                label={w.stickerText}
                hint={w.stickerTextHint}
                value={block.stickerText ?? ""}
                max={SHOWROOM_STICKER_MAX}
                placeholder={w.stickerExample}
                onChange={(text) => onChange({ stickerText: text || undefined })}
              />
              {/* The sticker as it will hang: the room's own red, data, not the admin's look. */}
              <span aria-hidden className="rounded-full px-3 py-1 text-xs font-medium" style={{ backgroundColor: SHOWROOM_STICKER_RED, color: "#fff" }}>
                {block.stickerText?.trim() || w.stickerExample}
              </span>
            </div>
          )}
          {/* Works sold as a set (D1078) are a bundle of the store's: made where products are, and offered here by itself. */}
          {own && (
            <div className="flex flex-col gap-0.5 text-sm">
              <p className="font-medium">{w.sets}</p>
              <p className="text-xs text-muted">{w.setsHint}</p>
            </div>
          )}
          {zone && (
            <fieldset className="flex flex-col gap-3" data-showroom-dates="">
              <legend className="float-left w-full text-sm font-medium">{w.dates}</legend>
              <p className="text-xs text-muted">{chosenWorks ? fillWords(w.datesHint, { zone }) : w.datesNeedWorks}</p>
              <div className="flex flex-wrap gap-4">
                {(["buyFrom", "buyUntil"] as const).map((key) => (
                  <Field key={key} label={w.dateNames[key]} problem={key === "buyUntil" && wrongOrder ? w.datesOrder : undefined}>
                    {(control) => (
                      <TextInput
                        {...control}
                        type="datetime-local"
                        disabled={!chosenWorks}
                        value={clockText(block[key], zone)}
                        onChange={(event) => onChange({ [key]: clockMoment(event.target.value, zone) })}
                      />
                    )}
                  </Field>
                ))}
              </div>
            </fieldset>
          )}
          {/* An auction (D1055, D1062): a store's own chosen works only, as the times are; off, the keys go, so a room never sold so stays as it was. */}
          {zone && (
            <div className="flex flex-col gap-3" data-showroom-auction="">
              <Check
                label={w.auction}
                hint={chosenWorks ? w.auctionHint : w.auctionNeedsWorks}
                checked={block.auction === true}
                disabled={!chosenWorks}
                onChange={(on) => onChange(on ? { auction: true } : { auction: undefined, bidding: undefined })}
              />
              {block.auction && !block.buyUntil && <p className="text-xs text-danger-text">{w.auctionNeeds}</p>}
              {block.auction && (
                <Choices
                  legend={w.bidding}
                  hint={w.biddingHints[block.bidding ?? "hidden"]}
                  options={(["hidden", "open"] as const).map((key) => ({ value: key, label: w.biddings[key] }))}
                  value={block.bidding ?? "hidden"}
                  onChange={(key) => onChange({ bidding: key === "open" ? "open" : undefined })}
                />
              )}
            </div>
          )}
        </div>
      </details>

      <details className="group rounded-md border border-line">
        <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">{w.customise}</summary>
        <div className="flex flex-col gap-5 border-t border-line p-3">
          <div className="flex flex-wrap items-end gap-4">
            <Field label={gw.order}>
              {(control) => (
                <Select {...control} value={block.sort} onChange={(event) => onChange({ sort: event.target.value as ShowroomSort })}>
                  {SHOWROOM_SORTS.map((sort) => (
                    <option key={sort} value={sort}>
                      {gw.sorts[sort]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <NumberField label={gw.howMany} value={block.limit} min={1} max={SHOWROOM_WORKS_MAX} onChange={(limit) => onChange({ limit })} />
          </div>
          <p className="-mt-3 text-xs text-muted">
            {fillWords(gw.atMost, { max: SHOWROOM_WORKS_MAX })}. {fillWords(w.howManyHint, { one: SHOWROOM_ONE_ROOM_MAX[look.hanging ?? "even"] })}
          </p>
          <Choices
            legend={w.passage}
            hint={w.passageHint}
            options={(["auto", ...SHOWROOM_PASSAGES] as const).map((value) => ({ value, label: w.passages[value] }))}
            value={look.passage ?? "auto"}
            onChange={(value) => setLook({ passage: value === "auto" ? undefined : value })}
          />
          {/* Works whose products have no size (D1080): as large as suits the walls, unless the owner says how large they all are. */}
          <Choices
            legend={w.unsized}
            hint={w.unsizedHint}
            options={(["auto", "own"] as const).map((value) => ({ value, label: w.unsizedSizes[value] }))}
            value={block.sideCm === undefined ? "auto" : "own"}
            onChange={(value) => onChange(sideChosen(value, block))}
          />
          {block.sideCm !== undefined && (
            <NumberField label={w.side} value={block.sideCm} min={SHOWROOM_SIDE_CM.min} max={SHOWROOM_SIDE_CM.max} unit="cm" onChange={(side) => onChange({ sideCm: side })} />
          )}

          <Choices
            legend={w.light}
            options={SHOWROOM_MOODS.map((value) => ({ value, label: w.moods[value] }))}
            value={look.mood ?? "daylight"}
            onChange={(value) => setLook({ mood: value === "daylight" ? undefined : value })}
          />
          {/* The photoreal look (D1080): what it is, else when its light is worked out. */}
          <Check
            label={w.photo}
            hint={w.photoNotes[look.photo ? "publish" : "off"]}
            checked={look.photo === true}
            onChange={(on) => setLook({ photo: on ? true : undefined })}
          />
          {/* Only the photoreal look draws it, so it is offered with that. */}
          {look.photo && (
            <Choices legend={w.bench} hint={w.benchHint} options={SHOWROOM_BENCHES.map((value) => ({ value, label: w.benches[value] }))} value={look.bench ?? "none"} onChange={(value) => setLook({ bench: value === "none" ? undefined : value })} />
          )}

          <Choices
            legend={w.walls}
            options={SHOWROOM_WALLS.map((value) => ({ value, label: w.wallKinds[value], picture: <Dot colour={STILL_WALLS[value]} /> }))}
            value={walls}
            // A paint is a colour to start from: choosing one takes the owner's own colour away.
            onChange={(value) => setLook({ walls: value === "chalk" ? undefined : value, wallColour: undefined })}
          />
          <ColorField
            label={fillWords(w.ownColour, { part: w.walls })}
            value={look.wallColour ?? wallPaint}
            onChange={(colour) => setLook({ wallColour: colour === wallPaint ? undefined : colour })}
          />
          <Share label={fillWords(w.shine, { part: w.walls })} value={look.wallShine} usual={SHOWROOM_AS_IT_COMES.wall.shine} onChange={(wallShine) => setLook({ wallShine })} />
          <Share label={fillWords(w.grain, { part: w.walls })} value={look.wallGrain} usual={SHOWROOM_AS_IT_COMES.wall.grain} onChange={(wallGrain) => setLook({ wallGrain })} />
          {/* What the walls have been through, down to none as if painted this morning: the photoreal look alone shows it. */}
          {look.photo ? <Share label={w.worn} value={look.worn} usual={SHOWROOM_AS_IT_COMES.worn} onChange={(worn) => setLook({ worn })} /> : null}
          {/* The service door, the beam and the small things a real gallery has: that look alone draws them. */}
          {look.photo ? <Check label={w.building} hint={w.buildingHint} checked={look.building !== false} onChange={(on) => setLook({ building: on ? undefined : false })} /> : null}

          <Choices
            legend={w.ceiling}
            options={SHOWROOM_CEILINGS.map((value) => ({ value, label: w.ceilings[value] }))}
            value={ceiling}
            onChange={(value) => setLook({ ceiling: value === "white" ? undefined : value, ceilingColour: undefined })}
          />
          {ceilingPaint ? (
            <>
              <ColorField
                label={fillWords(w.ownColour, { part: w.ceiling })}
                value={look.ceilingColour ?? ceilingPaint}
                onChange={(colour) => setLook({ ceilingColour: colour === ceilingPaint ? undefined : colour })}
              />
              <Share label={fillWords(w.shine, { part: w.ceiling })} value={look.ceilingShine} usual={SHOWROOM_AS_IT_COMES.ceiling.shine} onChange={(ceilingShine) => setLook({ ceilingShine })} />
              <Share label={fillWords(w.grain, { part: w.ceiling })} value={look.ceilingGrain} usual={SHOWROOM_AS_IT_COMES.ceiling.grain} onChange={(ceilingGrain) => setLook({ ceilingGrain })} />
            </>
          ) : (
            <Choices
              legend={w.tint}
              options={SHOWROOM_TINTS.map((value) => ({ value, label: w.tints[value] }))}
              value={look.ceilingTint ?? "clear"}
              onChange={(value) => setLook({ ceilingTint: value === "clear" ? undefined : value })}
            />
          )}
          <Choices legend={w.skylight} options={SHOWROOM_SKYLIGHTS.map((value) => ({ value, label: w.skylights[value] }))} value={look.skylight ?? "clear"} onChange={(value) => setLook({ skylight: value === "clear" ? undefined : value })} />
          <Choices legend={w.roof} options={SHOWROOM_ROOFS.map((value) => ({ value, label: w.roofs[value] }))} value={look.roof ?? "large"} onChange={(value) => setLook({ roof: value === "large" ? undefined : value })} />

          <Choices
            legend={w.floor}
            options={SHOWROOM_FLOORS.map((value) => ({ value, label: w.floors[value], picture: <Dot colour={STILL_FLOORS[value]} /> }))}
            value={floor}
            // A floor comes with its own shine: another floor starts from its own again.
            onChange={(value) => setLook({ floor: value === "concrete" ? undefined : value, floorColour: undefined, floorShine: undefined })}
          />
          {floor === "mirror" ? (
            <Choices
              legend={w.tint}
              options={SHOWROOM_TINTS.map((value) => ({ value, label: w.tints[value] }))}
              value={look.floorTint ?? "clear"}
              onChange={(value) => setLook({ floorTint: value === "clear" ? undefined : value })}
            />
          ) : (
            <>
              <ColorField
                label={fillWords(w.ownColour, { part: w.floor })}
                value={look.floorColour ?? floorTone}
                onChange={(colour) => setLook({ floorColour: colour === floorTone ? undefined : colour })}
              />
              <Share label={fillWords(w.shine, { part: w.floor })} value={look.floorShine} usual={SHOWROOM_AS_IT_COMES.floorShine[floor]} onChange={(floorShine) => setLook({ floorShine })} />
              <Share label={fillWords(w.grain, { part: w.floor })} value={look.floorGrain} usual={SHOWROOM_AS_IT_COMES.floorGrain} onChange={(floorGrain) => setLook({ floorGrain })} />
            </>
          )}

          <Choices
            legend={w.frames}
            hint={look.frames === "suited" ? w.framesHint : undefined}
            options={SHOWROOM_FRAMES.map((value) => ({ value, label: w.frameKinds[value] }))}
            value={look.frames ?? "black"}
            onChange={(value) => setLook({ frames: value === "black" ? undefined : value })}
          />
          {/* A canvas without a frame has no glass to choose (D1074). */}
          {look.frames !== "canvas" && (
            <Choices
              legend={w.surface}
              hint={w.surfaceHint}
              options={SHOWROOM_SURFACES.map((value) => ({ value, label: w.surfaces[value] }))}
              value={look.surface ?? "suits"}
              onChange={(value) => setLook({ surface: value === "suits" ? undefined : value })}
            />
          )}
          {/* The sides of a canvas (D1076). Always offered: a product that comes unframed hangs as one in any room, and the builder does not know the works. */}
          <Choices
            legend={w.canvasEdge}
            hint={w.canvasEdgeHint}
            options={SHOWROOM_CANVAS_EDGES.map((value) => ({ value, label: w.canvasEdges[value] }))}
            value={look.canvasEdge ?? "picture"}
            onChange={(value) => setLook({ canvasEdge: value === "picture" ? undefined : value })}
          />
          {/* How the room hangs them (D1080). In groups every plaque hangs under its work, so there is no place left to choose for it. */}
          <Choices
            legend={w.hanging}
            hint={[w.hangingHints[look.hanging ?? "even"], ...(letGo ? [w.hangingBack] : [])].join(" ")}
            options={SHOWROOM_HANGINGS.map((value) => ({ value, label: w.hangingNames[value] }))}
            value={asked ?? look.hanging ?? "even"}
            onChange={(value) => (value === (look.hanging ?? "even") ? setAsked(null) : block.hang ? setAsked(value) : hangAs(value))}
          />
          {asked && (
            <div role="alert" className="-mt-2 flex flex-col items-start gap-2 rounded-md bg-sunken p-3 text-sm">
              <p>{w.hangingAsk}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="dense" onClick={() => hangAs(asked)}>
                  {w.hangingAnew}
                </Button>
                <Button kind="quiet" size="dense" onClick={() => setAsked(null)}>
                  {w.hangingKeep}
                </Button>
              </div>
            </div>
          )}
          {/* Where the plaques hang (D1077): under the works, those that belong together can hang close. */}
          {look.hanging !== "groups" && (
            <Choices
              legend={w.plaques}
              hint={w.plaquesHint}
              options={SHOWROOM_PLAQUES.map((value) => ({ value, label: w.plaqueNames[value] }))}
              value={look.plaques ?? "beside"}
              onChange={(value) => setLook({ plaques: value === "beside" ? undefined : value })}
            />
          )}

          <fieldset className="flex flex-col gap-4">
            <legend className="float-left mb-2 w-full text-sm font-medium">{w.lamps}</legend>
            {SHOWROOM_LAMPS.map((lamp) => {
              const colourKey = `${lamp}Colour` as const;
              return (
                <div key={lamp} className="flex flex-col gap-3 rounded-md bg-sunken p-3">
                  <Share label={fillWords(w.dimmer, { lamp: w.lampNames[lamp] })} value={look[lamp]} usual={SHOWROOM_AS_IT_COMES.lamps[lamp]} onChange={(level) => setLook({ [lamp]: level })} />
                  <ColorField
                    label={fillWords(w.lampColour, { lamp: w.lampNames[lamp] })}
                    value={look[colourKey] ?? SHOWROOM_AS_IT_COMES.lampColour}
                    noSwatches
                    onChange={(colour) => setLook({ [colourKey]: colour === SHOWROOM_AS_IT_COMES.lampColour ? undefined : colour })}
                  />
                </div>
              );
            })}
          </fieldset>
          <Check label={w.glow} checked={look.glow !== false} onChange={(on) => setLook({ glow: on ? undefined : false })} />
          <Check label={w.lens} checked={look.lens !== false} onChange={(on) => setLook({ lens: on ? undefined : false })} />

          {/* Glass on a garden outside (D1069): each piece by itself, and off unless switched on. */}
          <fieldset className="flex flex-col gap-4" data-showroom-windows="">
            <legend className="float-left mb-2 w-full text-sm font-medium">{w.windows}</legend>
            <p className="-mt-2 text-xs text-muted">{w.windowsHint}</p>
            {/* Each room's own glass (D1070). The builder does not know how many works will hang, so the second room's is always offered. */}
            {SHOWROOM_GLASS_BY_ROOM.map((glasses, n) => (
              <fieldset key={glasses[0]} className="flex flex-col gap-3" data-showroom-glass-room={n + 1}>
                <legend className="float-left mb-1 w-full text-xs font-medium">{n === 0 ? w.glass.first : w.glass.second}</legend>
                {n > 0 && <p className="-mt-2 text-xs text-muted">{w.glass.secondHint}</p>}
                {glasses.map((glass) => (
                  <Check key={glass} label={w.glass[glass]} checked={look[glass] === true} onChange={(on) => setLook(withGlass(look, glass, on))} />
                ))}
              </fieldset>
            ))}
            {/* The photoreal look alone shows a photograph (D1080), and that has a season of its own: the one chosen for the drawn garden is kept meanwhile. */}
            {SHOWROOM_GLASS.some((glass) => look[glass]) && (
              <div className="flex flex-col gap-2">
                {look.photo && (
                  <Choices legend={w.outside} options={SHOWROOM_OUTSIDES.map((value) => ({ value, label: w.outsides[value] }))} value={look.outside ?? SHOWROOM_OUTSIDE_USUAL} onChange={(value) => setLook({ outside: value === SHOWROOM_OUTSIDE_USUAL ? undefined : value })} />
                )}
                <p className="text-xs text-muted">{look.photo ? w.outsideHint : w.outsideOff}</p>
              </div>
            )}
            {SHOWROOM_GLASS.some((glass) => look[glass]) && !photographedOutside(look) && (
              <Choices legend={w.season} options={SHOWROOM_SEASONS.map((value) => ({ value, label: w.seasons[value] }))} value={look.season ?? "summer"} onChange={(value) => setLook({ season: value === "summer" ? undefined : value })} />
            )}
            {/* Blinds at a window wall, and the corner windows' own (D1072): each offered with its glass and turned by itself, in one cloth. */}
            {hasWindowWall(look) && <Check label={w.blindsOn} checked={look.blinds === "vertical"} onChange={(on) => setLook(withBlinds(look, "blinds", on))} />}
            {hasCornerWindow(look) && <Check label={w.cornerBlindsOn} checked={look.cornerBlinds === "vertical"} onChange={(on) => setLook(withBlinds(look, "cornerBlinds", on))} />}
            {blindsHang(look) && (
              <div className="flex flex-col gap-3 rounded-md bg-sunken p-3">
                {hasWindowWall(look) && look.blinds === "vertical" && (
                  <Share label={w.blindTurn} value={look.blindTurn} usual={SHOWROOM_AS_IT_COMES.blinds.turn} step={1} onChange={(blindTurn) => setLook({ blindTurn })} />
                )}
                {hasCornerWindow(look) && look.cornerBlinds === "vertical" && (
                  <Share label={w.cornerBlindTurn} value={look.cornerBlindTurn} usual={SHOWROOM_AS_IT_COMES.blinds.turn} step={1} onChange={(cornerBlindTurn) => setLook({ cornerBlindTurn })} />
                )}
                <ColorField
                  label={fillWords(w.ownColour, { part: w.blinds })}
                  value={look.blindColour ?? SHOWROOM_AS_IT_COMES.blinds.colour}
                  onChange={(colour) => setLook({ blindColour: colour === SHOWROOM_AS_IT_COMES.blinds.colour ? undefined : colour })}
                />
                <Share label={w.blindSheer} value={look.blindSheer} usual={SHOWROOM_AS_IT_COMES.blinds.sheer} onChange={(blindSheer) => setLook({ blindSheer })} />
              </div>
            )}
          </fieldset>

          {room !== "gallery" && (
            <div>
              <Button kind="secondary" size="dense" onClick={() => wear(startFrom("gallery", block.look, block.hang))}>
                {w.asItComes}
              </Button>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}

/** A share from nothing to all of it, as a slider in per cent: unset while it is what the room comes with. */
function Share({ label, value, usual, step = 5, onChange }: { label: string; value: number | undefined; usual: number; step?: number; onChange: (value: number | undefined) => void }) {
  const percent = Math.round((value ?? usual) * 100);
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between gap-2 text-sm font-medium">
        {label}
        <span className="font-normal text-muted tabular-nums">{percent} %</span>
      </span>
      <PixelRange value={percent} min={0} max={100} step={step} unit=" %" label={label} onChange={(next) => onChange(next / 100 === usual ? undefined : next / 100)} className="max-w-64" />
    </div>
  );
}

/** A paint or a floor as a dot of its colour: the room's own colour, data, not the admin's look. */
function Dot({ colour }: { colour: string }) {
  return <span aria-hidden className="size-3 rounded-full border border-line" style={{ backgroundColor: colour }} />;
}

/** A room's little picture: its wall over its floor with a frame on it, in the colours its still picture is painted in. */
function RoomSwatch({ look }: { look: ShowroomLook }) {
  const still = stillOf(look);
  const frame: CSSProperties = { borderColor: still.frame, backgroundColor: still.frameless ? still.frame : "#f6f3ec" };
  return (
    <span aria-hidden className="flex h-5 w-7 flex-col overflow-hidden rounded-sm border border-line">
      <span className="flex flex-1 items-center justify-center" style={{ backgroundColor: still.wall }}>
        <span className="h-2 w-2.5 border" style={frame} />
      </span>
      <span className="h-1" style={{ backgroundColor: still.floor }} />
    </span>
  );
}
