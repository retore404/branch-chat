import { describe, expect, it } from "vitest";
import { generateId } from "~/lib/generate-id";

describe("generateId", () => {
  it("UUID形式の文字列を生成する", () => {
    const id = generateId();
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it("毎回ユニークなIDを生成する", () => {
    const ids = new Set(Array.from({ length: 100 }, () => generateId()));
    expect(ids.size).toBe(100);
  });
});
