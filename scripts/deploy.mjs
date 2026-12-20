import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// Where the plugin is copied. No default: name the plugin folder of the vault you test in, for example
// <vault>/.obsidian/plugins/vim-extended.
const target = process.env.VIM_EXTENDED_DEPLOY_DIR;
if (!target) {
  console.error("Set VIM_EXTENDED_DEPLOY_DIR to the plugin folder, e.g. <vault>/.obsidian/plugins/vim-extended");
  process.exit(1);
}

mkdirSync(target, { recursive: true });
for (const file of ["main.js", "manifest.json", "styles.css"]) {
  copyFileSync(file, join(target, file));
}
console.log(`Deployed to ${target}`);
