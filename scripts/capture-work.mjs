// Captures the card images in src/assets/work/ from the public demos.
// The demos run as a fictional clinic (Northbank Physio) with made-up data,
// so nothing in these screenshots is real patient information.
//
//   node scripts/capture-work.mjs                 everything
//   node scripts/capture-work.mjs hub pulsepay    only the named groups
//   node scripts/capture-work.mjs --mobile more   only the phone captures
//   (groups: triage, chatbot, more, hub, pulsepay, shelf, lobby)
//
// The chatbot, PulsePay, More projects and Hub groups are also taken on a
// phone (390 × 520 at 3×) and saved as NAME-mobile.png, which the site shows
// below 640 px (see src/lib/images.ts).
//
// Needs Playwright with Chromium. Images are 16:10 unless noted.
//
// Not captured here: the three phone screenshots in the clinic band
// (clinic-step-treatment.png, clinic-step-practitioner.png,
// clinic-booking-phone.png). Replace those files by hand; the site crops them
// from the top, so any phone screenshot of the right step will fit.
import { chromium } from 'playwright';

const out = new URL('../src/assets/work/', import.meta.url).pathname;
const args = process.argv.slice(2);
const mobileOnly = args.includes('--mobile');
const only = args.filter((arg) => arg !== '--mobile');
// Each size as [suffix, width, height, scale]; the phone is NAME-mobile.png.
const PHONE = ['-mobile', 390, 520, 3];
const sizes = (desktop) => (mobileOnly ? [PHONE] : [['', ...desktop], PHONE]);
const want = (group) => only.length === 0 || only.includes(group);
const browser = await chromium.launch();
const open = async (width, height, deviceScaleFactor) => {
  const phone = width < 640;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor,
    isMobile: phone,
    hasTouch: phone,
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
  return context.newPage();
};

// AI email triage: an email that tripped the red-flag safety check.
if (want('triage') && !mobileOnly) {
  const page = await open(1240, 760, 3);
  await page.goto('https://cian-email-triage.vercel.app', { waitUntil: 'networkidle' });
  await page.waitForTimeout(6000); // the sample inbox sorts itself on load
  await page.getByText('Pins and needles getting worse').first().click();
  await page.waitForTimeout(1200);
  // The detail pane has a rounded corner over the demo's colour wash; a flat
  // white page keeps that corner out of the crop.
  await page.addStyleTag({ content: 'html, body { background: #fff !important } [class*="wash"] { display: none !important }' });
  const article = page.locator('article').filter({ hasText: "Why it's in" }).first();
  const pane = await article.boundingBox();
  // End below the safety check, halfway to the next heading, so the picture
  // stops at a clean boundary instead of cutting "Their message" in half.
  const safety = await article.getByText('Safety check:').locator('xpath=..').boundingBox();
  const next = await article.getByText('Their message').first().boundingBox();
  const bottom = (safety.y + safety.height + next.y) / 2;
  await page.screenshot({
    path: `${out}email-triage.png`,
    clip: { x: pane.x, y: pane.y, width: pane.width, height: Math.round(bottom - pane.y) },
  });
}

// Clinic chatbot: asked who is best for a back injury. The whole page is
// kept so the "made-up clinic" banner stays in shot.
if (want('chatbot')) {
  for (const [suffix, ...size] of sizes([1120, 700, 2])) {
    const page = await open(...size);
    await page.goto('https://physio-chatbot.vercel.app', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Chat with us' }).first().click();
    await page.waitForTimeout(1200);
    await page.getByText("Who's best for my injury?").click();
    await page.waitForTimeout(2500);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `${out}clinic-chatbot${suffix}.png` });
  }
}

// More projects: the first screen of each live site, 16:10, saved at 1920 px.
// DesignRoom is opened in demo mode (nothing is saved or emailed) with its
// intro skipped, so the showroom itself is in shot.
if (want('more')) {
  const sharp = (await import('sharp')).default;
  const sites = [
    ['designroom', 'https://cm-studio-designroom.vercel.app/?demo=1', async (page) => page.getByText(/skip intro/i).first().click()],
    ['house-prices', 'https://irish-house-prices.vercel.app'],
    ['deme-housepainting', 'https://deme-housepainting.vercel.app'],
  ];
  for (const [name, url, prepare] of sites) {
    for (const [suffix, ...size] of sizes([1280, 800, 2])) {
      const page = await open(...size);
      await page.goto(url, { waitUntil: 'networkidle' });
      if (prepare) await prepare(page).catch(() => {});
      await page.waitForTimeout(3000);
      const shot = sharp(await page.screenshot());
      await (suffix ? shot : shot.resize(1920, 1200)).png({ compressionLevel: 9 }).toFile(`${out}${name}${suffix}.png`);
    }
  }
}

// BodyMed Hub: the tour on its case study, from the public demo. The demo is
// the production interface running as a fictional clinic, so every name and
// figure in shot is made up. 1200 × 750 at 2×. Nothing is ever taken from the
// real Hub.
if (want('hub')) {
  const DEMO = 'https://cian-clinic-demo.vercel.app';
  // The demo's "Try this" cards are closed with their own button, so the
  // pictures show the product, not the demo's tips. Closing one is remembered
  // in that browser, and the next page may have its own.
  const closeHints = async (page) => {
    const close = page.locator('.demo-hint-close');
    while (await close.first().isVisible().catch(() => false)) {
      await close.first().click();
      await page.waitForTimeout(300);
    }
  };
  // Put the first visible element in the page with this text `offset` px
  // below the dashboard's top bar (which stays put), or the top of the window.
  const bring = async (page, text, offset) => {
    await closeHints(page);
    const box = await page.locator('main').getByText(text).first().boundingBox();
    const bar = await page.evaluate(() => document.querySelector('.hq-topbar')?.getBoundingClientRect().bottom ?? 0);
    await page.evaluate((y) => window.scrollTo(0, Math.max(0, y)), box.y + (await page.evaluate(() => window.scrollY)) - offset - Math.max(0, bar));
    await page.waitForTimeout(400);
  };
  const chooseTime = async (page, path) => {
    await page.goto(DEMO + path, { waitUntil: 'networkidle' });
    await closeHints(page);
    // The treatment menu: Physiotherapy, then New Patient, then the assessment.
    const main = page.locator('main');
    await main.getByText('Physiotherapy', { exact: true }).click();
    await page.waitForTimeout(600);
    await main.getByText('New Patient', { exact: true }).click();
    await page.waitForTimeout(800);
    await main.getByText(/^Physiotherapy assessment/).first().click();
    await page.waitForTimeout(1200);
    await main.getByText('Sarah Byrne').first().click();
    await page.waitForTimeout(1800);
    await page.getByRole('button', { name: /\d{1,2}:\d{2}(am|pm)/ }).first().click();
    await page.waitForTimeout(400);
  };

  // Every stop is taken twice: at desktop size, and on a phone (saved as
  // NAME-mobile.png, which the site shows below 640 px), so the tour is
  // readable on a small screen instead of a shrunken desktop.
  for (const [suffix, size] of [['', [1200, 750, 2]], ['-mobile', [390, 520, 3]]].filter(([suffix]) => suffix || !mobileOnly)) {
    const phone = suffix !== '';
    // `role`: who the dashboard is signed in as, with the demo's own "Viewing
    // as" switch (a session cookie): owner, admin (reception) or therapist.
    const fresh = async (role = 'owner', wide = false) => {
      // `wide`: desktop only, a 1600 × 1000 window at 1.5× (the same 2400 × 1500 picture), for tables that clip at 1200.
      const [w, h, scale] = wide && !phone ? [1600, 1000, 1.5] : size;
      const context = await browser.newContext({
        viewport: { width: w, height: h },
        deviceScaleFactor: scale,
        isMobile: phone,
        hasTouch: phone,
        colorScheme: 'light',
        reducedMotion: 'reduce',
        timezoneId: 'Europe/Dublin',
      });
      await context.addCookies([{ name: 'northbank-demo-role', value: role, url: DEMO }]);
      return context.newPage();
    };
    const shot = async (page, name) => {
      await closeHints(page);
      await page.screenshot({ path: `${out}hub-${name}${suffix}.png` });
    };

    // The patient's side: step 3 of 5, choosing a time.
    {
      const page = await fresh();
      await chooseTime(page, '/');
      if (phone) await bring(page, 'Step 3 of 5', 90);
      else await page.evaluate(() => window.scrollTo(0, 0));
      await shot(page, 'booking');
    }
    // Reception: the list of online bookings, each with its payment.
    {
      const page = await fresh();
      await page.goto(`${DEMO}/dashboard/bookings`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);
      await bring(page, /^\d\d:\d\d/, 32);
      await shot(page, 'bookings');
    }
    // A phone booking for a made-up caller, at the step where reception sends a pay link.
    {
      const page = await fresh();
      await chooseTime(page, '/dashboard/book');
      await page.getByRole('button', { name: /^continue$/i }).first().click();
      await page.waitForTimeout(900);
      const caller = { firstName: 'Niamh', lastName: 'Brennan', email: 'niamh.brennan@example.com', phone: '083 555 0142', dateOfBirth: '2', 'dateOfBirth-month': '4', 'dateOfBirth-year': '1988', address: '12 Example Road, Dublin 3', gpName: 'None' };
      for (const [id, value] of Object.entries(caller)) await page.locator(`#${id}`).fill(value);
      await page.getByRole('button', { name: /^continue$/i }).first().click();
      await page.waitForTimeout(1500);
      await page.getByText('Email them a payment link').first().click();
      await page.waitForTimeout(600);
      if (phone) await bring(page, 'How will the patient pay?', 24);
      else await bring(page, 'Review and take payment', 150);
      await shot(page, 'phone');
    }
    // The waitlist at work, using only the demo's own controls: "Look for
    // times now" offers open times to the made-up patients waiting, then one
    // of them books through the link in their offer text (the demo sends
    // nothing; its inbox shows what would have gone). The frame starts at the
    // waitlist's own figures.
    {
      const page = await fresh();
      await page.goto(`${DEMO}/dashboard/waitlist`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);
      await page.getByRole('button', { name: 'Look for times now' }).click();
      await page.waitForTimeout(2000);
      await page.getByRole('button', { name: /^Inbox/ }).click();
      await page.waitForTimeout(1200);
      const link = await page.locator('a', { hasText: 'Open the link' }).first().getAttribute('href');
      await page.goto(new URL(link, DEMO).href, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);
      await closeHints(page);
      const boxes = page.locator('main input[type=checkbox]');
      await boxes.nth(0).check(); // the cancellation policy
      await boxes.nth(1).check(); // the privacy agreement
      await page.getByRole('button', { name: /^Pay €/ }).click();
      await page.waitForTimeout(1500);
      // The demo's pretend checkout: test card already filled in, "Everything works".
      await page.getByRole('button', { name: /^Pay €/ }).last().click();
      await page.waitForURL(/booking\/confirmed/);
      await page.goto(`${DEMO}/dashboard/waitlist`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1500);
      await bring(page, 'Since this started', 24);
      await shot(page, 'waitlist');
    }

    // The dashboard's home for two roles (the owner's Overview is the case
    // study's hero; reception's Front desk is a tour stop), call messages as
    // reception sees them, and three areas, each shown on a phone from the
    // first thing in the page.
    for (const [name, role, path, first, deskOffset] of [
      ['home', 'owner', '', /^Good (morning|afternoon|evening)/],
      ['frontdesk', 'admin', '', /^Good (morning|afternoon|evening)/],
      ['messages', 'admin', '/messages', /^Messages the answering service/],
      ['kpis', 'owner', '/kpis', null],
      ['appointments', 'owner', '/appointments', null],
      ['help', 'owner', '/help', null],
      // December's features. Rent and Weekly start at the page's own content,
      // below the demo's tip; the other two start at the top.
      ['rent', 'owner', '/rent', /^Each therapist’s monthly statement|^Each therapist's monthly statement/, 16],
      ['weekly', 'owner', '/weekly', /^The clinic's top 10 numbers|^The clinic’s top 10 numbers/, 16],
      ['stock', 'owner', '/stock', null],
      ['whatsnew', 'owner', '/whats-new', /^New features arrive here first/],
    ]) {
      const page = await fresh(role, name === 'rent' || name === 'weekly');
      await page.goto(`${DEMO}/dashboard${path}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1500);
      if (phone && first) await bring(page, first, 16);
      else if (!phone && first && deskOffset !== undefined) await bring(page, first, deskOffset);
      await shot(page, name);
    }
  }
}

// PulsePay: the demo's first screen, a fictional clinic with made-up therapists.
if (want('pulsepay')) {
  for (const [suffix, ...size] of sizes([1200, 750, 2])) {
    const page = await open(...size);
    await page.goto('https://cian-pulsepay-demo.vercel.app', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}pulsepay${suffix}.png` });
  }
}

// Shelf: the kinesiology tape item page (forecast figures), with the hint card closed.
if (want('shelf')) {
  const sharp = (await import('sharp')).default;
  for (const [suffix, ...size] of sizes([1280, 800, 2])) {
    const page = await open(...size);
    await page.goto('https://shelf-stock.vercel.app/app/item/kt-tape-5', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /close|dismiss|hide/i }).first().click().catch(() => {});
    await page.waitForTimeout(1500);
    const shot = sharp(await page.screenshot());
    await (suffix ? shot : shot.resize(1920, 1200)).png({ compressionLevel: 9 }).toFile(`${out}shelf${suffix}.png`);
  }
}

// Lobby: the landing page, with the TV preview playing.
if (want('lobby')) {
  const sharp = (await import('sharp')).default;
  for (const [suffix, ...size] of sizes([1280, 800, 2])) {
    const page = await open(...size);
    await page.goto('https://lobby-cianmccaul.vercel.app', { waitUntil: 'networkidle' });
    await page.waitForTimeout(3000);
    const shot = sharp(await page.screenshot());
    await (suffix ? shot : shot.resize(1920, 1200)).png({ compressionLevel: 9 }).toFile(`${out}lobby${suffix}.png`);
  }
}

await browser.close();
