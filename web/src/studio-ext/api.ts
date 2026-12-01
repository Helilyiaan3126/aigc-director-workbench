import type {
    AssetTreeNode,
    BridgeHealth,
    ProfileSchema,
    ProjectAsset,
    ShotBoardItem,
    StudioProjectSummary,
    VideoCard,
} from "./types";

const BRIDGE_BASE = (typeof import.meta !== "undefined" && import.meta.env?.VITE_STUDIO_BRIDGE_URL) || "http://127.0.0.1:17373";

export function studioBridgeUrl(path: string): string {
    return `${BRIDGE_BASE.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

export function projectFileUrl(projectId: string, relPath: string, cacheBust?: string | number): string {
    const q = new URLSearchParams({ relPath });
    if (cacheBust !== undefined) q.set("v", String(cacheBust));
    return studioBridgeUrl(`/api/projects/${encodeURIComponent(projectId)}/file?${q.toString()}`);
}

export function frozenBlobUrl(projectId: string, frozenBlobFile: string): string {
    return studioBridgeUrl(`/api/projects/${encodeURIComponent(projectId)}/frozen-blobs/${encodeURIComponent(frozenBlobFile)}`);
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(studioBridgeUrl(path), {
        ...init,
        headers: {
            ...(init?.body && !(init.body instanceof ArrayBuffer) && !(init.body instanceof Uint8Array) && typeof init.body === "string"
                ? { "Content-Type": "application/json" }
                : {}),
            ...(init?.headers || {}),
        },
    });
    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    try {
        parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
        parsed = { error: text || `HTTP ${response.status}` };
    }
    if (!response.ok) {
        const message = typeof parsed.error === "string" ? parsed.error : Array.isArray(parsed.errors) ? parsed.errors.join("; ") : `HTTP ${response.status}`;
        const err = new Error(message) as Error & { status?: number; payload?: unknown };
        err.status = response.status;
        err.payload = parsed;
        throw err;
    }
    return parsed as T;
}

export type EngineImageDispatch = {
    projectId?: string;
    profileId: string;
    prompt: string;
    params?: Record<string, unknown>;
    references?: Array<{ relPath?: string; dataUrl?: string; name?: string }>;
};

export function dispatchEngineImage(payload: EngineImageDispatch, signal?: AbortSignal) {
    return requestJson<{ ok: true; batchId: string; jobId: string; status: string; projectId: string | null }>("/api/engine/image-dispatch", {
        method: "POST",
        body: JSON.stringify(payload),
        signal,
    });
}

export function getEngineImageJob(jobId: string, projectId?: string | null, signal?: AbortSignal) {
    const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
    return requestJson<{ jobId: string; status: string; imageUrls?: string[]; outputRelPaths?: string[]; error?: string; rawLog?: string }>(
        `/api/engine/image-jobs/${encodeURIComponent(jobId)}${query}`, { signal },
    );
}

export const studioApi = {
    getHealth: () => requestJson<BridgeHealth>("/api/health"),

    listProjects: () => requestJson<{ activeProjectId: string | null; studioRoot: string; projects: StudioProjectSummary[] }>("/api/projects"),

    createProject: (payload: { projectId: string; title: string; summary?: string; aspect?: string }) =>
        requestJson<{ project: StudioProjectSummary; activeProjectId: string | null }>("/api/projects", {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    setActiveProject: (projectId: string) =>
        requestJson<{ activeProjectId: string }>("/api/projects/active", {
            method: "POST",
            body: JSON.stringify({ projectId }),
        }),

    listAssets: (projectId: string) =>
        requestJson<{ projectId: string; tree: AssetTreeNode[]; assets: ProjectAsset[] }>(`/api/projects/${encodeURIComponent(projectId)}/assets`),

    uploadAsset: async (projectId: string, dir: string, filename: string, file: File | Blob) => {
        const q = new URLSearchParams({ dir, filename });
        const buf = await file.arrayBuffer();
        return requestJson<{ asset: ProjectAsset }>(`/api/projects/${encodeURIComponent(projectId)}/assets/upload?${q.toString()}`, {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: buf,
        });
    },

    replaceAsset: async (projectId: string, relPath: string, file: File | Blob) => {
        const q = new URLSearchParams({ relPath });
        const buf = await file.arrayBuffer();
        return requestJson<{ asset: ProjectAsset; affectedCardIds: string[] }>(`/api/projects/${encodeURIComponent(projectId)}/assets/file?${q.toString()}`, {
            method: "PUT",
            headers: { "Content-Type": "application/octet-stream" },
            body: buf,
        });
    },

    deleteAsset: (projectId: string, relPath: string) => {
        const q = new URLSearchParams({ relPath });
        return requestJson<{ ok: true; relPath: string; affectedCardIds: string[] }>(`/api/projects/${encodeURIComponent(projectId)}/assets/file?${q.toString()}`, {
            method: "DELETE",
        });
    },

    listCanvases: <T = unknown>(projectId: string) =>
        requestJson<{ canvases: T[] }>(`/api/projects/${encodeURIComponent(projectId)}/canvases`),

    getCanvas: <T = unknown>(projectId: string, canvasId: string) =>
        requestJson<{ canvas: T }>(`/api/projects/${encodeURIComponent(projectId)}/canvases/${encodeURIComponent(canvasId)}`),

    createCanvas: <T = unknown>(projectId: string, payload: { title?: string; duplicateFromCanvasId?: string; canvas?: Partial<T> }) =>
        requestJson<{ canvas: T }>(`/api/projects/${encodeURIComponent(projectId)}/canvases`, {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    saveCanvas: <T = unknown>(projectId: string, canvasId: string, canvas: T) =>
        requestJson<{ canvas: T }>(`/api/projects/${encodeURIComponent(projectId)}/canvases/${encodeURIComponent(canvasId)}`, {
            method: "PUT",
            body: JSON.stringify(canvas),
        }),

    deleteCanvas: (projectId: string, canvasId: string) =>
        requestJson<{ ok: true }>(`/api/projects/${encodeURIComponent(projectId)}/canvases/${encodeURIComponent(canvasId)}`, {
            method: "DELETE",
        }),

    listEngineProfiles: (refresh = false) =>
        requestJson<{ ok: boolean; engineHealthy: boolean; error?: string; profiles: ProfileSchema[] }>(`/api/engine/profiles${refresh ? "?refresh=1" : ""}`),

    reloadEngineProfiles: () =>
        requestJson<{ ok: boolean; profiles: ProfileSchema[] }>("/api/engine/profiles/reload", { method: "POST" }),

    listCards: (projectId: string) =>
        requestJson<{ cards: VideoCard[] }>(`/api/projects/${encodeURIComponent(projectId)}/cards`),

    getCard: (projectId: string, cardId: string) =>
        requestJson<{ card: VideoCard }>(`/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}`),

    createCard: (projectId: string, payload: Partial<VideoCard>) =>
        requestJson<{ card: VideoCard }>(`/api/projects/${encodeURIComponent(projectId)}/cards`, {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    updateCard: (projectId: string, cardId: string, patch: Partial<VideoCard> & { expectedRevision?: number }) =>
        requestJson<{ card: VideoCard }>(`/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}`, {
            method: "PUT",
            body: JSON.stringify(patch),
        }),

    deleteCard: (projectId: string, cardId: string) =>
        requestJson<{ ok: true }>(`/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}`, {
            method: "DELETE",
        }),

    dispatchCard: (
        projectId: string,
        cardId: string,
        options: {
            rerollFromCandidateId?: string;
            seed?: number;
            dispatchMode?: "local" | "cloud-record";
            modelOverride?: string;
            paramOverrides?: Record<string, unknown>;
        } = {},
    ) =>
        requestJson<{ card: VideoCard; candidate: VideoCard["candidates"][number] }>(
            `/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}/dispatch`,
            {
                method: "POST",
                body: JSON.stringify(options),
            },
        ),

    syncCandidate: (projectId: string, cardId: string, candidateId: string) =>
        requestJson<{ card: VideoCard; candidate: VideoCard["candidates"][number] }>(
            `/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}/candidates/${encodeURIComponent(candidateId)}/sync`,
            { method: "POST" },
        ),

    completeCloudCandidate: async (projectId: string, cardId: string, candidateId: string, blob: Blob, ext = "mp4") => {
        const q = new URLSearchParams({ ext });
        const buf = await blob.arrayBuffer();
        return requestJson<{ card: VideoCard; candidate: VideoCard["candidates"][number] }>(
            `/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}/candidates/${encodeURIComponent(candidateId)}/complete?${q.toString()}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/octet-stream" },
                body: buf,
            },
        );
    },

    failCloudCandidate: (projectId: string, cardId: string, candidateId: string, error: string, rawLog?: string) =>
        requestJson<{ card: VideoCard; candidate: VideoCard["candidates"][number] }>(
            `/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}/candidates/${encodeURIComponent(candidateId)}/fail`,
            {
                method: "POST",
                body: JSON.stringify({ error, rawLog }),
            },
        ),

    adoptCandidate: (projectId: string, cardId: string, candidateId: string) =>
        requestJson<{ card: VideoCard }>(
            `/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}/candidates/${encodeURIComponent(candidateId)}/adopt`,
            { method: "POST" },
        ),

    rejectCandidate: (projectId: string, cardId: string, candidateId: string, rejected?: boolean) =>
        requestJson<{ card: VideoCard }>(
            `/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}/candidates/${encodeURIComponent(candidateId)}/reject`,
            {
                method: "POST",
                body: JSON.stringify(rejected === undefined ? {} : { rejected }),
            },
        ),

    restoreCandidate: (projectId: string, cardId: string, candidateId: string) =>
        requestJson<{ card: VideoCard }>(
            `/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}/candidates/${encodeURIComponent(candidateId)}/restore`,
            { method: "POST" },
        ),

    upscaleCandidate: (projectId: string, cardId: string, candidateId: string, aspect?: string) =>
        requestJson<{ card: VideoCard; candidate: VideoCard["candidates"][number] }>(
            `/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}/candidates/${encodeURIComponent(candidateId)}/upscale`,
            {
                method: "POST",
                body: JSON.stringify(aspect ? { aspect } : {}),
            },
        ),

    syncUpscale: (projectId: string, cardId: string, candidateId: string) =>
        requestJson<{ card: VideoCard; candidate: VideoCard["candidates"][number] }>(
            `/api/projects/${encodeURIComponent(projectId)}/cards/${encodeURIComponent(cardId)}/candidates/${encodeURIComponent(candidateId)}/upscale/sync`,
            { method: "POST" },
        ),

    listShots: (projectId: string) =>
        requestJson<{ shots: ShotBoardItem[] }>(`/api/projects/${encodeURIComponent(projectId)}/shots`),
};
