const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");
const cp = require("node:child_process");
const ts = require(process.env.TYPESCRIPT_PATH || "typescript");

const repo = process.argv[2];
const output = process.argv[3];
const relativeSource = "core/util/generateRepoMap.ts";
const baselineRevision = "5522c6f44ca0ac3528b37244818fbfa39b5af470";
const baseline = cp.execFileSync("git", ["-C", repo, "show", `${baselineRevision}:${relativeSource}`], { encoding: "utf8" });
const patched = fs.readFileSync(path.join(repo, "core", "util", "generateRepoMap.ts"), "utf8");

async function run(source, fixture) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "continue-map-experiment-"));
  const uri = `file:///workspace/${fixture.filename}`;
  const mapPath = path.join(directory, "map.txt");
  const dependencies = {
    "../indexing/CodeSnippetsIndex": {
      CodeSnippetsCodebaseIndex: {
        getPathsAndSignatures: async () => ({
          groupedByUri: { [uri]: fixture.signatures },
          hasMoreSnippets: false,
          hasMoreUris: false,
        }),
      },
    },
    "../indexing/walkDir": { walkDirs: async () => [uri] },
    "../llm/countTokens": { pruneLinesFromTop: () => { throw new Error("Unexpected pruning"); } },
    "./paths": { getRepoMapFilePath: () => mapPath },
    "./uri": { findUriInDirs: () => ({ relativePathOrBasename: fixture.filename }) },
  };
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    reportDiagnostics: true,
  });
  if (compiled.diagnostics?.some(d => d.category === ts.DiagnosticCategory.Error)) {
    throw new Error("Source transpilation failed");
  }
  const loaded = new Module(path.join(directory, "generator.cjs"));
  loaded.require = name => {
    if (Object.hasOwn(dependencies, name)) return dependencies[name];
    if (name === "node:fs") return fs;
    throw new Error(`Unexpected runtime dependency: ${name}`);
  };
  loaded._compile(compiled.outputText, loaded.id);
  try {
    return await loaded.exports.default(
      { contextLength: 1_000_000, model: "gpt-4", countTokens: text => text.length },
      { getWorkspaceDirs: async () => ["file:///workspace/"], readFile: async () => fixture.source },
      { includeSignatures: true, outputRelativeUriPaths: true },
    );
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

async function main() {
  const rows = [];
  for (const [language, filename, signature, source] of [
    ["C++", "aggregate.cpp", "int aggregate(const std::vector<int>& rows)", `int aggregate(const std::vector<int>& rows) {\n${"  total += rows[index]; // preserve UTC grouping\n".repeat(80)}  return total;\n}`],
    ["Rust", "aggregate.rs", "pub fn aggregate(rows: &[i32]) -> i32", `pub fn aggregate(rows: &[i32]) -> i32 {\n${"  total += rows[index]; // preserve UTC grouping\n".repeat(80)}  total\n}`],
    ["Java", "Aggregate.java", "public int aggregate(List<Integer> rows)", `public int aggregate(List<Integer> rows) {\n${"  total += rows.get(index); // preserve UTC grouping\n".repeat(80)}  return total;\n}`],
    ["Python", "aggregate.py", "def aggregate(rows):", `def aggregate(rows):\n${"    total += rows[index]  # preserve UTC grouping\n".repeat(80)}    return total\n`],
  ]) {
    for (const scenario of ["mixed-whole-file", "signature-only", "whole-file-only"]) {
      const signatures = scenario === "mixed-whole-file" ? [signature, source] : scenario === "signature-only" ? [signature] : [source];
      const fixture = { language, filename, source, signatures, scenario };
      const before = await run(baseline, fixture);
      const after = await run(patched, fixture);
      if (!after.includes(filename)) throw new Error("Lost file discoverability");
      if (scenario !== "whole-file-only" && !after.includes(signature)) throw new Error("Lost retained signature");
      if (scenario === "signature-only" && before !== after) throw new Error("Changed healthy signature map");
      if (scenario !== "signature-only" && after.includes("UTC grouping")) throw new Error("Whole-file leakage remains");
      rows.push({ ...fixture, before, after });
    }
  }
  fs.writeFileSync(output, JSON.stringify({
    sourceRevision: baselineRevision,
    node: process.version,
    methodology: "Actual baseline/patched repository-map source; isolated index/IDE fixtures, real filesystem writes; no pruning. Constructed regression inputs, not live parser or IDE/model quality measurements. Character-based budget is deliberately nonbinding; token counts are measured separately with real tokenizers.",
    rows,
  }, null, 2) + "\n");
  console.log(`Verified ${rows.length} paired cases, unchanged healthy controls and retained file/signature context.`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
