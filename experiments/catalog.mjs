/**
 * The block catalog and HTML renderer shared by the composition experiments.
 *
 * Every block is an atomic candidate with fixed copy. The model chooses
 * membership and order; it never writes these strings.
 */

export const BLOCKS = [
  {
    id: 'nav',
    tag: 'nav',
    description: 'Top navigation bar with the product name, three links, and a sign-in button.',
  },
  {
    id: 'hero',
    tag: 'hero',
    description: 'Opening section: one headline, one supporting sentence, and a primary call to action.',
  },
  {
    id: 'stats',
    tag: 'stats',
    description: 'Row of three headline metrics with short labels, for proof or scale.',
  },
  {
    id: 'features',
    tag: 'features',
    description: 'Three-column grid of product capabilities, each with a title and one sentence.',
  },
  {
    id: 'pricing',
    tag: 'pricing',
    description: 'Three pricing tiers side by side, each with a price, three included items, and a button.',
  },
  {
    id: 'testimonial',
    tag: 'testimonial',
    description: 'Single customer quote with attribution, for social proof.',
  },
  {
    id: 'faq',
    tag: 'faq',
    description: 'Four expandable questions and answers about the product.',
  },
  {
    id: 'form',
    tag: 'form',
    description: 'Short signup form: work email, company name, and a submit button.',
  },
  {
    id: 'cta',
    tag: 'cta',
    description: 'Closing call to action: one line of urgency and a button.',
  },
  {
    id: 'footer',
    tag: 'footer',
    description: 'Footer with a copyright line and four secondary links.',
  },
];

export const ROOT = {
  id: 'page',
  tag: 'page',
  description: 'The page container that holds every section in order.',
};

const COPY = {
  brand: 'Quarry',
  navLinks: ['Product', 'Docs', 'Pricing'],
  heroSub:
    'Point it at your warehouse and get charts your whole team can read. No modeling layer, no dashboards to maintain.',
  cta: 'Start free',
  stats: [
    ['12s', 'median query to chart'],
    ['40+', 'warehouses supported'],
    ['0', 'dashboards to maintain'],
  ],
  features: [
    ['Ask in plain English', 'Type a question, get a chart and the SQL behind it.'],
    ['Read-only by default', 'Every connection starts locked down; writes are opt-in.'],
    ['Share a link', 'Charts are URLs. No workspace invites, no seats.'],
  ],
  tiers: [
    ['Free', '$0', ['1 warehouse', '3 charts', 'Community support']],
    ['Team', '$29', ['Unlimited charts', '5 warehouses', 'Shared links']],
    ['Scale', '$99', ['SSO', 'Audit log', 'Priority support']],
  ],
  quote:
    'We replaced a 40-dashboard stack with one link our CEO can open. It took an afternoon.',
  attribution: 'Maya Chen, Head of Data at Northwind',
  faq: [
    [
      'Does it write to my database?',
      'No. Connections are read-only unless an admin enables writes for a specific schema.',
    ],
    [
      'Which warehouses work?',
      'Postgres, BigQuery, Snowflake, Redshift, DuckDB, and anything with a Postgres wire protocol.',
    ],
    [
      'How is the SQL generated?',
      'A language model drafts it, then a validator checks it against your schema before it runs.',
    ],
    ['Can I self-host?', 'Yes, the Docker image runs the same code as the hosted product.'],
  ],
  footer: ['Privacy', 'Terms', 'Security', 'Status'],
};

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderBlock(block) {
  switch (block.tag) {
    case 'nav':
      return `<header class="nav"><span class="brand">${COPY.brand}</span><nav>${COPY.navLinks
        .map((link) => `<a href="#">${link}</a>`)
        .join('')}</nav><a class="btn btn-ghost" href="#">Sign in</a></header>`;
    case 'hero':
      return `<section class="hero"><h1>${escapeHtml(block.headline ?? 'Ask your database anything')}</h1><p>${COPY.heroSub}</p><a class="btn" href="#">${COPY.cta}</a></section>`;
    case 'stats':
      return `<section class="stats">${COPY.stats
        .map(([value, label]) => `<div><strong>${value}</strong><span>${label}</span></div>`)
        .join('')}</section>`;
    case 'features':
      return `<section class="features"><h2>What it does</h2><div class="grid">${COPY.features
        .map(([title, body]) => `<article><h3>${title}</h3><p>${body}</p></article>`)
        .join('')}</div></section>`;
    case 'pricing':
      return `<section class="pricing"><h2>Pricing</h2><div class="grid">${COPY.tiers
        .map(
          ([name, price, items]) =>
            `<article class="tier"><h3>${name}</h3><p class="price">${price}<span>/mo</span></p><ul>${items
              .map((item) => `<li>${item}</li>`)
              .join('')}</ul><a class="btn btn-ghost" href="#">Choose ${name}</a></article>`,
        )
        .join('')}</div></section>`;
    case 'testimonial':
      return `<section class="quote"><blockquote>“${COPY.quote}”</blockquote><p class="attr">${COPY.attribution}</p></section>`;
    case 'faq':
      return `<section class="faq"><h2>Questions</h2>${COPY.faq
        .map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`)
        .join('')}</section>`;
    case 'form':
      return `<section class="form"><h2>Get started</h2><form><input placeholder="Work email" /><input placeholder="Company" /><button class="btn" type="button">Request access</button></form></section>`;
    case 'cta':
      return `<section class="cta"><p>Connect a warehouse and ask your first question in the next ten minutes.</p><a class="btn" href="#">${COPY.cta}</a></section>`;
    case 'footer':
      return `<footer class="footer"><span>© 2026 ${COPY.brand}</span><nav>${COPY.footer
        .map((link) => `<a href="#">${link}</a>`)
        .join('')}</nav></footer>`;
    default:
      return '';
  }
}

const CSS = `
:root{color-scheme:light dark;--bg:#0b0c0e;--fg:#e8eaed;--muted:#9aa0a6;--line:#23262b;--card:#121417;--accent:#7cf2b0}
@media (prefers-color-scheme:light){:root{--bg:#fbfbfa;--fg:#16181b;--muted:#5f6368;--line:#e3e4e6;--card:#fff;--accent:#0a7d4f}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:960px;margin:0 auto;padding:0 24px 80px}
h1{font-size:clamp(2rem,5vw,3.4rem);line-height:1.05;letter-spacing:-.03em;margin:0 0 16px}
h2{font-size:1.5rem;letter-spacing:-.02em;margin:56px 0 20px}
h3{font-size:1rem;margin:0 0 6px}
p{color:var(--muted);margin:0 0 16px}
.nav{display:flex;align-items:center;gap:24px;padding:20px 0;border-bottom:1px solid var(--line);margin-bottom:64px}
.nav nav{display:flex;gap:18px;margin-left:auto}.nav a,.footer a{color:var(--muted);text-decoration:none;font-size:.9rem}
.brand{font-weight:650;letter-spacing:-.02em}
.btn{display:inline-block;background:var(--accent);color:#04150c;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:600;font-size:.95rem}
.btn-ghost{background:transparent;color:var(--fg);border:1px solid var(--line);padding:9px 16px}
.hero{padding:24px 0 8px;max-width:640px}.hero p{font-size:1.1rem;max-width:52ch}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin:48px 0;padding:24px 0;border-block:1px solid var(--line)}
.stats strong{display:block;font-size:2rem;letter-spacing:-.03em}.stats span{color:var(--muted);font-size:.85rem}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
article{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px}
.tier .price{font-size:1.9rem;color:var(--fg);margin:8px 0 12px}.tier .price span{font-size:.85rem;color:var(--muted)}
.tier ul{list-style:none;padding:0;margin:0 0 18px;color:var(--muted);font-size:.9rem}.tier li{padding:3px 0}
.quote{margin:64px 0;padding:28px;border-left:3px solid var(--accent);background:var(--card);border-radius:0 14px 14px 0}
.quote blockquote{margin:0 0 10px;font-size:1.2rem;line-height:1.45}.attr{font-size:.85rem;margin:0}
.faq details{border-bottom:1px solid var(--line);padding:14px 0}.faq summary{cursor:pointer;font-weight:550}
.form form{display:flex;gap:10px;flex-wrap:wrap}.form input{background:var(--card);border:1px solid var(--line);color:var(--fg);padding:11px 14px;border-radius:10px;min-width:220px}
.cta{display:flex;align-items:center;gap:24px;justify-content:space-between;flex-wrap:wrap;margin:64px 0;padding:28px;border:1px solid var(--line);border-radius:16px;background:var(--card)}
.cta p{margin:0;color:var(--fg);max-width:44ch}
.footer{display:flex;gap:24px;align-items:center;border-top:1px solid var(--line);padding-top:24px;margin-top:48px;color:var(--muted);font-size:.85rem}
.footer nav{display:flex;gap:16px;margin-left:auto}
@media (max-width:720px){.grid,.stats{grid-template-columns:1fr}}
`;

export function renderHtml(ordered, { title = 'Composed layout' } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><style>${CSS}</style></head>
<body><main>${ordered.map(renderBlock).join('\n')}</main></body></html>`;
}
