import { describe, expect, it } from "vitest";
import config, { SERVICES } from "../../oxlint.config.mts";
import { FAKES } from "@/lib/server/fixtures/outside-services";
import { noFake } from "@/lib/server/fixtures/fakes/none";
import { BINDINGS } from "@/lib/server/outside-services/outside-binding.server";
import { OUTSIDE_SERVICES, type OutsideService } from "@/lib/server/outside-services/outside-failure.server";
import { lintMadeUp } from "./oxlint";

// The services are named in three places, which this compares: each
// binding (an OutsideBinding in lib/server/outside-services/), with its
// hosts and its fake; OUTSIDE_SERVICES, which a failure names them by; and
// the fakes a test's fetch asks (FAKES). Oxlint's SERVICES, which keeps a
// service's hosts out of every other file, has the hosts of each binding
// but those that other files name too, listed here with why. And Oxlint's
// rules that keep every binding asking through the class, tried on made-up
// files.

// Every binding, made as each file of the folder is loaded.
import.meta.glob(["../../lib/server/outside-services/*.ts", "!../../lib/server/outside-services/*.test.ts"], {
  eager: true,
});

/** The bindings whose hosts other files name, so Oxlint can't keep them to the binding, and why. */
const NAMED_ELSEWHERE: Partial<Record<OutsideService, string>> = {
  parliament: "lib/politicians/parliament.ts and lib/asks/edm.ts write its addresses, which pages link to",
  "scottish-parliament": "lib/politicians/scottish-parliament.ts writes its addresses",
  senedd: "lib/politicians/senedd.ts writes its addresses, which staff pages link to",
  "ni-assembly": "lib/politicians/ni-assembly.ts writes its addresses",
  wikidata: "lib/politicians/wikidata.ts writes its queries' addresses",
  controlai: "its letter and statement are linked from pages",
  "google-maps": "lib/broadcasts/places.ts reads its short links in what staff paste",
};

/** A host as Oxlint's SERVICES write it, as a regular expression. */
const pattern = (host: string) => host.replaceAll(".", "\\.");

describe("the outside services", () => {
  it("has one binding for each service a failure can name", () => {
    expect(BINDINGS.map((binding) => binding.service).sort()).toEqual(Object.keys(OUTSIDE_SERVICES).sort());
  });

  it("has each binding's fake among those a test's fetch asks, and no other", () => {
    const fakes = new Set(BINDINGS.map((binding) => binding.fake).filter((fake) => fake !== noFake));
    expect(fakes).toEqual(new Set(FAKES));
  });

  it("has Oxlint keep each binding's hosts to it, but those other files name", () => {
    for (const binding of BINDINGS) {
      const entries = SERVICES.filter((entry) => entry.service === binding.service);
      if (binding.hosts === null || binding.service in NAMED_ELSEWHERE) {
        expect(entries, binding.service).toEqual([]);
        continue;
      }
      expect(entries, binding.service).toHaveLength(1);
      for (const host of binding.hosts) expect(entries[0].host, binding.service).toContain(pattern(host));
    }
  });

  it("has no entry in Oxlint's SERVICES for a service no binding asks, nor one named elsewhere without hosts", () => {
    const services = BINDINGS.map((binding) => binding.service);
    for (const entry of SERVICES) expect(services).toContain(entry.service);
    for (const service of Object.keys(NAMED_ELSEWHERE)) {
      expect(BINDINGS.find((binding) => binding.service === service)?.hosts, service).not.toBeNull();
    }
  });
});

describe("Oxlint's rules for a binding", { timeout: 60_000 }, () => {
  // Oxlint's rules are given to the files there are, so a made-up binding takes the place of a real one.
  const BINDING = "lib/server/outside-services/photon.server.ts";
  const ELSEWHERE = "lib/made-up.ts";
  const ask = (body: string) => `export async function f(res: Response) {\n  ${body}\n  return 1;\n}\n`;

  /** The lines of `files` that Oxlint refuses with a rule whose message starts `starts`. */
  const refused = (files: Record<string, string>, starts: string) =>
    lintMadeUp(config, files)
      .filter((finding) => finding.message.startsWith(starts))
      .map((finding) => `${finding.file}:${finding.line}`);

  it("refuses returning for an answer that isn't ok, or giving a value for it, in a binding alone", () => {
    const files = {
      [BINDING]: [
        ask("if (!res.ok) return null;"),
        ask("if (!res.ok) {\n    return [];\n  }"),
        ask("const value = res.ok ? 1 : 0;"),
        ask("if (!res.ok) throw new Error();"),
        ask("if (res.status === 404) return null;"),
      ].join(""),
      [ELSEWHERE]: ask("if (!res.ok) return null;"),
    };
    expect(refused(files, "A binding doesn't")).toEqual([`${BINDING}:2`, `${BINDING}:7`, `${BINDING}:12`]);
  });

  it("refuses reading an answer's JSON past its shape, or saying what it has, in a binding alone", () => {
    const files = {
      [BINDING]: [
        ask("const body = await res.json();"),
        ask("const body = JSON.parse(await res.text());"),
        ask("const body = (await photon.json(res, SHAPE)) as Feature;"),
        ask("const body = (await photon.json(res, SHAPE)) as unknown as Feature;"),
        ask("const ways = [1, 2] as const;"),
        ask("const body = await photon.json(res, SHAPE);"),
      ].join(""),
      "lib/server/outside-services/outside-failure.server.ts": ask("const body = JSON.parse(await res.text());"),
      [ELSEWHERE]: ask("const body = await res.json();"),
    };
    expect(refused(files, "Read an answer's JSON")).toEqual([`${BINDING}:2`, `${BINDING}:6`]);
    expect([...new Set(refused(files, "A binding doesn't say what"))]).toEqual([`${BINDING}:10`, `${BINDING}:14`]);
  });

  it("refuses a shape that checks nothing, in any file", () => {
    const line =
      'import { z } from "zod";\nexport const A = z.any();\nexport const B = z.custom<string>();\nexport const C = z.unknown();\n';
    expect(refused({ [ELSEWHERE]: line }, "Say what the field holds")).toEqual([`${ELSEWHERE}:2`, `${ELSEWHERE}:3`]);
  });

  it("refuses importing outsideFetch in any file but the class's", () => {
    const line = 'import { outsideFetch } from "./outside-fetch.server";\nexport const f = outsideFetch;\n';
    const files = {
      [BINDING]: line,
      "lib/server/outside-services/outside-binding.server.ts": line,
    };
    expect(refused(files, "'outsideFetch' import")).toEqual([`${BINDING}:1`]);
  });
});
