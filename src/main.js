import { Actor, log } from 'apify';
import {
  PAGE_SIZE,
  VALID_EMPLOYMENT_TYPES,
  buildSearchUrl,
  parseDetailPage,
  parseSearchPage,
} from './parser.js';

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchHtml(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} fetching ${url}`);
  }
  return response.text();
}

export function normalizeInput(raw = {}) {
  const maxItemsRaw = Number(raw.maxItems ?? 20);
  const maxItems = Number.isFinite(maxItemsRaw)
    ? Math.min(500, Math.max(1, Math.floor(maxItemsRaw)))
    : 20;

  const delayRaw = Number(raw.requestDelayMs ?? 250);
  const requestDelayMs = Number.isFinite(delayRaw)
    ? Math.min(5000, Math.max(0, Math.floor(delayRaw)))
    : 250;

  const employmentTypes = Array.isArray(raw.employmentTypes) && raw.employmentTypes.length > 0
    ? raw.employmentTypes.filter((t) => VALID_EMPLOYMENT_TYPES.includes(t))
    : VALID_EMPLOYMENT_TYPES;

  return {
    keyword: typeof raw.keyword === 'string' ? raw.keyword.trim() : '',
    employmentTypes: employmentTypes.length > 0 ? employmentTypes : VALID_EMPLOYMENT_TYPES,
    maxItems,
    includeFullDescription: Boolean(raw.includeFullDescription),
    requestDelayMs,
  };
}

/**
 * Core scraping + Pay-Per-Event workflow. Dependencies are injectable for deterministic testing.
 */
export async function runScraper(rawInput, deps = {}) {
  const input = normalizeInput(rawInput);
  const fetchPage = deps.fetchPage ?? fetchHtml;
  const chargeEvent = deps.chargeEvent ?? ((opts) => Actor.charge(opts));
  const pushItem = deps.pushItem ?? ((item, eventName) => Actor.pushData(item, eventName));
  const wait = deps.wait ?? sleep;
  const logger = deps.logger ?? log;

  const startCharge = await chargeEvent({ eventName: 'actor-start', count: 1 });
  if (startCharge?.eventChargeLimitReached) {
    logger.warning('Charge limit reached on actor-start; stopping run.');
    return { pushedCount: 0, pagesFetched: 0, limitReached: true, items: [] };
  }

  const seenIds = new Set();
  const collected = [];
  let offset = 0;
  let pagesFetched = 0;
  let limitReached = false;
  // shortcut: cap pagination at 30 pages (900 listings), raise if maxItems > 500 is ever enabled
  const maxPages = Math.min(30, Math.ceil(input.maxItems / PAGE_SIZE) + 2);

  while (collected.length < input.maxItems && pagesFetched < maxPages) {
    const searchUrl = buildSearchUrl({
      keyword: input.keyword,
      employmentTypes: input.employmentTypes,
      offset,
    });

    logger.info(`Fetching search page ${pagesFetched + 1}: ${searchUrl}`);
    const html = await fetchPage(searchUrl);
    pagesFetched += 1;

    const pageItems = parseSearchPage(html);
    if (pageItems.length === 0) {
      logger.info('No further job cards found; ending pagination.');
      break;
    }

    let addedOnPage = 0;
    for (const item of pageItems) {
      if (collected.length >= input.maxItems) break;

      const dedupeKey = item.jobId || item.url;
      if (seenIds.has(dedupeKey)) continue;
      seenIds.add(dedupeKey);

      let enriched = item;
      if (input.includeFullDescription) {
        if (input.requestDelayMs > 0) await wait(input.requestDelayMs);
        try {
          const detailHtml = await fetchPage(item.url);
          const detail = parseDetailPage(detailHtml);
          enriched = {
            ...item,
            salary: detail.wageDetail || item.salary,
            employmentType: detail.typeOfWork || item.employmentType,
            hoursPerWeek: detail.hoursPerWeek,
            dateUpdated: detail.dateUpdated,
            fullDescription: detail.fullDescription,
            skills: detail.skills?.length ? detail.skills : item.skills,
          };
        } catch (err) {
          logger.warning(`Failed detail fetch for ${item.url}: ${err.message}`);
        }
      }

      const record = {
        ...enriched,
        scrapedAt: new Date().toISOString(),
      };

      const pushResult = await pushItem(record, 'result-item');
      collected.push(record);
      addedOnPage += 1;

      if (pushResult?.eventChargeLimitReached) {
        logger.warning('User maxTotalChargeUsd reached; stopping cleanly.');
        limitReached = true;
        break;
      }
    }

    if (limitReached || addedOnPage === 0 || pageItems.length < PAGE_SIZE) break;

    offset += PAGE_SIZE;
    if (collected.length < input.maxItems && input.requestDelayMs > 0) {
      await wait(input.requestDelayMs);
    }
  }

  logger.info(
    `Finished OnlineJobs.ph run: pushed ${collected.length} jobs across ${pagesFetched} search page(s).`,
  );

  return {
    pushedCount: collected.length,
    pagesFetched,
    limitReached,
    items: collected,
  };
}

function readLocalInputFallback() {
  if (!process.env.INPUT_JSON) return null;
  try {
    return JSON.parse(process.env.INPUT_JSON);
  } catch (err) {
    throw new Error(`Invalid INPUT_JSON environment variable: ${err.message}`);
  }
}

async function main() {
  await Actor.init();
  try {
    const actorInput = (await Actor.getInput()) || readLocalInputFallback() || {};
    const isAtHome = Boolean(process.env.APIFY_IS_AT_HOME);
    const localCharges = { 'actor-start': 0, 'result-item': 0 };

    const chargeEvent = async (opts) => {
      const count = opts.count ?? 1;
      localCharges[opts.eventName] = (localCharges[opts.eventName] || 0) + count;
      if (!isAtHome) {
        log.info(`[local-ppe] charge event='${opts.eventName}' count=${count}`);
      }
      return Actor.charge(opts);
    };

    const pushItem = async (item, eventName) => {
      localCharges[eventName] = (localCharges[eventName] || 0) + 1;
      if (!isAtHome) {
        log.info(`[local-ppe] pushData + charge event='${eventName}' jobId=${item.jobId}`);
      }
      return Actor.pushData(item, eventName);
    };

    const summary = await runScraper(actorInput, { chargeEvent, pushItem });

    if (!isAtHome) {
      log.info(
        `[local-summary] pushed=${summary.pushedCount} pages=${summary.pagesFetched} charges=${JSON.stringify(localCharges)}`,
      );
    }
  } finally {
    await Actor.exit();
  }
}

const isEntrypoint = process.argv[1] && new URL(`file://${process.argv[1]}`).href === import.meta.url;
if (isEntrypoint) {
  await main();
}
