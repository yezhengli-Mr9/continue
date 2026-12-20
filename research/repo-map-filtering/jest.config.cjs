const path = require("node:path");
const tools = process.env.TEST_TOOLS_ROOT || path.join(__dirname, "node_modules");

module.exports = {
  rootDir: process.env.CONTINUE_CORE_DIR || "../continue-context-20261220/core",
  testEnvironment: "node",
  testMatch: ["**/generateRepoMap.filtering.test.ts"],
  maxWorkers: 1,
  extensionsToTreatAsEsm: [".ts"],
  transform: {
    "^.+\\.ts$": [
      path.join(tools, "ts-jest", "dist", "index.js"),
      {
        isolatedModules: true,
        diagnostics: false,
        useESM: true,
        tsconfig: {
          module: "ESNext",
          target: "ES2022",
          esModuleInterop: true,
        },
      },
    ],
  },
  moduleDirectories: [
    "node_modules",
    tools,
  ],
};
