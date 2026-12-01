import http from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import {
    deleteAsset,
    listAssets,
    replaceAsset,
    streamFileWithRange,
    uploadAsset,
} from "./assets.ts";
import {
    createCanvas,
    deleteCanvas,
    getCanvas,
    listCanvases,
    saveCanvas,
} from "./canvases.ts";
import {
    adoptCandidate,
    buildShotBoard,
    completeCloudCandidate,
    createCard,
    deleteCard,
    dispatchCard,
    failCloudCandidate,
    getCard,
    listCards,
    rejectCandidate,
    restoreCandidateToCard,
    syncCandidateJob,
    syncUpscaleJob,
    updateCard,
    upscaleCandidate,
} from "./cards.ts";
import { createEngineClient, EngineClientError } from "./engine-client.ts";
import { dispatchImage, getImageJob, resolveCachedImage, type ImageDispatch } from "./image-dispatch.ts";
import { HttpError, resolveSafeInside } from "./fs-utils.ts";
import {
    createProject,
    getProjectDir,
    listProjects,
    readStudioConfig,
    setActiveProject,
} from "./projects.ts";
import type { BridgeHealth, CanvasDocument, VideoCard } from "./types.ts";

const MAX_BODY_BYTES = 200 * 1024 * 1024;
const DEFAULT_ENGINE_URL = "http://127.0.0.1:8199";

export type BridgeServerOptions = {
    studioRoot: string;
    engineUrl?: string;
    port?: number;
    host?: string;
};

function setCorsHeaders(res: ServerResponse): void {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, HEAD");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Range, Authorization");
    res.setHeader(
        "Access-Control-Expose-Headers",
        "Content-Range, Accept-Ranges, Content-Length",
    );
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
    const body = Buffer.from(JSON.stringify(data), "utf8");
    setCorsHeaders(res);
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": String(body.length),
        "Cache-Control": "no-store",
    });
    res.end(body);
}

async function readRawBody(req: IncomingMessage, maxBytes = MAX_BODY_BYTES): Promise<Buffer> {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += buf.length;
        if (total > maxBytes) {
            throw new HttpError(413, `请求体超过最大限制 (${maxBytes} bytes)`);
        }
        chunks.push(buf);
    }
    return Buffer.concat(chunks);
}

async function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
    const raw = await readRawBody(req);
    if (raw.length === 0) {
        return {} as T;
    }
    try {
        return JSON.parse(raw.toString("utf8")) as T;
    } catch (err) {
        throw new HttpError(
            400,
            `JSON 解析失败: ${err instanceof Error ? err.message : String(err)}`,
        );
    }
}

function decodeSeg(raw: string): string {
    try {
        return decodeURIComponent(raw);
    } catch {
        throw new HttpError(400, `无效的 URL 编码片段: ${raw}`);
    }
}

export function createBridgeServer(options: BridgeServerOptions) {
    const studioRoot = path.resolve(options.studioRoot);
    const host = options.host || "127.0.0.1";
    const configuredPort = options.port ?? 17373;

    const resolveEngineUrl = async (): Promise<string> => {
        if (options.engineUrl && options.engineUrl.trim()) {
            return options.engineUrl.trim();
        }
        const cfg = await readStudioConfig(studioRoot);
        return cfg.h3_engine?.api_url?.trim() || DEFAULT_ENGINE_URL;
    };

    const engineClient = createEngineClient(resolveEngineUrl);

    const getBoundPort = (): number => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
            return addr.port;
        }
        return configuredPort;
    };

    const handleRequest = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
        setCorsHeaders(res);
        const method = (req.method || "GET").toUpperCase();
        if (method === "OPTIONS") {
            res.writeHead(204);
            res.end();
            return;
        }

        const urlObj = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
        const pathname = urlObj.pathname.replace(/\/+$/, "") || "/";
        const query = urlObj.searchParams;
        const segments = pathname === "/" ? [] : pathname.slice(1).split("/").map(decodeSeg);

        // GET /api/health
        if (method === "GET" && pathname === "/api/health") {
            const [cfg, engineUrl, health] = await Promise.all([
                readStudioConfig(studioRoot),
                resolveEngineUrl(),
                engineClient.checkHealth(),
            ]);
            const payload: BridgeHealth = {
                ok: true,
                service: "aigc-studio-bridge",
                port: getBoundPort(),
                studioRoot,
                activeProject: cfg.active_project ?? null,
                engineUrl,
                engineHealthy: health.healthy,
            };
            sendJson(res, 200, payload);
            return;
        }

        // GET /api/projects
        if (method === "GET" && pathname === "/api/projects") {
            sendJson(res, 200, await listProjects(studioRoot));
            return;
        }

        // POST /api/projects
        if (method === "POST" && pathname === "/api/projects") {
            const body = await readJsonBody<{
                projectId: string;
                title: string;
                summary?: string;
                aspect?: string;
            }>(req);
            sendJson(res, 201, await createProject(studioRoot, body));
            return;
        }

        // POST /api/projects/active
        if (method === "POST" && pathname === "/api/projects/active") {
            const body = await readJsonBody<{ projectId: string }>(req);
            sendJson(res, 200, await setActiveProject(studioRoot, body.projectId));
            return;
        }

        if (method === "POST" && pathname === "/api/engine/image-dispatch") {
            sendJson(res, 202, await dispatchImage(studioRoot, engineClient, await readJsonBody<ImageDispatch>(req)));
            return;
        }

        const imageJob = /^\/api\/engine\/image-jobs\/([^/]+)$/.exec(pathname);
        if (method === "GET" && imageJob) {
            sendJson(res, 200, await getImageJob(studioRoot, engineClient, decodeSeg(imageJob[1]), query.get("projectId")));
            return;
        }

        if (method === "GET" && pathname === "/api/engine/cached-image") {
            await streamFileWithRange(req, res, await resolveCachedImage(studioRoot, query.get("file") || ""));
            return;
        }

        // GET /api/engine/profiles
        if (method === "GET" && pathname === "/api/engine/profiles") {
            const refresh = query.get("refresh") === "1" || query.get("refresh") === "true";
            try {
                const profiles = await engineClient.getProfiles(refresh);
                sendJson(res, 200, { ok: true, engineHealthy: true, profiles });
            } catch (err) {
                sendJson(res, 200, {
                    ok: false,
                    engineHealthy: false,
                    error: err instanceof Error ? err.message : String(err),
                    profiles: [],
                });
            }
            return;
        }

        // POST /api/engine/profiles/reload
        if (method === "POST" && pathname === "/api/engine/profiles/reload") {
            const profiles = await engineClient.getProfiles(true);
            sendJson(res, 200, { ok: true, profiles });
            return;
        }

        // Project-scoped routes: /api/projects/:projectId/...
        if (segments[0] === "api" && segments[1] === "projects" && segments.length >= 4) {
            const projectId = segments[2];
            const projectDir = await getProjectDir(studioRoot, projectId);
            const sub = segments.slice(3);

            // Assets
            if (method === "GET" && sub.length === 1 && sub[0] === "assets") {
                sendJson(res, 200, await listAssets(projectDir, projectId));
                return;
            }
            if (
                method === "POST" &&
                sub.length === 2 &&
                sub[0] === "assets" &&
                sub[1] === "upload"
            ) {
                const dir = query.get("dir") || "";
                const filename = query.get("filename") || "";
                const bytes = await readRawBody(req);
                sendJson(res, 201, await uploadAsset(projectDir, dir, filename, bytes));
                return;
            }
            if (
                method === "PUT" &&
                sub.length === 2 &&
                sub[0] === "assets" &&
                sub[1] === "file"
            ) {
                const relPath = query.get("relPath") || "";
                const bytes = await readRawBody(req);
                sendJson(res, 200, await replaceAsset(projectDir, relPath, bytes));
                return;
            }
            if (
                method === "DELETE" &&
                sub.length === 2 &&
                sub[0] === "assets" &&
                sub[1] === "file"
            ) {
                const relPath = query.get("relPath") || "";
                sendJson(res, 200, await deleteAsset(projectDir, relPath));
                return;
            }

            // File streaming
            if ((method === "GET" || method === "HEAD") && sub.length === 1 && sub[0] === "file") {
                const relPath = query.get("relPath") || "";
                const absPath = resolveSafeInside(projectDir, relPath);
                await streamFileWithRange(req, res, absPath);
                return;
            }
            if (
                (method === "GET" || method === "HEAD") &&
                sub.length === 2 &&
                sub[0] === "frozen-blobs"
            ) {
                const blobsRoot = path.join(projectDir, ".workbench", "frozen-blobs");
                const absPath = resolveSafeInside(blobsRoot, sub[1]);
                await streamFileWithRange(req, res, absPath);
                return;
            }

            // Canvases
            if (sub[0] === "canvases") {
                if (method === "GET" && sub.length === 1) {
                    sendJson(res, 200, await listCanvases(projectDir));
                    return;
                }
                if (method === "POST" && sub.length === 1) {
                    const body = await readJsonBody<{
                        title?: string;
                        duplicateFromCanvasId?: string;
                        canvas?: Partial<CanvasDocument>;
                    }>(req);
                    sendJson(res, 201, await createCanvas(projectDir, body));
                    return;
                }
                if (sub.length === 2) {
                    const canvasId = sub[1];
                    if (method === "GET") {
                        sendJson(res, 200, await getCanvas(projectDir, canvasId));
                        return;
                    }
                    if (method === "PUT") {
                        const body = await readJsonBody<Partial<CanvasDocument>>(req);
                        sendJson(res, 200, await saveCanvas(projectDir, canvasId, body));
                        return;
                    }
                    if (method === "DELETE") {
                        sendJson(res, 200, await deleteCanvas(projectDir, canvasId));
                        return;
                    }
                }
            }

            // Video Cards
            if (sub[0] === "cards") {
                if (method === "GET" && sub.length === 1) {
                    sendJson(res, 200, await listCards(projectDir));
                    return;
                }
                if (method === "POST" && sub.length === 1) {
                    const body = await readJsonBody<Partial<VideoCard>>(req);
                    sendJson(res, 201, await createCard(projectDir, projectId, body));
                    return;
                }
                if (sub.length === 2) {
                    const cardId = sub[1];
                    if (method === "GET") {
                        sendJson(res, 200, await getCard(projectDir, cardId));
                        return;
                    }
                    if (method === "PUT") {
                        const body = await readJsonBody<
                            Partial<VideoCard> & { expectedRevision?: number }
                        >(req);
                        sendJson(res, 200, await updateCard(projectDir, cardId, body));
                        return;
                    }
                    if (method === "DELETE") {
                        sendJson(res, 200, await deleteCard(projectDir, cardId));
                        return;
                    }
                }
                if (method === "POST" && sub.length === 3 && sub[2] === "dispatch") {
                    const body = await readJsonBody<{
                        rerollFromCandidateId?: string;
                        seed?: number;
                        dispatchMode?: "local" | "cloud-record";
                        modelOverride?: string;
                        paramOverrides?: Record<string, unknown>;
                    }>(req);
                    sendJson(
                        res,
                        200,
                        await dispatchCard(studioRoot, projectId, sub[1], engineClient, body),
                    );
                    return;
                }
                if (sub.length >= 5 && sub[2] === "candidates") {
                    const cardId = sub[1];
                    const candidateId = sub[3];
                    const action = sub[4];

                    if (method === "POST" && sub.length === 5) {
                        if (action === "sync") {
                            sendJson(
                                res,
                                200,
                                await syncCandidateJob(projectDir, cardId, candidateId, engineClient),
                            );
                            return;
                        }
                        if (action === "complete") {
                            const ext = query.get("ext") || "mp4";
                            const bytes = await readRawBody(req);
                            sendJson(
                                res,
                                200,
                                await completeCloudCandidate(
                                    projectDir,
                                    cardId,
                                    candidateId,
                                    bytes,
                                    ext,
                                ),
                            );
                            return;
                        }
                        if (action === "fail") {
                            const body = await readJsonBody<{ error?: string; rawLog?: string }>(
                                req,
                            );
                            sendJson(
                                res,
                                200,
                                await failCloudCandidate(
                                    projectDir,
                                    cardId,
                                    candidateId,
                                    body.error || "生成失败",
                                    body.rawLog,
                                ),
                            );
                            return;
                        }
                        if (action === "adopt") {
                            sendJson(
                                res,
                                200,
                                await adoptCandidate(projectDir, cardId, candidateId),
                            );
                            return;
                        }
                        if (action === "reject") {
                            const body = await readJsonBody<{ rejected?: boolean }>(req);
                            sendJson(
                                res,
                                200,
                                await rejectCandidate(
                                    projectDir,
                                    cardId,
                                    candidateId,
                                    body.rejected,
                                ),
                            );
                            return;
                        }
                        if (action === "restore") {
                            sendJson(
                                res,
                                200,
                                await restoreCandidateToCard(projectDir, cardId, candidateId),
                            );
                            return;
                        }
                        if (action === "upscale") {
                            const body = await readJsonBody<{ aspect?: string }>(req);
                            sendJson(
                                res,
                                200,
                                await upscaleCandidate(
                                    projectDir,
                                    projectId,
                                    cardId,
                                    candidateId,
                                    engineClient,
                                    body.aspect,
                                ),
                            );
                            return;
                        }
                    }

                    if (
                        method === "POST" &&
                        sub.length === 6 &&
                        sub[4] === "upscale" &&
                        sub[5] === "sync"
                    ) {
                        sendJson(
                            res,
                            200,
                            await syncUpscaleJob(projectDir, cardId, candidateId, engineClient),
                        );
                        return;
                    }
                }
            }

            // Shot Board
            if (method === "GET" && sub.length === 1 && sub[0] === "shots") {
                sendJson(res, 200, await buildShotBoard(projectDir));
                return;
            }
        }

        throw new HttpError(404, `接口不存在: ${method} ${pathname}`);
    };

    const server = http.createServer((req, res) => {
        handleRequest(req, res).catch((err) => {
            if (res.headersSent) {
                res.destroy();
                return;
            }
            if (err instanceof HttpError) {
                sendJson(res, err.status, {
                    error: err.message,
                    ...(err.payload !== undefined ? { detail: err.payload } : {}),
                });
                return;
            }
            if (err instanceof EngineClientError) {
                const status = err.status >= 400 && err.status < 600 ? err.status : 502;
                sendJson(res, status, {
                    error: err.message,
                    rawBody: err.rawBody,
                });
                return;
            }
            sendJson(res, 500, {
                error: err instanceof Error ? err.message : "Internal Server Error",
            });
        });
    });

    const start = async (): Promise<{ host: string; port: number; url: string }> => {
        await new Promise<void>((resolve, reject) => {
            server.once("error", reject);
            server.listen(configuredPort, host, () => {
                server.removeListener("error", reject);
                resolve();
            });
        });
        const actualPort = getBoundPort();
        return {
            host,
            port: actualPort,
            url: `http://${host}:${actualPort}`,
        };
    };

    const stop = async (): Promise<void> => {
        await new Promise<void>((resolve, reject) => {
            server.close((err) => {
                if (err) reject(err);
                else resolve();
            });
        });
    };

    return { server, start, stop };
}
