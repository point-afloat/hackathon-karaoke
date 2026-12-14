import { describe, expect, it } from "vitest";
import { GENERATOR_FILE, loadGenerator, validateGenerator } from "./generator";

const real = loadGenerator();
const copy = (): Record<string, unknown> => JSON.parse(JSON.stringify(real));

describe("generator.json", () => {
  it("is the version 4 file with its lists", () => {
    expect(GENERATOR_FILE.endsWith("generator.json")).toBe(true);
    expect(real.version).toBe(4);
    expect(real.services).toHaveLength(40);
    expect(real.items).toHaveLength(40);
    expect(real.verbs).toHaveLength(40);
    expect(real.constraints.tech).toHaveLength(24);
    expect(real.constraints.absurd).toHaveLength(25);
    expect(real.hostingRules).toHaveLength(6);
  });

  it("has no duplicate entries in any list", () => {
    for (const list of [real.services, real.items, real.verbs, real.constraints.tech, real.constraints.absurd]) {
      expect(new Set(list.map((s) => s.toLowerCase())).size).toBe(list.length);
    }
  });
});

describe("validateGenerator names what is wrong", () => {
  const cases: [string, (o: Record<string, unknown>) => void, string][] = [
    ["a missing list", (o) => delete o["services"], "services"],
    ["an empty list", (o) => (o["items"] = []), "items"],
    ["a blank entry", (o) => (o["verbs"] = ["adopt", "  "]), "verbs[1]"],
    ["a non-text entry", (o) => (o["hostingRules"] = ["ok", 3]), "hostingRules[1]"],
    ["no constraints object", (o) => delete o["constraints"], "constraints"],
    ["a missing tech list", (o) => (o["constraints"] = { absurd: ["a", "b"] }), "constraints.tech"],
    ["one absurd constraint", (o) => (o["constraints"] = { tech: ["t"], absurd: ["only one"] }), "constraints.absurd"],
    ["two absurd constraints that are the same", (o) => (o["constraints"] = { tech: ["t"], absurd: ["Same", "same"] }), "constraints.absurd"],
    ["a template without {service}", (o) => (o["template"] = String(o["template"]).replace("{service}", "x")), "template"],
    ["a blank stitch prompt", (o) => (o["stitchPrompt"] = " "), "stitchPrompt"],
    ["a version that is not a number", (o) => (o["version"] = "4"), "version"],
  ];
  for (const [name, change, field] of cases) {
    it(name, () => {
      const o = copy();
      change(o);
      expect(() => validateGenerator(o)).toThrow(new RegExp(`^generator\\.json: ${field.replace(/[[\]]/g, "\\$&")} `));
    });
  }

  it("refuses a file that is not an object", () => {
    for (const bad of [null, [], "text", 4]) expect(() => validateGenerator(bad)).toThrow(/the file/);
  });

  it("names a missing placeholder", () => {
    for (const placeholder of ["{verb}", "{item}", "{tech}", "{absurd1}", "{absurd2}"]) {
      const o = copy();
      o["template"] = String(o["template"]).replace(placeholder, "x");
      expect(() => validateGenerator(o)).toThrow(placeholder);
    }
  });

  it("reports an unreadable file", () => {
    expect(() => loadGenerator("/no/such/generator.json")).toThrow(/could not be read as JSON/);
  });
});
