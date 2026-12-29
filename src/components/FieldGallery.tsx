import { useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';

const fields = [
  ['Cognitive neuroscience','neuro'], ['Artificial intelligence','ai'], ['Public health','health'],
  ['Climate science','climate'], ['Behavioral economics','economics'], ['Astrophysics','physics'],
];

export function FieldGallery({search}:{search:(topic:string)=>void}) {
  const [first,setFirst]=useState(0);
  const shift=(step:number)=>setFirst(i=>(i+step+fields.length)%fields.length);
  return <section id="fields" aria-labelledby="fields-title">
    <div className="gallery-head">
      <h2 id="fields-title">Explore research fields</h2>
      <button type="button" aria-label="Previous fields" onClick={()=>shift(-1)}><ArrowLeft/></button>
      <button type="button" aria-label="Next fields" onClick={()=>shift(1)}><ArrowRight/></button>
    </div>
    <div className="field-grid" aria-live="polite">
      {[0,1,2].map(offset=>{
        const [title,image]=fields[(first+offset)%fields.length];
        return <button type="button" key={first+'-'+image} className="field-art" onClick={()=>search(title)}>
          <img src={`/fields/${image}-800.webp`}
            srcSet={`/fields/${image}-480.webp 480w, /fields/${image}-800.webp 800w, /fields/${image}.webp 1080w`}
            sizes="(max-width: 680px) 94vw, (max-width: 1440px) 31vw, 440px"
            fetchPriority={offset === 0 ? 'high' : 'auto'}
            loading={offset === 0 ? 'eager' : 'lazy'} alt="" width="1080" height="820"/>
          <span>{title}<ArrowUpRight aria-hidden="true"/></span>
        </button>
      })}
    </div>
  </section>
}
