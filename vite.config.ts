import { defineConfig } from "vite-plus";

export default defineConfig({
  lint: {
    ignorePatterns: ["./examples/**/*.tsx"],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  fmt: {
    sortPackageJson: true,
  },
});
