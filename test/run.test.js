import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSearchUrl, parseDetailPage, parseSearchPage } from '../src/parser.js';
import { normalizeInput, runScraper } from '../src/main.js';

const SAMPLE_SEARCH_HTML = `
<html>
  <body>
    <a href="/jobseekers/job/senior-video-editor-1784046" style="text-decoration: none;">
      <div class="jobpost-cat-box latest-job-post card-hover-default">
        <dl class="row fs-14 d-flex justify-content-between">
          <dt class="col">
            <h4 class="fs-16 fw-700">Senior Video Editor
              <span class="badge full-time mt-md-0">Full Time</span>
            </h4>
          </dt>
        </dl>
        <p class="fs-13 mb-0" data-temp="2026-12-27 20:20:23" data-temp-2="2026-12-27 12:20:23">
          <em>Posted on 2026-12-27 20:20:23</em>
        </p>
        <dl class="row fs-14 no-gutters">
          <dt class="col-auto"><i class="icon icon-round-dollar"></i></dt>
          <dd class="col">$1,500-$3,000/m</dd>
        </dl>
        <div class="desc fs-14">
          Looking for a senior-level video editor for DTC ads&#8230;
          <a href="/jobseekers/job/senior-video-editor-1784046">See More</a>
        </div>
        <div class="job-tag">
          <a href="/jobseekers/search/c/video-editing" class="badge">Video Editing</a>
          <a href="/jobseekers/search/c/facebook-ads" class="badge">Facebook Ads</a>
        </div>
      </div>
    </a>
    <a href="/jobseekers/job/executive-virtual-assistant-1784045" style="text-decoration: none;">
      <div class="jobpost-cat-box latest-job-post card-hover-default">
        <dl class="row">
          <dt class="col">
            <h4 class="fs-16 fw-700">Executive Virtual Assistant
              <span class="badge part-time">Part Time</span>
            </h4>
          </dt>
        </dl>
        <p class="fs-13 mb-0" data-temp="2026-12-27 19:00:00" data-temp-2="2026-12-27 11:00:00">
          <em>Posted on 2026-12-27 19:00:00</em>
        </p>
        <dl class="row">
          <dt class="col-auto"><i class="icon icon-round-dollar"></i></dt>
          <dd class="col">$6/hour</dd>
        </dl>
        <div class="desc fs-14">
          Inbox management and calendar coordination. <a href="/jobseekers/job/executive-virtual-assistant-1784045">See More</a>
        </div>
        <div class="job-tag">
          <a href="/jobseekers/search/c/admin" class="badge">Admin Support</a>
        </div>
      </div>
    </a>
  </body>
</html>
`;

const SAMPLE_DETAIL_HTML = `
<html>
  <body>
    <div class="row">
      <dd class="col-auto"><h3 class="fs-12 mb-0">TYPE OF WORK</h3><p class="fs-18"> Full Time </p></dd>
      <dd class=""><h3 class="fs-12 mb-0">WAGE / SALARY</h3><p class="fs-18"> $1,500-$3,000/m </p></dd>
      <dd class="col-auto"><h3 class="fs-12 mb-0">HOURS PER WEEK</h3><p class="fs-18"> 40 </p></dd>
      <dd class="col-auto"><h3 class="fs-12 mb-0">DATE UPDATED</h3><p class="fs-18"> Dec 27, 2026 </p></dd>
    </div>
    <p id="job-description" class="job-description">
      Line one.<br /><br />Line two with details.
    </p>
    <div class="job-tag">
      <a href="/jobseekers/search/c/video-editing" class="badge">Video Editing</a>
    </div>
  </body>
</html>
`;

test('buildSearchUrl handles defaults, keywords, employment filters, and offsets', () => {
  assert.equal(buildSearchUrl(), 'https://www.onlinejobs.ph/jobseekers/jobsearch');
  assert.equal(
    buildSearchUrl({ offset: 30 }),
    'https://www.onlinejobs.ph/jobseekers/jobsearch/30',
  );
  assert.equal(
    buildSearchUrl({ keyword: 'developer', employmentTypes: ['fullTime'], offset: 60 }),
    'https://www.onlinejobs.ph/jobseekers/jobsearch/60?jobkeyword=developer&fullTime=on&partTime=&gig=&isFromJobsearchForm=1',
  );
});

test('parseSearchPage extracts structured job fields cleanly', () => {
  const jobs = parseSearchPage(SAMPLE_SEARCH_HTML);
  assert.equal(jobs.length, 2);
  assert.deepEqual(jobs[0], {
    jobId: '1784046',
    title: 'Senior Video Editor',
    employmentType: 'Full Time',
    salary: '$1,500-$3,000/m',
    summary: 'Looking for a senior-level video editor for DTC ads...',
    skills: ['Video Editing', 'Facebook Ads'],
    postedAt: '2026-12-27T12:20:23Z',
    postedAtPht: '2026-12-27 20:20:23',
    url: 'https://www.onlinejobs.ph/jobseekers/job/senior-video-editor-1784046',
    source: 'onlinejobs.ph',
  });
  assert.equal(jobs[1].employmentType, 'Part Time');
  assert.equal(jobs[1].salary, '$6/hour');
});

test('parseDetailPage extracts full description and job metadata', () => {
  const detail = parseDetailPage(SAMPLE_DETAIL_HTML);
  assert.equal(detail.hoursPerWeek, '40');
  assert.equal(detail.dateUpdated, 'Dec 27, 2026');
  assert.equal(detail.wageDetail, '$1,500-$3,000/m');
  assert.equal(detail.typeOfWork, 'Full Time');
  assert.equal(detail.fullDescription, 'Line one.\n\nLine two with details.');
  assert.deepEqual(detail.skills, ['Video Editing']);
});

test('runScraper charges actor-start once, result-item per pushed job, and enriches detail pages', async () => {
  const charges = [];
  const pushed = [];

  const result = await runScraper(
    { keyword: 'video', maxItems: 1, includeFullDescription: true, requestDelayMs: 0 },
    {
      fetchPage: async (url) => (url.includes('/jobseekers/job/') ? SAMPLE_DETAIL_HTML : SAMPLE_SEARCH_HTML),
      chargeEvent: async (opts) => {
        charges.push(opts);
        return { eventChargeLimitReached: false };
      },
      pushItem: async (item, eventName) => {
        pushed.push({ item, eventName });
        return { eventChargeLimitReached: false };
      },
      wait: async () => {},
      logger: { info: () => {}, warning: () => {} },
    },
  );

  assert.equal(result.pushedCount, 1);
  assert.deepEqual(charges, [{ eventName: 'actor-start', count: 1 }]);
  assert.equal(pushed.length, 1);
  assert.equal(pushed[0].eventName, 'result-item');
  assert.equal(pushed[0].item.hoursPerWeek, '40');
  assert.equal(pushed[0].item.fullDescription, 'Line one.\n\nLine two with details.');
});

test('runScraper never charges result-item on empty results and respects charge limit', async () => {
  const pushedEmpty = [];
  const emptyResult = await runScraper(
    { keyword: 'nonexistent', maxItems: 10, requestDelayMs: 0 },
    {
      fetchPage: async () => '<html><body><p>No jobs found</p></body></html>',
      chargeEvent: async () => ({ eventChargeLimitReached: false }),
      pushItem: async (item, eventName) => {
        pushedEmpty.push({ item, eventName });
        return { eventChargeLimitReached: false };
      },
      wait: async () => {},
      logger: { info: () => {}, warning: () => {} },
    },
  );
  assert.equal(emptyResult.pushedCount, 0);
  assert.equal(pushedEmpty.length, 0);

  const pushedLimited = [];
  const limitedResult = await runScraper(
    { maxItems: 5, requestDelayMs: 0 },
    {
      fetchPage: async () => SAMPLE_SEARCH_HTML,
      chargeEvent: async () => ({ eventChargeLimitReached: false }),
      pushItem: async (item, eventName) => {
        pushedLimited.push({ item, eventName });
        return { eventChargeLimitReached: true };
      },
      wait: async () => {},
      logger: { info: () => {}, warning: () => {} },
    },
  );
  assert.equal(limitedResult.pushedCount, 1);
  assert.equal(limitedResult.limitReached, true);
  assert.equal(pushedLimited.length, 1);
});

test('normalizeInput enforces bounds and sane defaults', () => {
  const defaults = normalizeInput({});
  assert.equal(defaults.maxItems, 20);
  assert.equal(defaults.includeFullDescription, false);
  assert.deepEqual(defaults.employmentTypes, ['fullTime', 'partTime', 'gig']);

  const clamped = normalizeInput({ maxItems: 9999, requestDelayMs: -5, employmentTypes: ['invalid'] });
  assert.equal(clamped.maxItems, 500);
  assert.equal(clamped.requestDelayMs, 0);
  assert.deepEqual(clamped.employmentTypes, ['fullTime', 'partTime', 'gig']);
});
