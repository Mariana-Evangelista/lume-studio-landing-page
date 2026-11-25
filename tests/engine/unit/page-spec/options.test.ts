import { describe, expect, it } from "vitest";
import { PageSpecGeneratorError } from "../../../../scripts/page-spec/errors";
import {
  DEFAULT_PAGE_SPEC_OPTIONS,
  isHelpRequest,
  parsePageSpecArgs,
} from "../../../../scripts/page-spec/options";

describe("page-spec generator arguments", () => {
  it("uses the documented defaults", () => {
    expect(parsePageSpecArgs([])).toEqual(DEFAULT_PAGE_SPEC_OPTIONS);
  });

  it("parses paths, inline values and boolean flags", () => {
    expect(
      parsePageSpecArgs([
        "--prototype",
        "design",
        "--rules=briefs/acme.md",
        "--out",
        "spec/page-spec.json",
        "--force",
        "--dry-run",
      ]),
    ).toEqual({
      prototypeRoot: "design",
      rulesPath: "briefs/acme.md",
      outputPath: "spec/page-spec.json",
      force: true,
      dryRun: true,
    });
  });

  it("rejects unknown flags", () => {
    expect(() => parsePageSpecArgs(["--unknown"])).toThrow(PageSpecGeneratorError);
  });

  it("rejects a value flag without a value", () => {
    expect(() => parsePageSpecArgs(["--rules"])).toThrow(/requires a value/);
  });

  it("rejects values on boolean flags", () => {
    expect(() => parsePageSpecArgs(["--force=true"])).toThrow(/does not take a value/);
  });

  it("detects help requests", () => {
    expect(isHelpRequest(["--help"])).toBe(true);
    expect(isHelpRequest(["-h"])).toBe(true);
    expect(isHelpRequest([])).toBe(false);
  });
});
