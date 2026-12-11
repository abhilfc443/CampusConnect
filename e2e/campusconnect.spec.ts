import { test, expect, Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR ?? path.resolve(__dirname, '../test-results/screenshots');
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function loginAs(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel(/Campus Email/i).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

async function logout(page: Page) {
  await page.getByRole('button', { name: /Dr\. Priya Menon|Aarav Sharma|Vikram Rao/i }).click();
  await page.getByRole('menuitem', { name: /Sign out/i }).click();
  await expect(page).toHaveURL(/\/login/);
}

test.describe('CampusConnect End-to-End Workflows', () => {
  test('0. Landing page renders and captures screenshot', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(/One intelligent workspace/i)).toBeVisible();
    const preview = page.getByRole('group', { name: 'Workspace preview' });
    await preview.getByRole('button', { name: 'Faculty' }).click();
    await expect(preview.getByRole('button', { name: 'Faculty' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('img', { name: /faculty workspace/i })).toBeVisible();
    await preview.getByRole('button', { name: 'Student' }).click();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'landing-page.png'), fullPage: false });
    await page.setViewportSize({ width: 320, height: 760 });
    await page.getByText('Menu', { exact: true }).click();
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Workspaces' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test('1, 2, 3, 4, 11: Student login, complaint submission, Admin assignment & status update, notification delivery', async ({ page }) => {
    // 1. Student login and dashboard
    await loginAs(page, 'aarav.sharma@campusconnect.edu', 'Student@123');
    await expect(page.getByText(/Welcome, Aarav Sharma/i)).toBeVisible();
    await expect(page.getByText(/Overall Attendance/i)).toBeVisible();
    await expect(page.getByText('Overall Attendance', { exact: true }).locator('../..').getByText(/^\d+(?:\.\d+)?%$/)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'student-dashboard.png') });

    // 2. Student complaint submission
    await page.goto('/complaints');
    await page.getByRole('button', { name: /Submit Complaint/i }).click();
    const ticketTitle = `E2E Hostel Thermostat Issue ${Date.now()}`;
    await page.getByLabel(/Issue Title/i).fill(ticketTitle);
    await page.getByLabel(/Detailed Description/i).fill('Heating vent in Horizon Hall B304 makes loud rattling noise at night.');
    await page.getByRole('button', { name: /Submit Ticket/i }).click();
    await expect(page.getByText(ticketTitle)).toBeVisible();

    await logout(page);

    // 3. Administrator complaint assignment & status update
    await loginAs(page, 'vikram.rao@campusconnect.edu', 'Admin@123');
    await expect(page.getByText(/Campus Administration Control Center/i)).toBeVisible();
    await page.goto('/complaints');
    await page.getByText(ticketTitle).click();
    await expect(page.getByText(/Assign Department & Priority/i)).toBeVisible();

    await page.getByRole('button', { name: /Save Assignment/i }).click();
    await expect(page.getByText(/ASSIGNED/i).first()).toBeVisible();

    // 4. Move status to IN_PROGRESS and verify student sees it & receives notification
    await page.getByRole('button', { name: /Move to IN PROGRESS/i }).click();
    await expect(page.getByText(/IN PROGRESS/i).first()).toBeVisible();

    await logout(page);

    await loginAs(page, 'aarav.sharma@campusconnect.edu', 'Student@123');
    // 11. Notification delivery check
    await page.getByRole('button', { name: /Open notifications/i }).click();
    await expect(page.getByText(/Assigned|Updated/i).first()).toBeVisible();
    await page.keyboard.press('Escape');

    await page.goto('/complaints');
    const ticketCard = page.locator('a', { hasText: ticketTitle }).first();
    await expect(ticketCard).toBeVisible();
    await expect(ticketCard.getByText(/IN PROGRESS/i)).toBeVisible();
  });

  test('5, 6, 7: Event creation, Admin approval, Student registration, and QR check-in validation', async ({ browser, baseURL }) => {
    const contexts = await Promise.all(Array.from({ length: 3 }, () => browser.newContext({ baseURL })));
    try {
      const [faculty, admin, student] = await Promise.all(contexts.map((context) => context.newPage()));
      const title = `E2E Systems Workshop ${Date.now()}`;

      await test.step('Sign in once per role in isolated sessions', async () => {
        await Promise.all([
          loginAs(faculty, 'priya.menon@campusconnect.edu', 'Faculty@123'),
          loginAs(admin, 'vikram.rao@campusconnect.edu', 'Admin@123'),
          loginAs(student, 'aarav.sharma@campusconnect.edu', 'Student@123'),
        ]);
      });

      await test.step('Faculty creates the event', async () => {
        await faculty.getByRole('link', { name: 'Campus Events', exact: true }).click();
        await faculty.getByRole('button', { name: /Create Event/i }).click();
        const modal = faculty.getByRole('dialog');
        await modal.getByLabel('Event Title', { exact: true }).fill(title);
        await modal.getByLabel('Description', { exact: true }).fill('Hands-on distributed tracing and observability workshop.');
        await modal.getByLabel('Location', { exact: true }).fill('CS Seminar Hall 2');

        const now = Date.now();
        const localInput = (offsetHours: number) => {
          const date = new Date(now + offsetHours * 3600 * 1000);
          return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
        };
        await modal.getByLabel('Start Time', { exact: true }).fill(localInput(48));
        await modal.getByLabel('End Time', { exact: true }).fill(localInput(50));
        await modal.getByLabel('Reg. Deadline', { exact: true }).fill(localInput(24));
        await modal.getByRole('button', { name: /Submit for Approval/i }).click();
        await expect(faculty.getByText(title, { exact: true })).toBeVisible();
      });

      await test.step('Administrator approves the event', async () => {
        await admin.getByRole('link', { name: 'Campus Events', exact: true }).click();
        const card = admin.getByRole('article').filter({ hasText: title });
        await card.getByRole('button', { name: 'Approve', exact: true }).click();
        await expect(admin.getByText(/Event approved/i)).toBeVisible();
      });

      const token = await test.step('Student registers and receives the QR pass', async () => {
        await student.getByRole('link', { name: 'Campus Events', exact: true }).click();
        const card = student.getByRole('article').filter({ hasText: title });
        await card.getByRole('button', { name: /Register Now/i }).click();
        await expect(card.getByRole('button', { name: /View QR Pass/i })).toBeVisible();
        await card.getByRole('button', { name: /View QR Pass/i }).click();
        const pass = student.getByRole('dialog', { name: 'Event Check-In QR Pass' });
        await expect(pass.locator('code')).toHaveText(/^CC-EVT-/);
        const text = await pass.locator('code').innerText();
        await student.screenshot({
          path: path.join(SCREENSHOT_DIR, 'event-qr-pass.png'),
          animations: 'disabled',
          mask: [pass.locator('svg'), pass.locator('code')],
        });
        await pass.getByRole('button', { name: 'Close dialog' }).click();
        return text;
      });

      await test.step('Faculty redeems the pass and receives confirmation', async () => {
        // Reload once after approval/registration to get the current event state.
        await faculty.reload();
        const card = faculty.getByRole('article').filter({ hasText: title });
        await card.getByRole('button', { name: /Check-In/i }).click();
        const validator = faculty.getByRole('dialog', { name: 'Validate Participant Check-In' });
        await validator.getByLabel(/QR Check-In Token/i).fill(token);
        const response = faculty.waitForResponse((result) =>
          result.request().method() === 'POST' && /\/api\/v1\/events\/[^/]+\/check-in$/.test(result.url()),
        );
        await validator.getByRole('button', { name: /Validate Check-In/i }).click();
        expect((await response).ok()).toBeTruthy();
        await expect(faculty.getByText(/Checked in: Aarav Sharma/i)).toBeVisible();
      });
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });

  test('8, 9: Faculty attendance recording and Student attendance visibility', async ({ page }) => {
    await loginAs(page, 'priya.menon@campusconnect.edu', 'Faculty@123');
    await page.goto('/academics');
    await page.getByRole('button', { name: /Record Attendance/i }).click();
    await page.getByLabel(/Session Topic/i).fill('E2E Consensus Verification');
    await page.getByRole('button', { name: /Save Attendance/i }).click();
    await expect(page.getByText(/Attendance session recorded/i)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'faculty-academics.png') });
    await logout(page);

    await loginAs(page, 'aarav.sharma@campusconnect.edu', 'Student@123');
    await page.goto('/academics');
    await page.getByRole('button', { name: 'Attendance' }).click();
    await expect(page.getByText(/Cumulative Attendance/i)).toBeVisible();
    await expect(page.getByText(/CS501/i).first()).toBeVisible();
  });

  test('10: Real-time messaging between authorized users + AI & Analytics screenshots', async ({ browser }) => {
    const ctx1 = await browser.newContext();
    const ctx2 = await browser.newContext();
    const studentPage = await ctx1.newPage();
    const facultyPage = await ctx2.newPage();

    await loginAs(studentPage, 'aarav.sharma@campusconnect.edu', 'Student@123');
    await loginAs(facultyPage, 'priya.menon@campusconnect.edu', 'Faculty@123');

    await studentPage.goto('/messages');
    await facultyPage.goto('/messages');

    // Both select CSE Department Forum (first channel)
    await studentPage.getByText('CSE Department Forum').first().click();
    await facultyPage.getByText('CSE Department Forum').first().click();

    const liveMsg = `Realtime Socket Check ${Date.now()}`;
    await studentPage.getByPlaceholder(/Write a message/i).fill(liveMsg);
    await studentPage.getByRole('button', { name: 'Send' }).click();

    // Appears in faculty browser in real time without page reload
    await expect(facultyPage.getByText(liveMsg, { exact: true })).toBeVisible();

    const attachmentName = `fictional-campus-notes-${Date.now()}.txt`;
    const attachmentBody = `CampusConnect release verification artifact: ${attachmentName}`;
    await studentPage.getByLabel('Attach file').setInputFiles({
      name: attachmentName,
      mimeType: 'text/plain',
      buffer: Buffer.from(attachmentBody),
    });
    await studentPage.getByRole('button', { name: 'Send', exact: true }).click();
    const attachment = facultyPage.getByRole('button', { name: attachmentName, exact: true });
    await expect(attachment).toBeVisible();
    const download = facultyPage.waitForEvent('download');
    await attachment.click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(attachmentName);
    const stream = await file.createReadStream();
    const bytes = [];
    for await (const chunk of stream) bytes.push(chunk);
    expect(Buffer.concat(bytes).toString()).toBe(attachmentBody);
    await facultyPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'realtime-messaging.png') });

    // CampusAI screenshot
    await studentPage.goto('/ai-assistant');
    await studentPage.getByRole('group', { name: 'Suggested questions' }).getByRole('button', { name: 'What is the minimum attendance requirement?' }).click();
    await expect(studentPage.getByText(/75%/i).first()).toBeVisible();
    await studentPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'campus-ai.png') });

    // Analytics screenshot as Faculty/Admin
    await facultyPage.goto('/analytics');
    await expect(facultyPage.getByText(/Department Student & Faculty Counts/i)).toBeVisible();
    await expect(facultyPage.getByText('Assignment Submissions', { exact: true })).toBeVisible();
    await facultyPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'analytics-dashboard.png') });

    await ctx1.close();
    await ctx2.close();
  });

  test('Analytics keeps navigation usable and recovers from a failed request', async ({ page }) => {
    await loginAs(page, 'priya.menon@campusconnect.edu', 'Faculty@123');
    await expect(page.getByRole('heading', { name: 'Faculty Workspace' })).toBeVisible();
    await expect(page.getByText('Grading Queue', { exact: true })).toBeVisible();

    const overview = '**/api/v1/analytics/overview?days=*';
    await page.route(overview, (route) => route.fulfill({ status: 503, json: { success: false } }));
    await page.getByRole('link', { name: 'View Analytics' }).click();
    await expect(page.getByRole('heading', { name: 'Campus Analytics & Reporting' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Analytics could not be loaded.');
    await page.unroute(overview);
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByText('Attendance Percentage Trend (%)')).toBeVisible();
    await page.getByLabel('Reporting period').selectOption('7');
    await expect(page.getByText('Messages Sent (7d)')).toBeVisible();
  });

  test('Demo defaults to dark, saves the light preference, and filters the weekly schedule', async ({ page }) => {
    await loginAs(page, 'aarav.sharma@campusconnect.edu', 'Student@123');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.getByLabel('Dashboard theme')).toHaveCount(0);
    const trend = page.getByRole('group', { name: /Attendance by date/ });
    const firstDate = trend.getByRole('img', { name: /% attendance/ }).first();
    await firstDate.focus();
    await expect(firstDate.locator('.trend-tooltip')).toBeVisible();
    const week = page.getByRole('group', { name: 'Day of the week' });
    await week.getByRole('button', { name: 'Mon · Monday', exact: true }).click();
    await expect(week.getByRole('button', { name: 'Mon · Monday', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('region', { name: 'Weekly Class Schedule' }).getByText('Distributed Systems', { exact: true })).toBeVisible();
    await week.getByRole('button', { name: 'Sun · Sunday', exact: true }).click();
    await expect(page.getByText('No classes scheduled on Sunday.')).toBeVisible();
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome, Aarav Sharma' })).toBeVisible();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
  });

  test('Student course art and attendance stay visible on tablet and mobile', async ({ page }) => {
    await loginAs(page, 'aarav.sharma@campusconnect.edu', 'Student@123');
    const courses = page.getByRole('region', { name: 'Your Courses' });
    await expect(courses.getByRole('heading', { name: 'Distributed Systems' })).toBeVisible();
    await expect(courses.getByRole('progressbar', { name: 'CS501 attendance' })).toBeVisible();
    await expect(page.getByRole('figure', { name: /Overall attendance.*records/i })).toBeVisible();
    await expect(courses.locator('.course-cover img').first()).toHaveJSProperty('complete', true);

    for (const width of [834, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(courses.getByRole('heading', { name: 'Distributed Systems' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  test('Keyboard focus, reduced motion, and the student session survive a reload', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await loginAs(page, 'aarav.sharma@campusconnect.edu', 'Student@123');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome, Aarav Sharma' })).toBeVisible();
    const hero = page.locator('.student-welcome');
    expect(await hero.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
    const skipLink = page.getByRole('link', { name: 'Skip to content' });
    await page.keyboard.press('Tab');
    await expect(skipLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#workspace-main')).toBeFocused();

    await page.getByRole('link', { name: 'Campus Events', exact: true }).click();
    const openPass = page.getByRole('button', { name: /View QR Pass/i }).first();
    await openPass.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Event Check-In QR Pass' });
    await expect(dialog).toBeVisible();
    const close = dialog.getByRole('button', { name: 'Close dialog' });
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(openPass).toBeFocused();
  });

  test('12, 13: Mobile navigation and Role-based access restrictions', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, 'aarav.sharma@campusconnect.edu', 'Student@123');

    // Mobile drawer menu button visible
    await page.getByRole('button', { name: /Open navigation menu/i }).click();
    await expect(page.getByRole('link', { name: 'Announcements' })).toBeVisible();
    await page.getByRole('link', { name: 'Announcements' }).click();
    await expect(page).toHaveURL(/\/announcements/);

    // Student cannot access /admin or /analytics -> redirected to /dashboard
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto('/analytics');
    await expect(page).toHaveURL(/\/dashboard/);
  });
});
