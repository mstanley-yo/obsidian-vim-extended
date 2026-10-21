import { copyFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const target =
  process.env.VIM_EXTENDED_DEPLOY_DIR ??
  join(homedir(), "<vault>", ".obsidian", "plugins", "vim-extended");

mkdirSync(target, { recursive: true });
for (const file of ["main.js", "manifest.json", "styles.css"]) {
  copyFileSync(file, join(target, file));
}
console.log(`Deployed to ${target}`);
