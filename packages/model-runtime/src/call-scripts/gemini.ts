import type { CallScript } from "@infinite-canvas/shared/models";
import { createCallScriptSource } from "./template.js";

export const geminiScripts: CallScript[] = [
    {
        id: "gemini-image",
        name: "Gemini 协议生图",
        description: "POST /v1beta/models/{model}:generateContent",
        logo: "/icons/gemini.svg",
        capability: "image",
        source: createCallScriptSource("image", String.raw`const { model, prompt, images, baseUrl, apiKey, options, utils } = params;
const root = baseUrl.replace(/\/+$/, "").replace(/\/v1(?:beta)?$/, "") + "/v1beta";
// 参考图过大时浏览器直连上传极慢甚至卡死：长边压到 2048 并转 JPEG，小图原样发送。
async function shrinkReference(dataUrl) {
    if (typeof document === "undefined" || dataUrl.length < 2000000) {
        return dataUrl;
    }
    try {
        const img = new Image();
        await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
            img.src = dataUrl;
        });
        const scale = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
        if (scale === 1 && dataUrl.length < 4000000) {
            return dataUrl;
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        const shrunk = canvas.toDataURL("image/jpeg", 0.85);
        console.info("[gemini-image] 参考图已压缩", Math.round(dataUrl.length / 1024) + "KB -> " + Math.round(shrunk.length / 1024) + "KB");
        return shrunk;
    } catch {
        return dataUrl;
    }
}
const parts = [
    { text: prompt },
    ...(await Promise.all(
        images.map(async (image) => {
            const [header, data] = (await shrinkReference(await utils.toDataUrl(image))).split(",");
            return {
                inlineData: {
                    mimeType: header.slice(5, -7),
                    data,
                },
            };
        }),
    )),
];
const { count, ratio, resolution, size } = options;
let aspectRatio;
if (ratio) {
    const [width, height] = ratio.split(":").map(Number);
    if (width > 0 && height > 0) {
        if (Number.isInteger(width) && Number.isInteger(height)) {
            let divisor = width;
            let remainder = height;
            while (remainder) {
                [divisor, remainder] = [remainder, divisor % remainder];
            }
            aspectRatio = width / divisor + ":" + height / divisor;
        } else {
            aspectRatio = ratio;
        }
    }
}
let imageSize = resolution;
if (!imageSize && size) {
    const edge = Math.max(...size.split("x").map(Number));
    imageSize = edge <= 768 ? "512" : edge <= 1536 ? "1K" : edge <= 3072 ? "2K" : "4K";
}
const startedAt = Date.now();
console.info("[gemini-image] 请求发送", { model, aspectRatio, imageSize, count, referenceKB: parts.slice(1).map((part) => Math.round(part.inlineData.data.length / 1024)) });
const results = await Promise.all(
    Array.from({ length: count }, async () => {
        let lastLogged = 0;
        const data = await utils.request({
            method: "post",
            url:
                root +
                "/models/" +
                encodeURIComponent(model.replace(/^models\//, "")) +
                ":generateContent",
            headers: { "x-goog-api-key": apiKey },
            timeout: 240000,
            onUploadProgress: (event) => {
                const percent = event.total ? Math.floor((event.loaded / event.total) * 100) : 0;
                if (percent >= lastLogged + 25) {
                    lastLogged = percent;
                    console.info("[gemini-image] 上传进度 " + percent + "%，已等待 " + Math.round((Date.now() - startedAt) / 1000) + "s");
                }
            },
            data: {
                contents: [
                    {
                        role: "user",
                        parts,
                    },
                ],
                generationConfig: {
                    responseModalities: ["TEXT", "IMAGE"],
                    imageConfig: {
                        ...(aspectRatio ? { aspectRatio } : {}),
                        ...(imageSize ? { imageSize: imageSize.toUpperCase() } : {}),
                    },
                },
            },
        });
        console.info("[gemini-image] 上游已返回，耗时 " + Math.round((Date.now() - startedAt) / 1000) + "s");
        if (data.error || data.promptFeedback?.blockReason) {
            throw new Error(data.error?.message || "请求被模型拦截：" + data.promptFeedback.blockReason);
        }
        const candidates = data.candidates || [];
        const generated = candidates
            .flatMap((candidate) => candidate.content?.parts || [])
            .flatMap((part) => {
                const inline = part.inlineData || part.inline_data;
                if (inline) {
                    return [
                        "data:" +
                            (inline.mimeType || inline.mime_type) +
                            ";base64," +
                            inline.data,
                    ];
                }
                return part.fileData?.fileUri ? [part.fileData.fileUri] : [];
            });
        if (!generated.length) {
            const reason = candidates.map((candidate) => candidate.finishReason).filter(Boolean).join("、");
            const text = candidates
                .flatMap((candidate) => candidate.content?.parts || [])
                .map((part) => part.text)
                .filter(Boolean)
                .join(" ")
                .slice(0, 300);
            throw new Error(
                "模型未返回图片" +
                    (reason ? "（finishReason: " + reason + "）" : "") +
                    (text ? "：" + text : aspectRatio ? "，比例 " + aspectRatio + "，请换比例或换模型重试" : ""),
            );
        }
        return generated;
    }),
);
return results.flat();`),
    },
    {
        id: "gemini-text",
        name: "Gemini 协议文本",
        description: "POST /v1beta/models/{model}:streamGenerateContent?alt=sse",
        logo: "/icons/gemini.svg",
        capability: "text",
        source: createCallScriptSource("text", String.raw`if (params.tools) {
    if (params.reasoningEffort === "xhigh") {
        throw new Error("TEXT_REASONING_UNSUPPORTED");
    }
    return params.utils.runTextAgent("gemini", {
        providerOptions: params.reasoningEffort === "auto" ? undefined : {
            google: { thinkingConfig: { thinkingLevel: params.reasoningEffort } },
        },
    });
}

const { model, messages, baseUrl, apiKey, utils } = params;
const root = baseUrl.replace(/\/+$/, "").replace(/\/v1(?:beta)?$/, "") + "/v1beta";
const systems = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
const contents = messages
    .filter((message) => message.role !== "system")
    .map(({ role, content }) => ({
        role: role === "assistant" ? "model" : "user",
        parts:
            typeof content === "string"
                ? [{ text: content }]
                : content.map((part) => {
                      if (part.type === "text") {
                          return { text: part.text };
                      }
                      const url = part.image_url.url;
                      if (!url.startsWith("data:")) {
                          return {
                              fileData: {
                                  fileUri: url,
                                  mimeType: "image/png",
                              },
                          };
                      }
                      const [header, data] = url.split(",");
                      return {
                          inlineData: {
                              mimeType: header.slice(5, -7),
                              data,
                          },
                      };
                  }),
    }));
let text = "";
await utils.stream(
    {
        url:
            root +
            "/models/" +
            encodeURIComponent(model.replace(/^models\//, "")) +
            ":streamGenerateContent?alt=sse",
        headers: { "x-goog-api-key": apiKey },
        data: {
            contents,
            ...(systems ? { systemInstruction: { parts: [{ text: systems }] } } : {}),
        },
    },
    (event) => {
        if (event.error || event.promptFeedback?.blockReason) {
            throw new Error("text request failed");
        }
        for (const candidate of event.candidates || []) {
            for (const part of candidate.content?.parts || []) {
                if (part.text && !part.thought) {
                    text += part.text;
                }
            }
        }
        if (text) {
            utils.onDelta(text);
        }
    },
);
return text;`),
    },
    {
        id: "gemini-video",
        name: "Gemini 协议视频",
        description: "创建：POST /v1beta/models/{model}:predictLongRunning\n查询：GET /v1beta/{taskId}",
        logo: "/icons/gemini.svg",
        capability: "video",
        source: createCallScriptSource("video", String.raw`const { model, prompt, images, videos, audios, baseUrl, apiKey, taskId, options, utils } =
    params;
const root = baseUrl.replace(/\/+$/, "").replace(/\/v1(?:beta)?$/, "") + "/v1beta";
const headers = { "x-goog-api-key": apiKey };
function unwrap(payload) {
    if (payload.code !== undefined && payload.code !== 0 && payload.code !== "0") {
        throw new Error("video request failed");
    }
    return payload.code !== undefined ? payload.data : payload;
}
if (taskId) {
    const state = unwrap(
        await utils.request({
            method: "get",
            url: root + "/" + taskId,
            headers,
        }),
    );
    if (state.error) {
        return { status: "failed" };
    }
    if (!state.done) {
        return { status: "pending" };
    }
    const uri = state.response.generateVideoResponse.generatedSamples[0].video.uri;
    return {
        status: "completed",
        result: await utils.request({
            method: "get",
            url: uri,
            headers,
            responseType: "blob",
        }),
    };
}
async function inline(source) {
    const dataUrl = await utils.toDataUrl(source);
    const [header, data] = dataUrl.split(",");
    return {
        bytesBase64Encoded: data,
        mimeType: header.slice(5, -7),
    };
}
const { mode, ratio, seconds, resolution } = options;
const instance = { prompt };
if (mode === "frames") {
    if (images[0]) {
        instance.image = await inline(images[0]);
    }
    if (images[1]) {
        instance.lastFrame = await inline(images[1]);
    }
} else {
    instance.referenceImages = await Promise.all(
        images.map(async (image) => ({
            image: await inline(image),
            referenceType: "asset",
        })),
    );
}
if (videos[0]) {
    instance.video = await inline(videos[0]);
}
if (audios[0]) {
    instance.audio = await inline(audios[0]);
}
const created = unwrap(
    await utils.request({
        method: "post",
        url:
            root +
            "/models/" +
            encodeURIComponent(model.replace(/^models\//, "")) +
            ":predictLongRunning",
        headers,
        data: {
            instances: [instance],
            parameters: {
                aspectRatio: ratio,
                durationSeconds: Number(seconds),
                resolution,
            },
        },
    }),
);
if (created.error) {
    throw new Error("video request failed");
}
return { id: created.name };`),
    },
];
