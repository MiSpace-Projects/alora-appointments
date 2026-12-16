import {
  extractBookingFields,
  transcribeAudio,
  voiceBookingConfig,
  VoiceBookingError,
  type VoiceBookingConfig,
} from '@/lib/voice-booking';

const config: VoiceBookingConfig = {
  baseUrl: 'https://llm.example.test',
  apiKey: 'test-key',
  transcribeModel: 'voice-transcribe',
  extractModel: 'voice-extract',
};

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('voiceBookingConfig', () => {
  const complete = {
    VOICE_BOOKING: 'on',
    LITELLM_BASE_URL: 'https://llm.example.test/',
    LITELLM_API_KEY: 'test-key',
    VOICE_TRANSCRIBE_MODEL: 'voice-transcribe',
    VOICE_EXTRACT_MODEL: 'voice-extract',
  };

  it('is on only when switched on and fully configured', () => {
    expect(voiceBookingConfig(complete)).toEqual(config);
    expect(voiceBookingConfig({ ...complete, VOICE_BOOKING: 'off' })).toBeNull();
    expect(voiceBookingConfig({ ...complete, LITELLM_API_KEY: ' ' })).toBeNull();
    expect(voiceBookingConfig({ ...complete, VOICE_EXTRACT_MODEL: undefined })).toBeNull();
  });
});

describe('transcribeAudio', () => {
  it('posts the audio to the LiteLLM transcription endpoint in English', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ text: 'gel overlay friday at ten' }));
    const text = await transcribeAudio(config, new Blob(['abc'], { type: 'audio/webm' }), 'a.webm');

    expect(text).toBe('gel overlay friday at ten');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://llm.example.test/v1/audio/transcriptions');
    expect(init.headers.Authorization).toBe('Bearer test-key');
    const body = init.body as FormData;
    expect(body.get('model')).toBe('voice-transcribe');
    expect(body.get('language')).toBe('en');
    expect(body.get('file')).toBeInstanceOf(Blob);
  });

  it('reports a busy service on 5xx, 429 and network failure', async () => {
    for (const failure of [
      () => fetchMock.mockResolvedValue(jsonResponse({}, 503)),
      () => fetchMock.mockResolvedValue(jsonResponse({}, 429)),
      () => fetchMock.mockRejectedValue(new TypeError('fetch failed')),
    ]) {
      failure();
      await expect(transcribeAudio(config, new Blob(['abc']), 'a.webm')).rejects.toMatchObject({
        code: 'SPEECH_SERVICE_UNAVAILABLE',
      });
    }
  });

  it('reports a failed request on other errors', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 400));
    await expect(transcribeAudio(config, new Blob(['abc']), 'a.webm')).rejects.toBeInstanceOf(
      VoiceBookingError,
    );
  });
});

describe('extractBookingFields', () => {
  it('asks for JSON at temperature 0 and parses the reply', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        choices: [{ message: { content: '{"serviceId":"svc-gel","time":"10:00"}' } }],
      }),
    );
    const result = await extractBookingFields(config, [{ role: 'user', content: 'hi' }]);

    expect(result).toEqual({ serviceId: 'svc-gel', time: '10:00' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://llm.example.test/v1/chat/completions');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({
      model: 'voice-extract',
      temperature: 0,
      response_format: { type: 'json_object' },
    });
  });

  it('returns null when the model reply is not JSON', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ choices: [{ message: { content: 'Sure!' } }] }));
    await expect(extractBookingFields(config, [])).resolves.toBeNull();
  });
});
