/** The part of Obsidian's command registry the config may call. */
export interface ObsidianCommandHost {
  executeCommandById(id: string): boolean;
}
