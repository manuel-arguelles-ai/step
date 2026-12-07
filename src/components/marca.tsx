// Marca STEP: tres peldaños que suben; el último, dorado, es el logro. Es la idea del nombre (paso a paso) y se repite en la franja de asistencia.
export function MarcaStep({ claro = false, className = '' }: { claro?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg width="30" height="26" viewBox="0 0 30 26" aria-hidden="true" focusable="false">
        <rect x="0" y="16" width="8" height="10" rx="2" fill={claro ? '#ffffff' : '#1b3a6b'} />
        <rect x="11" y="9" width="8" height="17" rx="2" fill={claro ? '#ffffff' : '#1b3a6b'} />
        <rect x="22" y="0" width="8" height="26" rx="2" fill="#e0a526" />
      </svg>
      <span className={`text-lg font-extrabold tracking-[0.18em] ${claro ? 'text-white' : 'text-step-700'}`}>STEP</span>
    </span>
  );
}
