export default function BrandBanner({ subtitle }) {
  return (
    <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
      {/* Partner Logos Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexWrap: 'wrap',
          gap: '0.85rem',
          padding: '0.6rem 0.85rem',
          marginBottom: '1.15rem',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '10px',
        }}
      >
        <img
          src="/logos/drishti-logo.png"
          alt="DRISHTI CPS Foundation, IIT Indore"
          style={{ height: '36px', maxWidth: '100%', width: 'auto', objectFit: 'contain' }}
        />
        <span style={{ width: '1px', height: '26px', background: '#cbd5e1' }} />
        <img
          src="/logos/charak-logo.png"
          alt="Charak Center for Digital Healthcare"
          style={{ height: '30px', maxWidth: '100%', width: 'auto', objectFit: 'contain' }}
        />
      </div>

      {/* App Logo + Title */}
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.4rem' }}>
        <img
          src="/logos/streecheck-app-logo.svg"
          alt="StreeCheck Logo"
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '11px',
            boxShadow: '0 4px 12px rgba(15, 118, 110, 0.22)',
          }}
        />
        <div style={{ textAlign: 'left' }}>
          <h1 style={{ margin: 0, fontSize: '1.65rem', color: '#0f172a', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            Stree<span style={{ color: '#0f766e' }}>Check</span>
          </h1>
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#0f766e', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            Clinical Screening Portal
          </span>
        </div>
      </div>

      {subtitle && (
        <p className="subtitle" style={{ marginTop: '0.45rem', fontSize: '0.92rem' }}>
          {subtitle}
        </p>
      )}
    </div>
  );
}
