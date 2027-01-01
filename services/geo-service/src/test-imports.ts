import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * For tests: every module that an entry file reaches when it runs. Own files are given as paths
 * below `src`, everything else by the name in the import. Imports of types only are left out.
 */
export function reachedFrom(entry: string): Set<string> {
  const root = new URL('.', import.meta.url);
  const reached = new Set<string>();
  const visit = (file: URL) => {
    const name = fileURLToPath(file).slice(fileURLToPath(root).length);
    if (reached.has(name)) return;
    reached.add(name);
    const source = readFileSync(file, 'utf8');
    const imports =
      /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?'([^']+)'|import\(\s*'([^']+)'/g;
    for (const [, fixed, dynamic] of source.matchAll(imports)) {
      const target = fixed ?? dynamic ?? '';
      if (target.startsWith('.')) visit(new URL(target, file));
      else reached.add(target);
    }
  };
  visit(new URL(entry, root));
  return reached;
}
