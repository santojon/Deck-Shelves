type Manifest = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

export declare function linkedRepos(manifest: Manifest): string[];

export declare function prepare(
  dir: string,
  actions?: { clone(repo: string, target: string): void; build(target: string): void },
): void;
