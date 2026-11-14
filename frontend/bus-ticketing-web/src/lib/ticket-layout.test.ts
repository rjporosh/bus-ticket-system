import { describe, expect, it } from "vitest";
import { FIELD_ORDER, move, patch, pointerToPercent, withAllFields } from "./ticket-layout";

const rect = { left: 100, top: 50, width: 400, height: 200 };

describe("pointerToPercent", () => {
  it("maps the centre of the image to 50/50", () => expect(pointerToPercent(300, 150, rect)).toEqual({ x: 50, y: 50 }));
  it("clamps drags that leave the image", () => {
    expect(pointerToPercent(-999, -999, rect)).toEqual({ x: 0, y: 0 });
    expect(pointerToPercent(9999, 9999, rect)).toEqual({ x: 100, y: 100 });
  });
  it("keeps the grab offset so a chip does not jump under the cursor", () => expect(pointerToPercent(300, 150, rect, { x: 20, y: 10 })).toEqual({ x: 45, y: 45 }));
  it("is safe on a zero-size image", () => expect(pointerToPercent(1, 1, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0, y: 0 }));
});

describe("field edits", () => {
  const base = withAllFields([]);
  it("withAllFields yields every field exactly once, hidden by default", () => {
    expect(base.map((f) => f.key)).toEqual(FIELD_ORDER);
    expect(base.every((f) => !f.visible)).toBe(true);
  });
  it("keeps stored placements and only fills the gaps", () => {
    const merged = withAllFields([{ key: "seat", x: 10, y: 20, fontSize: 3, color: "#ff0000", bold: true, visible: true }]);
    expect(merged.find((f) => f.key === "seat")).toMatchObject({ x: 10, y: 20, visible: true });
    expect(merged).toHaveLength(FIELD_ORDER.length);
  });
  it("move and patch touch only the targeted field", () => {
    const moved = move(base, "seat", 12.5, 33);
    expect(moved.find((f) => f.key === "seat")).toMatchObject({ x: 12.5, y: 33 });
    expect(moved.find((f) => f.key === "fare")).toEqual(base.find((f) => f.key === "fare"));
    expect(patch(base, "fare", { bold: true }).find((f) => f.key === "fare")?.bold).toBe(true);
  });
});
