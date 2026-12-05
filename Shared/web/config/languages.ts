/**
 * Language registry — the single source of truth for every supported language.
 *
 * UI (language picker, tabs, status bar), Monaco (syntax mode) and the service
 * layer (run/submit payloads sent to Express later) all read from here, so
 * adding a language is a one-entry change.
 */

export type LanguageId = 'c' | 'cpp' | 'java' | 'javascript' | 'python'

export interface LanguageDefinition {
  id: LanguageId
  /** Human readable name. */
  label: string
  /** Short badge shown in tabs / menus. */
  badge: string
  /** Monaco language id used for syntax highlighting. */
  monacoId: string
  /** Recognized file extensions (lowercase, with dot). The first one is the default. */
  extensions: readonly string[]
  /** File created when the user picks this language and has no file for it yet. */
  defaultFileName: string
  /** Starter code for a new file. */
  template: string
  /** Indentation defaults applied to the Monaco model. */
  tabSize: number
}

export const LANGUAGES: Record<LanguageId, LanguageDefinition> = {
  c: {
    id: 'c',
    label: 'C',
    badge: 'C',
    monacoId: 'c',
    extensions: ['.c'],
    defaultFileName: 'main.c',
    tabSize: 4,
    template: `#include <stdio.h>

int main(void) {
    printf("Hello, World!\\n");
    return 0;
}
`,
  },
  cpp: {
    id: 'cpp',
    label: 'C++',
    badge: 'C++',
    monacoId: 'cpp',
    extensions: ['.cpp', '.cc', '.cxx'],
    defaultFileName: 'main.cpp',
    tabSize: 4,
    template: `#include <iostream>

int main() {
    std::ios::sync_with_stdio(false);
    std::cin.tie(nullptr);

    std::cout << "Hello, World!" << std::endl;
    return 0;
}
`,
  },
  java: {
    id: 'java',
    label: 'Java',
    badge: 'JAVA',
    monacoId: 'java',
    extensions: ['.java'],
    defaultFileName: 'Main.java',
    tabSize: 4,
    template: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, World!");
    }
}
`,
  },
  javascript: {
    id: 'javascript',
    label: 'JavaScript',
    badge: 'JS',
    monacoId: 'javascript',
    extensions: ['.js'],
    defaultFileName: 'main.js',
    tabSize: 2,
    template: `function main() {
  console.log("Hello, World!");
}

main();
`,
  },
  python: {
    id: 'python',
    label: 'Python',
    badge: 'PY',
    monacoId: 'python',
    extensions: ['.py'],
    defaultFileName: 'main.py',
    tabSize: 4,
    template: `def main() -> None:
    print("Hello, World!")


if __name__ == "__main__":
    main()
`,
  },
}

/** Stable display order for pickers. */
export const LANGUAGE_ORDER: readonly LanguageId[] = ['c', 'cpp', 'java', 'javascript', 'python']

export const DEFAULT_LANGUAGE: LanguageId = 'cpp'

const EXTENSION_TO_LANGUAGE: ReadonlyMap<string, LanguageId> = new Map(
  LANGUAGE_ORDER.flatMap((id) => LANGUAGES[id].extensions.map((ext) => [ext, id] as const)),
)

export const SUPPORTED_EXTENSIONS: readonly string[] = [...EXTENSION_TO_LANGUAGE.keys()]

/** Resolve a language from a file name, e.g. `solution.cxx` → `cpp`. */
export function languageFromFileName(fileName: string): LanguageId | null {
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0) return null
  return EXTENSION_TO_LANGUAGE.get(fileName.slice(dot).toLowerCase()) ?? null
}

/** Starter code for a new file; Java's public class must match the file name. */
export function templateFor(language: LanguageId, fileName: string): string {
  const { template } = LANGUAGES[language]
  if (language !== 'java') return template
  const className = fileName.replace(/\.java$/i, '')
  return /^[A-Za-z_$][\w$]*$/.test(className) ? template.replace('public class Main', `public class ${className}`) : template
}

export function isLanguageId(value: unknown): value is LanguageId {
  return typeof value === 'string' && value in LANGUAGES
}
