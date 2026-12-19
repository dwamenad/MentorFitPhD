// Contours are decorative, never a chart of candidate data.
export function ResearchLandscape() {
  return <svg viewBox="0 0 720 540" aria-hidden="true" className="w-full text-accent">
    <defs>
      <clipPath id="horizon"><path d="M70 463V326a290 290 0 0 1 580 0v137Z" /></clipPath>
      <pattern id="hatching" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
        <path d="M0 0V4" stroke="currentColor" strokeWidth="1.5"/>
      </pattern>
    </defs>
    <g clipPath="url(#horizon)">
      <rect width="720" height="540" fill="var(--secondary)"/>
      <circle cx="449" cy="193" r="80" fill="var(--gold)"/>
      {[92,106,120,134].map(r=><circle key={r} cx="449" cy="193" r={r} stroke="var(--gold)" fill="none" opacity=".55"/>)}
      <path fill="var(--card)" d="M0 322L136 240L190 264L291 190L320 203L348 191L466 278L578 217L720 233V500H0Z"/>
      <path fill="url(#hatching)" d="M0 318L291 190L205 308L348 191L302 286L508 279L578 217L720 230V500H0Z"/>
      <path fill="var(--card)" d="M0 304Q159 243 351 315Q500 342 720 199V510H0Z"/>
      {Array.from({length:62},(_,i)=><path key={i} d={`M0 ${290+i*4} C180 ${214+i*3} 305 ${420-i*.3} 490 ${286+i*2} S666 ${235+i*3} 745 ${206+i*4}`} fill="none" stroke="currentColor" strokeWidth="1.7"/>)}
      <path fill="var(--ink)" d="M0 327Q146 289 353 395T720 347V480H0Z"/>
      {Array.from({length:32},(_,i)=><path key={i} d={`M30 ${346+i*6} Q185 ${312+i*2} 347 ${397+i*3} T720 ${351+i*2}`} stroke="var(--sage)" opacity=".55" fill="none"/>)}
      <path d="M70 414Q235 466 421 363T710 304V498H70Z" fill="var(--accent)"/>
      {Array.from({length:32},(_,i)=><path key={i} d={`M70 ${421+i*5} Q235 ${473+i*2} 421 ${371+i*3} T710 ${310+i*5}`} stroke="var(--card)" fill="none" opacity=".7"/>)}
    </g>
    <g fill="none" stroke="currentColor">
      <path d="M56 463V326a304 304 0 0 1 608 0v137M28 463H692M76 473H644"/>
      <path d="M168 170l37 -23 34 7 36 -48 50 18" />
      {[ [168,170],[205,147],[239,154],[275,106],[325,124] ].map(([cx,cy])=><circle key={cx} cx={cx} cy={cy} r="4" fill="var(--card)"/>)}
    </g>
  </svg>;
}
