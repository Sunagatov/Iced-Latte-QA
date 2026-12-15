import type { Change, State } from "./model.ts";
type Session = {
  csrf: string;
  authenticated: boolean;
  owner: boolean;
  google: boolean;
  password: boolean;
};
let session: Session;
export class RequestError extends Error {
  status: number;
  constructor(status: number) {
    super(String(status));
    this.status = status;
  }
}
async function request(path: string, body?: string | URLSearchParams) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["X-CSRF-TOKEN"] = session.csrf;
  if (typeof body === "string") headers["Content-Type"] = "application/json";
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers,
    body,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new RequestError(res.status);
  return res;
}
export async function identify(): Promise<Session> {
  session = await (await request("/api/session")).json();
  return session;
}
export async function login(form: HTMLFormElement) {
  const value = (field: string) =>
    (form.elements.namedItem(field) as HTMLInputElement).value;
  await request(
    "/login",
    new URLSearchParams({
      username: value("email"),
      password: value("password"),
    }),
  );
  return identify();
}
export async function logout() {
  await request("/logout", new URLSearchParams());
  location.replace("/");
}
export async function read(): Promise<State> {
  return (await request("/api/board")).json();
}
export function save(revision: number, commands: Change[]) {
  const body = JSON.stringify({
    request: crypto.randomUUID(),
    revision,
    commands,
  });
  return async (): Promise<State> => (await request("/api/board", body)).json();
}

// Serialise commits, retry lost acknowledgements with the original request ID,
// and stop later writes at the failed revision until the user resolves it.
export class Writer {
  queue: {
    commands: Change[];
    done: (ok: boolean) => void;
    after?: () => void;
    submit?: () => Promise<State>;
  }[] = [];
  running = false;
  blocked = false;
  revision: number;
  update: (s: State) => void;
  fail: (s: number) => void;
  constructor(
    revision: number,
    update: (s: State) => void,
    fail: (s: number) => void,
  ) {
    this.revision = revision;
    this.update = update;
    this.fail = fail;
  }
  send = (commands: Change[], after?: () => void) =>
    new Promise<boolean>((done) => {
      this.queue.push({ commands, after, done });
      void this.drain();
    });
  async drain() {
    if (this.blocked || this.running) return;
    this.running = true;
    while (this.queue.length) {
      const item = this.queue[0];
      item.submit ??= save(this.revision, item.commands);
      let fresh: State;
      try {
        fresh = await item.submit();
      } catch (e) {
        const status = e instanceof RequestError ? e.status : 500;
        if (status === 422 || status === 400) {
          this.queue.shift();
          item.done(false);
        } else this.blocked = true;
        this.fail(status);
        if (this.blocked) break;
        continue;
      }
      this.revision = fresh.revision;
      this.update(fresh);
      this.queue.shift();
      item.done(true);
      item.after?.();
    }
    this.running = false;
  }
}
