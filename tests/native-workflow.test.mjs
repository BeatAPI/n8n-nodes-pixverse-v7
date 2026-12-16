import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const workflow = JSON.parse(readFileSync(new URL('../workflows/pixverse-v7-native-http-workflow.json', import.meta.url)));
const nodes = new Map(workflow.nodes.map((node) => [node.name, node]));
const next = (name, output) => workflow.connections[name].main[output][0].node;

function expression(value, response) {
  const settings = {
    deadline: Date.now() + 60000,
    BEATAPI_MODEL: 'pixverse-v7',
    prompt: 'Glass bottle orbiting under studio light',
    reference_image: 'https://cdn.beatapi.io/samples/smart-bottle.png',
  };
  return runInNewContext('(' + value.slice(3, -2) + ')', {
    $json: response,
    $: () => ({ first: () => ({ json: settings }) }),
    $workflow: { id: 'workflow' },
    $execution: { id: 'execution' },
  });
}

function branch(name, statusCode, data) {
  const check = nodes.get(name).parameters.conditions.conditions[0].leftValue;
  return next(name, expression(check, { statusCode, body: { data } }) ? 0 : 1);
}

test('workflow uses native nodes and credential-backed PixVerse V7 reference-driven gateway requests', () => {
  assert.match(workflow.id, /^[a-zA-Z0-9]+$/);
  for (const node of nodes.values()) assert.ok(node.type.startsWith('n8n-nodes-base.'));
  for (const { main } of Object.values(workflow.connections))
    for (const edge of main.flat()) assert.ok(nodes.has(edge.node));
  const create = nodes.get('Create video').parameters;
  assert.equal(create.url, 'https://api.beatapi.io/v1/videos/tasks');
  const createBody = expression(create.jsonBody);
  assert.equal(createBody.model, 'pixverse-v7');
  assert.equal(createBody.resolution, '720p');
  assert.equal(createBody.aspect_ratio, '16:9');
  assert.equal(createBody.generate_audio, true);
  assert.deepEqual(Array.from(createBody.reference_images), ['https://cdn.beatapi.io/samples/smart-bottle.png']);
  assert.equal(create.headerParameters.parameters[0].name, 'Idempotency-Key');
  assert.equal(expression(create.headerParameters.parameters[0].value), 'video-workflow-execution');
  const poll = nodes.get('Get task').parameters;
  assert.match(poll.url, /\/v1\/tasks\/.*encodeURIComponent/);
  for (const request of [create, poll]) {
    assert.equal(request.genericAuthType, 'httpBearerAuth');
    assert.equal(request.options.response.response.neverError, true);
    assert.equal(request.options.redirect.redirect.followRedirects, false);
  }
});

test('submission validates the task ID and only retries transient failures', () => {
  assert.equal(branch('Created?', 201, { id: 'task' }), 'Accepted task');
  assert.equal(branch('Created?', 200, {}), 'Retry create?');
  for (const code of [429, 503]) assert.equal(branch('Retry create?', code), 'Wait before submit retry');
  assert.equal(branch('Retry create?', 401), 'Create error');
});

test('poll retries running and throttled tasks but stops on terminal failures', () => {
  assert.equal(
    branch('Video ready?', 200, { status: 'succeeded', output: { media: [{ url: 'https://example.org/video.mp4' }] } }),
    'Video result',
  );
  assert.equal(branch('Poll again?', 200, { status: 'processing' }), 'Wait before poll');
  for (const code of [429, 503]) assert.equal(branch('Poll again?', code), 'Wait before poll');
  for (const response of [[401], [404], [200, { status: 'failed' }], [200, { status: 'canceled' }]]) {
    assert.equal(branch('Poll again?', ...response), 'Task error');
  }
});
