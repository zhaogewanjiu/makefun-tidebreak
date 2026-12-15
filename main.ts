// TIDEBREAK, a turn-based tactics entry (Node 22, standard library only).
// The game itself is game/index.html: one static file, no network, no library.
// This program hands it in: it copies game/ and screenshots/ beside this file
// into the output directory and writes dossier.json there with the vendored
// make.fun library, which is the summary the judge reads.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:      open game/index.html in a desktop browser (click / arrows / E).
// Rules in brief: light 3 Sun Altars (stand on one, ACTIVATE next turn) or
// defeat the reef-host by round 12; sandbars flood every second pair of rounds.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Caps the scorer enforces: at most 4 screenshots of 256 KiB each, a bounded
// game tree, and a dossier text budget. Refuse locally what it would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function preflight(): string[] {
  const problems: string[] = [];
  const index = join(here, "game", "index.html");
  if (!existsSync(index)) problems.push("game/index.html is missing");
  else {
    const html = readFileSync(index, "utf8");
    if (/(src|href)\s*=\s*"https?:/i.test(html) || /\bfetch\s*\(/.test(html))
      problems.push("game/index.html reaches the network; it must play offline");
    for (const need of ["TIDEBREAK", "TURN ORDER", "END TURN", "HIGH TIDE", "Altars"])
      if (!html.includes(need)) problems.push(`game/index.html is missing its ${need} surface`);
  }
  const shotsDir = join(here, "screenshots");
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort()
    : [];
  if (shots.length < 3 || shots.length > 4)
    problems.push(`screenshots/ holds ${shots.length} images, want 3 or 4`);
  for (const s of shots) {
    const bytes = statSync(join(shotsDir, s)).size;
    if (bytes > caps.screenshots!.max_bytes)
      problems.push(`screenshots/${s} is ${bytes} bytes, over the 256 KiB cap`);
  }
  return problems;
}

const problems = preflight();
if (problems.length) {
  for (const p of problems) console.error("preflight: " + p);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log(`TIDEBREAK handed in: game/, screenshots/ and dossier.json (${dossier.length} bytes) in ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error("dossier refused: " + err.message);
  process.exitCode = 1;
}
