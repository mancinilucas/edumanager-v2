import { defineConfig } from "vitest/config";

import { decoratorMetadataPlugin } from "./vitest.shared.mts";

export default defineConfig({
  plugins: [decoratorMetadataPlugin()],
  test: {
    environment: "node",
    include: ["test/**/*.e2e-spec.ts"],
    setupFiles: ["./test/setup.ts"],
    clearMocks: true,
  },
});
