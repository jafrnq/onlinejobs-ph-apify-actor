# OnlineJobs.ph Remote Jobs Scraper (Philippines)

Extract clean, structured remote job postings from **OnlineJobs.ph** — the largest Philippine remote talent and outsourcing job board — with lightweight HTTP scraping (no slow headless browser overhead) and transparent **Pay-Per-Event (PPE)** pricing.

Built for **AI agents (MCP)**, **recruiting teams**, **BPO & outsourcing agencies**, **job aggregators**, and **Philippine remote salary benchmarking**.

## What Data You Get

Each dataset item represents one live public OnlineJobs.ph job listing:

- `jobId` — Numeric OnlineJobs.ph job identifier
- `title` — Job headline
- `employmentType` — `Full Time`, `Part Time`, `Gig`, or `Any`
- `salary` — Stated monthly or hourly compensation (e.g. `$1,500-$3,000/m`, `$6/hour`)
- `summary` — Listing preview snippet
- `skills` — Array of tagged skills (e.g. `["Video Editing", "Facebook Ads"]`)
- `postedAt` — ISO-8601 UTC timestamp
- `postedAtPht` — Philippine Standard Time (`UTC+8`) timestamp
- `url` — Direct OnlineJobs.ph job posting URL
- `fullDescription`, `hoursPerWeek`, `dateUpdated` — Included when `includeFullDescription: true`

## Use Cases

- **AI Agent / MCP Job Alerts:** Let Claude, OpenAI, or n8n agents poll fresh Philippine remote jobs hourly and filter matching roles.
- **Lead Generation for Agencies:** Identify foreign founders and brands actively hiring Filipino VAs, developers, video editors, and marketers.
- **Remote Compensation Intelligence:** Track real USD/PHP salary ranges by skill across thousands of postings.
- **Niche Job Boards & Aggregators:** Keep vertical remote-work feeds updated with structured JSON/CSV exports.

## Input Example

```json
{
  "keyword": "developer",
  "employmentTypes": ["fullTime", "partTime"],
  "maxItems": 20,
  "includeFullDescription": true,
  "requestDelayMs": 250
}
```

## Sample Output

```json
{
  "jobId": "1784046",
  "title": "$2k, $3k, $4k... doesn't matter. Good video editor? Name your price.",
  "employmentType": "Full Time",
  "salary": "$1,500-$3,000/m",
  "summary": "$2k, $3k, $4k... doesn't matter. If you're good, name your price. We're looking for a hungry, senior-level video editor...",
  "skills": ["Facebook Ads", "Video Editing", "AI Video Generation"],
  "postedAt": "2026-12-27T12:20:23Z",
  "postedAtPht": "2026-12-27 20:20:23",
  "hoursPerWeek": "40",
  "dateUpdated": "Dec 27, 2026",
  "fullDescription": "$2k, $3k, $4k... doesn't matter. If you're good, name your price...",
  "url": "https://www.onlinejobs.ph/jobseekers/job/2k-3k-4k-doesn-t-matter-good-video-editor-name-your-price-1784046",
  "source": "onlinejobs.ph",
  "scrapedAt": "2026-12-27T12:30:00.000Z"
}
```

## Pay-Per-Event (PPE) Pricing

You only pay for what you extract, and zero `result-item` charges occur if a query returns no matches:

| Event | Description | Suggested Price |
| --- | --- | --- |
| `actor-start` | Charged once per run start | `$0.005` |
| `result-item` | Charged per validated job pushed to dataset | `$0.002` (`$2.00 / 1,000 jobs`) |

Supports Apify `maxTotalChargeUsd` budget limits out of the box.

## Using with AI Agents & MCP

Connect this Actor directly to Claude Desktop, Cursor, or any MCP client via the [Apify MCP Server](https://mcp.apify.com/):

1. Add the Apify MCP server with your Apify API token.
2. Prompt your agent: *"Use the OnlineJobs.ph Remote Jobs Scraper to find the latest 20 Full Time developer jobs and summarize the salary ranges."*

## Local Development

```bash
npm install
npm test
npm run dry-run
```
