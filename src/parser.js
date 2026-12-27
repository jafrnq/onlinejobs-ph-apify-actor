import * as cheerio from 'cheerio';

export const BASE_URL = 'https://www.onlinejobs.ph';
export const PAGE_SIZE = 30;
export const VALID_EMPLOYMENT_TYPES = ['fullTime', 'partTime', 'gig'];

const cleanText = (value) => (value || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();

const toIsoUtc = (raw) => {
  const cleaned = cleanText(raw);
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(cleaned)) return null;
  return `${cleaned.replace(' ', 'T')}Z`;
};

const extractJobId = (href) => {
  const match = String(href || '').match(/-(\d+)(?:\/)?(?:\?.*)?$/);
  return match ? match[1] : null;
};

/**
 * Build an OnlineJobs.ph paginated search URL from Actor inputs.
 */
export function buildSearchUrl({ keyword = '', employmentTypes = VALID_EMPLOYMENT_TYPES, offset = 0 } = {}) {
  const safeOffset = Number.isInteger(offset) && offset > 0 ? offset : 0;
  const path = safeOffset > 0 ? `/jobseekers/jobsearch/${safeOffset}` : '/jobseekers/jobsearch';
  const url = new URL(path, BASE_URL);

  const trimmedKeyword = cleanText(keyword);
  const selectedTypes = Array.isArray(employmentTypes) && employmentTypes.length > 0
    ? employmentTypes.filter((t) => VALID_EMPLOYMENT_TYPES.includes(t))
    : VALID_EMPLOYMENT_TYPES;

  const hasCustomFilter = Boolean(trimmedKeyword) || selectedTypes.length !== VALID_EMPLOYMENT_TYPES.length;
  if (!hasCustomFilter) return url.toString();

  if (trimmedKeyword) url.searchParams.set('jobkeyword', trimmedKeyword);
  for (const type of VALID_EMPLOYMENT_TYPES) {
    url.searchParams.set(type, selectedTypes.includes(type) ? 'on' : '');
  }
  url.searchParams.set('isFromJobsearchForm', '1');
  return url.toString();
}

/**
 * Parse a single OnlineJobs.ph search results HTML page into structured job items.
 */
export function parseSearchPage(html, baseUrl = BASE_URL) {
  const $ = cheerio.load(html || '');
  const items = [];
  const seen = new Set();

  $('div.jobpost-cat-box').each((_, card) => {
    const $card = $(card);
    const href =
      $card.find('a[href^="/jobseekers/job/"]').first().attr('href') ||
      $card.parent('a[href^="/jobseekers/job/"]').attr('href') ||
      $card.prev('a[href^="/jobseekers/job/"]').attr('href');
    if (!href) return;

    const url = new URL(href, baseUrl).toString();
    const jobId = extractJobId(href);
    const dedupeKey = jobId || url;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    const $h4 = $card.find('h4').first().clone();
    const employmentType = cleanText($h4.find('span.badge').first().text()) || null;
    $h4.find('span.badge').remove();
    const title = cleanText($h4.text());
    if (!title) return;

    const $posted = $card.find('p[data-temp]').first();
    const postedAtPht = cleanText($posted.attr('data-temp')) || null;
    const postedAt = toIsoUtc($posted.attr('data-temp-2')) || null;

    const salary = cleanText($card.find('dl dd.col').first().text()) || null;

    const rawSummary = cleanText($card.find('div.desc').first().text())
      .replace(/\s*See More\s*$/i, '')
      .replace(/\u2026\s*$/, '...');
    const summary = cleanText(rawSummary) || null;

    const skills = [];
    $card.find('div.job-tag a.badge').each((__, tag) => {
      const label = cleanText($(tag).text());
      if (label && !skills.includes(label)) skills.push(label);
    });

    items.push({
      jobId,
      title,
      employmentType,
      salary,
      summary,
      skills,
      postedAt,
      postedAtPht,
      url,
      source: 'onlinejobs.ph',
    });
  });

  return items;
}

/**
 * Parse an OnlineJobs.ph job detail page for full description and structured metadata.
 */
export function parseDetailPage(html) {
  const $ = cheerio.load(html || '');

  const meta = {};
  $('h3.fs-12').each((_, heading) => {
    const label = cleanText($(heading).text()).toUpperCase();
    const value = cleanText($(heading).siblings('p').first().text());
    if (label && value) meta[label] = value;
  });

  const $desc = $('#job-description').first();
  let fullDescription = null;
  if ($desc.length > 0) {
    $desc.find('br').replaceWith('\n');
    fullDescription = $desc
      .text()
      .replace(/\r/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() || null;
  }

  const skills = [];
  $('.job-tag a.badge, a.badge[href*="/jobseekers/search/"]').each((_, tag) => {
    const label = cleanText($(tag).text());
    if (label && !skills.includes(label)) skills.push(label);
  });

  return {
    fullDescription,
    hoursPerWeek: meta['HOURS PER WEEK'] || null,
    dateUpdated: meta['DATE UPDATED'] || null,
    wageDetail: meta['WAGE / SALARY'] || null,
    typeOfWork: meta['TYPE OF WORK'] || null,
    ...(skills.length > 0 ? { skills } : {}),
  };
}
