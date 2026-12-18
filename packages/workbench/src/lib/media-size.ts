export const mediaScaleOptions = ["1k", "2k", "4k", "auto"] as const;
export const mediaRatioOptions = [
    { value: "1:1", width: 1, height: 1 },
    { value: "2:3", width: 2, height: 3 },
    { value: "3:2", width: 3, height: 2 },
    { value: "4:3", width: 4, height: 3 },
    { value: "3:4", width: 3, height: 4 },
    { value: "16:9", width: 16, height: 9 },
    { value: "9:16", width: 9, height: 16 },
    { value: "21:9", width: 21, height: 9 },
    { value: "9:21", width: 9, height: 21 },
    { value: "auto", width: 0, height: 0 },
] as const;

/** 极端比例不进通用预设，只在模型支持时额外显示（见 modelRatioSupport）。 */
export const extremeRatioOptions = [
    { value: "4:1", width: 4, height: 1 },
    { value: "1:4", width: 1, height: 4 },
    { value: "8:1", width: 8, height: 1 },
    { value: "1:8", width: 1, height: 8 },
] as const;

/**
 * 模型 → 额外支持的比例映射，集中一处维护：新模型支持极端比例时在这里加一条。
 * pattern 匹配归一化后的模型名（去掉分组前缀与 models/ 前缀、转小写）。
 * 未命中的模型只显示通用预设；自定义比例输入不受此映射限制。
 */
export const modelRatioSupport: Record<"image" | "video", { pattern: RegExp; ratios: string[] }[]> = {
    image: [
        // nano-banana-2.1 / nano-banana-3（含 gemini- 前缀等同名变体）官方支持极端比例；
        // gemini-3-pro-image 不支持，不在此列。
        { pattern: /nano-banana-(?:2\.1|3)(?![\d.])/, ratios: ["4:1", "1:4", "8:1", "1:8"] },
    ],
    video: [],
};

export function extraRatiosForModel(kind: "image" | "video", model: string | undefined) {
    const name = String(model || "").split("::").pop()!.replace(/^models\//, "").toLowerCase();
    if (!name) return [];
    return modelRatioSupport[kind].filter((item) => item.pattern.test(name)).flatMap((item) => item.ratios);
}

export function isExtremeRatio(value: string) {
    return extremeRatioOptions.some((item) => item.value === value);
}

export const imageSizePresets: Record<string, Record<string, string>> = {
    "1k": { "1:1": "1024x1024", "2:1": "1536x768", "2:3": "1024x1536", "3:2": "1536x1024", "4:3": "1024x768", "3:4": "768x1024", "16:9": "1536x864", "9:16": "864x1536", "21:9": "2016x864", "9:21": "864x2016", "4:1": "1536x384", "1:4": "384x1536", "8:1": "1536x192", "1:8": "192x1536" },
    "2k": { "1:1": "2048x2048", "2:1": "2048x1024", "2:3": "1360x2048", "3:2": "2048x1360", "4:3": "2048x1536", "3:4": "1536x2048", "16:9": "2048x1152", "9:16": "1152x2048", "21:9": "2688x1152", "9:21": "1152x2688", "4:1": "2048x512", "1:4": "512x2048", "8:1": "2048x256", "1:8": "256x2048" },
    "4k": { "1:1": "2880x2880", "2:1": "3840x1920", "2:3": "2336x3520", "3:2": "3520x2336", "4:3": "3312x2480", "3:4": "2480x3312", "16:9": "3840x2160", "9:16": "2160x3840", "21:9": "3840x1648", "9:21": "1648x3840", "4:1": "3840x960", "1:4": "960x3840", "8:1": "3840x480", "1:8": "480x3840" },
};

export function parsePixelSize(value: string) {
    const match = String(value || "").match(/^(\d+)x(\d+)$/i);
    if (!match) return null;
    return { width: Number(match[1]), height: Number(match[2]) };
}

export function parseAspectRatio(value: string) {
    const match = String(value || "").match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/);
    if (!match) return null;
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (!width || !height) return null;
    return { width, height };
}

export const videoRatioOptions = [
    { value: "1:1", width: 1, height: 1 },
    { value: "3:4", width: 3, height: 4 },
    { value: "4:3", width: 4, height: 3 },
    { value: "16:9", width: 16, height: 9 },
    { value: "9:16", width: 9, height: 16 },
    { value: "21:9", width: 21, height: 9 },
    { value: "auto", width: 0, height: 0 },
] as const;

export const VIDEO_SECONDS_MIN = 4;
export const VIDEO_SECONDS_MAX = 30;

export function normalizeMediaScale(value: string | undefined) {
    const scale = String(value || "").trim().toLowerCase();
    if (scale === "2k" || scale === "2048") return "2k";
    if (scale === "4k" || scale === "3840") return "4k";
    if (scale === "auto") return "auto";
    if (mediaScaleOptions.includes(scale as (typeof mediaScaleOptions)[number])) return scale;
    return "1k";
}

export function inferMediaScale(size: string, storedScale?: string) {
    if (storedScale) return normalizeMediaScale(storedScale);
    if (!size || size === "auto") return "auto";
    if (parseAspectRatio(size)) return "auto";
    const pixels = parsePixelSize(size);
    if (!pixels) return "auto";
    const presetScale = Object.keys(imageSizePresets).find((scale) => Object.values(imageSizePresets[scale]).includes(`${pixels.width}x${pixels.height}`));
    if (presetScale) return presetScale;
    const longSide = Math.max(pixels.width, pixels.height);
    if (longSide >= 3072) return "4k";
    if (longSide >= 1536) return "2k";
    return "1k";
}

export function inferMediaRatio(size: string, fallback = "1:1") {
    if (!size || size === "auto") return "auto";
    if (mediaRatioOptions.some((item) => item.value === size)) return size;
    if (parseAspectRatio(size)) return size;
    for (const presets of Object.values(imageSizePresets)) {
        const preset = Object.entries(presets).find(([, value]) => value === size);
        if (preset) return preset[0];
    }
    const pixels = parsePixelSize(size) || parseAspectRatio(size);
    if (!pixels) return fallback;
    return ratioLabelFromPixels(pixels.width, pixels.height, mediaRatioOptions, fallback);
}

/** 像素尺寸对应的真实比例：先认预设，再认简单分数（如自定义 5:2），都不贴合才回退最近预设，不把极端/自定义比例偷偷改成别的比例。 */
function ratioLabelFromPixels(width: number, height: number, options: readonly { value: string; width: number; height: number }[], fallback: string) {
    const target = width / height;
    const nearest = options
        .filter((item) => item.value !== "auto")
        .reduce((best, item) => {
            const current = item.width / item.height;
            const bestOption = options.find((option) => option.value === best);
            const bestRatio = (bestOption?.width || 1) / Math.max(1, bestOption?.height || 1);
            return Math.abs(current - target) < Math.abs(bestRatio - target) ? item.value : best;
        }, fallback);
    const nearestOption = options.find((option) => option.value === nearest);
    if (nearestOption && Math.abs(nearestOption.width / nearestOption.height - target) / target < 0.005) return nearest;
    for (let denominator = 1; denominator <= 16; denominator += 1) {
        const numerator = Math.round(target * denominator);
        if (numerator >= 1 && numerator <= 64 && Math.abs(numerator / denominator - target) / target < 0.005) return `${numerator}:${denominator}`;
    }
    return nearest;
}

export function computeMediaSize(scale: string, ratio: string) {
    if (ratio === "auto" || !ratio) return "auto";
    const normalizedScale = normalizeMediaScale(scale);
    if (normalizedScale === "auto") return ratio;
    const preset = imageSizePresets[normalizedScale]?.[ratio];
    if (preset) return preset;
    const parsed = parseAspectRatio(ratio);
    if (!parsed) return "auto";
    const longSide = normalizedScale === "4k" ? 3840 : normalizedScale === "2k" ? 2048 : 1536;
    const landscape = parsed.width >= parsed.height;
    const width = landscape ? longSide : (longSide * parsed.width) / parsed.height;
    const height = landscape ? (longSide * parsed.height) / parsed.width : longSide;
    const align = (value: number) => Math.max(16, Math.round(value / 16) * 16);
    return `${align(width)}x${align(height)}`;
}

export function readMediaDimensions(size: string, scale: string, ratio: string) {
    const pixels = parsePixelSize(size);
    if (pixels) return pixels;
    const computed = computeMediaSize(scale === "auto" ? "1k" : scale, ratio === "auto" ? "1:1" : ratio);
    return parsePixelSize(computed) || { width: 0, height: 0 };
}

export function clampVideoSeconds(value: string) {
    const seconds = Math.floor(Number(value) || 6);
    return String(Math.max(VIDEO_SECONDS_MIN, Math.min(VIDEO_SECONDS_MAX, seconds)));
}

export function parseVideoResolution(value: string | undefined) {
    const raw = String(value || "").trim().toLowerCase();
    if (raw === "low") return "480";
    if (raw === "auto" || raw === "high" || raw === "medium") return "720";
    const number = raw.replace(/p$/i, "");
    return /^\d+$/.test(number) && Number(number) > 0 ? number : "720";
}

export function inferVideoRatio(size: string) {
    if (!size || size === "auto") return "auto";
    if (videoRatioOptions.some((item) => item.value === size)) return size;
    if (parseAspectRatio(size)) return size;
    const pixels = parsePixelSize(size) || parseAspectRatio(size);
    if (!pixels) return "16:9";
    return ratioLabelFromPixels(pixels.width, pixels.height, videoRatioOptions, "16:9");
}

export function computeVideoSize(resolution: string, ratio: string) {
    if (ratio === "auto" || !ratio) return "auto";
    const parsed = parseAspectRatio(ratio);
    if (!parsed) return "auto";
    const p = Math.max(1, Math.floor(Number(parseVideoResolution(resolution)) || 720));
    const landscape = parsed.width >= parsed.height;
    const width = evenRound(landscape ? (p * parsed.width) / parsed.height : p);
    const height = evenRound(landscape ? p : (p * parsed.height) / parsed.width);
    return `${width}x${height}`;
}

export function readVideoDimensions(size: string, resolution: string, ratio: string) {
    const pixels = parsePixelSize(size);
    if (pixels) return pixels;
    const computed = computeVideoSize(resolution, ratio === "auto" ? "16:9" : ratio);
    return parsePixelSize(computed) || { width: 0, height: 0 };
}

function evenRound(value: number) {
    return Math.max(2, Math.round(value / 2) * 2);
}
