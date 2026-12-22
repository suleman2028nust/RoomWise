import { expect, test } from '@playwright/test';
import { parseStudioVoiceCommand } from '../src/lib/voiceCommands';

test('studio destinations and named projects have distinct voice commands', () => {
  expect(parseStudioVoiceCommand('Open the catalog.')).toEqual({type:'SET_TAB',tab:'catalog'});
  expect(parseStudioVoiceCommand('Open room specs')).toEqual({type:'SET_TAB',tab:'room'});
  expect(parseStudioVoiceCommand('Open AI designer')).toEqual({type:'SET_TAB',tab:'ai'});
  expect(parseStudioVoiceCommand('Open master suite').type).toBe('OPEN_PROJECT');
});

// Use a WAV containing "Open the catalog" followed by at least one second
// of quiet. No test reads from a physical microphone.
const wav = process.env.ROOMWISE_SPEECH_WAV;
test.use({launchOptions:{args:[
  '--disable-gpu','--disable-webgl','--disable-software-rasterizer','--renderer-process-limit=2',
  '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
  ...(wav ? ['--use-file-for-fake-audio-capture='+wav] : []),
]}});

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('roomwise_session_v1',JSON.stringify('user-test'));
    class BrokenSpeech {
      start() { throw new Error('Browser speech service unavailable'); }
    }
    Object.assign(window,{ SpeechRecognition:BrokenSpeech, webkitSpeechRecognition:BrokenSpeech });
  });
});

test('offline audio opens the catalog and dictates a brief with browser speech disabled', async ({page}) => {
  test.skip(!wav,'Requires ROOMWISE_SPEECH_WAV and the local speech model');
  await page.goto('/studio');
  const studio = page.getByRole('dialog',{name:/RoomWise Studio/});
  const click = (name:string) => studio.getByRole('button',{name,exact:true}).click();
  await click('2D Floorplan');
  const response = page.waitForResponse(r=>r.url().endsWith('/api/speech') && r.request().method()==='POST',{timeout:45000});
  await click('Voice');
  expect((await (await response).json()).text).toMatch(/open the catalog/i);
  await expect(studio.getByPlaceholder(/Search sofa/)).toBeVisible();
  await click('Listening…');
  await click('AI Designer');
  await click('Speak');
  await expect(studio.getByPlaceholder(/serene living room/)).toHaveValue(/open the catalog/i,{timeout:45000});
  await expect(studio.getByRole('button',{name:'Speak',exact:true})).toBeVisible();
});

test('denied microphone permission is distinct from a network failure', async ({page}) => {
  await page.route('**/api/speech',route=>route.fulfill({json:{available:true}}));
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Denied','NotAllowedError'); };
  });
  await page.goto('/studio');
  const studio = page.getByRole('dialog',{name:/RoomWise Studio/});
  await studio.getByRole('button',{name:'Voice',exact:true}).click();
  await expect(studio.getByText(/Microphone access was denied/)).toBeVisible();
  await expect(studio.getByRole('button',{name:'Voice',exact:true})).toBeVisible();
});
