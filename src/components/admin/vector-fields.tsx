"use client";

import { useEffect, useId, useState } from "react";

import type { AnimationVector, VectorPlay } from "@/lib/animation-model";
import { splineFrameUrl, vectorPlays, vectorSize } from "@/lib/animation-vector";
import type { AnimationWords } from "@/lib/animation-words";
import type { AnimationBlock } from "@/lib/page-content";

import { useAdminText } from "./admin-text";
import { Choices } from "./block-fields";
import { Button } from "./ui/button";
import { Select, TextInput } from "./ui/field";

/**
 * A Lottie's, Rive's or Spline's settings in the Animation component (D972), loaded when its panel opens (`lazy/builder-fields.tsx`).
 * For Homer: when it plays, four plain choices, with what each does in a line. A Rive file's state machine shows only when the file has
 * more than one. A Spline scene is its public address, behind *Or show a Spline scene*, with its shape.
 */

const SHAPES = { wide: [16, 9], square: [1, 1], tall: [4, 5] } as const;
/** What a scene's address looks like: an address, the same in every language. */
const SPLINE_EXAMPLE = "https://my.spline.design/…";
type Shape = keyof typeof SHAPES;

const shapeOf = (vector: AnimationVector): Shape => (vector.width > vector.height ? "wide" : vector.width === vector.height ? "square" : "tall");

export function VectorFields({ block, onChange }: { block: AnimationBlock; onChange: (patch: Partial<AnimationBlock>) => void }) {
  const w: AnimationWords = useAdminText("animation");
  const vector = block.vector;
  const plays = vector ? vectorPlays(vector.kind) : [];
  const play = block.play ?? "view";
  return (
    <div className="flex flex-col gap-4" data-vector-fields="">
      {vector && plays.length > 0 && (
        <div className="flex flex-col gap-1">
          <Choices<VectorPlay>
            legend={w.play}
            options={plays.map((value) => ({ value, label: w.plays[value] }))}
            value={play}
            onChange={(value) => onChange({ play: value === "view" ? undefined : value })}
          />
          <p className="text-xs text-muted">
            {w.playHints[play]}
            {vector.kind === "rive" && play === "scroll" && ` ${w.riveScroll}`}
          </p>
        </div>
      )}
      {vector?.kind === "rive" && <MachineField vector={vector} onChange={(stateMachine) => onChange({ vector: { ...vector, stateMachine } })} />}
      <SplineFields block={block} onChange={onChange} />
    </div>
  );
}

/** A Rive file's state machines, read from the file by Rive's own runtime when the panel opens; nothing to choose with one or none. */
function MachineField({ vector, onChange }: { vector: AnimationVector; onChange: (stateMachine: string | undefined) => void }) {
  const id = useId();
  const w: AnimationWords = useAdminText("animation");
  const [machines, setMachines] = useState<{ url: string; names: string[] } | null>(null);
  useEffect(() => {
    let live = true;
    void import("./vector-upload")
      .then(({ riveMachines }) => riveMachines(vector.url))
      .then((names) => {
        if (live) setMachines({ url: vector.url, names });
      });
    return () => {
      live = false;
    };
  }, [vector.url]);
  const names = machines?.url === vector.url ? machines.names : [];
  if (names.length < 2) return null;
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm font-medium">
      {w.stateMachine}
      <Select id={id} value={vector.stateMachine ?? ""} onChange={(event) => onChange(event.target.value || undefined)}>
        <option value="">{w.firstMachine}</option>
        {names.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </Select>
      <span className="text-xs font-normal text-muted">{w.stateMachineHint}</span>
    </label>
  );
}

/** A Spline scene by its public address: open while one is shown, folded away otherwise. */
function SplineFields({ block, onChange }: { block: AnimationBlock; onChange: (patch: Partial<AnimationBlock>) => void }) {
  const id = useId();
  const w: AnimationWords = useAdminText("animation");
  const shown = block.vector?.kind === "spline" ? block.vector : null;
  const [address, setAddress] = useState(shown?.url ?? "");
  const typed = address.trim();
  const frame = typed ? splineFrameUrl(typed) : null;
  const bad = typed !== "" && frame === null;
  const use = (shape: Shape) => {
    const [across, down] = SHAPES[shape];
    const size = vectorSize(across, down);
    if (!frame || !size) return;
    onChange({ vector: { kind: "spline", url: frame, ...size }, animation: null, play: undefined });
  };
  return (
    <details open={shown !== null} className="flex flex-col gap-3 rounded-md border border-line p-3">
      <summary className="cursor-pointer text-sm font-medium">{w.spline}</summary>
      <div className="mt-3 flex flex-col gap-3">
        <label htmlFor={id} className="flex flex-col gap-1 text-sm font-medium">
          {w.splineAddress}
          <TextInput
            id={id}
            value={address}
            spellCheck={false}
            maxLength={300}
            placeholder={SPLINE_EXAMPLE}
            aria-invalid={bad}
            onChange={(event) => setAddress(event.target.value)}
          />
          <span className={`text-xs font-normal ${bad ? "text-danger-text" : "text-muted"}`}>{bad ? w.splineBad : w.splineHint}</span>
        </label>
        {shown && frame === shown.url ? (
          <Choices<Shape>
            legend={w.splineShape}
            options={(Object.keys(SHAPES) as Shape[]).map((value) => ({ value, label: w.splineShapes[value] }))}
            value={shapeOf(shown)}
            onChange={use}
          />
        ) : (
          <Button size="dense" className="w-fit" disabled={!frame} onClick={() => use("wide")}>
            {w.splineUse}
          </Button>
        )}
      </div>
    </details>
  );
}
