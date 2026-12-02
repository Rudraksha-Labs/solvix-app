// What the pre-commit hook runs on the staged files (ADR 0010). Each command gets the staged
// files that match; the whole-project type check runs after it, in .husky/pre-commit.
const quote = (files) => files.map((file) => JSON.stringify(file)).join(" ");

const config = {
  "*.{ts,tsx,mts,mjs,js,cjs}": [
    "prettier --write",
    "eslint --max-warnings=0 --no-warn-ignored",
    (files) => `vitest related --run --passWithNoTests ${quote(files)}`,
  ],
  "*.{json,md,css,yml,yaml}": "prettier --write",
  // Every staged file, whatever its kind, is scanned for secrets.
  "*": (files) => `secretlint --maskSecrets ${quote(files)}`,
};

export default config;
