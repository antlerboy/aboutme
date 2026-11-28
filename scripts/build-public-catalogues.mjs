import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const outputRoot = resolve(process.argv[2] || 'library');
const stopwords = new Set(`a an and are as at be been being but by can could did do does for from had has have he her here him his how i if in into is it its may me more most my no not of on one only or other our out over she should so some than that the their them then there these they this those through to too under up us very was we were what when where which who why will with would you your`.split(' '));
const topicRules = [
  ['systems', 'Systems, cybernetics, and complexity', ['system', 'systems', 'cybernetic', 'cybernetics', 'complexity', 'complex']],
  ['public-services', 'Public services', ['public service', 'public services', 'council', 'commissioning', 'government']],
  ['relational', 'Relational practice', ['relational', 'relationship', 'relationships', 'human learning systems']],
  ['leadership', 'Leadership and organisation', ['leadership', 'leader', 'organisation', 'organization', 'management']],
  ['change', 'Change and transformation', ['change', 'transformation', 'reform', 'intervention']],
  ['power', 'Power and politics', ['power', 'politics', 'political', 'ideology']],
  ['practice', 'Practice, consulting, and facilitation', ['practice', 'consulting', 'consultant', 'facilitation', 'workshop']],
  ['audio', 'Podcasts and audio', ['podcast', 'audio', 'recording', 'episode']],
];

function decodeEntities(text = '') {
  const named = { amp: '&', apos: "'", quot: '"', lt: '<', gt: '>', nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', rarr: '→' };
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (_, code) => {
    if (code[0] === '#') {
      const hex = code[1].toLowerCase() === 'x';
      return String.fromCodePoint(Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10));
    }
    return named[code.toLowerCase()] ?? `&${code};`;
  });
}

function plain(html = '') {
  return decodeEntities(decodeEntities(html)).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function tokens(text) {
  return [...new Set((text.toLowerCase().match(/[a-z0-9][a-z0-9’'-]{1,}/g) || []).map(token => token.replaceAll('’', "'").replace(/^'+|'+$/g, '')).filter(token => token.length > 1 && !stopwords.has(token)))];
}

function topicsFor(text, explicit = []) {
  const lower = text.toLowerCase();
  return [...new Set([...explicit, ...topicRules.filter(([, , rules]) => rules.some(rule => lower.includes(rule))).map(([key]) => key)])];
}

async function fetchWordPress(endpoint, source) {
  async function fetchPage(page) {
    const url = new URL(endpoint);
    url.searchParams.set('per_page', '100');
    url.searchParams.set('page', String(page));
    url.searchParams.set('status', 'publish');
    url.searchParams.set('orderby', 'id');
    url.searchParams.set('order', 'asc');
    url.searchParams.set('_fields', source.fullText ? 'id,date,link,title,excerpt,content' : 'id,date,link,title,excerpt');
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const response = await fetch(url, { headers: { 'user-agent': 'antlerboy-public-catalogue/2.0' }, signal: AbortSignal.timeout(45000) });
        if (!response.ok) {
          const error = new Error(`${source.label} returned ${response.status} for page ${page}`);
          error.retryable = response.status === 429 || response.status >= 500;
          throw error;
        }
        const posts = await response.json();
        const rawTotal = response.headers.get('x-wp-total'), rawPages = response.headers.get('x-wp-totalpages');
        const total = Number(rawTotal), totalPages = Number(rawPages);
        if (!rawTotal || !rawPages || !Number.isSafeInteger(total) || total < 1 || totalPages !== Math.ceil(total / 100) || !Array.isArray(posts)) {
          throw new Error(source.label + ' returned unusable pagination metadata for page ' + page);
        }
        if (posts.length !== Math.min(100, total - (page - 1) * 100) || posts.some(post =>
          !Number.isSafeInteger(post.id) || !post.date || !post.link || typeof post.title?.rendered !== 'string')) {
          throw new Error(source.label + ' returned incomplete or malformed posts for page ' + page);
        }
        return { posts, total, totalPages };
      } catch (error) {
        if (error.retryable === false || attempt === 3) throw error;
        await new Promise(resolve => setTimeout(resolve, attempt * 1000));
      }
    }
  }
  async function fetchCompleteSnapshot() {
    const first = await fetchPage(1);
    const posts = [...first.posts];
    const pages = Array.from({ length: first.totalPages - 1 }, (_, index) => index + 2);
    const concurrency = 4;
    for (let index = 0; index < pages.length; index += concurrency) {
      const batches = await Promise.all(pages.slice(index, index + concurrency).map(fetchPage));
      for (const batch of batches) {
        if (batch.total !== first.total) throw new Error(source.label + ' changed during pagination');
        posts.push(...batch.posts);
      }
    }
    if (posts.length !== first.total || posts.some((post, index) => index && post.id <= posts[index - 1].id)) {
      throw new Error(source.label + ' snapshot did not contain every post exactly once in ID order');
    }
    // Detect publishing/unpublishing while the earlier offsets were being loaded.
    const end = await fetchPage(first.totalPages);
    if (end.total !== first.total || end.posts.some((post, index) => post.id !== posts[posts.length - end.posts.length + index].id)) {
      throw new Error(source.label + ' changed during pagination');
    }
    console.log(source.label + ': verified ' + posts.length + ' unique public posts against WordPress');
    return posts;
  }
  let posts;
  try { posts = await fetchCompleteSnapshot(); }
  catch (error) {
    if (error.retryable === false) throw error;
    console.warn(error.message + '; retrying the complete snapshot once');
    posts = await fetchCompleteSnapshot();
  }
  return posts.map(post => {
    const title = plain(post.title?.rendered);
    const excerpt = [...plain(post.excerpt?.rendered)].slice(0, 420).join('');
    const content = plain(post.content?.rendered || '');
    return { id: `${source.key}-${post.id}`, date: post.date.slice(0, 10), year: post.date.slice(0, 4), title, url: post.link, excerpt, searchText: content, topics: topicsFor(`${title} ${excerpt} ${content}`), source: source.key };
  });
}

function libraryDocuments() {
  const manifest = JSON.parse(readFileSync('library/manifest.json', 'utf8'));
  const pages = manifest.pages.map(page => ({ id: `library-page-${page.slug}`, date: '', year: '', title: page.title, url: `/library/${page.slug}/`, excerpt: page.description || '', topics: topicsFor(`${page.title} ${page.description || ''} ${(page.tags || []).join(' ')}`, page.tags || []), source: 'library' }));
  const resources = manifest.resources.map((resource, index) => ({ id: `library-resource-${index}`, date: String(resource.date || resource.year || ''), year: String(resource.year || ''), title: resource.title, url: resource.url, excerpt: [resource.description, resource.format].filter(Boolean).join(' · '), searchAliases: (resource.relatedLinks || []).map(link => link.title).join(' '), topics: topicsFor(`${resource.title} ${resource.description || ''} ${(resource.tags || []).join(' ')} ${resource.format || ''}`, resource.tags || []), source: 'library' }));
  return [...pages, ...resources];
}

function catalogue(documents, sources) {
  const index = Object.create(null);
  documents.forEach((document, position) => {
    const words = new Set([...tokens(`${document.title} ${document.excerpt} ${document.searchText || ''} ${document.searchAliases || ''} ${document.topics.join(' ')}`), ...(document.searchTokens || [])]);
    for (const token of words) (index[token] ||= []).push(position);
  });
  // Keep article bodies out of the result payload; their words remain searchable.
  const summaries = documents.map(({ searchText, searchTokens, ...document }) => document);
  return { generatedAt: new Date().toISOString(), documents: summaries, index, years: [...new Set(documents.map(document => document.year).filter(Boolean))].sort((a, b) => b.localeCompare(a)), topics: topicRules.map(([key, label]) => ({ key, label })), sources };
}

function save(slug, data) {
  const path = resolve(outputRoot, slug, 'catalogue.json');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data));
  console.log(`Indexed ${data.documents.length} items in ${path}`);
}

const sourceList = [
  { key: 'chosen-path', label: 'Chosen Path', url: 'https://chosen-path.org/', fullText: true },
  { key: 'syscoi', label: 'Systems Community of Inquiry', url: 'https://stream.syscoi.com/', fullText: false },
  { key: 'library', label: 'Antlerboy public library', url: 'https://antlerboy.com/library/' },
];
function existingDocuments(slug) {
  const previous = JSON.parse(readFileSync(resolve(outputRoot, slug, 'catalogue.json'), 'utf8'));
  const documents = previous.documents.map(document => ({ ...document, searchTokens: [] }));
  // Reuse the full-text postings, not just the result excerpts. Token lists are
  // kept transient and are omitted from the rebuilt document payload too.
  for (const [token, positions] of Object.entries(previous.index)) {
    for (const position of positions) {
      if (!Number.isInteger(position) || !documents[position]) throw new Error(`Invalid cached catalogue position: ${slug}`);
      documents[position].searchTokens.push(token);
    }
  }
  return documents;
}
const reuse = process.env.CATALOGUE_REUSE === '1';
const chosen = reuse ? existingDocuments('chosen-path') : await fetchWordPress('https://public-api.wordpress.com/wp/v2/sites/chosenpath.wordpress.com/posts', sourceList[0]);
const syscoi = reuse ? existingDocuments('syscoi') : await fetchWordPress('https://public-api.wordpress.com/wp/v2/sites/syscoi.wordpress.com/posts', sourceList[1]);
const library = libraryDocuments();
const searchAliases = JSON.parse(readFileSync('content/search-aliases.json', 'utf8'));
for (const item of searchAliases) {
  const document = [...library, ...chosen, ...syscoi].find(document => document.url.replace(/\/$/, '') === item.url.replace(/\/$/, ''));
  if (!document || !Array.isArray(item.aliases) || !item.aliases.every(alias => typeof alias === 'string' && alias.trim())) {
    throw new Error(`Invalid or missing search-alias destination: ${item.url}`);
  }
  for (const alias of item.aliases) {
    if (!(document.searchAliases || '').includes(alias)) document.searchAliases = [document.searchAliases || '', alias].join(' ').trim();
  }
}

// Merge only versions explicitly reconciled in the topic's source register.
// Preserve source memberships so all source filters can still find the work.
function mergeSystemsLeadershipVersions(documents) {
  const topic = JSON.parse(readFileSync('content/systems-leadership.json', 'utf8'));
  const keyFor = value => {
    const url = new URL(value, 'https://antlerboy.com/');
    url.pathname = url.pathname.replace(/\/$/, '');
    return url.href;
  };
  const canonicalByUrl = new Map();
  for (const item of topic.groups.flatMap(group => group.items)) {
    for (const url of [item.url, ...(item.aliases || []), ...(item.links || []).map(link => link.url)]) {
      canonicalByUrl.set(keyFor(url), item.url);
    }
  }
  // Authored essays can appear as full originals, pointers, and component posts.
  // Preserve their source memberships while linking to the reviewed main work.
  const recentWriting = JSON.parse(readFileSync('content/recent-writing.json', 'utf8'));
  for (const item of recentWriting.works) {
    for (const url of [item.url, ...(item.aliases || [])]) {
      canonicalByUrl.set(keyFor(url), item.url);
    }
  }
  const grouped = new Map();
  const result = [];
  for (const document of documents) {
    const canonical = canonicalByUrl.get(keyFor(document.url));
    if (!canonical) {
      result.push(document);
      continue;
    }
    const existing = grouped.get(canonical);
    if (existing) {
      existing.sourceKeys = [...new Set([...existing.sourceKeys, document.source])];
      existing.searchAliases += ` ${document.title} ${document.excerpt} ${document.searchAliases || ''}`;
      existing.searchText = `${existing.searchText || ''} ${document.searchText || ''}`;
      existing.searchTokens = [...new Set([...(existing.searchTokens || []), ...(document.searchTokens || [])])];
      existing.topics = [...new Set([...existing.topics, ...document.topics])];
    } else {
      const merged = { ...document, url: canonical, sourceKeys: [document.source], searchAliases: document.searchAliases || '' };
      grouped.set(canonical, merged);
      result.push(merged);
    }
  }
  return result;
}
save('chosen-path', catalogue(chosen, [sourceList[0]]));
save('syscoi', catalogue(syscoi, [sourceList[1]]));
save('catalogue', catalogue(library, [sourceList[2]]));
save('search', catalogue(mergeSystemsLeadershipVersions([...library, ...chosen, ...syscoi]), sourceList));
