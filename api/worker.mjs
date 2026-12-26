import { DurableObject } from "cloudflare:workers";
import binary from "../interface/bounds.bin";
import { activations, valid } from "./point.mjs";

const bounds = new Float32Array(binary);
const origin = "https://bnitzlab.github.io";
const headers = { "Access-Control-Allow-Origin": origin, "Cache-Control": "no-store" };

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (request.method !== "POST" || !["/explain", "/status"].includes(path)) {
      return new Response(null, { status: 404 });
    }
    if (request.headers.get("Origin") !== origin) return new Response(null, { status: 403 });
    if (request.headers.get("Content-Length") !== "3584") return new Response(null, { status: 400, headers });
    const key = await request.text();
    if (!valid(key)) return new Response(null, { status: 400, headers });
    try {
      const point = env.POINTS.getByName(key);
      const result = await point.read(key, path === "/explain", request.headers.get("CF-Connecting-IP"));
      return Response.json(result, { status: result.status, headers });
    } catch {
      return Response.json({ status: 502 }, { status: 502, headers });
    }
  },
};

// A single object owns each complete point. Persist the job before replying so
// it continues to completion even if every visitor closes the page.
export class Point extends DurableObject {
  async read(key, create, ip) {
    const saved = this.ctx.storage.kv.get("point");
    if (saved?.explanation) return { status: 200, explanation: saved.explanation };
    if (saved?.job) return { status: 202 };
    if (!create) return { status: 404 };
    if (!this.env.RUNPOD_API_KEY || !this.env.RUNPOD_ENDPOINT) return { status: 503 };

    // Hold the gate only for submission, never while waiting for a cold GPU.
    return this.ctx.blockConcurrencyWhile(async () => {
      if (this.ctx.storage.kv.get("point")) return { status: 202 };
      if (!(await this.env.GENERATIONS.limit({ key: ip })).success) return { status: 429 };
      const response = await this.runpod("/run", {
        input: { activations: activations(key, bounds) },
        policy: { ttl: 900000 },
      });
      if (!response.ok) return { status: 502 };
      const { id } = await response.json();
      if (!id) return { status: 502 };
      this.ctx.storage.kv.put("point", { key, job: id, started: Date.now() });
      await this.ctx.storage.setAlarm(Date.now() + 2000);
      return { status: 202 };
    });
  }

  runpod(path, body) {
    return fetch("https://api.runpod.ai/v2/" + this.env.RUNPOD_ENDPOINT + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + this.env.RUNPOD_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  }

  async alarm() {
    const state = this.ctx.storage.kv.get("point");
    if (!state?.job) return;
    let result;
    try {
      const response = await this.runpod("/status/" + encodeURIComponent(state.job));
      if (response.ok) result = await response.json();
    } catch { /* Resume polling the same job after a transient failure. */ }
    const text = result?.output?.explanation;
    if (result?.status === "COMPLETED" && typeof text === "string" && text.trim()) {
      this.ctx.storage.kv.put("point", { key: state.key, explanation: text.trim() });
    } else if ((!result || ["IN_QUEUE", "IN_PROGRESS"].includes(result.status))
               && Date.now() - state.started < 930000) {
      await this.ctx.storage.setAlarm(Date.now() + (result?.status === "IN_PROGRESS" ? 1000 : 3000));
    } else {
      this.ctx.storage.kv.delete("point");
    }
  }
}
