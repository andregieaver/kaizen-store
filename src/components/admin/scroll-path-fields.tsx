"use client";

import { useId } from "react";

import {
  PATH_DEFAULTS,
  PATH_EASES,
  POSE_KEYS,
  POSE_LIMITS,
  WAYPOINT_IDS,
  type PartMotion,
  type PathEase,
  type ScrollPose,
  type ScrollWaypoint,
} from "@/lib/motion";
import { PATH_PRESETS_IN, PATH_PRESETS_OUT, patchPath, pathOf, presetOf, waypointsAfter } from "@/lib/motion-path";

import { useAdminText } from "./admin-text";
import { Check, Choices } from "./block-fields";
import { Fold } from "./settings-panel-parts";

type PresetIn = keyof typeof PATH_PRESETS_IN;
type PresetOut = keyof typeof PATH_PRESETS_OUT;

/**
 * A scroll path's fields (D961) under *While scrolling*: how it comes in, one press from a short list, and between which two points
 * of the screen; whether it goes out as it leaves, the same way. Every number (how far across and down, its size, how much is shown,
 * its turn and blur, at each end) and the easing are one step away, under *Customise the path*.
 */
export function ScrollPathFields({
  motion,
  onChange,
}: {
  motion: PartMotion | undefined;
  onChange: (motion: PartMotion | undefined) => void;
}) {
  const w = useAdminText("blocksPanel").scrollPath;
  const path = pathOf(motion);
  const from = path.from ?? PATH_DEFAULTS.from;
  const to = path.to ?? PATH_DEFAULTS.to;
  const outFrom = path.outFrom ?? PATH_DEFAULTS.outFrom;
  const outTo = path.outTo ?? PATH_DEFAULTS.outTo;
  const going = path.out !== undefined;
  const inPreset = presetOf(PATH_PRESETS_IN, path.in);
  const outPreset = presetOf(PATH_PRESETS_OUT, path.out);
  const points = (list: readonly ScrollWaypoint[]) =>
    Object.fromEntries(list.map((point) => [point, w.waypoints[point]])) as Record<ScrollWaypoint, string>;
  const change = (patch: Parameters<typeof patchPath>[1]) => onChange(patchPath(motion, patch));
  return (
    <div className="flex flex-col gap-4 rounded-md border border-line p-4" data-scroll-path="">
      <Choices<PresetIn | "own">
        legend={w.comesIn}
        options={[
          ...(Object.keys(PATH_PRESETS_IN) as PresetIn[]).map((id) => ({
            value: id,
            label: w.presetsIn[id],
          })),
          ...(inPreset ? [] : [{ value: "own" as const, label: w.own }]),
        ]}
        value={inPreset ?? "own"}
        onChange={(id) => id !== "own" && change({ in: PATH_PRESETS_IN[id] })}
      />
      <div className="flex flex-wrap gap-4">
        <Point label={w.starts} value={from} options={points(WAYPOINT_IDS.slice(0, -1))} onChange={(next) => change({ from: next })} />
        <Point label={w.arrives} value={to} options={points(waypointsAfter(from))} onChange={(next) => change({ to: next })} />
      </div>
      <p className="text-xs text-muted">{w.reverses}</p>
      {motion?.enter && <p className="text-xs text-muted">{w.noEntrance}</p>}
      {to !== "gone" && (
        <Check
          label={w.goesOut}
          hint={w.goesOutHint}
          checked={going}
          onChange={(on) => change({ out: on ? PATH_PRESETS_OUT.up : undefined })}
        />
      )}
      {going && (
        <>
          <Choices<PresetOut | "own">
            legend={w.goesOutAs}
            options={[
              ...(Object.keys(PATH_PRESETS_OUT) as PresetOut[]).map((id) => ({
                value: id,
                label: w.presetsOut[id],
              })),
              ...(outPreset ? [] : [{ value: "own" as const, label: w.own }]),
            ]}
            value={outPreset ?? "own"}
            onChange={(id) => id !== "own" && change({ out: PATH_PRESETS_OUT[id] })}
          />
          <div className="flex flex-wrap gap-4">
            <Point
              label={w.leaves}
              value={outFrom}
              options={points(waypointsAfter(to, true).slice(0, -1))}
              onChange={(next) => change({ outFrom: next })}
            />
            <Point label={w.gone} value={outTo} options={points(waypointsAfter(outFrom))} onChange={(next) => change({ outTo: next })} />
          </div>
        </>
      )}
      <Fold id="scroll-path" title={w.customise} summary={w.eases[path.ease ?? PATH_DEFAULTS.ease]}>
        <Pose legend={w.where} pose={path.in} onChange={(pose) => change({ in: pose })} />
        {going && <Pose legend={w.whereOut} pose={path.out} onChange={(pose) => change({ out: pose ?? {} })} />}
        <Point<PathEase>
          label={w.easing}
          value={path.ease ?? PATH_DEFAULTS.ease}
          options={Object.fromEntries(PATH_EASES.map((ease) => [ease, w.eases[ease]])) as Record<PathEase, string>}
          onChange={(ease) => change({ ease })}
        />
      </Fold>
    </div>
  );
}

/** A choice from a short list, its words given (a waypoint's or an easing's). */
function Point<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Record<T, string>;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="min-h-10 rounded-md border border-line bg-card px-3 text-sm"
      >
        {(Object.keys(options) as T[]).map((key) => (
          <option key={key} value={key}>
            {options[key]}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Where a path has the part at one end: each channel a slider with its number beside it, the part's own where untouched. */
function Pose({
  legend,
  pose,
  onChange,
}: {
  legend: string;
  pose: ScrollPose | undefined;
  onChange: (pose: ScrollPose | undefined) => void;
}) {
  const w = useAdminText("blocksPanel").scrollPath;
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      {POSE_KEYS.map((key) => {
        const { min, max, neutral } = POSE_LIMITS[key];
        return (
          <PoseRange
            key={key}
            label={w.channels[key]}
            hint={w.hints[key]}
            min={min}
            max={max}
            value={pose?.[key] ?? neutral}
            onChange={(value) => onChange({ ...pose, [key]: value })}
          />
        );
      })}
    </fieldset>
  );
}

function PoseRange({
  label,
  hint,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const read = (text: string) => {
    const next = Math.round(Number(text));
    if (text.trim() !== "" && Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
      <label htmlFor={id} className="col-span-2 text-sm">
        {label} <span className="text-xs text-muted">({hint})</span>
      </label>
      <input
        type="range"
        aria-labelledby={`${id}-name`}
        min={min}
        max={max}
        value={value}
        onChange={(event) => read(event.target.value)}
        className="min-w-0"
      />
      <span id={`${id}-name`} className="sr-only">
        {label}
      </span>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(event) => read(event.target.value)}
        className="min-h-10 w-20 rounded-md border border-line bg-card px-2 text-sm tabular-nums"
      />
    </div>
  );
}
