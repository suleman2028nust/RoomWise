const endpoint = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001') + '/api/speech';

export function canCaptureLocally() {
  if (typeof window === 'undefined') return false;
  const hostname = new URL(endpoint,window.location.href).hostname;
  return ['localhost','127.0.0.1','[::1]'].includes(hostname) &&
    !!navigator.mediaDevices?.getUserMedia && !!window.AudioContext && !!window.AudioWorkletNode;
}

export type SpeechPhase = 'starting' | 'listening' | 'speaking' | 'processing';
interface CaptureOptions {
  signal: AbortSignal;
  persistent: boolean;
  onPhase: (phase: SpeechPhase) => void;
  onResult: (text: string) => void;
  onEnd: (error?: string) => void;
  onUnavailable: () => void;
}

export async function listenLocally({signal,persistent,onPhase,onResult,onEnd,onUnavailable}: CaptureOptions) {
  let stream: MediaStream | undefined;
  let context: AudioContext | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const release = () => {
    clearTimeout(timer);
    stream?.getTracks().forEach(track => track.stop());
    if (context && context.state !== 'closed') void context.close();
  };
  signal.addEventListener('abort', release, {once:true});
  const fail = (error: unknown) => {
    if (signal.aborted) return;
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      onEnd('Microphone access was denied. Allow the microphone for this site and try again.');
    } else if (error instanceof DOMException && ['NotFoundError','NotReadableError'].includes(error.name)) {
      onEnd('Microphone unavailable. Check your input device and close other apps using it.');
    } else if (error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError')) {
      onEnd('Could not reach local speech recognition. Check that the RoomWise backend is running.');
    } else {
      onEnd(error instanceof Error ? error.message : 'Could not start local voice input.');
    }
  };
  try {
    const status = await fetch(endpoint,{signal:AbortSignal.any([signal,AbortSignal.timeout(5000)]),cache:'no-store'});
    if (status.status === 404 || (status.ok && !(await status.json()).available)) {
      if (!signal.aborted) onUnavailable();
      return;
    }
    if (!status.ok) throw new Error('Local voice service is busy. Try again in a moment.');
    if (signal.aborted) return;
    stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    if (signal.aborted) { release(); return; }
    stream.getAudioTracks()[0].onended = () => {
      if (!signal.aborted) onEnd('The microphone was disconnected.');
    };
    context = new AudioContext({sampleRate:16000});
    await context.resume();
    if (signal.aborted) return;
    await context.audioWorklet.addModule('/voice-capture.js');
    if (signal.aborted) return;
    const node = new AudioWorkletNode(context,'roomwise-voice');
    const ready = () => {
      onPhase('listening');
      if (!persistent) timer = setTimeout(() => onEnd('No speech detected. Try speaking closer to the microphone.'),12000);
    };
    node.onprocessorerror = () => onEnd('Microphone processing stopped. Try restarting Voice.');
    node.port.onmessage = async ({data}:MessageEvent<ArrayBuffer | 'speech'>) => {
      if (signal.aborted) return;
      clearTimeout(timer);
      if (data === 'speech') { onPhase('speaking'); return; }
      onPhase('processing');
      if (!persistent) release();
      try {
        const response = await fetch(endpoint,{
          method:'POST',headers:{'Content-Type':'application/octet-stream'},body:data,
          signal:AbortSignal.any([signal,AbortSignal.timeout(35000)]),
        });
        const result = await response.json();
        if (signal.aborted) return;
        if (!response.ok) throw new Error(result.error || 'Local speech recognition failed.');
        if (result.text) onResult(result.text);
        if (signal.aborted) return;
        if (!persistent) { onEnd(result.text ? undefined : 'No speech detected. Try again.'); return; }
        node.port.postMessage('resume');
        ready();
      } catch (error) { fail(error); }
    };
    context.createMediaStreamSource(stream).connect(node).connect(context.destination);
    ready();
  } catch (error) { fail(error); }
}
