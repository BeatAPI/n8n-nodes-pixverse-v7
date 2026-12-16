<p align="center">
  <a href="https://docs.beatapi.io/api-reference/video-api/pixverse-v7">
    <img src="assets/banner.svg" alt="PixVerse V7 API n8n Community Node by BeatAPI" width="100%" />
  </a>
</p>

# PixVerse V7 API — n8n Community Node & Native HTTP Workflow (by BeatAPI)

[![CI](https://github.com/BeatAPI/n8n-nodes-pixverse-v7/actions/workflows/ci.yml/badge.svg)](https://github.com/BeatAPI/n8n-nodes-pixverse-v7/actions/workflows/ci.yml)
[![Powered by BeatAPI](https://img.shields.io/badge/Powered%20by-BeatAPI-f97316?style=flat-square)](https://docs.beatapi.io/api-reference/video-api/pixverse-v7)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)

**[PixVerse V7 API Reference](https://docs.beatapi.io/api-reference/video-api/pixverse-v7) ([中文文档](https://docs.beatapi.io/zh/api-reference/video-api/pixverse-v7)) · [Live Pricing](https://beatapi.io/pricing) · [Get API Key](https://beatapi.io/dashboard/apikeys) · [Hosted MCP](https://beatapi.io/mcp) · [API Starter Kit](https://github.com/BeatAPI/pixverse-v7-api) · [MCP Server](https://github.com/BeatAPI/pixverse-v7-mcp) · [ComfyUI Nodes](https://github.com/BeatAPI/pixverse-v7-comfyui)**

**PixVerse V7 API** automation for **n8n** via BeatAPI (`POST https://api.beatapi.io/v1/videos/tasks`, **5% off official list pricing**). Ships with both a TypeScript **n8n Community Node** (`n8n-nodes-pixverse-v7`) and a **Zero-Install Native HTTP Workflow JSON** that runs on n8n Cloud or self-hosted n8n without installing any packages.

## Highlights (`pixverse-v7`)

- **Reference-Driven Multimodal Video:** Pass up to **30 `reference_images`** (free), **5 `reference_videos`** (MP4/MOV, combined length ≤ `duration` and ≤ 60s), and **5 `reference_audios`** (free). At least one reference is required per task (no text-only video).
- **4–60s · 480p / 720p / 1080p / 2K · Synced Audio:** Explicit 7 aspect ratios (`16:9`, `9:16`, `1:1`, `4:3`, `3:4`, `3:2`, `2:3`) and `generate_audio: true` by default.
- **5% Off Official List & Auto Refunds:** See live per-second rates on [docs.beatapi.io/api-reference/video-api/pixverse-v7](https://docs.beatapi.io/api-reference/video-api/pixverse-v7) & [beatapi.io/pricing](https://beatapi.io/pricing). Billed seconds equal `duration + ceil(sum(reference_video_seconds))`; failed or moderated tasks are **100% automatically refunded**.

## Option 1 — Zero-Install Native HTTP Workflow (Works on n8n Cloud)

1. Download [`workflows/pixverse-v7-native-http-workflow.json`](workflows/pixverse-v7-native-http-workflow.json) and import it into n8n (**Workflows → Import from File**).
2. Create an **HTTP Bearer Auth** credential using your API key from [beatapi.io/dashboard/apikeys](https://beatapi.io/dashboard/apikeys) and attach it to `Create video` and `Get task`.
3. Edit `Video settings` (`prompt` + `reference_image`) and click **Execute Workflow**. Built-in `Idempotency-Key`, `429/503` backoff retries, and `GET /v1/tasks/{id}` polling are pre-wired.

## Option 2 — Install the Community Node (`n8n-nodes-pixverse-v7`)

```bash
npm install n8n-nodes-pixverse-v7
```

Or build from source:

```bash
git clone https://github.com/BeatAPI/n8n-nodes-pixverse-v7.git
cd n8n-nodes-pixverse-v7
npm ci
npm test
```

Then import [`workflows/quickstart-workflow.json`](workflows/quickstart-workflow.json) and attach your **BeatAPI API** credential.

## Running Tests

```bash
npm ci
npm test
```

## License

MIT — see [LICENSE](LICENSE).
