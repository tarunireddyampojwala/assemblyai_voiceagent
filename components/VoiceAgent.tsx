'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import { CLINIC_TOOLS, handleToolCall } from '@/lib/clinic-tools';

type Msg = {
  id: string;
  role: 'user' | 'agent';
  text: string;
  partial?: boolean;
};

export default function VoiceAgent() {
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<string>('');
  const [agentSpeaking, setAgentSpeaking] = useState(false);
  const [agentTyping, setAgentTyping] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [contacts, setContacts] = useState<{ phone: string; reason?: string }[]>([]);
  const [error, setError] = useState<string>('');

  const wsRef = useRef<WebSocket | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextTimeRef = useRef(0);
  const pendingTool = useRef<{ call_id: string; result: string } | null>(null);
  const typewriterRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, agentTyping]);

  const clearTypewriter = useCallback(() => {
    if (typewriterRef.current) {
      clearInterval(typewriterRef.current);
      typewriterRef.current = null;
    }
  }, []);

  const startTypewriter = useCallback((msgId: string, fullText: string) => {
    clearTypewriter();
    let i = 0;
    typewriterRef.current = setInterval(() => {
      i += 1;
      setMessages(p =>
        p.map(m => (m.id === msgId ? { ...m, text: fullText.slice(0, i) } : m))
      );
      if (i >= fullText.length) {
        clearTypewriter();
        setMessages(p =>
          p.map(m => (m.id === msgId ? { ...m, partial: false } : m))
        );
      }
    }, 40); // ~25 chars/sec ≈ natural speech
  }, [clearTypewriter]);

  const playChunk = useCallback((b64: string) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length).map((_, i) => bin.charCodeAt(i));
    const i16 = new Int16Array(bytes.buffer);
    const f32 = Float32Array.from(i16, s => s / 32768);
    const buf = ctx.createBuffer(1, f32.length, 24000);
    buf.getChannelData(0).set(f32);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    const t = Math.max(ctx.currentTime, nextTimeRef.current);
    src.start(t);
    nextTimeRef.current = t + buf.duration;
  }, []);

  const stop = useCallback(() => {
    clearTypewriter();
    wsRef.current?.close(1000);
    ctxRef.current?.close();
    streamRef.current?.getTracks().forEach(t => t.stop());
    wsRef.current = null;
    ctxRef.current = null;
    streamRef.current = null;
    pendingTool.current = null;
    setConnected(false);
    setStatus('');
    setAgentSpeaking(false);
    setAgentTyping(false);
  }, [clearTypewriter]);

  const start = useCallback(async () => {
    setError('');
    setMessages([]);
    setContacts([]);
    setStatus('Connecting…');

    try {
      const { token, error: tokenErr } = await fetch('/api/voice-token').then(r => r.json());
      if (tokenErr) throw new Error(tokenErr);

      const ctx = new AudioContext({ sampleRate: 24000 });
      ctxRef.current = ctx;
      nextTimeRef.current = ctx.currentTime;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = stream;

      await ctx.audioWorklet.addModule('/audio-processor.js');
      const micSrc = ctx.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(ctx, 'audio-processor');
      micSrc.connect(worklet);

      const ws = new WebSocket(`wss://agents.assemblyai.com/v1/ws?token=${token}`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({
          type: 'session.update',
          session: {
            system_prompt:
              'You are a warm, professional receptionist at Brooklyn Dental Clinic. ' +
              'Always use the get_clinic_info tool to answer questions about hours, services, insurance, location, and FAQs — never guess. ' +
              "If you cannot answer something, apologize and use the collect_contact tool to get the patient's phone number so our team can call them back. " +
              'Keep responses concise and friendly.',
            greeting: "Hello! Thanks for reaching out to Brooklyn Dental Clinic. How can I help you today?",
            input: { format: { encoding: 'audio/pcm' } },
            output: { voice: 'ivy', format: { encoding: 'audio/pcm' } },
            tools: CLINIC_TOOLS,
          },
        }));
      };

      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data as string);
        switch (msg.type) {
          case 'session.ready':
            setConnected(true);
            setStatus('Listening…');
            break;

          case 'input.speech.started':
            setStatus('Hearing you…');
            break;

          case 'transcript.user.delta':
            setMessages(p => {
              const last = p[p.length - 1];
              if (last?.role === 'user' && last.partial)
                return [...p.slice(0, -1), { ...last, text: last.text + msg.text }];
              return [...p, { id: Date.now().toString(), role: 'user', text: msg.text, partial: true }];
            });
            break;

          case 'transcript.user':
            setMessages(p => {
              const last = p[p.length - 1];
              if (last?.role === 'user' && last.partial)
                return [...p.slice(0, -1), { id: last.id, role: 'user', text: msg.text }];
              return [...p, { id: Date.now().toString(), role: 'user', text: msg.text }];
            });
            break;

          case 'reply.started':
            setAgentSpeaking(true);
            setAgentTyping(true);
            setStatus('Agent speaking…');
            break;

          case 'reply.audio':
            playChunk(msg.data);
            break;

          case 'transcript.agent': {
            const msgId = Date.now().toString();
            setAgentTyping(false);
            setMessages(p => [...p, { id: msgId, role: 'agent', text: '', partial: true }]);
            startTypewriter(msgId, msg.text);
            break;
          }

          case 'tool.call': {
            const result = handleToolCall(msg.name, msg.arguments);
            if (msg.name === 'collect_contact' && msg.arguments?.phone) {
              setContacts(p => [...p, { phone: msg.arguments.phone, reason: msg.arguments.reason }]);
            }
            pendingTool.current = { call_id: msg.call_id, result };
            break;
          }

          case 'reply.done':
            setAgentSpeaking(false);
            setAgentTyping(false);
            setStatus('Listening…');
            if (msg.status === 'interrupted') {
              clearTypewriter();
              // Finalize any partial agent message
              setMessages(p => p.map(m => m.partial ? { ...m, partial: false } : m));
              nextTimeRef.current = ctxRef.current?.currentTime ?? 0;
              pendingTool.current = null;
            } else if (pendingTool.current) {
              ws.send(JSON.stringify({ type: 'tool.result', ...pendingTool.current }));
              pendingTool.current = null;
            }
            break;

          case 'session.error':
            setError(msg.message ?? 'Session error');
            stop();
            break;
        }
      };

      ws.onerror = () => { setError('Connection error. Please try again.'); stop(); };
      ws.onclose = (e) => {
        if (e.code !== 1000) setError(`Disconnected (${e.code})`);
        setConnected(false);
        setStatus('');
        setAgentSpeaking(false);
      };

      worklet.port.onmessage = (e) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const i16 = new Int16Array(e.data as ArrayBuffer);
        const bytes = new Uint8Array(i16.buffer);
        let bin = '';
        bytes.forEach(b => (bin += String.fromCharCode(b)));
        ws.send(JSON.stringify({ type: 'input.audio', audio: btoa(bin) }));
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start');
      setStatus('');
      stop();
    }
  }, [playChunk, stop, startTypewriter, clearTypewriter]);

  return (
    <div className="flex flex-col h-full">

      {/* Status bar */}
      {connected && (
        <div className="flex items-center justify-between px-4 py-2 bg-white border-b border-gray-100 text-xs">
          <div className="flex items-center gap-2 text-gray-500">
            {agentSpeaking ? (
              <>
                <div className="flex items-end gap-[3px] h-4">
                  {[1,2,3,4,5].map(i => (
                    <div key={i} className="bar w-[3px] rounded-full bg-blue-500" style={{ height: '16px' }} />
                  ))}
                </div>
                <span className="text-blue-600 font-medium">Speaking…</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                <span>{status}</span>
              </>
            )}
          </div>
          <button onClick={stop} className="text-red-400 hover:text-red-600 font-medium">
            End
          </button>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 && !connected && (
          <div className="flex flex-col items-center justify-center h-full text-center gap-3">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl shadow-md"
              style={{ background: 'linear-gradient(135deg, #1d4ed8, #3b82f6)' }}>
              🦷
            </div>
            <div>
              <p className="font-semibold text-gray-700">Brooklyn Dental Clinic</p>
              <p className="text-sm text-gray-400 mt-1">Tap Start to speak with our virtual receptionist</p>
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`msg-in flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {m.role === 'agent' && (
              <div className="w-7 h-7 rounded-full flex items-center justify-center text-sm mr-2 flex-shrink-0 mt-1 shadow"
                style={{ background: 'linear-gradient(135deg, #1d4ed8, #3b82f6)' }}>
                🦷
              </div>
            )}
            <div
              className={`max-w-[72%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-sm ${
                m.role === 'user'
                  ? 'text-white rounded-br-sm'
                  : 'bg-white text-gray-800 rounded-bl-sm border border-gray-100'
              } ${m.partial && m.role === 'user' ? 'opacity-70 italic' : ''}`}
              style={m.role === 'user' ? { background: 'linear-gradient(135deg, #2563eb, #3b82f6)' } : {}}
            >
              {m.text}
              {m.partial && m.role === 'agent' && m.text.length > 0 && (
                <span className="cursor ml-0.5 text-blue-400">|</span>
              )}
            </div>
          </div>
        ))}

        {/* Typing dots (before transcript.agent arrives) */}
        {agentTyping && (
          <div className="msg-in flex justify-start">
            <div className="w-7 h-7 rounded-full flex items-center justify-center text-sm mr-2 flex-shrink-0 mt-1 shadow"
              style={{ background: 'linear-gradient(135deg, #1d4ed8, #3b82f6)' }}>
              🦷
            </div>
            <div className="bg-white border border-gray-100 shadow-sm rounded-2xl rounded-bl-sm px-4 py-3">
              <div className="flex gap-1 items-center">
                {[0, 150, 300].map((delay, i) => (
                  <div key={i} className="w-2 h-2 rounded-full bg-gray-300 animate-bounce"
                    style={{ animationDelay: `${delay}ms` }} />
                ))}
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Callback contacts */}
      {contacts.length > 0 && (
        <div className="mx-4 mb-3 p-3 rounded-xl border border-green-200 bg-green-50 text-sm">
          <p className="font-semibold text-green-800 mb-1">📞 Callback requests</p>
          {contacts.map((c, i) => (
            <p key={i} className="text-green-700">
              {c.phone}{c.reason ? ` — ${c.reason}` : ''}
            </p>
          ))}
        </div>
      )}

      {error && <p className="mx-4 mb-2 text-xs text-red-500">{error}</p>}

      {/* Button */}
      <div className="px-4 pb-5 pt-2">
        {!connected ? (
          <button
            onClick={start}
            disabled={status === 'Connecting…'}
            className="w-full py-3.5 text-white font-semibold rounded-2xl transition-opacity disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg"
            style={{ background: 'linear-gradient(135deg, #1d4ed8, #3b82f6)' }}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M12 18.5a6.5 6.5 0 0 0 6.5-6.5V9a6.5 6.5 0 0 0-13 0v3a6.5 6.5 0 0 0 6.5 6.5Z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 12v1a7 7 0 0 1-14 0v-1" />
            </svg>
            {status === 'Connecting…' ? 'Connecting…' : 'Start Conversation'}
          </button>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-end gap-[4px] h-8">
              {[1,2,3,4,5,6,7].map(i => (
                <div key={i} className="bar w-[4px] rounded-full bg-blue-400"
                  style={{ height: `${16 + (i % 3) * 8}px`, opacity: agentSpeaking ? 1 : 0.4 }} />
              ))}
            </div>
            <p className="text-xs text-gray-400">
              {agentSpeaking ? 'Agent is responding…' : 'Speak naturally — agent is listening'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
