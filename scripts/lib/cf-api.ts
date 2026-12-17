/**
 * Minimal Cloudflare REST client for the scripts. Token from CLOUDFLARE_API_TOKEN
 * (in cloud sessions the proxy injects it and the variable can stay unset).
 * Run scripts with NODE_USE_ENV_PROXY=1 where an HTTPS proxy is needed.
 */
export const API = "https://api.cloudflare.com/client/v4";

export async function cf(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (process.env.CLOUDFLARE_API_TOKEN && !headers.has("authorization")) headers.set("authorization", `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`);
  const res = await fetch(API + path, { ...init, headers });
  if (!res.ok) {
    // Cloudflare errors carry codes and messages, never our data; safe to print.
    const body = await res.text().catch(() => "");
    throw new Error(`${init.method ?? "GET"} ${path}: HTTP ${res.status} ${body.slice(0, 300)}`);
  }
  return res;
}

export async function cfJson<T>(path: string, init?: RequestInit): Promise<T> {
  return ((await (await cf(path, init)).json()) as { result: T }).result;
}

export async function accountId(): Promise<string> {
  if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID;
  const accounts = await cfJson<{ id: string }[]>("/accounts");
  if (accounts.length !== 1) throw new Error("Set CLOUDFLARE_ACCOUNT_ID: the token sees several accounts");
  return accounts[0].id;
}
