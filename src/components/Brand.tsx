export function Brand(){
  return <span className="brand"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
    {Array.from({length:12},(_,i)=><path key={i} fill="currentColor" transform={`rotate(${i*30} 16 16)`} d="M15 11 11 2Q12 1 15 1L17 11Z"/>)}
  </svg>MentorFit</span>
}
