import type { IncomingMessage, ServerResponse } from "node:http";

import { appAllowsRole, deliveryRole, readAppClient } from "./appClient";
import { requestLogin, verifyLogin } from "./deliveryService";
import { handlePb, handlePbAuth } from "./pbHttp";
import { executeRpc, writeJson } from "./rpcHttp";

function pathname(req: IncomingMessage) {
  return (req.url ?? "/").split("?")[0] || "/";
}

export async function handleV1(req: IncomingMessage, res: ServerResponse, onHandled?: () => void): Promise<boolean> {
  const path = pathname(req);
  if (!path.startsWith("/api/v1/")) return false;
  if (req.method === "OPTIONS") {
    writeJson(res, 204, {});
    return true;
  }
  const app = readAppClient(req.headers["x-app-client"]);
  if (!app) {
    writeJson(res, 400, { error: "x-app-client kerak." });
    return true;
  }
  try {
    if (path.startsWith("/api/v1/auth/")) {
      await routeAuth(req, res, path.slice("/api/v1/auth".length) || "/", app);
      return true;
    }
    if (path.startsWith("/api/v1/eg/")) {
      if (app === "probazar") {
        writeJson(res, 403, { error: "Express Go yo‘li ProBazar uchun yopiq." });
        return true;
      }
      const rest = path.slice("/api/v1/eg".length) || "/";
      if (req.method === "POST" && rest === "/rpc") {
        await executeRpc(req, res, onHandled, { app, guardReveal: true });
        return true;
      }
      writeJson(res, 404, { error: "Topilmadi." });
      return true;
    }
    if (path.startsWith("/api/v1/pb/")) {
      if (app !== "probazar") {
        writeJson(res, 403, { error: "ProBazar yo‘li bu ilova uchun yopiq." });
        return true;
      }
      await handlePb(req, res, path.slice("/api/v1/pb".length) || "/");
      return true;
    }
    writeJson(res, 404, { error: "Topilmadi." });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Server xato.";
    writeJson(res, 400, { error: message });
  }
  return true;
}

async function routeAuth(req: IncomingMessage, res: ServerResponse, path: string, app: "expressgo_client" | "expressgo_driver" | "probazar") {
  if (app === "probazar") {
    await handlePbAuth(req, res, path, app);
    return;
  }
  if (req.method !== "POST" || (path !== "/send-code" && path !== "/login")) {
    writeJson(res, 404, { error: "Topilmadi." });
    return;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as { phone?: string; code?: string; role?: string };
  const requested = body.role ?? (app === "expressgo_driver" ? "driver" : "client");
  if (!appAllowsRole(app, requested)) {
    writeJson(res, 403, { error: "Bu ilova uchun rol mos emas." });
    return;
  }
  const role = deliveryRole(app, requested);
  if (!role) {
    writeJson(res, 403, { error: "Bu ilova uchun rol mos emas." });
    return;
  }
  if (path === "/send-code") {
    writeJson(res, 200, await requestLogin({ role, phone: body.phone ?? "" }));
    return;
  }
  const session = await verifyLogin({ role, phone: body.phone ?? "", code: body.code ?? "" });
  writeJson(res, 200, session);
}
