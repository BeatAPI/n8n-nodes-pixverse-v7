import crypto from 'node:crypto';
import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';

const DEFAULT_MODEL = 'pixverse-v7';
const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '3:2', '2:3'];
const RESOLUTIONS = ['480p', '720p', '1080p', '2K'];

function parseUrls(raw: string, fieldName: string, maxItems: number): string[] {
  const urls = raw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (urls.length > maxItems) {
    throw new Error(`"${fieldName}" accepts at most ${maxItems} public https:// URLs.`);
  }
  for (const u of urls) {
    if (!u.startsWith('https://')) {
      throw new Error(`Every URL in "${fieldName}" must start with https:// (got "${u}").`);
    }
  }
  return urls;
}

export class BeatApiPixVerseV7 implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'BeatAPI PixVerse V7',
    name: 'beatApiPixVerseV7',
    icon: 'file:beatapi.svg',
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["operation"]}}',
    description:
      'Generate 4–60s up to 2K reference-driven videos with synced audio via BeatAPI PixVerse V7 API (up to 30 images, 5 videos, 5 audio clips).',
    defaults: { name: 'BeatAPI PixVerse V7' },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [{ name: 'beatApiApi', required: true }],
    properties: [
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        options: [
          { name: 'Generate Video', value: 'generate', action: 'Generate reference-driven video with PixVerse V7' },
          { name: 'Get Task Result', value: 'getTask', action: 'Get BeatAPI task result' },
        ],
        default: 'generate',
      },
      {
        displayName: 'Model ID',
        name: 'model',
        type: 'string',
        default: DEFAULT_MODEL,
        displayOptions: { show: { operation: ['generate'] } },
        description: 'Live BeatAPI model ID (default: pixverse-v7).',
      },
      {
        displayName: 'Prompt',
        name: 'prompt',
        type: 'string',
        typeOptions: { rows: 4 },
        default: '',
        required: true,
        displayOptions: { show: { operation: ['generate'] } },
        description: 'Scene, action, camera movement, style, sound, and how each reference is used (1–5,000 characters).',
      },
      {
        displayName: 'Reference Image URLs (1–30, Free)',
        name: 'referenceImageUrls',
        type: 'string',
        typeOptions: { rows: 3 },
        default: '',
        displayOptions: { show: { operation: ['generate'] } },
        description: 'One public https:// URL per line (or comma-separated). Up to 30 images; does not increase billed seconds.',
      },
      {
        displayName: 'Reference Video URLs (1–5, MP4/MOV)',
        name: 'referenceVideoUrls',
        type: 'string',
        typeOptions: { rows: 2 },
        default: '',
        displayOptions: { show: { operation: ['generate'] } },
        description:
          'Up to 5 public https:// MP4/MOV URLs. Combined length must be <= duration and <= 60s; reference video seconds count toward billed seconds.',
      },
      {
        displayName: 'Reference Audio URLs (1–5, Free)',
        name: 'referenceAudioUrls',
        type: 'string',
        typeOptions: { rows: 2 },
        default: '',
        displayOptions: { show: { operation: ['generate'] } },
        description: 'Up to 5 public https:// audio URLs. Audio alone is sufficient; does not increase billed seconds.',
      },
      {
        displayName: 'Duration (Seconds)',
        name: 'duration',
        type: 'number',
        typeOptions: { minValue: 4, maxValue: 60 },
        default: 5,
        displayOptions: { show: { operation: ['generate'] } },
        description: 'Whole output seconds (4–60; must be >= combined reference_videos duration).',
      },
      {
        displayName: 'Resolution',
        name: 'resolution',
        type: 'options',
        options: [
          { name: '480p', value: '480p' },
          { name: '720p (Default)', value: '720p' },
          { name: '1080p', value: '1080p' },
          { name: '2K', value: '2K' },
        ],
        default: '720p',
        displayOptions: { show: { operation: ['generate'] } },
        description: 'Output resolution. BeatAPI is 5% off official list — see live pricing on https://beatapi.io/pricing.',
      },
      {
        displayName: 'Aspect Ratio',
        name: 'aspectRatio',
        type: 'options',
        options: [
          { name: '16:9', value: '16:9' },
          { name: '9:16', value: '9:16' },
          { name: '1:1', value: '1:1' },
          { name: '4:3', value: '4:3' },
          { name: '3:4', value: '3:4' },
          { name: '3:2', value: '3:2' },
          { name: '2:3', value: '2:3' },
        ],
        default: '16:9',
        displayOptions: { show: { operation: ['generate'] } },
        description: 'Explicit aspect ratio (no adaptive/auto mode).',
      },
      {
        displayName: 'Generate Synced Audio',
        name: 'generateAudio',
        type: 'boolean',
        default: true,
        displayOptions: { show: { operation: ['generate'] } },
        description: 'Generate synchronized soundtrack (same price whether true or false).',
      },
      {
        displayName: 'Callback URL (Optional)',
        name: 'callbackUrl',
        type: 'string',
        default: '',
        displayOptions: { show: { operation: ['generate'] } },
        description: 'Optional public HTTPS webhook URL to receive signed task.succeeded / task.failed events.',
      },
      {
        displayName: 'Task ID',
        name: 'taskId',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { operation: ['getTask'] } },
      },
      {
        displayName: 'Wait Until Completed',
        name: 'waitUntilDone',
        type: 'boolean',
        default: true,
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const out: INodeExecutionData[] = [];
    const creds = await this.getCredentials('beatApiApi');
    const baseUrl = String(creds.baseUrl || 'https://api.beatapi.io').replace(/\/+$/, '');

    for (let i = 0; i < items.length; i++) {
      const op = this.getNodeParameter('operation', i) as string;
      const wait = this.getNodeParameter('waitUntilDone', i) as boolean;

      let taskId: string;
      let latest: IDataObject;

      if (op === 'getTask') {
        taskId = (this.getNodeParameter('taskId', i) as string).trim();
        const res = (await this.helpers.httpRequestWithAuthentication.call(this, 'beatApiApi', {
          method: 'GET',
          url: `${baseUrl}/v1/tasks/${encodeURIComponent(taskId)}`,
          json: true,
        })) as IDataObject;
        latest = (res.data as IDataObject) ?? res;
      } else {
        const model = ((this.getNodeParameter('model', i) as string) || DEFAULT_MODEL).trim();
        const prompt = (this.getNodeParameter('prompt', i) as string).trim();
        const duration = Number(this.getNodeParameter('duration', i, 5));
        const resolution = (this.getNodeParameter('resolution', i, '720p') as string).trim();
        const aspectRatio = (this.getNodeParameter('aspectRatio', i, '16:9') as string).trim();
        const generateAudio = this.getNodeParameter('generateAudio', i, true) as boolean;
        const refImages = parseUrls(this.getNodeParameter('referenceImageUrls', i, '') as string, 'reference_images', 30);
        const refVideos = parseUrls(this.getNodeParameter('referenceVideoUrls', i, '') as string, 'reference_videos', 5);
        const refAudios = parseUrls(this.getNodeParameter('referenceAudioUrls', i, '') as string, 'reference_audios', 5);
        const callbackUrl = (this.getNodeParameter('callbackUrl', i, '') as string).trim();

        if (!prompt || prompt.length > 5000) {
          throw new Error('"prompt" is required and must be 1–5000 characters.');
        }
        if (refImages.length === 0 && refVideos.length === 0 && refAudios.length === 0) {
          throw new Error(
            'PixVerse V7 is reference-driven: provide at least one URL in Reference Image URLs, Reference Video URLs, or Reference Audio URLs.',
          );
        }
        if (!Number.isInteger(duration) || duration < 4 || duration > 60) {
          throw new Error('"duration" must be a whole number between 4 and 60 seconds.');
        }
        if (!RESOLUTIONS.includes(resolution)) {
          throw new Error(`"resolution" must be one of: ${RESOLUTIONS.join(', ')}.`);
        }
        if (!ASPECT_RATIOS.includes(aspectRatio)) {
          throw new Error(`"aspectRatio" must be one of: ${ASPECT_RATIOS.join(', ')}.`);
        }

        const body: IDataObject = {
          model,
          prompt,
          duration,
          resolution,
          aspect_ratio: aspectRatio,
          generate_audio: generateAudio,
          ...(refImages.length ? { reference_images: refImages } : {}),
          ...(refVideos.length ? { reference_videos: refVideos } : {}),
          ...(refAudios.length ? { reference_audios: refAudios } : {}),
          ...(callbackUrl ? { callback_url: callbackUrl } : {}),
        };

        const created = (await this.helpers.httpRequestWithAuthentication.call(this, 'beatApiApi', {
          method: 'POST',
          url: `${baseUrl}/v1/videos/tasks`,
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body,
          json: true,
        })) as IDataObject;
        latest = (created.data as IDataObject) ?? created;
        taskId = String(latest.id);
      }

      if (wait) {
        const deadline = Date.now() + 900_000;
        while (
          latest.status !== 'succeeded' &&
          latest.status !== 'failed' &&
          latest.status !== 'canceled' &&
          Date.now() < deadline
        ) {
          const waitSec = Math.max(4, Math.min(15, Number(latest.poll_after_seconds) || 8));
          await new Promise((r) => setTimeout(r, waitSec * 1000));
          const polled = (await this.helpers.httpRequestWithAuthentication.call(this, 'beatApiApi', {
            method: 'GET',
            url: `${baseUrl}/v1/tasks/${encodeURIComponent(taskId)}`,
            json: true,
          })) as IDataObject;
          latest = (polled.data as IDataObject) ?? polled;
        }
      }

      out.push({ json: latest, pairedItem: { item: i } });
    }

    return [out];
  }
}
