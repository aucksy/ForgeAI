/**
 * R-870 (openspec/changes/plus-buying-safe): the world around the server function plus-check, made up. Tests run the REAL
 * supabase/functions/plus-check/index.ts in it. vitest.config.ts sends the function's import of the database client
 * (`jsr:@supabase/supabase-js@2`) to this file, and `openPlusCheck` puts a made-up `Deno` and `fetch` in place.
 *
 * The state hangs on globalThis: a test loads the function fresh each time (vi.resetModules), and that loads this file again.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Reply = { data?: unknown; error?: { code: string } | null };

export interface World {
  /** The settings of the function (Deno.env). */
  env: Record<string, string>;
  /** Sign-in token -> account. */
  users: Record<string, string>;
  /** Database functions by name; a name that is not here answers with an error. */
  rpc: Record<string, (args: Any) => Reply>;
  /** Rows that `from(table)…maybeSingle()` gives. */
  tables: Record<string, unknown>;
  /** Google Play's answer to a read of one purchase. */
  play: (path: string) => { status: number; body?: unknown };
  /** Google's answer to "acknowledge" (a status). */
  ack: () => number;
  /** Google's public keys for notices, or null = not readable. */
  keys: () => unknown[] | null;
  /** What happened, in order: 'play', 'ack', 'keys', and each database function by name. */
  log: string[];
  /** The arguments of each call of one database function. */
  args: Record<string, Any[]>;
  handler: ((req: Request) => Promise<Response>) | null;
}

const KEEP = '__plusCheckWorld';
const now = (): World => (globalThis as Any)[KEEP] as World;

/** The made-up database client (the function imports this name). */
export function createClient(): Any {
  return {
    auth: {
      getUser: async (jwt: string) => {
        const id = now().users[jwt];
        return id ? { data: { user: { id } }, error: null } : { data: { user: null }, error: { code: 'no_user' } };
      },
    },
    rpc: async (name: string, args: Any) => {
      const w = now();
      w.log.push(name);
      (w.args[name] ??= []).push(args);
      const r = w.rpc[name]?.(args) ?? { error: { code: 'PGRST202' } };
      return { data: r.data ?? null, error: r.error ?? null };
    },
    from: (table: string) => {
      const chain: Any = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: now().tables[table] ?? null, error: null }) };
      return chain;
    },
  };
}

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status });

async function madeUpFetch(input: Any, init?: Any): Promise<Response> {
  const w = now();
  const url = String(input);
  if (url === 'https://oauth2.googleapis.com/token') return json({ access_token: 'made-up', expires_in: 3600 });
  if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
    w.log.push('keys');
    const keys = w.keys();
    return keys ? json({ keys }) : json({}, 500);
  }
  const m = /\/applications\/com\.mettleup\.app\/(.+)$/.exec(url);
  if (!m) throw new Error(`plusCheckWorld: no such address ${url}`);
  if (init?.method === 'POST') {
    w.log.push('ack');
    return json({}, w.ack());
  }
  w.log.push('play');
  const r = w.play(m[1]);
  return json(r.body ?? {}, r.status);
}

/** A fresh world, and the function running in it. `load` = the import of index.ts (the test keeps its path in a constant). */
export async function openPlusCheck(over: Partial<World>, load: () => Promise<unknown>): Promise<World & { close: () => void }> {
  const g = globalThis as Any;
  const before = { Deno: g.Deno, fetch: g.fetch, keep: g[KEEP] };
  const w: World = {
    env: {},
    users: {},
    rpc: {},
    tables: {},
    play: () => ({ status: 404 }),
    ack: () => 200,
    keys: () => null,
    log: [],
    args: {},
    handler: null,
    ...over,
  };
  g[KEEP] = w;
  g.fetch = madeUpFetch;
  g.Deno = {
    env: { get: (k: string) => now().env[k] },
    serve: (h: World['handler']) => {
      now().handler = h;
    },
  };
  await load();
  return Object.assign(w, {
    close: () => {
      g.Deno = before.Deno;
      g.fetch = before.fetch;
      g[KEEP] = before.keep;
    },
  });
}

/** One POST to the function. */
export async function post(w: World, query: string, body: unknown, bearer?: string): Promise<{ status: number; body: Any }> {
  if (!w.handler) throw new Error('plusCheckWorld: the function did not start');
  const r = await w.handler(
    new Request(`https://x.functions/plus-check${query}`, {
      method: 'POST',
      headers: bearer ? { authorization: `Bearer ${bearer}` } : {},
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
  const text = await r.text();
  let read: unknown = text;
  try {
    read = JSON.parse(text);
  } catch {
    // a plain text answer
  }
  return { status: r.status, body: read };
}
