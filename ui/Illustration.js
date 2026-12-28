export default function Illustration(){
  return <svg viewBox="0 0 410 196" aria-hidden="true" className="art" fill="none">
    <defs>
      <linearGradient id="bot" x1="0" x2=".9" y1="0" y2="1">
        <stop stopColor="white" offset=".45"/><stop stopColor="#cec9ff" offset="1"/>
      </linearGradient>
      <linearGradient id="ear" x1="0" x2=".8" y1="0" y2="1">
        <stop stopColor="#a991ff"/><stop offset="1" stopColor="#6646e7"/>
      </linearGradient>
    </defs>
    <circle cx="233" cy="132" r="121" fill="#dcd6ff"/>
    <circle cx="233" cy="132" r="142" stroke="white" opacity=".85" strokeWidth="1.5"/>
    <path d="M9 151C105 184 134 64 86 76C51 86 130 169 325 54" stroke="#8366f2" strokeWidth="2" strokeDasharray="5 6" strokeLinecap="round"/>
    <g stroke="#262148" strokeWidth="3.7" strokeLinejoin="round" strokeLinecap="round">
      <g transform="translate(134 31) rotate(-9 94 88)">
        <path d="M88 43V18" /><circle cx="88" cy="14" r="10" fill="#ffb73b"/>
        <path d="M40 144Q-8 137 1 170Q15 190 54 160" fill="url(#bot)"/>
        <rect x="37" y="123" width="110" height="97" rx="45" fill="url(#bot)"/>
        <path d="M49 139Q86 155 134 136" stroke="#b6acec" strokeWidth="7"/>
        <path d="M135 151Q183 156 188 117" strokeWidth="21"/>
        <path d="M135 151Q183 156 188 117" strokeWidth="13" stroke="#9277fb"/>
        <rect x="173" y="83" width="34" height="51" rx="17" transform="rotate(17 190 108)" fill="url(#bot)"/>
        <path d="M173 116Q158 94 171 94L180 101" fill="white"/>
        <rect x="2" y="67" width="176" height="45" rx="17" fill="url(#ear)"/>
        <rect x="18" y="33" width="145" height="102" rx="42" fill="url(#bot)"/>
        <rect x="36" y="55" width="112" height="63" rx="29" fill="#252044"/>
        <path d="M63 78V89M120 78V89" stroke="#8af5e0" strokeWidth="9"/>
        <path d="M82 91Q92 103 102 91" stroke="#fff" strokeWidth="4"/>
        <path d="M53 96h10M121 96h10" stroke="#ff99ae"/>
        <path d="M78 166l25-8-9 24-5-11z" fill="#8562ff" strokeWidth="2.5"/>
      </g>
      <path d="M291 53l82-31-16 66-25-19-13 10-6-20z" fill="white" strokeWidth="3"/>
      <path d="M313 59l42-24-32 28-4 16z" fill="#9885ff" strokeWidth="2"/>
      <path d="M323 63l9 6" strokeWidth="2"/>
      <path d="M134 22q1 12 13 13-12 2-13 14-2-12-14-14 12-1 14-13zM372 127q1 14 15 15-14 1-15 15-2-14-15-15 13-1 15-15z" fill="#ffc646" strokeWidth="2.5"/>
      <path d="M95 173v-12m-6 6h12M392 92v-10m-5 5h10" stroke="#6947dc" strokeWidth="3"/>
    </g>
  </svg>
}
