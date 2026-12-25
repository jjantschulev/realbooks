import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";

const shards = Math.min(16, Math.max(1, availableParallelism() - 2));
const run = (files: string[], shard: string) =>
  new Promise<number>((done) => spawn(process.execPath, ["--test", "--test-reporter=dot", ...files], { stdio: "inherit", env: { ...process.env, SHARD: shard } }).on("close", (code) => done(code ?? 1)));

const codes = await Promise.all([run(["test/accounts.test.ts", "test/index.test.ts"], "0/1"), run(["test/arrangement.test.ts"], "0/1"), run(["test/music.test.ts", "test/parts.test.ts", "test/analysis.test.ts", "test/reharm.test.ts", "test/lyrics.test.ts", "test/import.test.ts", "test/sound.test.ts"], "0/1"), run(["test/bass.test.ts"], "0/1"), run(["test/drums.test.ts"], "0/1"), run(["test/duo.test.ts"], "0/1"), ...Array.from({ length: shards }, (_, at) => run(["test/band.test.ts", "test/sheet.test.ts", "test/edit.test.ts", "test/imported.test.ts"], `${at}/${shards}`))]);
process.exit(Math.max(...codes));
