# 5-Minute Apify Store Deployment Guide

This Actor is pre-built, tested, and ready for 1-click GitHub-to-Apify deployment once you are at your desktop.

## Prerequisites
- Push this branch/folder (`Side-Gigs/apify-ph-actor/`) to a GitHub repository you own.
- A free Apify account (sign up via GitHub in Step 1).

---

## Step 1: Sign in to Apify Console (1 min)
1. Open [https://console.apify.com](https://console.apify.com).
2. Click **Continue with GitHub** and authorize access to your GitHub account.

## Step 2: Create Actor Linked to GitHub (1 min)
1. In the left sidebar, go to **Actors** -> **Development** -> **Create new**.
2. Click **Link Git repository**.
3. Enter your GitHub repository URL and branch name.
4. Set **Folder path** to: `Side-Gigs/apify-ph-actor`
5. Click **Create** and then **Build** (Apify builds using `Dockerfile` + `.actor/actor.json` automatically).

## Step 3: Verify with a Live Cloud Test Run (1 min)
1. After the build succeeds (`Succeeded`), open the **Input** tab.
2. Keep the default input (`keyword: "virtual assistant"`, `maxItems: 20`) or set `includeFullDescription: true`.
3. Click **Start** and wait ~5-10 seconds.
4. Confirm clean rows appear in the **Output -> Overview** table and **Log** shows no errors.

## Step 4: Enable Pay-Per-Event (PPE) Monetization (1 min)
1. Open the Actor's **Publication** -> **Monetization** tab.
2. Select **Pay per event** pricing model.
3. Add the two events matching `.actor/pay_per_event.json` and `src/main.js`:
   - `actor-start` — Title: `Actor start`, Price: `$0.005`
   - `result-item` — Title: `Scraped job listing`, Price: `$0.002` -> mark as **Primary event**
4. Save monetization settings (set up payout details under **Billing -> Payouts** whenever ready).

## Step 5: Publish to Apify Store (1 min)
1. Open the **Publication** tab.
2. Verify **Title**, **SEO Description**, and **README** (pre-filled from `.actor/actor.json` and `README.md`).
3. Choose categories: **Jobs** and **Lead generation** (or **Business**).
4. Toggle **Public** / click **Publish to Store**.
5. Optional: turn on **GitHub Auto-Build** in **Source** settings so future `git push` updates rebuild automatically.
