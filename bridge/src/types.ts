export type StudioConfig = {
    studio_root: string;
    active_project: string | null;
    h3_engine?: {
        api_url?: string;
        default_local_profile?: string;
        default_cloud_profile?: string;
    };
    [key: string]: unknown;
};

export type StudioProjectSummary = {
    id: string;
    title: string;
    summary: string;
    path: string;
    aspect?: string;
    assetCount: number;
    canvasCount: number;
    cardCount: number;
    shotCount: number;
    adoptedShotCount: number;
    updatedAt?: string;
};

export type AssetKind = "image" | "video" | "audio" | "text" | "other";

export type ProjectAsset = {
    relPath: string;
    name: string;
    rootDir: "assets" | "docs" | "outputs";
    folderRelPath: string;
    kind: AssetKind;
    ext: string;
    sizeBytes: number;
    updatedAt: string;
    referencedByCardIds: string[];
    textPreview?: string;
};

export type AssetTreeNode = {
    name: string;
    relPath: string;
    children: AssetTreeNode[];
    fileCount: number;
};

export type CanvasDocument = {
    id: string;
    title: string;
    createdAt: string;
    updatedAt: string;
    nodes: unknown[];
    connections: unknown[];
    chatSessions: unknown[];
    activeChatId: string | null;
    backgroundMode: string;
    showImageInfo: boolean;
    viewport: { x: number; y: number; k: number };
};

export type ProfileSlotSchema = {
    key: string;
    label: string;
    mediaType: "image" | "video" | "audio";
    required: boolean;
    maxCount: number;
    description?: string;
};

export type ProfileParamSchema = {
    key: string;
    label: string;
    type: "select" | "number" | "boolean" | "text";
    options?: Array<string | number>;
    min?: number;
    max?: number;
    step?: number;
    default: unknown;
    locked?: boolean;
};

export type ProfileHints = {
    forbiddenPhrases: string[];
    frameGrid: string | null;
    fps: number;
    minFrames?: number;
    maxFrames?: number;
    promptLanguage?: "zh" | "en" | "any";
};

export type ProfileSchema = {
    id: string;
    label: string;
    backend: "local" | "cloud";
    mode: string;
    kind: "video" | "image" | "upscale";
    steps: number;
    sampler: string;
    fps: number;
    uses_speed_slider: boolean;
    max_refs?: number;
    default_duration_sec?: number;
    default_upscale_2k?: boolean;
    presets: Record<string, string>;
    summary: string;
    slots: ProfileSlotSchema[];
    params: ProfileParamSchema[];
    hints: ProfileHints;
};

export type FrozenReference = {
    slotKey: string;
    originalRelPath: string;
    sha256: string;
    frozenBlobRelPath: string;
    frozenBlobFile: string;
    mediaType: "image" | "video" | "audio";
};

export type FrozenRun = {
    promptPrimary: string;
    promptZhNote: string;
    profileId: string;
    params: Record<string, unknown>;
    seed: number;
    references: FrozenReference[];
};

export type CandidateUpscale = {
    status: "queued" | "running" | "completed" | "failed";
    engineJobId?: string;
    engineBatchId?: string;
    outputRelPath?: string;
    error?: string;
    createdAt: string;
    completedAt?: string;
};

export type Candidate = {
    id: string;
    cardId: string;
    status: "queued" | "running" | "completed" | "failed";
    rejected: boolean;
    createdAt: string;
    completedAt?: string;
    outputRelPath?: string;
    engineBatchId?: string;
    engineJobId?: string;
    dispatchMode: "local" | "cloud";
    progress?: {
        stage?: string;
        currentStep?: number;
        totalSteps?: number;
        elapsedSec?: number;
    };
    error?: string;
    rawLog?: string;
    frozenRun: FrozenRun;
    upscale?: CandidateUpscale;
};

export type VideoCard = {
    id: string;
    projectId: string;
    shotId?: string;
    title: string;
    profileId: string;
    promptPrimary: string;
    promptZhNote: string;
    slots: Record<string, string>;
    params: Record<string, unknown>;
    adoptedCandidateId?: string;
    candidates: Candidate[];
    missingSlotKeys?: string[];
    revision: number;
    createdAt: string;
    updatedAt: string;
};

export type ShotBoardItem = {
    shotId: string;
    cardId: string;
    title: string;
    status: "pending" | "running" | "candidates_ready" | "adopted";
    adoptedCandidate?: Candidate;
    latestCandidate?: Candidate;
    totalCandidates: number;
    activeCandidates: number;
    canvasId?: string;
    canvasNodeId?: string;
    card: VideoCard;
};

export type BridgeHealth = {
    ok: boolean;
    service: string;
    port: number;
    studioRoot: string;
    activeProject: string | null;
    engineUrl: string;
    engineHealthy: boolean;
};
