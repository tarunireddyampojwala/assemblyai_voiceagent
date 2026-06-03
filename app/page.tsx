import VoiceAgent from '@/components/VoiceAgent';

export default function Home() {
  return (
    <main style={{
      width: '100vw',
      height: '100dvh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px',
      boxSizing: 'border-box',
      overflow: 'hidden',
      position: 'relative',
      background: 'linear-gradient(135deg, #0f1c3f 0%, #1a3a6e 50%, #0d2b5e 100%)',
    }}>

      {/* Decorative blobs */}
      <div style={{
        position: 'absolute', top: -120, left: -120,
        width: 400, height: 400, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(96,165,250,0.25), transparent)',
        pointerEvents: 'none',
      }} />
      <div style={{
        position: 'absolute', bottom: -100, right: -100,
        width: 350, height: 350, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(129,140,248,0.25), transparent)',
        pointerEvents: 'none',
      }} />

      {/* Card */}
      <div style={{
        position: 'relative',
        width: 420,
        height: 600,
        borderRadius: 28,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
        background: 'rgba(255,255,255,0.97)',
      }}>

        {/* Header */}
        <div style={{
          padding: '20px 24px',
          background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 60%, #3b82f6 100%)',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 14,
              background: 'rgba(255,255,255,0.15)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 22,
            }}>🦷</div>
            <div>
              <h1 style={{ color: '#fff', fontWeight: 700, fontSize: 17, margin: 0, letterSpacing: '-0.3px' }}>
                Brooklyn Dental Clinic
              </h1>
              <p style={{ color: '#bfdbfe', fontSize: 12, margin: '2px 0 0' }}>
                Virtual Receptionist • Available 24/7
              </p>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, color: '#bfdbfe', fontSize: 12 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#4ade80', display: 'inline-block' }} />
              Online
            </div>
          </div>
        </div>

        {/* Agent — takes remaining height */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#f9fafb' }}>
          <VoiceAgent />
        </div>
      </div>
    </main>
  );
}
