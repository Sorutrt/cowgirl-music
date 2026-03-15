export interface AudioEntry {
  name: string;
  path: string;
}

export interface AudioCatalog {
  list(): Promise<AudioEntry[]>;
  findByName(name: string): Promise<AudioEntry | null>;
}
