/**
 * R-1264: reads the panel's own code and says which repeating timers it has, how often each one runs, and what it asks. Used by
 * requestBudget.test.ts, so that nobody has to type the seconds or the questions by hand. It follows the names in the code from
 * the timer's own function on (also into other files); a call through an object (`db.refresh()`) it cannot follow.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, resolve } from 'node:path';

import ts from 'typescript';

export interface Timer {
  file: string;
  /** Null: the caller of this code decides (a helper such as usePoll). */
  everyMs: number | null;
  /** Functions of the gym server, and paths on our own server, sorted. */
  asks: string[];
}

const TIMERS = new Set(['setInterval', 'startVisiblePoll', 'usePoll', 'startRenewLooks']);
/** What sends a question; the first argument is its name. */
const SENDS = new Set(['call', 'callOnce', 'rpc', 'payCall', 'fetch', 'fetchImpl', 'fetcher']);

const slash = (p: string) => p.replace(/\\/g, '/');
const nameOf = (e: ts.Expression): string | null => (ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : null);

export function timersOf(root: string, change: (file: string, text: string) => string = (_f, t) => t): Timer[] {
  const files = new Map<string, ts.SourceFile>();
  const read = (file: string): ts.SourceFile => {
    let s = files.get(file);
    if (!s) {
      s = ts.createSourceFile(file, change(slash(file.slice(root.length + 1)), readFileSync(file, 'utf8')), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      files.set(file, s);
    }
    return s;
  };

  const fileOf = (from: string, spec: string): string | null => {
    if (!spec.startsWith('.')) return null;
    const base = resolve(dirname(from), spec);
    return [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].map(normalize).find((p) => existsSync(p)) ?? null;
  };

  /** What a block or a file declares itself: a value to follow, or null (a parameter, or a part of an object). */
  const scopes = new Map<ts.Node, Map<string, ts.Node | null>>();
  const scopeOf = (at: ts.Node): Map<string, ts.Node | null> => {
    const have = scopes.get(at);
    if (have) return have;
    const own = new Map<string, ts.Node | null>();
    scopes.set(at, own);
    const binding = (n: ts.BindingName, value: ts.Node | null): void => {
      if (ts.isIdentifier(n)) own.set(n.text, value);
      else for (const e of n.elements) if (ts.isBindingElement(e)) binding(e.name, null);
    };
    if (ts.isFunctionLike(at)) for (const p of at.parameters) binding(p.name, null);
    if (ts.isForOfStatement(at) && ts.isVariableDeclarationList(at.initializer)) for (const d of at.initializer.declarations) binding(d.name, null);
    if (ts.isCatchClause(at) && at.variableDeclaration) binding(at.variableDeclaration.name, null);
    if (ts.isBlock(at) || ts.isSourceFile(at)) {
      for (const x of at.statements) {
        if (ts.isFunctionDeclaration(x) && x.name && x.body) own.set(x.name.text, x);
        if (ts.isVariableStatement(x)) for (const d of x.declarationList.declarations) binding(d.name, d.initializer ?? null);
      }
    }
    return own;
  };

  /** A name from another file: its file, and its name there ('*' = the whole file). */
  const imports = new Map<string, Map<string, { file: string; name: string }>>();
  const importsOf = (file: string): Map<string, { file: string; name: string }> => {
    const have = imports.get(file);
    if (have) return have;
    const from = new Map<string, { file: string; name: string }>();
    imports.set(file, from);
    for (const x of read(file).statements) {
      if (!(ts.isImportDeclaration(x) || ts.isExportDeclaration(x)) || !x.moduleSpecifier || !ts.isStringLiteral(x.moduleSpecifier)) continue;
      const parts = ts.isImportDeclaration(x) ? x.importClause?.namedBindings : x.exportClause;
      const to = parts ? fileOf(file, x.moduleSpecifier.text) : null;
      if (!to || !parts) continue;
      if (ts.isNamespaceImport(parts) || ts.isNamespaceExport(parts)) from.set(parts.name.text, { file: to, name: '*' });
      else for (const e of parts.elements) from.set(e.name.text, { file: to, name: (e.propertyName ?? e.name).text });
    }
    return from;
  };

  type Found = { file: string; node: ts.Node } | null;
  /** A name at the top of a file, or one that the file takes from another file. */
  const top = (file: string, name: string, deep = 0): Found => {
    const own = scopeOf(read(file)).get(name);
    if (own) return { file, node: own };
    const from = importsOf(file).get(name);
    return from && from.name !== '*' && deep < 5 ? top(from.file, from.name, deep + 1) : null;
  };
  /** What a name means at the place where it stands. */
  const find = (file: string, x: ts.Identifier): Found => {
    for (let at: ts.Node | undefined = x.parent; at && !ts.isSourceFile(at); at = at.parent) {
      const own = scopeOf(at);
      if (own.has(x.text)) {
        const node = own.get(x.text);
        return node ? { file, node } : null;
      }
    }
    return top(file, x.text);
  };

  const numberOf = (file: string, e: ts.Node | undefined, deep = 0): number | null => {
    if (!e || deep > 5) return null;
    if (ts.isNumericLiteral(e)) return Number(e.text.replace(/_/g, ''));
    if (ts.isParenthesizedExpression(e)) return numberOf(file, e.expression, deep + 1);
    if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AsteriskToken) {
      const a = numberOf(file, e.left, deep + 1);
      const b = numberOf(file, e.right, deep + 1);
      return a === null || b === null ? null : a * b;
    }
    if (ts.isIdentifier(e)) {
      const to = find(file, e);
      return to ? numberOf(to.file, to.node, deep + 1) : null;
    }
    return null;
  };

  const asksOf = (file: string, start: ts.Node): string[] => {
    const out = new Set<string>();
    const seen = new Set<ts.Node>();
    const go = (at: string, node: ts.Node): void => {
      if (seen.has(node)) return;
      seen.add(node);
      const visit = (x: ts.Node): void => {
        if (ts.isCallExpression(x)) {
          const by = nameOf(x.expression);
          const first = x.arguments[0];
          if (by && SENDS.has(by) && first) {
            const what = ts.isIdentifier(first) ? find(at, first)?.node : first;
            if (what && ts.isStringLiteralLike(what)) out.add(by === 'payCall' ? `/api/pay/${what.text}` : what.text);
          }
        }
        if (ts.isPropertyAccessExpression(x) && ts.isIdentifier(x.expression)) {
          const all = importsOf(at).get(x.expression.text);
          const to = all?.name === '*' ? top(all.file, x.name.text) : null;
          if (to) go(to.file, to.node);
        }
        if (ts.isTypeNode(x)) return;
        // A name that is used (not the name after a dot, and not the key of an object).
        if (ts.isIdentifier(x) && !(ts.isPropertyAccessExpression(x.parent) && x.parent.name === x) && !(ts.isPropertyAssignment(x.parent) && x.parent.name === x)) {
          const to = find(at, x);
          if (to) go(to.file, to.node);
        }
        ts.forEachChild(x, visit);
      };
      visit(node);
    };
    go(file, start);
    return [...out].sort();
  };

  const list = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => join(root, f));
  const timers: Timer[] = [];
  for (const file of list) {
    const text = change(slash(file.slice(root.length + 1)), readFileSync(file, 'utf8'));
    if (![...TIMERS].some((t) => text.includes(`${t}(`))) continue;
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const by = nameOf(node.expression);
        if (by && TIMERS.has(by) && node.arguments[0]) {
          const every = node.arguments[by === 'startRenewLooks' ? 2 : 1];
          const ms = by === 'startRenewLooks' && !every ? renewEvery(file) : numberOf(file, every);
          timers.push({ file: slash(file.slice(root.length + 1)), everyMs: ms, asks: asksOf(file, node.arguments[0]) });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(read(file));
  }
  /** startRenewLooks without a time: its own usual one. */
  function renewEvery(file: string): number | null {
    const at = importsOf(file).get('startRenewLooks');
    const to = at ? top(at.file, 'RENEW_PAYS_EVERY_MS') : null;
    return to ? numberOf(to.file, to.node) : null;
  }
  return timers;
}

/** A constant of the panel's code, by file and name, in milliseconds. */
export function constantOf(root: string, file: string, name: string): number {
  const m = new RegExp(`const ${name} = ([\\d_ *]+);`).exec(readFileSync(join(root, file), 'utf8'));
  if (!m) throw new Error(`${name} is not in ${file}`);
  return m[1].split('*').reduce((n, x) => n * Number(x.replace(/[_ ]/g, '')), 1);
}
