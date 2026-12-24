import { lstatSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

// The guardrail: every file tool resolves its paths through here, so the agent can only
// touch files inside the directory the CLI was started in.
export type Workspace = {
  // Real (symlink-free) absolute path of the workspace directory.
  root: string;
  // Absolute path for a tool input, or throws if it leaves the workspace.
  resolve(input: string): string;
  // Root-relative path for display and for the model ('.' for the root itself).
  display(absolute: string): string;
};

function isInside(root: string, path: string): boolean {
  return path === root || path.startsWith(root.endsWith(sep) ? root : root + sep);
}

// realpath of the deepest ancestor that exists, with the missing tail appended.
// This catches symlinks that point out of the workspace, and still works for files that don't exist yet.
function realpathOfExisting(path: string): string {
  const missing: string[] = [];
  let current = path;
  for (;;) {
    try {
      return join(realpathSync(current), ...missing.reverse());
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? error.code : undefined;
      // ENOENT: not there yet. ENOTDIR: an ancestor is a file. Anything else (e.g. EACCES) is a real failure.
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
      // The link exists but its target doesn't: writing to it would create the target, wherever that is.
      if (lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) {
        throw new Error(`Path goes through a symlink to a missing target: ${current}`);
      }
      const parent = dirname(current);
      if (parent === current) throw error;
      missing.push(current.slice(parent.length).replace(/^[\\/]+/, ''));
      current = parent;
    }
  }
}

export function createWorkspace(directory: string): Workspace {
  const root = realpathSync(directory);
  return {
    root,
    resolve(input) {
      const absolute = realpathOfExisting(resolve(root, input));
      if (!isInside(root, absolute)) {
        throw new Error(`Path is outside the workspace: ${input}`);
      }
      return absolute;
    },
    display(absolute) {
      const rel = relative(root, absolute);
      return rel === '' ? '.' : isAbsolute(rel) ? absolute : rel;
    },
  };
}
