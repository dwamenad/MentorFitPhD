import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { Landing } from '../src/components/Landing';
import { ThemeProvider } from '../src/components/theme-provider';
import { Brand } from '../src/components/Brand';

const origin = 'https://mentorfit-phd.vercel.app';
const template = readFileSync('dist/index.html', 'utf8');
const empty = () => {};
const home = renderToStaticMarkup(<ThemeProvider>
  <Landing authUser={null} hasSavedProfile={false}
    authConfig={{ facultyIndex:true, accountsEnabled:false, googleOAuthEnabled:false, stripeBillingEnabled:false, proPriceLabel:'' }}
    onStart={empty} onSignOut={empty} onQuickSearch={empty} onAdvisor={async () => {}}
    onOpenAuth={empty} onOpenPricing={empty} onOpenBuildStatus={empty}/>
</ThemeProvider>);

function metadata(path: string, title: string, description: string) {
  const url = origin + path;
  const image = origin + '/mentorfit-social.png';
  return renderToStaticMarkup(<>
    <title>{title}</title>
    <meta name="description" content={description}/>
    <link rel="canonical" href={url}/>
    <meta property="og:type" content="website"/>
    <meta property="og:site_name" content="MentorFit"/>
    <meta property="og:url" content={url}/>
    <meta property="og:title" content={title}/>
    <meta property="og:description" content={description}/>
    <meta property="og:image" content={image}/>
    <meta property="og:image:width" content="1200"/>
    <meta property="og:image:height" content="630"/>
    <meta property="og:image:alt" content="MentorFit — Find your PhD advisor"/>
    <meta name="twitter:card" content="summary_large_image"/>
    <meta name="twitter:title" content={title}/>
    <meta name="twitter:description" content={description}/>
    <meta name="twitter:image" content={image}/>
    <meta name="twitter:image:alt" content="MentorFit — Find your PhD advisor"/>
  </>);
}

const titleTag = /<title>.*?<\/title>/;
const root = '<div id="root"></div>';
if (!template.includes(root) || !template.match(titleTag)) throw Error('Unexpected Vite template');
// Keep the static copy readable, but expose controls to keyboard users only once interactive.
const disabledHome = home
  .replace(/<form\b/g, '<form inert aria-hidden="true"')
  .replace(/<(button|input|select|textarea)\b/g, '<$1 inert disabled')
  .replaceAll('quick-search-', 'static-search-');
writeFileSync('dist/index.html', template
  .replace(titleTag, metadata('/', 'MentorFit — Find your PhD advisor',
    'Search for PhD advisors by topic, name or university. Explore faculty profiles, check research evidence and compare your shortlist for free.'))
  .replace(root, () => `<div id="public-home"><noscript>Enable JavaScript to search and save advisors.</noscript>${disabledHome}</div><div id="root" data-prerendered></div>`));

const pages = [
  {
    slug: 'privacy', title: 'Privacy policy',
    description: 'Learn what stays in your browser, what MentorFit sends when you search and how to clear your guest workspace.',
    sections: [
      ['Your guest workspace', 'MentorFit stores guest preferences, saved searches, shortlists and notes in this browser. Anyone who uses this browser profile may see them. Reset your workspace on shared devices. Clearing site data removes local copies and settings. This cannot be undone.'],
      ['When you search', 'MentorFit processes search terms, filters, public profile links and relevant research preferences on its servers. Depending on the feature, it may send queries or identifiers to academic services such as OpenAlex or fetch a page from a university website. Use public information only. Leave out private details and unpublished research.'],
      ['Hosting and statistics', 'Vercel hosts MentorFit and may process technical data such as IP addresses, request paths and timestamps. Clearing browser data does not erase server logs. Optional usage counts and timings stay in this browser. They expire after 30 days and are cleared on next use. Turn them off under Privacy and usage statistics on the homepage to erase them immediately.'],
    ],
  },
  {
    slug: 'terms', title: 'Terms of use',
    description: 'Read the conditions for using MentorFit to research prospective PhD advisors and compare public academic records.',
    sections: [
      ['Using MentorFit', 'Use MentorFit to explore public academic information and plan your applications. Submit only information you have permission to share. Respect source websites, request limits and the privacy of researchers. Do not use the service for spam or automated mass outreach.'],
      ['Check before applying', 'Profiles may be incomplete, outdated or linked to the wrong person. A match does not guarantee supervision, admission or funding. Confirm details with the graduate program and the researcher before relying on them.'],
      ['Third-party material', 'Universities and research databases maintain their own records and terms. Follow the original links for attribution, corrections and permission to reuse material. MentorFit does not represent the institutions or researchers listed.'],
    ],
  },
  {
    slug: 'methodology', title: 'How MentorFit finds advisors',
    description: 'See how MentorFit uses university directories, publications and grant records, and what a match can tell you.',
    sections: [
      ['University listings', 'MentorFit searches indexed university pages for names, affiliations and research topics. Country and other filters narrow the results. A verified listing means a university lists that person. Check the linked page for their current role and doctoral advising eligibility.'],
      ['Publication candidates', 'A publication search can surface authors through OpenAlex even if they are missing from our directory. Compare the author’s affiliation and papers with the university profile. Names can overlap, and publication authorship alone does not establish a faculty appointment.'],
      ['Research fit and funding', 'Topic and method overlap can help you decide whose work to read first. Award records from sources such as NIH RePORTER and NSF describe funded projects. They do not establish an available stipend or an open position. Check the award dates and investigator role.'],
      ['What remains unknown', 'Coverage varies by field and institution. Missing results do not establish that a researcher is inactive. Unknown recruiting status means we lack clear evidence. Ask the lab directly about openings and speak with current students about mentoring style. MentorFit does not rate advisors personally.'],
    ],
  },
];
const staticTemplate = template.replace(/<script\b[^>]*><\/script>|<link rel="modulepreload"[^>]*>/g, '');
for (const page of [...pages, { slug:'404', title:'Page not found', description:'Check the link or return to MentorFit to start a search.', sections:[] }]) {
  const missing = page.slug === '404';
  const path = '/' + page.slug + '/';
  const head = missing ? '<title>Page not found — MentorFit</title><meta name="robots" content="noindex">' :
    metadata(path, page.title + ' — MentorFit', page.description);
  const content = renderToStaticMarkup(<main className="mf-shell mx-auto max-w-3xl px-6 py-12">
    <a href="/" aria-label="MentorFit home"><Brand/></a>
    <h1 className="mt-12 mb-5 text-4xl">{page.title}</h1>
    <p className="leading-7">{page.description}</p>
    {page.sections.map(([heading, text]) => <section key={heading}>
      <h2 className="mt-8 mb-2 text-2xl">{heading}</h2><p className="leading-7">{text}</p>
    </section>)}
    <nav className="mt-12 flex flex-wrap gap-5 underline" aria-label="More information">
      <a href="/">Find advisors</a>
      {pages.filter(p => p !== page).map(p => <a key={p.slug} href={'/'+p.slug+'/'}>{p.title}</a>)}
    </nav>
  </main>);
  if (!missing) mkdirSync('dist'+path, { recursive:true });
  writeFileSync(missing ? 'dist/404.html' : 'dist'+path+'index.html',
    staticTemplate.replace(titleTag, head).replace(root, content));
}
writeFileSync('dist/robots.txt', `User-agent: *
Allow: /
Disallow: /api/
Sitemap: ${origin}/sitemap.xml
`);
const urls = ['/', ...pages.map(p => '/'+p.slug+'/')];
writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => '  <url><loc>'+origin+url+'</loc></url>').join('\n')}
</urlset>\n`);
