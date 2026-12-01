import crypto from "node:crypto";
import type { Dirent } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { atomicWriteJson, HttpError, nowIso, readJsonIfExists } from "./fs-utils.ts";
import type { CanvasDocument } from "./types.ts";

const VALID_CANVAS_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export function validateCanvasId(canvasId: string): string {
    if (typeof canvasId !== "string" || !VALID_CANVAS_ID_RE.test(canvasId)) {
        throw new HttpError(400, `无效的画布 ID: ${String(canvasId)}`);
    }
    return canvasId;
}

function canvasFilePath(projectDir: string, canvasId: string): string {
    const safeId = validateCanvasId(canvasId);
    return path.join(projectDir, ".workbench", "canvases", `${safeId}.json`);
}

function normalizeCanvasDoc(
    id: string,
    input: Partial<CanvasDocument>,
    existingCreatedAt?: string,
): CanvasDocument {
    const now = nowIso();
    return {
        id,
        title: typeof input.title === "string" && input.title.trim() ? input.title.trim() : "未命名画布",
        createdAt: existingCreatedAt || input.createdAt || now,
        updatedAt: now,
        nodes: Array.isArray(input.nodes) ? input.nodes : [],
        connections: Array.isArray(input.connections) ? input.connections : [],
        chatSessions: Array.isArray(input.chatSessions) ? input.chatSessions : [],
        activeChatId: typeof input.activeChatId === "string" ? input.activeChatId : null,
        backgroundMode: typeof input.backgroundMode === "string" ? input.backgroundMode : "dots",
        showImageInfo: typeof input.showImageInfo === "boolean" ? input.showImageInfo : true,
        viewport:
            input.viewport &&
            typeof input.viewport.x === "number" &&
            typeof input.viewport.y === "number" &&
            typeof input.viewport.k === "number"
                ? { x: input.viewport.x, y: input.viewport.y, k: input.viewport.k }
                : { x: 0, y: 0, k: 1 },
    };
}

export async function listCanvases(projectDir: string): Promise<{ canvases: CanvasDocument[] }> {
    const dir = path.join(projectDir, ".workbench", "canvases");
    let entries: Dirent[];
    try {
        entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") {
            return { canvases: [] };
        }
        throw err;
    }

    const canvases: CanvasDocument[] = [];
    for (const entry of entries) {
        if (!entry.isFile() || entry.name.startsWith(".") || !entry.name.toLowerCase().endsWith(".json")) {
            continue;
        }
        const doc = await readJsonIfExists<CanvasDocument>(path.join(dir, entry.name));
        if (doc && doc.id) {
            canvases.push(doc);
        }
    }

    canvases.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    return { canvases };
}

export async function getCanvas(
    projectDir: string,
    canvasId: string,
): Promise<{ canvas: CanvasDocument }> {
    const doc = await readJsonIfExists<CanvasDocument>(canvasFilePath(projectDir, canvasId));
    if (!doc) {
        throw new HttpError(404, `画布不存在: ${canvasId}`);
    }
    return { canvas: doc };
}

export async function createCanvas(
    projectDir: string,
    payload: {
        title?: string;
        duplicateFromCanvasId?: string;
        canvas?: Partial<CanvasDocument>;
    } = {},
): Promise<{ canvas: CanvasDocument }> {
    let base: Partial<CanvasDocument> = payload.canvas ? { ...payload.canvas } : {};
    let defaultTitle = payload.title?.trim() || base.title?.trim() || "未命名画布";

    if (payload.duplicateFromCanvasId) {
        const { canvas: src } = await getCanvas(projectDir, payload.duplicateFromCanvasId);
        base = structuredClone(src);
        delete base.id;
        delete base.createdAt;
        delete base.updatedAt;
        defaultTitle = payload.title?.trim() || `${src.title} (副本)`;
    }

    let id: string;
    if (!payload.duplicateFromCanvasId && typeof payload.canvas?.id === "string" && payload.canvas.id.trim()) {
        id = validateCanvasId(payload.canvas.id.trim());
        const existing = await readJsonIfExists<CanvasDocument>(canvasFilePath(projectDir, id));
        if (existing) {
            throw new HttpError(409, `画布已存在: ${id}`);
        }
    } else {
        id = `canvas_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    }

    const doc = normalizeCanvasDoc(id, { ...base, title: defaultTitle });
    await atomicWriteJson(canvasFilePath(projectDir, id), doc);
    return { canvas: doc };
}

export async function saveCanvas(
    projectDir: string,
    canvasId: string,
    canvasInput: Partial<CanvasDocument>,
): Promise<{ canvas: CanvasDocument }> {
    const safeId = validateCanvasId(canvasId);
    const filePath = canvasFilePath(projectDir, safeId);
    const existing = await readJsonIfExists<CanvasDocument>(filePath);
    const doc = normalizeCanvasDoc(safeId, canvasInput || {}, existing?.createdAt);
    await atomicWriteJson(filePath, doc);
    return { canvas: doc };
}

export async function deleteCanvas(
    projectDir: string,
    canvasId: string,
): Promise<{ ok: true }> {
    const filePath = canvasFilePath(projectDir, canvasId);
    try {
        await fs.unlink(filePath);
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") {
            throw new HttpError(404, `画布不存在: ${canvasId}`);
        }
        throw err;
    }
    return { ok: true };
}
