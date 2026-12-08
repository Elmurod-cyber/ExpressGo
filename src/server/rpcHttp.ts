import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { actorStore } from "./actorContext";
import { actorFromToken, deliveryDatabaseStatus, rememberActor } from "./deliveryService";
import { handleLoginBot } from "./loginBot";
import { handlePartner } from "./partner";
import { PUBLIC_RPC, RPC, type RpcName } from "./rpc";
import { setGuestActor } from "./store";
import { tripDatabaseStatus } from "./tripDb";
import { appAllowsRole, type AppClient } from "./appClient";
import { handlePrivacy } from "./privacyHttp";
import { handleV1 } from "./v1Http";

setGuestActor(() => actorStore.getStore() ?? null);

export function writeJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, x-app-client",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  });
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(chunk as Buffer));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8") || "{}"));
    req.on("error", reject);
  });
}

export function createRpcServer(onHandled?: () => void) {
  return createServer((req, res) => {
    if (handlePrivacy(req, res)) return;
    void handleV1(req, res, onHandled).then((v1Handled) => {
      if (v1Handled) return;
    void handleLoginBot(req, res).then((loginHandled) => {
      if (loginHandled) return;
      void handlePartner(req, res, onHandled).then((handled) => {
        if (handled) return;
        routeRpc(req, res, onHandled);
      });
    });
    });
  });
}

export function routeRpc(req: IncomingMessage, res: ServerResponse, onHandled?: () => void) {
  if (req.method === "OPTIONS") {
    writeJson(res, 204, {});
    return;
  }
  if (req.method === "GET" && req.url === "/health") {
    const trips = tripDatabaseStatus();
    const delivery = deliveryDatabaseStatus();
    writeJson(res, 200, {
      ok: true,
      name: "Express Go",
      tripsDb: trips.ready,
      tripsDbReason: trips.ready ? undefined : trips.reason,
      deliveryDb: delivery.ready,
      deliveryDbReason: delivery.ready ? undefined : delivery.reason,
    });
    return;
  }
  if (req.method !== "POST" || req.url !== "/rpc") {
    writeJson(res, 404, { error: "Topilmadi." });
    return;
  }
  void executeRpc(req, res, onHandled);
}

export type RpcGate = { app?: AppClient; guardReveal?: boolean };

export async function executeRpc(req: IncomingMessage, res: ServerResponse, onHandled?: () => void, gate?: RpcGate) {
  try {
        const raw = await readBody(req);
        const payload = JSON.parse(raw) as { method?: string; args?: unknown[] };
        const method = payload.method as RpcName | undefined;
        if (!method || !(method in RPC)) {
          writeJson(res, 400, { error: "Noma'lum so'rov." });
          return;
        }
        const args = Array.isArray(payload.args) ? payload.args : [];
        const header = req.headers.authorization ?? "";
        const headerValue = Array.isArray(header) ? header[0] : header;
        const match = /^Bearer\s+(\S+)/i.exec(headerValue);
        const actor = match ? await actorFromToken(match[1]) : null;
        if (gate?.app && actor && !appAllowsRole(gate.app, actor.role)) {
          writeJson(res, 403, { error: "Bu ilova uchun rol mos emas." });
          return;
        }
        const revealLocked = gate?.guardReveal && method === "revealTripPhone";
        if ((revealLocked || !PUBLIC_RPC.has(method)) && !actor) {
          writeJson(res, 401, { error: "Sessiya yo'q. Qayta kiring." });
          return;
        }
        if (revealLocked && actor?.role !== "courier") {
          writeJson(res, 403, { error: "Telefonni faqat haydovchi ko‘radi." });
          return;
        }
        if (actor) rememberActor(actor);
        const result = await actorStore.run(actor, () => (RPC[method] as (...next: unknown[]) => unknown)(...args));
        onHandled?.();
        writeJson(res, 200, { result });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Server xato.";
    writeJson(res, 400, { error: message });
  }
}
