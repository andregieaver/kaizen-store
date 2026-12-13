import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";

import { unpackDotLottie } from "./dotlottie";

/** A `.lottie` unpacked in the owner's browser (D972): a zip, built here as an exporter writes one. */

type File = { name: string; data: Uint8Array; deflate?: boolean };

function zip(files: File[]): ArrayBuffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const body = file.deflate === false ? Buffer.from(file.data) : deflateRawSync(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(file.deflate === false ? 0 : 8, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(file.deflate === false ? 0 : 8, 10);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(file.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, body);
    centrals.push(central, name);
    offset += 30 + name.length + body.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...locals, directory, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength) as ArrayBuffer;
}

const text = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const animation = { v: "5.7.0", fr: 30, ip: 0, op: 60, w: 400, h: 300, layers: [], assets: [{ id: "image_0", w: 10, h: 10, u: "/images/", p: "img_0.png", e: 0 }] };

describe("a .lottie file", () => {
  it("gives its first animation as Lottie JSON with its pictures inside it (version 1 folders)", async () => {
    const doc = (await unpackDotLottie(
      zip([
        { name: "manifest.json", data: text({ version: "1.0", animations: [{ id: "wave" }] }) },
        { name: "animations/wave.json", data: text(animation) },
        { name: "images/img_0.png", data: PNG, deflate: false },
      ]),
    )) as typeof animation;
    expect(doc.w).toBe(400);
    expect(doc.assets[0]).toEqual({ id: "image_0", w: 10, h: 10, u: "", p: `data:image/png;base64,${Buffer.from(PNG).toString("base64")}`, e: 1 });
  });

  it("reads version 2's folders too", async () => {
    const doc = (await unpackDotLottie(
      zip([
        { name: "manifest.json", data: text({ version: "2" }) },
        { name: "a/wave.json", data: text({ ...animation, assets: [] }) },
      ]),
    )) as typeof animation;
    expect(doc.h).toBe(300);
  });

  it("is null when it is not a zip, has no animation or its animation is not JSON", async () => {
    expect(await unpackDotLottie(new TextEncoder().encode(JSON.stringify(animation)).buffer as ArrayBuffer)).toBeNull();
    expect(await unpackDotLottie(new ArrayBuffer(4))).toBeNull();
    expect(await unpackDotLottie(zip([{ name: "manifest.json", data: text({}) }]))).toBeNull();
    expect(await unpackDotLottie(zip([{ name: "animations/wave.json", data: new TextEncoder().encode("{not json") }]))).toBeNull();
  });
});
