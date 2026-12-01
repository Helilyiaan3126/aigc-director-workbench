import { CanvasNodeType, type CanvasNodeData, type CanvasNodeMetadata, type ViewportTransform } from "@/types/canvas";
import type { CanvasProject } from "@/stores/canvas/use-canvas-store";
import { projectFileUrl, studioApi } from "./api";
import type { ProjectAsset } from "./types";

const DEFAULT_VIEWPORT: ViewportTransform = { x: 0, y: 0, k: 1 };
const DEFAULT_SAVE_DEBOUNCE_MS = 400;

type PendingSaveEntry = {
    timer: ReturnType<typeof setTimeout>;
    projectId: string;
    canvas: CanvasProject;
};

const pendingSaves = new Map<string, PendingSaveEntry>();

function isTransientOrBase64Url(value: unknown): value is string {
    return typeof value === "string" && (value.startsWith("blob:") || value.startsWith("data:"));
}

function sanitizeNodeForBridge(node: CanvasNodeData): CanvasNodeData {
    const metadata = node.metadata;
    if (!metadata?.studioAssetRelPath) return node;

    let changed = false;
    const nextMeta: CanvasNodeMetadata = { ...metadata };

    if (node.type !== CanvasNodeType.Text && isTransientOrBase64Url(nextMeta.content)) {
        nextMeta.content = "";
        changed = true;
    }

    if (Array.isArray(nextMeta.images)) {
        let imagesChanged = false;
        const nextImages = nextMeta.images.map((image) => {
            if (!isTransientOrBase64Url(image.content)) return image;
            imagesChanged = true;
            return { ...image, content: "" };
        });
        if (imagesChanged) {
            nextMeta.images = nextImages;
            changed = true;
        }
    }

    return changed ? { ...node, metadata: nextMeta } : node;
}

/**
 * Strip transient blob URLs and inline base64 payloads from nodes linked to
 * Studio project assets so saved canvas JSON stays portable and lightweight.
 */
export function sanitizeCanvasForBridge(canvas: CanvasProject): CanvasProject {
    return {
        ...canvas,
        nodes: Array.isArray(canvas.nodes) ? canvas.nodes.map(sanitizeNodeForBridge) : [],
    };
}

export function normalizeBridgeCanvas(source: Partial<CanvasProject>): CanvasProject {
    const now = new Date().toISOString();
    return {
        id: source.id || `canvas_${Date.now()}`,
        title: source.title || "未命名画布",
        createdAt: source.createdAt || now,
        updatedAt: source.updatedAt || now,
        nodes: Array.isArray(source.nodes) ? source.nodes : [],
        connections: Array.isArray(source.connections) ? source.connections : [],
        chatSessions: Array.isArray(source.chatSessions) ? source.chatSessions : [],
        activeChatId: typeof source.activeChatId === "string" ? source.activeChatId : null,
        backgroundMode: source.backgroundMode || "lines",
        showImageInfo: typeof source.showImageInfo === "boolean" ? source.showImageInfo : false,
        viewport:
            source.viewport &&
            typeof source.viewport.x === "number" &&
            typeof source.viewport.y === "number" &&
            typeof source.viewport.k === "number"
                ? source.viewport
                : DEFAULT_VIEWPORT,
    };
}

export async function loadCanvasesFromBridge(projectId: string): Promise<CanvasProject[]> {
    const res = await studioApi.listCanvases<Partial<CanvasProject>>(projectId);
    return (res.canvases || []).map(normalizeBridgeCanvas);
}

function saveKey(projectId: string, canvasId: string): string {
    return `${projectId}:${canvasId}`;
}

export function debouncedSaveCanvasToBridge(
    projectId: string,
    canvas: CanvasProject,
    delayMs = DEFAULT_SAVE_DEBOUNCE_MS,
): void {
    const key = saveKey(projectId, canvas.id);
    const existing = pendingSaves.get(key);
    if (existing) clearTimeout(existing.timer);

    const sanitized = sanitizeCanvasForBridge(canvas);
    const timer = setTimeout(() => {
        pendingSaves.delete(key);
        void studioApi.saveCanvas(projectId, sanitized.id, sanitized).catch((err) => {
            console.warn("[studio-ext] Failed to save canvas to Bridge:", err);
        });
    }, delayMs);

    pendingSaves.set(key, { timer, projectId, canvas: sanitized });
}

export function cancelCanvasSave(projectId: string, canvasId: string): void {
    const key = saveKey(projectId, canvasId);
    const existing = pendingSaves.get(key);
    if (!existing) return;
    clearTimeout(existing.timer);
    pendingSaves.delete(key);
}

export async function flushCanvasSave(projectId: string, canvasId: string): Promise<void> {
    const key = saveKey(projectId, canvasId);
    const existing = pendingSaves.get(key);
    if (!existing) return;
    clearTimeout(existing.timer);
    pendingSaves.delete(key);
    await studioApi.saveCanvas(existing.projectId, existing.canvas.id, existing.canvas);
}

export async function flushPendingCanvasSaves(): Promise<void> {
    const entries = [...pendingSaves.values()];
    pendingSaves.clear();
    await Promise.all(
        entries.map(async (entry) => {
            clearTimeout(entry.timer);
            try {
                await studioApi.saveCanvas(entry.projectId, entry.canvas.id, entry.canvas);
            } catch (err) {
                console.warn("[studio-ext] Failed to flush canvas save to Bridge:", err);
            }
        }),
    );
}

export function resolveStudioAssetNodeMetadata(
    projectId: string,
    asset: Pick<ProjectAsset, "relPath" | "kind" | "sizeBytes" | "textPreview">,
    cacheBust?: string | number,
): CanvasNodeMetadata {
    return {
        studioAssetRelPath: asset.relPath,
        studioProjectId: projectId,
        content: projectFileUrl(projectId, asset.relPath, cacheBust),
        status: "success",
        ...(typeof asset.sizeBytes === "number" ? { bytes: asset.sizeBytes } : {}),
    };
}
