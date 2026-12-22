import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { brotliCompressSync, deflateSync, gzipSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchPublic, MAX_BYTES } from "@/server/recipe-fetch";

// Le serveur de test écoute sur 127.0.0.1 : seule cette adresse passe pour publique, sauf pendant les refus.
const net = vi.hoisted(() => ({ allowTestServer: true, resolve: {} as Record<string, string> }));
vi.mock("@/engine/import/url", async (original) => {
  const real = await original<typeof import("@/engine/import/url")>();
  return {
    ...real,
    isPrivateIp: (ip: string) => !(net.allowTestServer && ip === "127.0.0.1") && real.isPrivateIp(ip),
  };
});
vi.mock("node:dns", async (original) => ({
  ...(await original<typeof import("node:dns")>()),
  lookup: (host: string, _: unknown, done: (e: Error | null, a?: unknown) => void) => {
    const address = net.resolve[host];
    if (address) done(null, [{ address, family: 4 }]);
    else done(new Error("ENOTFOUND"));
  },
}));
// Ancienne vérification séparée : elle voyait une adresse publique, la connexion une autre.
vi.mock("node:dns/promises", () => ({ lookup: async () => [{ address: "93.184.216.34", family: 4 }] }));

const PDF = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x00, 0xff, 0x80]);
let server: Server;
let base: string;
let hits: string[] = [];

const send = (res: ServerResponse, body: string | Buffer, type = "text/html", encoding?: string) => {
  res.writeHead(200, { "content-type": type, ...(encoding && { "content-encoding": encoding }) });
  res.end(body);
};

beforeAll(async () => {
  server = createServer((req, res) => {
    hits.push(req.url!);
    const path = req.url!;
    if (path === "/gzip") return send(res, gzipSync("<h1>gzip</h1>"), "text/html", "gzip");
    if (path === "/deflate") return send(res, deflateSync("<h1>deflate</h1>"), "text/html", "deflate");
    if (path === "/br") return send(res, brotliCompressSync("<h1>br</h1>"), "text/html", "br");
    if (path === "/pdf") return send(res, PDF, "application/pdf");
    if (path === "/big") return send(res, "a".repeat(MAX_BYTES + 10));
    if (path === "/bomb") return send(res, gzipSync("a".repeat(MAX_BYTES + 10)), "text/html", "gzip");
    if (path === "/silent") return;
    if (path === "/stalls") return void res.writeHead(200, { "content-type": "text/html" }).write("<h1>");
    if (path === "/cut") {
      res.writeHead(200, { "content-type": "text/html", "content-length": "100" });
      return void res.write("<h1>", () => res.destroy());
    }
    if (path === "/moved") return void res.writeHead(302, { location: "/gzip" }).end();
    if (path === "/to-ip") return void res.writeHead(302, { location: "http://127.0.0.2/admin" }).end();
    if (path === "/to-name")
      return void res.writeHead(302, { location: "http://intranet.example/admin" }).end();
    res.writeHead(404).end();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://cantine.example:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});
beforeEach(() => {
  hits = [];
  net.allowTestServer = true;
  net.resolve = { "cantine.example": "127.0.0.1", "intranet.example": "10.0.0.1" };
});

const get = async (path: string, timeoutMs?: number) => {
  const res = await fetchPublic(base + path, "menu", { timeoutMs });
  return res.ok ? res.bytes.toString("latin1") : res.error;
};

describe("connexion réelle de fetchPublic", () => {
  it("refuse un nom qui mène à une adresse interne au moment de la connexion, sans rien envoyer", async () => {
    net.allowTestServer = false;
    expect(await get("/gzip")).toBe("blocked");
    expect(hits).toEqual([]);
  });

  it("refuse un nom introuvable", async () => {
    net.resolve = {};
    expect(await get("/gzip")).toBe("blocked");
  });

  it("refuse une redirection vers une adresse interne, écrite en chiffres ou par un nom", async () => {
    expect(await get("/to-ip")).toBe("blocked");
    expect(await get("/to-name")).toBe("blocked");
    expect(hits).toEqual(["/to-ip", "/to-name"]);
  });

  it("suit une redirection permise et décompresse", async () => {
    expect(await get("/moved")).toBe("<h1>gzip</h1>");
    expect(await get("/deflate")).toBe("<h1>deflate</h1>");
    expect(await get("/br")).toBe("<h1>br</h1>");
  });

  it("rend un PDF octet pour octet", async () => {
    expect(await get("/pdf")).toBe(PDF.toString("latin1"));
  });

  it("coupe au délai, avant la réponse comme pendant la lecture", async () => {
    expect(await get("/silent", 200)).toBe("timeout");
    expect(await get("/stalls", 200)).toBe("timeout");
  });

  it("refuse une page trop grosse, même compressée", async () => {
    expect(await get("/big")).toBe("too_big");
    expect(await get("/bomb")).toBe("too_big");
  });

  it("signale une erreur HTTP et une réponse tronquée", async () => {
    expect(await get("/absent")).toBe("http");
    expect(await get("/cut")).toBe("network");
  });
});
